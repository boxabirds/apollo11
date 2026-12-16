import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Ray,type Matrix4,type Vector3} from 'three'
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
