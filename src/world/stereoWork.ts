import {pistol} from '../data/alscc.ts'
import {V,type Frame} from '../gpu/geometry.ts'
import {type Matrix4} from 'three'
import {job} from '../flight/jobs.ts'
import {Shutter} from './stereoTrigger.ts'
import {liftGold} from '../flight/inspection.ts'
import {lunarSurface} from '../flight/rocks.ts'
import type {State} from '../flight/state.ts'
import {deploymentElapsed} from '../flight/scienceSurvey.ts'
import {panSeconds,posing,returningForCamera} from '../flight/crater.ts'
import {grasp,phase,type Actor} from './fieldKit.ts'
import type {HandSpace} from './handSpace.ts'
import {type Bench,type Hands,displace,instance,glove} from './handling.ts'
import {CarryMotor} from './carryMotor.ts'
import type {Support} from './workpiece.ts'
import {full,bare,loaded,closed,gripBar as handle,stereoParts} from './stereoBody.ts'
import type {Unload} from './unload.ts'

const name='stereo'
const along=(x:number)=>V(x,pistol.y,pistol.z)
const shaft={a:along(pistol.left),b:along(pistol.right)}
// The index fingers must straddle the switch. A second glove takes
// the free end. The pilot has the whole grip when unloading.
const take=(x:number)=>({...handle,point:along(x),shaft,palm:V(0,-1,-0.35).normalize(),
  half:x<0?.006:x>0?.016:.025,span:Math.min(x-pistol.left,pistol.right-x),play:0,lever:true,torque:10.4})
const arm=(b:Bench)=>b.keep('stereo grip',()=>new CarryMotor(name))
export function carry(c:Actor|undefined,owner:Actor,model:Matrix4,orders:[hand:number,x:number,reach:number][]){
  const control=c?.control
  if(!control){
    for(const [id,x,w] of orders)grasp(owner,!(id&1),model,[x,pistol.y,pistol.z],V(1),w,pistol.radius)
    return
  }
  const motor=arm(control.bench)
  const load=control.bench.items.get(name)
  const waiting=orders.length>1&&load?.joints[0].holding&&!load.joints[1].holding
  const assignments=orders.filter(([id,,reach])=>reach>0||id===0&&waiting)
    .map(([hand,x])=>({hand,owner,handle:take(x)}))
  motor.aim(control,model,assignments)
  for(const [id]of orders)if(!assignments.some(a=>a.hand===id))motor.release(control,id,owner)
}

function rest(s:State,aim:Matrix4){
  const a=s.astronaut,gold=a.gold,t=a.filmAt
  const mount=(key:string):Support=>({key,at:aim,range:.045,angle:.213})
  if(t!=null){
    if(t<=10.11)return mount('under MESA')
    if(t>=30.59)return mount('shadow')
  }else if(gold){
    if(returningForCamera(a)&&gold.lift<19.65)return mount('boulder')
    if(posing(s)&&a.tripAt>=-.81&&a.tripAt<=panSeconds+3.59)return mount('crater')
    if((a.boxPrep==null?gold.lower:phase(s,job.coreA))>=1.91||a.done>=job.coreA)return mount('under MESA')
  }else if(phase(s,job.inspection)<=liftGold[0]+.91)return mount('rack')
  else if(a.done===job.fetch&&deploymentElapsed(phase(s,job.reflector))>=5.02)return mount('boulder')
  else if(!a.survey&&phase(s,job.fetch)>=2)return mount('bay')
}

export function stereoWork(bench:Bench,s:State,f:Frame,rigs:Hands,space:HandSpace){
  const aim=instance(f,'closeupCamera')
  if(!aim)return
  const a=s.astronaut,t=a.filmAt??0
  const support=rest(s,aim)
  const onRock=support?.key==='boulder'||a.gold&&returningForCamera(a)||a.done===job.fetch
  const orders=arm(bench).handles
  const hands=orders.flatMap((request,id)=>request?[{...request,id,hand:glove(rigs,id)}]:[])
  const task=bench.get<Unload>('unload')
  const capped=!task?.unseated
  const material={name,mass:capped?closed:task?.offered?bare:loaded,parts:capped?full:stereoParts}
  const load=bench.run(material,{aim,hands,support,ground:onRock?(x,z)=>lunarSurface().height(x,z):undefined},space)
  const body=load.frame
  displace(f,aim,body,['closeupCamera','goldCover','coverPull','goldKnife','goldCatch',...(!task?.offered?['goldCassette']:[])])
  space.add({name,base:body,parts:task?.stage==='lift'?stereoParts:material.parts})
  task?.solve(bench,t,s.age,body,rigs,space,f)
  const shutter=bench.keep('stereo trigger',()=>new Shutter())
  shutter.update(bench.dt,phase(s,job.inspection),load,rigs,space,f,bench.paused)
  return {aim,load,support,task,shutter}
}
