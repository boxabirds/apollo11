import './domShim.ts'
import {readFileSync} from 'node:fs'
import {Box3,Matrix4,Quaternion,Ray,Triangle,Vector3} from 'three'
import {Mission,type FieldStart} from '../src/flight/mission.ts'
import {neutral,sequence,type Phase,type State} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {trial} from '../src/flight/trueClock.ts'
import {DEG} from '../src/flight/math.ts'
import spacecraft from '../src/data/spacecraft.json' with {type:'json'}
import {child,Frame,V,type Mesh} from '../src/gpu/geometry.ts'
import type {Renderer} from '../src/gpu/renderer.ts'
import {inCabin} from '../src/world/cabin.ts'
import {inEagle} from '../src/world/lmCabin.ts'
import {CockpitDirector} from '../src/world/cockpit.ts'
import {Leash} from '../src/world/leash.ts'
import {World} from '../src/world/world.ts'
import {padCabin} from '../src/world/boardingMove.ts'
import {hull,SightMesh} from './sight-line.ts'

// The whole mission as Present plays it, without a player or a GPU, frame by
// frame in screen time. It repeats the camera's part of draw() in main.ts:
// the same clock, director, cockpit glances, maps and handovers.
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
export const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice

// The map keeps its labels in the page. An element that takes anything will do.
const element=():unknown=>new Proxy(function(){},{
  get:(_,k)=>k===Symbol.toPrimitive?()=>'':k==='isConnected'?true:k==='clientWidth'?1440:k==='clientHeight'?900:element(),
  set:()=>true,apply:()=>element()
})
Object.assign(globalThis.document,{querySelector:element,createElement:element})
const {FlightChart}=await import('../src/ui/chart.ts')

/** One frame of the picture, in the axes of the outside scene. */
export type Shot={
  wall:number,time:number,phase:Phase,label:string,rate:number,
  /** From a seat or on the way through a window. The camera rides with the cabin. */
  inside:boolean,map:boolean,
  eye:Vector3,turn:Quaternion,tangent:number,distance:number,
  /** Where Columbia, or the launch stack, and Eagle's cabin stand. */
  columbia?:Matrix4,eagle?:Matrix4,
  people:Vector3[]
  /** The way each of them faces, along the ground. */
  facing:Vector3[]
  /** On the walk: the nearest loose thing to the camera, by the box round its mesh,
   * and by the mesh itself inside or close to that box. */
  near?:{name:string,distance:number}
  /** With `touch`: the nearest face of anything with a mesh, the men and Eagle as well, if it is within
   * this many metres of the lens. `composed`: from where the shot itself would stand,
   * before the operator's lag. `local`: the lens in the frame of that thing. */
  touch?:{name:string,distance:number,composed:number,local:Vector3}
  /** With `veil`: how much of the picture the flag and the wind collector's foil cover, 0 to 1. */
  veil?:Map<string,number>
  /** What the shot asked for, before the player's own turn and any smoothing. */
  asked?:{at:Vector3,from:Vector3,fov:number}
  /** With `cover`: the men the shot is about. */
  cover?:Cover[]
}
// On the pad and in the climb the command module is part of the stack.
const onStack=(third?:Matrix4)=>third&&child(third,0,spacecraft.commandDatum,0,0,Math.PI/2)
const mesh={} as Mesh
class AnyMesh extends Map<string,Mesh>{override get(){return mesh}}
// Rocks, tools, the flagpole and the experiments. Eagle and the men are too
// large and hollow for a box: `eagle` and `people` are there for them.
const largest=3 // m
const closeBy=.05 // m
const boxes=new Map<string,Box3|undefined>(),meshes=new Map<string,SightMesh>()
function boxOf(name:string){
  if(!boxes.has(name)){
    let box:Box3|undefined
    try{const shape=SightMesh.read(name);box=new Box3().setFromPoints(shape.points);meshes.set(name,shape)}catch{/* generated at run time */}
    boxes.set(name,box)
  }
  return boxes.get(name)
}
const pose=new Matrix4(),local=new Vector3(),size=new Vector3(),face=new Triangle(),spot=new Vector3()
function toMesh(name:string){
  let d=Infinity
  meshes.get(name)!.forEachFace((a,b,c)=>{face.set(a,b,c).closestPointToPoint(local,spot);d=Math.min(d,spot.distanceTo(local))})
  return d
}
const worn=/^(head|hair|fringe|helmet|bubble|carrier|torso|lifeSupport|glove|hand|boot|bootie|rcu|lens|visor|suit|pocket|flap|harness|hose|petal|cover$)/i
function nearest(f:Frame,eye:Vector3){
  let name='',distance=Infinity
  for(let k=0;k<f.count;k++){
    const id=f.names[k]
    if(!id||worn.test(id))continue
    const box=boxOf(id)
    if(!box)continue
    pose.fromArray(f.instances,k*24)
    const scale=pose.getMaxScaleOnAxis()
    if(!scale||box.getSize(size).length()*scale>largest)continue
    let d=box.distanceToPoint(local.copy(eye).applyMatrix4(pose.invert()))*scale
    if(d>=distance)continue
    if(d<closeBy)d=toMesh(id)*scale
    if(d<distance){distance=d;name=id}
  }
  return name?{name,distance}:undefined
}
/** A man the shot is about, and how much of him something stands in front of. */
export type Cover={man:number,head:number,body:number,by:string,
  /** The top of the helmet is cut by the edge although the chest is in the picture. */
  cut:boolean}
// A shot is about the men who stand near its aim, if it is wide enough to hold one.
const manTall=1.3,nearAim=.6 // m, and of the height of the picture
const smallest=.7 // m: a tool in his hand does not count
const closeTo=.35 // m: neither does what he stands against or holds
const solids=new Map<string,ReturnType<typeof hull>|undefined>()
const solidOf=(name:string)=>{
  if(!solids.has(name)){boxOf(name);const m=meshes.get(name);solids.set(name,m&&hull(m))}
  return solids.get(name)
}
const a0=new Vector3(),b0=new Vector3(),c0=new Vector3(),d0=new Vector3(),ray=new Ray(),met=new Vector3()
function cover(f:Frame,men:{helmet:Matrix4,chest:Matrix4}[],aim:Vector3,from:Vector3,fov:number):Cover[]{
  const eye=f.cam.eye,tall=2*from.distanceTo(aim)*Math.tan(fov*DEG/2)
  if(tall<manTall)return []
  const right=f.cam.right,up=new Vector3(0,1,0),out:Cover[]=[]
  men.forEach((m,man)=>{
    const chest=V().setFromMatrixPosition(m.chest),head=V(0,.16,.02).applyMatrix4(m.helmet)
    if(chest.distanceTo(aim)>Math.max(1,nearAim*tall))return
    const at=(o:Vector3,x:number,y:number)=>o.clone().addScaledVector(right,x).addScaledVector(up,y)
    const heads=[[0,0],[-.11,0],[.11,0],[0,.11],[0,-.11]].map(([x,y])=>at(head,x,y))
    const bodies=[.25,0,-.3,-.6,-.9].flatMap(y=>[-.17,.17].map(x=>at(chest,x,y)))
    const targets=[...heads,...bodies],by=targets.map(()=>'')
    for(let k=0;k<f.count;k++){
      const id=f.names[k]
      if(!id||worn.test(id))continue
      pose.fromArray(f.instances,k*24)
      const p=k*24+20
      if(id==='flag'||id==='windFoil'){
        const start=f.instances[p]*3,w=f.instances[p+1],h=f.instances[p+2]
        const q=(o:Vector3,i:number,j:number)=>o.fromArray(f.fabrics,start+(j*w+i)*3).applyMatrix4(pose)
        targets.forEach((t,n)=>{
          if(by[n])return
          const reach=t.distanceTo(eye)-closeTo
          ray.set(eye,t.clone().sub(eye).normalize())
          for(let j=0;j+1<h;j+=1)for(let i=0;i+1<w;i++){
            q(a0,i,j);q(b0,i+1,j);q(c0,i,j+1);q(d0,i+1,j+1)
            if((ray.intersectTriangle(a0,b0,c0,false,met)||ray.intersectTriangle(b0,d0,c0,false,met))&&met.distanceTo(eye)<reach){by[n]=id;return}
          }
        })
        continue
      }
      const box=boxOf(id),scale=pose.getMaxScaleOnAxis()
      if(!box||!scale||box.getSize(size).length()*scale<smallest)continue
      const inverse=pose.clone().invert(),o=eye.clone().applyMatrix4(inverse)
      targets.forEach((t,n)=>{
        if(by[n])return
        const to=t.clone().applyMatrix4(inverse).sub(o),d=to.length()
        ray.set(o,to.divideScalar(d))
        if(!box.containsPoint(o)&&!ray.intersectsBox(box))return
        if(solidOf(id)?.blocks(o,to,d-closeTo/scale))by[n]=id
      })
    }
    const share=(l:string[])=>l.filter(Boolean).length/l.length
    const c=f.cam,seen=(q:Vector3)=>{const v=q.clone().sub(c.eye);return v.dot(c.up)/v.dot(c.forward)/Math.tan(c.fov*DEG/2)}
    const names=by.filter(Boolean),most=[...new Set(names)].sort((x,y)=>names.filter(n=>n===y).length-names.filter(n=>n===x).length)[0]??''
    out.push({man,head:share(by.slice(0,heads.length)),body:share(by.slice(heads.length)),by:most,cut:Math.abs(seen(chest))<1&&seen(at(head,0,.17))>1})
  })
  return out
}
const longest=3 // m: no cloth on the walk is longer
const sheet=new Box3(),flat=new Triangle()
/** From the lens to a cloth, by its own corners as they are drawn. */
function clothDistance(f:Frame,k:number,eye:Vector3,most:number){
  const [start,w,h]=f.instances.subarray(k*24+20,k*24+23)
  pose.fromArray(f.instances,k*24)
  const corner=(o:Vector3,i:number,j:number)=>o.fromArray(f.fabrics,(start+j*w+i)*3).applyMatrix4(pose)
  if(corner(a0,0,0).distanceTo(eye)>most+longest)return most
  sheet.makeEmpty()
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)sheet.expandByPoint(corner(a0,i,j))
  if(sheet.distanceToPoint(eye)>=most)return most
  for(let j=0;j+1<h;j++)for(let i=0;i+1<w;i++){
    corner(a0,i,j);corner(b0,i+1,j);corner(c0,i,j+1);corner(d0,i+1,j+1)
    for(const [x,y,z] of [[a0,b0,c0],[b0,d0,c0]])most=Math.min(most,flat.set(x,y,z).closestPointToPoint(eye,met).distanceTo(eye))
  }
  return most
}
const standing=/^(flag|windFoil)$/,columns=12,rows=8,nearVeil=2 // m
/** The share of the picture that a standing cloth covers from close by. */
function veiled(f:Frame){
  const out=new Map<string,number>(),c=f.cam,tall=Math.tan(c.fov*DEG/2),wide=tall*c.aspect
  for(let k=0;k<f.count;k++){
    if(!standing.test(f.names[k])||clothDistance(f,k,c.eye,nearVeil)>=nearVeil)continue
    const [start,w,h]=f.instances.subarray(k*24+20,k*24+23)
    const seen=Array.from({length:w*h},(_,i)=>{
      const q=V().fromArray(f.fabrics,(start+i)*3).applyMatrix4(pose).sub(c.eye)
      return q
    })
    let hits=0
    ray.origin.set(0,0,0)
    for(let r=0;r<rows;r++)for(let l=0;l<columns;l++){
      ray.direction.copy(c.forward).addScaledVector(c.right,wide*(2*(l+.5)/columns-1)).addScaledVector(c.up,tall*(2*(r+.5)/rows-1)).normalize()
      let hit=false
      for(let j=0;!hit&&j+1<h;j++)for(let i=0;!hit&&i+1<w;i++){
        const o=j*w+i
        hit=!!ray.intersectTriangle(seen[o],seen[o+1],seen[o+w],false,met)||!!ray.intersectTriangle(seen[o+1],seen[o+w+1],seen[o+w],false,met)
      }
      if(hit)hits++
    }
    out.set(f.names[k],hits/(rows*columns))
  }
  return out
}
function touching(f:Frame,eye:Vector3,most:number){
  let name='',distance=most
  const place=V()
  for(let k=0;k<f.count;k++){
    const id=f.names[k]
    if(!id)continue
    if(f.instances[k*24+21]){
      const d=clothDistance(f,k,eye,distance)
      if(d<distance){distance=d;name=id;place.copy(eye).applyMatrix4(pose.fromArray(f.instances,k*24).invert())}
      continue
    }
    const box=boxOf(id)
    if(!box)continue
    pose.fromArray(f.instances,k*24)
    const scale=pose.getMaxScaleOnAxis()
    if(!scale||box.distanceToPoint(local.copy(eye).applyMatrix4(pose.invert()))*scale>=distance)continue
    const solid=solidOf(id)!,d=solid.holds(local)?0:solid.distance(local,distance/scale)*scale
    if(d<distance){distance=d;name=id;place.copy(local)}
  }
  return name?{name,distance,place}:undefined
}
function touched(f:Frame,eye:Vector3,from:Vector3|undefined,most:number){
  const t=touching(f,eye,most)
  return t&&{name:t.name,distance:t.distance,local:t.place,composed:from&&touching(f,from,most)?.distance||most}
}
/** Something large covers his helmet or most of his body. */
export const covered=(c:Cover)=>c.head>.5||c.body>.5
/** `at`: begin at this job of the walk. */
export type Run={start:Phase|'bulk',at?:FieldStart,cover?:boolean,touch?:number,veil?:boolean,trueClock?:boolean,
  /** The camera starts afresh with this picture, as after a jump in time. */
  jump?:(s:State)=>boolean,
  /** With the live engine for loose objects: a world whose `loose` is prepared. */
  live?:World,
  /** Each picture as it was drawn. */
  look?:(f:Frame,s:State)=>void,until?:(s:State)=>boolean,hz?:number,aspect?:number,seconds?:number}
export function* play({at,cover:covers=false,touch,veil=false,start,trueClock=false,jump,live,look:see,until,hz=60,aspect=16/10,seconds=7200}:Run):Generator<Shot,void,void>{
  trial.on=trueClock
  const m=at?Mission.field(at,'easy'):start==='bulk'?Mission.field('bulk','easy'):Mission.start(start,'easy')
  m.setAutoPlay(true)
  const w=live??new World(device),f=new Frame(new AnyMesh()),chart=new FlightChart(),leash=new Leash(),cockpit=new CockpitDirector()
  w.shake=false;w.livePhysics=!!live
  if(live)m.onSurfaceStep=s=>w.advanceSurface(s,f)
  const r={frame:f,canvas:{clientWidth:900*aspect,clientHeight:900}} as unknown as Renderer
  let prior='',visual=0
  const changed=()=>{
    cockpit.changePhase(w)
    const phase=m.s.phase
    const adjacent=sequence.indexOf(phase)===sequence.indexOf(prior as Phase)+1&&!['arm','hatch','ready'].includes(phase)
    const aboard=inEagle(m.s,w.mode)&&['doi','low','pdi','brake','approach','final','landed','return','rise'].includes(prior)
    if(!aboard&&!adjacent&&phase!=='ready')w.reset()
    prior=phase;visual=0
  }
  m.onPhase=changed
  changed()
  let asked:Shot['asked']
  const look=w.look.bind(w)
  w.look=(g,at,from,fov,automatic)=>{asked=automatic===false?undefined:{at:at.clone(),from:from.clone(),fov};look(g,at,from,fov,automatic)}
  const dt=1/hz
  for(let i=0;i<seconds*hz;i++){
    const s=m.s,wall=i*dt
    asked=undefined
    f.reset();f.clock=wall;visual+=dt
    m.advance(dt,neutral())
    w.syncMoonView(s,f,leash.key)
    cockpit.update(w,m,dt)
    leash.update(w.held(s,cockpit.sight),s,dt,m.speedFactor,false)
    const map=chart.draw(m,r,w,visual)
    if(!map){if(jump?.(s))w.reset();w.draw(f,s,aspect,visual,m.speedFactor);w.frameCamera(f,s);see?.(f,s);chart.after(f)}
    const pad=s.phase==='hatch'&&!f.outside
    const inside=!!f.outside||inEagle(s,w.mode)||inCabin(s,w.mode)||pad||w.windows.progress!=null
    const c=f.outside?.cam??f.cam,a=s.astronaut
    const find=(...ids:string[])=>{
      for(let k=0;k<f.names.length&&k<Math.max(f.count,f.outside?.count??0);k++)if(ids.includes(f.names[k]))return new Matrix4().fromArray(f.instances,k*24)
    }
    const eva=s.phase==='eva'
    yield {wall,time:s.time,phase:s.phase,rate:m.speedFactor,inside,map,
      label:eva?(a.ladder<1?'ladder':a.work&&!a.staging?'job '+a.work+' at '+a.workAt.toFixed(2):'walk '+a.done):s.leg?'leg '+s.leg:'',
      eye:c.eye.clone(),turn:new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(c.right,c.up,c.forward.clone().negate())),
      tangent:Math.tan(c.fov*DEG/2),distance:c.eye.distanceTo(c.target),
      columbia:pad?padCabin:(f as unknown as {cabinPose?:Matrix4}).cabinPose?.clone()??find('command','recovered')??onStack(find('third')),eagle:find('upper'),
      people:eva?w.crew.slice(0,2).flatMap(q=>q.skeleton?[V().setFromMatrixPosition(q.skeleton.chest)]:[]):[],
      facing:eva?w.crew.slice(0,2).flatMap(q=>q.skeleton?[V(0,0,1).transformDirection(q.skeleton.chest)]:[]):[],asked,near:eva&&!covers&&!touch?nearest(f,c.eye):undefined,
      touch:touch&&eva&&!inside&&!map?touched(f,c.eye,(asked as Shot['asked'])?.from,touch):undefined,
      veil:veil&&eva&&!inside&&!map?veiled(f):undefined,
      cover:covers&&eva&&!inside&&!map&&asked?cover(f,w.crew.slice(0,2).flatMap(q=>q.skeleton?[q.skeleton]:[]),(asked as NonNullable<Shot['asked']>).at,(asked as NonNullable<Shot['asked']>).from,(asked as NonNullable<Shot['asked']>).fov):undefined}
    if(s.failure||s.phase==='complete'||until?.(s))return
  }
}
