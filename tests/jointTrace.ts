import './domShim.ts'
import {readFileSync} from 'node:fs'
import {Quaternion,Vector3,type Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {trial} from '../src/flight/trueClock.ts'
import {Frame,type Mesh} from '../src/gpu/geometry.ts'
import type {Pose,Skeleton} from '../src/world/body.ts'
import {gripSeat} from '../src/world/glove.ts'
import {ready} from '../src/world/looseWorld.ts'
import {LunarFlag} from '../src/cloth/flag.ts'
import {World} from '../src/world/world.ts'

// Both men's joints on the moonwalk as Present plays it, frame by frame in
// screen time, with the live physics that the app runs. No GPU: nothing is
// skinned or drawn, but every pose comes from the same World.draw().
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
const mesh={} as Mesh
class AnyMesh extends Map<string,Mesh>{override get(){return mesh}}

export const joints=['pelvis','chest','helmet','shoulderR','elbowR','wristR','handR','kneeR','footR',
  'shoulderL','elbowL','wristL','handL','kneeL','footL'] as const
export type Joint=typeof joints[number]
export type Man={
  points:Vector3[],chest:Quaternion,gloves:Quaternion[],
  /** The pelvis, then upper arm, forearm, thigh, shin and boot of his right and left side. */
  bones:Quaternion[]
  /** What the arm solver was asked for: the hand targets and how firmly. */
  pose:Pose,base:Matrix4
}
export type Still={wall:number,time:number,age:number,rate:number,label:string,men:(Man|undefined)[],world:World,state:State,frame:Frame}
const at=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
const turn=(m:Matrix4)=>new Quaternion().setFromRotationMatrix(m)
const seat=new Vector3(...gripSeat())
export function pointsOf(k:Skeleton){
  const limb=(i:number)=>{
    const {shoulder,arm,wrist,glove,leg,ankle}=k.limbs[i]
    return [shoulder.clone(),at(arm.lower),at(wrist),seat.clone().applyMatrix4(glove),at(leg.lower),ankle.clone()]
  }
  return [at(k.pelvis),at(k.chest),at(k.helmet),...limb(0),...limb(1)]
}
export const labelOf=(s:State)=>{
  const a=s.astronaut
  return a.ladder<1?'ladder':a.work&&!a.staging?'job '+a.work:'walk '+a.done
}
export type Watch={
  /** Display frame times, seconds. One number for a steady display. */
  frame?:number|((i:number)=>number)
  seconds?:number,trueClock?:boolean,from?:State,until?:(s:State)=>boolean
}
const display=1/60
export async function* watch({frame=display,seconds=7200,trueClock=false,from,until}:Watch={}):AsyncGenerator<Still,void,void>{
  await ready()
  trial.on=trueClock
  const m=Mission.start('eva','easy')
  if(from){m.s=from;m.checkpoint=structuredClone(from)}
  m.setAutoPlay(true)
  const w=new World(device),f=new Frame(new AnyMesh())
  w.shake=false
  await w.loose.prepare()
  // The flag's cloth and the suits' skins take no part in the men's motion.
  Object.assign(w,{nylon:Object.assign(new LunarFlag(),{carried(){},deploy(){}})})
  const asked:(Pick<Man,'pose'|'base'>|undefined)[]=[]
  for(const [i,man] of w.crew.entries()){
    const prepare=man.prepare.bind(man)
    man.prepare=(g,base,pose,clock,paused)=>{asked[i]={pose,base};return prepare(g,base,pose,clock,paused)}
    man.render=()=>{}
  }
  m.onSurfaceStep=s=>w.advanceSurface(s,f)
  let wall=0
  for(let i=0;wall<seconds;i++){
    const dt=typeof frame==='number'?frame:frame(i),s=m.s
    wall+=dt
    f.reset();f.clock=wall
    m.advance(dt,neutral())
    if(s.phase!=='eva')return
    asked.length=0
    w.syncMoonView(s,f,false)
    const drawn:unknown=m.drawn(()=>w.draw(f,s,16/10,wall,m.speedFactor))
    if(drawn instanceof Promise)await drawn
    const men=[0,1].map(i=>{
      const k=w.crew[i].skeleton,a=asked[i]
      return k&&a?{points:pointsOf(k),chest:turn(k.chest),gloves:k.limbs.map(l=>turn(l.glove)),
        bones:[turn(k.pelvis),...k.limbs.flatMap(l=>[l.arm.upper,l.arm.lower,l.leg.upper,l.leg.lower,l.sole].map(turn))],...a}:undefined
    })
    yield {wall,time:s.time,age:s.age,rate:m.speedFactor,label:labelOf(s),men,world:w,state:s,frame:f}
    if(until?.(s))return
  }
}
