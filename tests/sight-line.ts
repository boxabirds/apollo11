import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Ray,Triangle,type Matrix4,type Vector3} from 'three'
import {V,VERTEX_BYTES} from '../src/gpu/geometry.ts'

// Intersect both sides of the triangles actually submitted to WebGPU.
// A point can project to the centre of the frame and still be hidden.
export class SightMesh{
  points:Vector3[]
  private mesh:Vector3[]
  private bounds=new Box3()
  constructor(readonly name:string,count:number,indices:ArrayLike<number>){
    this.points=Array.from({length:count},()=>V())
    this.mesh=Array.from(indices,i=>this.points[i])
  }
  static read(name:string){
    const bytes=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
    assert.equal(bytes.readUInt32LE(),0x314c4353)
    const count=bytes.readUInt32LE(4),size=bytes.readUInt32LE(8)
    const ids=Uint32Array.from({length:size},(_,i)=>bytes.readUInt32LE(16+VERTEX_BYTES*count+i*4))
    const shape=new SightMesh(name,count,ids)
    shape.points.forEach((v,i)=>{
      const p=16+i*VERTEX_BYTES
      v.set(bytes.readFloatLE(p),bytes.readFloatLE(p+4),bytes.readFloatLE(p+8))
    })
    shape.refit()
    return shape
  }
  within(at:Vector3){return this.bounds.containsPoint(at)}
  refit(){this.bounds.setFromPoints(this.points)}
  forEachFace(visit:(a:Vector3,b:Vector3,c:Vector3)=>void){
    for(let i=0;i<this.mesh.length;i+=3)visit(this.mesh[i],this.mesh[i+1],this.mesh[i+2])
  }
  firstHit(ray:Ray){
    const mesh=this.mesh,p=V(),q=V()
    let nearest=Infinity
    for(let i=0;i<mesh.length;i+=3){
      if(!ray.intersectTriangle(mesh[i],mesh[i+1],mesh[i+2],false,p))continue
      const d=ray.origin.distanceToSquared(p)
      if(d<nearest){nearest=d;q.copy(p)}
    }
    return nearest===Infinity?undefined:q
  }
  obstruction(pose:Matrix4,eye:Vector3,goal:Vector3){
    const inverse=pose.clone().invert(),from=eye.clone().applyMatrix4(inverse)
    const to=goal.clone().applyMatrix4(inverse)
    const low=Math.min(from.y,to.y),high=Math.max(from.y,to.y)
    const length=to.distanceToSquared(from)
    const ray=new Ray(from,to.sub(from).normalize()),hit=V()
    if(!this.bounds.containsPoint(from)&&(!ray.intersectBox(this.bounds,hit)||from.distanceToSquared(hit)>=length))return ''
    const mesh=this.mesh
    for(let i=0;i<mesh.length;i+=3){
      const a=mesh[i],b=mesh[i+1],c=mesh[i+2]
      if(a.y<low&&b.y<low&&c.y<low||a.y>high&&b.y>high&&c.y>high)continue
      if(ray.intersectTriangle(a,b,c,false,hit)&&from.distanceToSquared(hit)<length-1e-6)
        return this.name+' hides the target at '+hit.toArray().map(x=>x.toFixed(3))
    }
    return ''
  }
}

export function sightLine(name:string){
  const shape=SightMesh.read(name)
  return shape.obstruction.bind(shape)
}

const sides=[V(1),V(-1),V(0,1),V(0,-1),V(0,0,1),V(0,0,-1)]
type Face={a:Vector3,b:Vector3,c:Vector3,box:Box3}
type Tree={box:Box3,faces:Face[]}|{box:Box3,left:Tree,right:Tree}
function divide(faces:Face[]):Tree{
  const box=faces.reduce((b,t)=>b.union(t.box),new Box3())
  if(faces.length<15)return {box,faces}
  const s=box.getSize(V()),axis=s.x>s.y&&s.x>s.z?'x':s.y>s.z?'y':'z'
  const split=faces.length>>1
  faces.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis])
  return {box,left:divide(faces.slice(0,split)),right:divide(faces.slice(split))}
}

// Use the shipped positions and the original triangle indices. Both
// directions matter when a thin object passes between sampled vertices.
export function hull(s:SightMesh){
  const faces:Face[]=[]
  s.forEachFace((a,b,c)=>faces.push({a,b,c,box:new Box3().setFromPoints([a,b,c])}))
  const tree=divide(faces)
  const hit=V(),ray=new Ray(),box=new Box3()
  function pierces(a:Vector3,b:Vector3,x:Vector3,y:Vector3,z:Vector3){
    ray.origin.copy(a)
    ray.direction.copy(b).sub(a)
    const len=ray.direction.length()
    if(!len)return false
    ray.direction.divideScalar(len)
    return ray.intersectTriangle(x,y,z,false,hit)&&hit.distanceTo(a)<len-1e-8
  }
  function crossing(a:Vector3,b:Vector3,c:Vector3,node:Tree):boolean{
    if(!node.box.intersectsBox(box))return false
    if(!('faces' in node))return crossing(a,b,c,node.left)||crossing(a,b,c,node.right)
    for(const {a:x,b:y,c:z,box:bounds} of node.faces){
      if(!bounds.intersectsBox(box))continue
      if(pierces(a,b,x,y,z)||pierces(b,c,x,y,z)||pierces(c,a,x,y,z)||
        pierces(x,y,a,b,c)||pierces(y,z,a,b,c)||pierces(z,x,a,b,c))return true
    }
    return false
  }
  function sees(node:Tree,reach:number):boolean{
    if(!node.box.containsPoint(ray.origin)&&(!ray.intersectBox(node.box,hit)||hit.distanceTo(ray.origin)>reach))return false
    if(!('faces' in node))return sees(node.left,reach)||sees(node.right,reach)
    return node.faces.some(({a,b,c})=>ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceTo(ray.origin)<reach)
  }
  const flat=new Triangle()
  function reach(at:Vector3,node:Tree,most:number):number{
    if(node.box.distanceToPoint(at)>=most)return most
    if(!('faces' in node))return reach(at,node.right,reach(at,node.left,most))
    for(const {a,b,c} of node.faces)most=Math.min(most,flat.set(a,b,c).closestPointToPoint(at,hit).distanceTo(at))
    return most
  }
  function clear(model:SightMesh,pose:Matrix4){
    const a=V(),b=V(),c=V()
    model.forEachFace((x,y,z)=>{
      a.copy(x).applyMatrix4(pose);b.copy(y).applyMatrix4(pose);c.copy(z).applyMatrix4(pose)
      box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      if(crossing(a,b,c,tree))
        assert.fail(model.name+' crosses '+s.name+' at '+hit.toArray().map(v=>v.toFixed(4)))
    })
  }
  return {shape:s,clear,
    /** From a point to the nearest face, or `most` if there is none so near. */
    distance:(at:Vector3,most:number)=>reach(at,tree,most),
    /** A point with faces all round it is inside: deep in a thing no face is near. */
    holds:(at:Vector3)=>s.within(at)&&sides.every(d=>{ray.set(at,d);return sees(tree,Infinity)}),
    blocks(eye:Vector3,direction:Vector3,reach=Infinity){ray.set(eye,direction);return sees(tree,reach)}}
}
