import {existsSync} from 'node:fs'
import {Matrix4,Vector3} from 'three'
import {Frame,type Camera} from '../src/gpu/geometry.ts'
import {gridIndices} from '../src/gpu/geometry.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {SightMesh} from './sight-line.ts'

// Which of the three faces a picture shows, and what stands closest to its
// lens. Measured on the meshes and the cloth submitted for the frame, so a
// sleeve or a knee in front of a face counts as much as a wall.
type Weave={p:Float32Array,w:number,h:number,wrap:boolean}
const woven=new WeakMap<Frame,Map<number,Weave>>()
const cloth=Frame.prototype.cloth
Frame.prototype.cloth=function(this:Frame,...args:Parameters<typeof cloth>){
  const at=this.count
  cloth.apply(this,args)
  if(!woven.has(this))woven.set(this,new Map())
  const {p,w,h,wrap}=args[2]
  woven.get(this)!.set(at,{p:p.slice(),w,h,wrap})
}
const reset=Frame.prototype.reset
// Everything that one man's drawing submits is his, down to his gloves.
const owned=new WeakMap<Frame,{from:number,to:number}[]>()
const render=CrewMember.prototype.render
CrewMember.prototype.render=function(this:CrewMember,f,...rest){
  const from=f.count
  render.call(this,f,...rest)
  if(!owned.has(f))owned.set(f,[])
  owned.get(f)!.push({from,to:f.count})
}
Frame.prototype.reset=function(this:Frame){woven.get(this)?.clear();owned.delete(this);reset.call(this)}

type Solid={p:Float32Array,i:ArrayLike<number>,centre:Vector3,radius:number}
const store=new Map<string,Solid|undefined>(),rings=new Map<string,ArrayLike<number>>()
function solid(p:Float32Array,i:ArrayLike<number>):Solid{
  const lo=new Vector3(1e9,1e9,1e9),hi=lo.clone().negate(),v=new Vector3()
  for(let k=0;k<p.length;k+=3){v.set(p[k],p[k+1],p[k+2]);lo.min(v);hi.max(v)}
  return {p,i,centre:lo.clone().add(hi).multiplyScalar(.5),radius:lo.distanceTo(hi)/2}
}
function packed(name:string){
  if(!store.has(name)){
    let shape:Solid|undefined
    if(name&&existsSync('public/assets/models/'+name+'.mesh')){
      const points:number[]=[]
      SightMesh.read(name).forEachFace((a,b,c)=>points.push(...a.toArray(),...b.toArray(),...c.toArray()))
      shape=solid(new Float32Array(points),Uint32Array.from({length:points.length/3},(_,k)=>k))
    }
    store.set(name,shape)
  }
  return store.get(name)
}
function sewn({p,w,h,wrap}:Weave){
  const key=w+'x'+h+wrap
  if(!rings.has(key)){
    const wide=w+Number(wrap)
    rings.set(key,Array.from(gridIndices(wide,h,true) as ArrayLike<number>,k=>Math.floor(k/wide)*w+(k%wide)%w))
  }
  return solid(p,rings.get(key)!)
}
// The shader bends these at the elbow and the knee, inside the cloth.
const bent=/^(arm|leg|flightSleeve|flightLeg)$/
const glass=/^(bubble|commandPanes|lmPanes|lpd|coas|coasReticle|lens)$/
const headwear=/^(head[A-Z]|hair[A-Z]|fringe[A-Z]|carrier|headset|pressureHelmet|collarCap)/
const man=/^(head[A-Z]|hair[A-Z]|fringe[A-Z]|carrier|headset|pressureHelmet|collarCap|padTorso|pilotTorso|torso|suitPatch|suitTag|iva|hand|cabinBoot|lmCuff|lmStickGlove|lmThrottleGlove|cloth|harness|hoseLink|hoseJoint|airUnit|airCoil|pad[A-Z])/
const faceCentre=new Vector3(0,.16,.05),headHeight=.23 // m, as heads.ts
const features=[[-.032,.175,.085],[.032,.175,.085],[0,.145,.1],[0,.11,.09],[0,.215,.085]] // eyes, nose, mouth, brow
const near=.35 // m, the reach of a man's own headwear
export const crewHeads={headCommander:'Armstrong',headLander:'Aldrin',headPilot:'Collins'} as Record<string,string>
export type Part={name:string,at:Matrix4,shape:Solid,
  /** The man it belongs to, counted in the order of drawing. */
  owner?:number}
export function partsOf(f:Frame){
  const out:Part[]=[]
  for(const g of f.draws)if(!g.exterior)for(let k=g.start;k<g.start+g.count;k++){
    const weave=woven.get(f)?.get(k),name=weave?'cloth':f.names[k]
    if(!name||bent.test(name)||glass.test(name))continue
    const shape=weave?sewn(weave):packed(name)
    const owner=owned.get(f)?.findIndex(o=>k>=o.from&&k<o.to)??-1
    if(shape)out.push({name,at:new Matrix4().fromArray(f.instances,k*24),shape,owner:owner<0?undefined:owner})
  }
  return out
}
const inverse=new Matrix4(),a=new Vector3(),d=new Vector3(),q=new Vector3()
function cuts({shape:{p,i,centre,radius},at}:Part,from:Vector3,to:Vector3){
  inverse.copy(at).invert();a.copy(from).applyMatrix4(inverse);d.copy(to).applyMatrix4(inverse).sub(a)
  q.copy(centre).sub(a)
  if(q.addScaledVector(d,-Math.min(1,Math.max(0,q.dot(d)/d.lengthSq()))).length()>radius)return false
  for(let k=0;k<i.length;k+=3){
    const A=3*i[k],B=3*i[k+1],C=3*i[k+2]
    const ux=p[B]-p[A],uy=p[B+1]-p[A+1],uz=p[B+2]-p[A+2],vx=p[C]-p[A],vy=p[C+1]-p[A+1],vz=p[C+2]-p[A+2]
    const px=d.y*vz-d.z*vy,py=d.z*vx-d.x*vz,pz=d.x*vy-d.y*vx,det=ux*px+uy*py+uz*pz
    if(Math.abs(det)<1e-14)continue
    const tx=a.x-p[A],ty=a.y-p[A+1],tz=a.z-p[A+2],r=(tx*px+ty*py+tz*pz)/det
    if(r<0||r>1)continue
    const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux,s=(d.x*qx+d.y*qy+d.z*qz)/det
    if(s<0||r+s>1)continue
    const t=(vx*qx+vy*qy+vz*qz)/det
    if(t>0&&t<.97)return true
  }
  return false
}
export type Face={who:string,height:number,off:number,framed:boolean,open:number,by:string[],distance:number,x:number,y:number,far:boolean}
/** Every head drawn, with how it stands in the picture and how many of five features are in sight. */
export function faces(f:Frame,cam:Camera=f.cam,parts=partsOf(f)){
  const out:Face[]=[]
  for(const {name,at} of parts){
    const who=crewHeads[name.replace(/Far$/,'')]
    if(!who)continue
    const face=faceCentre.clone().applyMatrix4(at),v=face.clone().sub(cam.eye),depth=v.dot(cam.forward),distance=v.length()
    const half=Math.tan(cam.fov*Math.PI/360),x=v.dot(cam.right)/(depth*half*cam.aspect),y=v.dot(cam.up)/(depth*half)
    const off=Math.acos(Math.min(1,Math.max(-1,-v.dot(new Vector3(0,0,1).transformDirection(at))/distance)))*180/Math.PI
    const framed=depth>0&&Math.abs(x)<1&&Math.abs(y)<1,by:string[]=[]
    if(framed)for(const p of features){
      const to=new Vector3(...p).applyMatrix4(at)
      const hit=parts.find(m=>!(headwear.test(m.name)&&new Vector3().setFromMatrixPosition(m.at).distanceTo(face)<near)&&cuts(m,cam.eye,to))
      if(hit)by.push(hit.name)
    }
    out.push({who,height:depth>0?headHeight/(2*depth*half):0,off,framed,open:framed?features.length-by.length:0,by:[...new Set(by)],distance,x,y,far:name.endsWith('Far')})
  }
  return out
}
export const seen=(q:Face,share=.05)=>q.framed&&q.off<60&&q.open>=3&&q.height>share
/** Does any corner of this part fall inside the picture? */
export function inPicture({shape:{p},at}:Part,cam:Camera){
  const half=Math.tan(cam.fov*Math.PI/360),v=new Vector3()
  for(let k=0;k<p.length;k+=3){
    v.set(p[k],p[k+1],p[k+2]).applyMatrix4(at).sub(cam.eye)
    const z=v.dot(cam.forward)
    if(z>cam.near&&Math.abs(v.dot(cam.up))<z*half&&Math.abs(v.dot(cam.right))<z*half*cam.aspect)return true
  }
  return false
}
/** The nearest wall, seat or panel to a point, and the nearest part of a man. */
export function clearance(eye:Vector3,parts:Part[],most=.6){
  const wall={name:'',distance:most},body={name:'',distance:most}
  const e=new Vector3(),A=new Vector3(),B=new Vector3(),C=new Vector3()
  for(const {name,at,shape:{p,i,centre,radius}} of parts){
    const best=man.test(name)?body:wall,scale=at.getMaxScaleOnAxis()
    if(!scale)continue
    e.copy(eye).applyMatrix4(inverse.copy(at).invert())
    if((e.distanceTo(centre)-radius)*scale>=best.distance)continue
    let least=(best.distance/scale)**2,found=false
    for(let k=0;k<i.length;k+=3){
      A.fromArray(p,3*i[k]);B.fromArray(p,3*i[k+1]);C.fromArray(p,3*i[k+2])
      const r=Math.sqrt(least)
      if(Math.min(A.x,B.x,C.x)>e.x+r||Math.max(A.x,B.x,C.x)<e.x-r||Math.min(A.y,B.y,C.y)>e.y+r||
        Math.max(A.y,B.y,C.y)<e.y-r||Math.min(A.z,B.z,C.z)>e.z+r||Math.max(A.z,B.z,C.z)<e.z-r)continue
      const s=toTriangle(e,A,B,C)
      if(s<least){least=s;found=true}
    }
    if(found){best.distance=Math.sqrt(least)*scale;best.name=name}
  }
  return {wall,body}
}
const ab=new Vector3(),ac=new Vector3(),ap=new Vector3(),n=new Vector3(),t1=new Vector3(),t2=new Vector3()
function toEdge(p:Vector3,x:Vector3,y:Vector3){
  t1.copy(y).sub(x);t2.copy(p).sub(x)
  const l=t1.lengthSq(),u=l?Math.min(1,Math.max(0,t2.dot(t1)/l)):0
  return t2.addScaledVector(t1,-u).lengthSq()
}
function toTriangle(p:Vector3,x:Vector3,y:Vector3,z:Vector3){
  ab.copy(y).sub(x);ac.copy(z).sub(x);ap.copy(p).sub(x);n.copy(ab).cross(ac)
  const l=n.lengthSq()
  if(l>1e-18){
    const v=t1.copy(ap).cross(ac).dot(n)/l,w=t2.copy(ab).cross(ap).dot(n)/l
    if(v>=0&&w>=0&&v+w<=1)return ap.dot(n)**2/l
  }
  return Math.min(toEdge(p,x,y),toEdge(p,y,z),toEdge(p,z,x))
}

// The picture in cells, for how much of it something takes up.
const across=96
export type Cover={who:string,share:number,near:number,part:string}
/** The share of the picture that each man takes up with his trunk and limbs, and how
 * much of that is closer to the lens than `reach` m. His head and what he wears on it do not count. */
export function coverage(cam:Camera,parts:Part[],reach:number):Cover[]{
  const down=Math.round(across/cam.aspect),depths=new Float32Array(across*down).fill(Infinity),what=new Int32Array(across*down).fill(-1)
  const half=Math.tan(cam.fov*Math.PI/360),v=new Vector3()
  parts.forEach(({at,shape:{p,i,centre,radius}},id)=>{
    v.copy(centre).applyMatrix4(at).sub(cam.eye)
    if(v.dot(cam.forward)<-radius*at.getMaxScaleOnAxis())return
    // Screen place in cells and the inverse of the depth, which is linear over a flat face.
    const q=new Float32Array(p.length)
    for(let k=0;k<p.length;k+=3){
      v.set(p[k],p[k+1],p[k+2]).applyMatrix4(at).sub(cam.eye)
      q[k]=v.dot(cam.right)/(half*cam.aspect);q[k+1]=v.dot(cam.up)/half;q[k+2]=v.dot(cam.forward)
    }
    for(let k=0;k<i.length;k+=3){
      let face=[0,1,2].map(n=>[q[3*i[k+n]],q[3*i[k+n]+1],q[3*i[k+n]+2]])
      if(face.every(a=>a[2]<cam.near))continue
      if(face.some(a=>a[2]<cam.near))face=face.flatMap((a,n)=>{
        const b=face[(n+1)%3],cut=(cam.near-a[2])/(b[2]-a[2]),out=a[2]>=cam.near?[a]:[]
        return cut>0&&cut<1?[...out,a.map((x,m)=>x+cut*(b[m]-x))]:out
      })
      const c=face.map(([x,y,z])=>[(x/z+1)*across/2,(y/z+1)*down/2,1/z])
      for(let n=2;n<c.length;n++){
        const [A,B,C]=[c[0],c[n-1],c[n]],area=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])
        if(Math.abs(area)<1e-9)continue
        const x1=Math.min(across-1,Math.ceil(Math.max(A[0],B[0],C[0])-.5)),y1=Math.min(down-1,Math.ceil(Math.max(A[1],B[1],C[1])-.5))
        for(let y=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1])));y<=y1;y++)for(let x=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0])));x<=x1;x++){
          const X=x+.5,Y=y+.5
          const b=((X-A[0])*(C[1]-A[1])-(Y-A[1])*(C[0]-A[0]))/area,g=((B[0]-A[0])*(Y-A[1])-(B[1]-A[1])*(X-A[0]))/area
          if(b<0||g<0||b+g>1)continue
          const z=1/(A[2]+b*(B[2]-A[2])+g*(C[2]-A[2])),o=y*across+x
          if(z<depths[o]){depths[o]=z;what[o]=id}
        }
      }
    }
  })
  const names=new Map<number,string>(),out=new Map<number,Cover&{by:Map<string,number>}>()
  for(const {name,owner} of parts)if(owner!=null&&/^head[A-Z]/.test(name))names.set(owner,crewHeads[name.replace(/Far$/,'')]??name)
  const cell=1/what.length
  what.forEach((id,o)=>{
    const {name,owner}=parts[id]??{}
    if(owner==null||headwear.test(name))return
    if(!out.has(owner))out.set(owner,{who:names.get(owner)??'?',share:0,near:0,part:'',by:new Map()})
    const sum=out.get(owner)!
    sum.share+=cell
    if(depths[o]<reach){sum.near+=cell;sum.by.set(name,(sum.by.get(name)??0)+1)}
  })
  return [...out.values()].map(({by,...sum})=>({...sum,part:[...by].sort((a,b)=>b[1]-a[1])[0]?.[0]??''}))
}
