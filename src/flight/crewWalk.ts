import {approach,clamp,smooth} from './math.ts'
import {EVA_LOPE} from './locomotion.ts'
import {avoidOverlap,walkingSpace} from './crewClearance.ts'
import {travel} from './surfaceWalk.ts'
import type {State,Input} from './state.ts'
import {job} from './jobs.ts'
import {ladderTime} from './ladder.ts'
import {collectFoilTime} from './operations.ts'
import {onTrip,posing} from './crater.ts'
import {pilotOutside} from './crewViews.ts'
import {onTrueClock,pilotFree} from './trueClock.ts'

type Crew=State['astronaut']
export type Walker='commander'|'pilot'
export interface PilotWalk{
  // Next completed operation that frees the pilot's hands.
  after:number
  active:boolean
  dx:number
  dz:number
  jumpHeld:boolean
}
export const walksPilot=(a:Crew)=>!!a.pilotWalk?.active
export const handoverRange=6
export function canChangeWalker(s:State){
  const a=s.astronaut
  return pilotOutside(s)&&!s.failure&&a.ladder>=1&&s.age>=a.pilotAt+ladderTime&&
    !a.h&&!a.dy&&!a.jumpDelay&&!a.partnerJump&&a.work<job.seal&&a.done<job.seal&&
    (onTrueClock(a)||Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)<=handoverRange)
}
// The instruments go all the way to the deployment site. The pilot
// also has work of his own during Little West and the foil recovery.
export function pilotAvailable(s:State){
  const a=s.astronaut
  if(pilotFree(a))return !a.partnerJump
  return !a.work&&!a.staging&&!posing(s)&&!a.partnerJump&&!a.h&&!a.dy&&!a.jumpDelay&&
    a.done!==job.fetch&&!(a.done===job.reflector&&(a.boxPrep!=null||onTrip(s)))&&
    !(a.done>=job.coreB&&a.foilTime<collectFoilTime)&&a.done<job.seal
}
export function freePilot(s:State){
  const a=s.astronaut,p=a.pilotWalk
  if(!p||p.active||!pilotFree(a)&&p.after>a.done||!pilotAvailable(s))return
  // Interrupt only a spare-time excursion. Scheduled photography and
  // handovers complete in the normal work programme before this point.
  a.errand=undefined
  a.pilotIdle=0
  p.dx=Math.sin(a.partnerAngle)*a.partnerSpeed
  p.dz=Math.cos(a.partnerAngle)*a.partnerSpeed
  p.active=true
}
export function chooseWalker(s:State,role:Walker){
  const a=s.astronaut,pilot=role==='pilot'
  if(!canChangeWalker(s)||pilot===!!a.pilotWalk)return false
  if(pilot){
    a.pilotWalk={after:a.work||a.done,active:false,dx:0,dz:0,jumpHeld:false}
    freePilot(s)
  }else{
    if(walksPilot(a))a.move=false
    a.pilotWalk=undefined
  }
  return true
}

// Both suits use the same maximum turn and traction. A long stride
// builds more slowly than a walk because of the time off the ground.
// Allow a few paces to stop from a lope (ALSJ 110:13:42).
export const strollPace=.56,lopeAcceleration=.72,walkAcceleration=1.21,boundRate=2.5
export function turnRate(previous:number,turn:number,speed:number,dt:number){
  const goal=turn*(1.66-.85*smooth(.35,1.47,speed))
  return approach(previous,goal,dt*(goal===0?8.1:6.2))
}

// Leave the commanded and walking suits in their own frames throughout.
// Swapping their coordinate fields would also swap the camera and tools.
export function steerPilot(s:State,p:PilotWalk,i:Input,dt:number,solid:(s:State,x:number,z:number)=>boolean){
  const a=s.astronaut
  const prev=a.partnerTurn??0
  a.partnerTurn=turnRate(prev,i.turn??0,a.partnerSpeed,dt)
  a.partnerAngle+=.5*(prev+a.partnerTurn)*dt
  const yaw=i.turn==null?i.yaw:a.partnerAngle+Math.PI,c=Math.cos(yaw),k=Math.sin(yaw)
  const stride=!!i.run&&i.z<0
  const stepBackOrAside=i.z>0||i.x&&!i.z
  const pace=(stride?EVA_LOPE:stepBackOrAside?.42:strollPace)/Math.max(1,Math.hypot(i.x,i.z))
  const dx=pace*(c*i.x+k*i.z)-p.dx,dz=pace*(c*i.z-k*i.x)-p.dz
  const amount=clamp((stride||a.partnerSpeed>strollPace?lopeAcceleration:walkAcceleration)*dt/Math.max(1e-8,Math.hypot(dx,dz)))
  p.dx+=dx*amount;p.dz+=dz*amount
  if(a.partnerFeet)a.partnerFeet.bound=approach(a.partnerFeet.bound??0,stride?1:0,dt*boundRate)
  const x=a.partnerX,z=a.partnerZ
  const free=avoidOverlap(x-a.x,z-a.z,p.dx*dt,p.dz*dt,walkingSpace)
  const step=travel(s.descent,{x,z},free.x,free.z,a.partnerFeet?.relief)
  const nx=x+step.x,nz=z+step.z
  if(!solid(s,nx,nz)){a.partnerX=nx;a.partnerZ=nz}
  else{
    const gap=Math.min(walkingSpace,Math.hypot(x-a.x,z-a.z))
    const clear=(u:number,v:number)=>!solid(s,u,v)&&Math.hypot(u-a.x,v-a.z)>=gap-1e-10&&
      !travel(s.descent,{x,z},u-x,v-z,a.partnerFeet?.relief).blocked
    if(clear(nx,z))a.partnerX=nx
    if(clear(a.partnerX,nz))a.partnerZ=nz
  }
  p.dx=(a.partnerX-x)/dt;p.dz=(a.partnerZ-z)/dt
  a.partnerSpeed=Math.hypot(p.dx,p.dz)
}
