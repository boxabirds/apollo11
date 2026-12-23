import './domShim.ts'
import {readFileSync} from 'node:fs'
import {Box3,Matrix4,Quaternion,Triangle,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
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
import {SightMesh} from './sight-line.ts'

// The whole mission as Present plays it, without a player or a GPU, frame by
// frame in screen time. It repeats the camera's part of draw() in main.ts:
// the same clock, director, cockpit glances, maps and handovers.
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice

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
  /** On the walk: the nearest loose thing to the camera, by the box round its mesh,
   * and by the mesh itself inside or close to that box. */
  near?:{name:string,distance:number}
  /** What the shot asked for, before the player's own turn and any smoothing. */
  asked?:{at:Vector3,from:Vector3,fov:number}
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
const worn=/^(head|hair|helmet|bubble|carrier|torso|lifeSupport|glove|hand|boot|bootie|rcu|lens|visor|suit|pocket|flap|harness|hose|petal|cover$)/i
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
export type Run={start:Phase|'bulk',trueClock?:boolean,until?:(s:State)=>boolean,hz?:number,aspect?:number,seconds?:number}
export function* play({start,trueClock=false,until,hz=60,aspect=16/10,seconds=7200}:Run):Generator<Shot,void,void>{
  trial.on=trueClock
  const m=start==='bulk'?Mission.field('bulk','easy'):Mission.start(start,'easy')
  m.setAutoPlay(true)
  const w=new World(device),f=new Frame(new AnyMesh()),chart=new FlightChart(),leash=new Leash(),cockpit=new CockpitDirector()
  w.shake=false;w.livePhysics=false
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
    if(!map){w.draw(f,s,aspect,visual,m.speedFactor);w.frameCamera(f,s);chart.after(f)}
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
      people:eva?w.crew.slice(0,2).flatMap(q=>q.skeleton?[V().setFromMatrixPosition(q.skeleton.chest)]:[]):[],asked,near:eva?nearest(f,c.eye):undefined}
    if(s.failure||s.phase==='complete'||until?.(s))return
  }
}
