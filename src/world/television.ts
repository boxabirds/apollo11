import {baySocket as cableExit} from '../flight/tvLine.ts'
import {drawStereo} from './stereoParts.ts'
import {type Matrix4,type Vector3} from 'three'
import {type Frame,type Camera,V,M,Z} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {job} from '../flight/jobs.ts'
import {onBoulder,stereoStand} from './closeupCamera.ts'
import {ground} from '../flight/terrain.ts'
import {resumeAt} from '../flight/firstStep.ts'
import {DEG} from '../flight/math.ts'
import {tvField,tvAspect,closeupPlace,closeupRock} from '../flight/television.ts'
import {station as bench,pos,type Actor} from './fieldKit.ts'
import {carrier} from './mesaRelease.ts'
import {surfaceFrame} from './lander.ts'
import {drawTv,lastRig,tvRig} from './tvDeploy.ts'

// Where the camera rides in the bay, in the bench frame (x along the
// table, away from the ladder; y up from the work surface; z into the
// bay). Its case sits in the upper stowage bin on the ladder side, so
// only the lens and the front of the case show, as in S69-31060, where
// the lens peeks out of the blanket towards the foot of the ladder.
const bayMount=V(-.53,.76,-.129)
const ladderFoot=V(4.3,.85,0)
// Lens front from the case centre.
const lensReach=.19
// The cable leaves the bay's right-hand side, where it was stowed
// (ALSJ 109:54:40). From there the pilot pulls it out (tvDeploy.ts).

// The close-up camera left standing under the bay, clear of the boots
// of a man working at the table (ALSJ 111:22:34). Place estimated.
const closeupUnder=V(.45,-.84,.15)
type Shown={closeup:ReturnType<typeof closeupPlace>,time:number,clock:number}
const shown=new WeakMap<State,Shown>()

function onScreen(c:Camera,p:Vector3,margin=.15){
  const to=p.clone().sub(c.eye)
  if(to.dot(c.forward)<=0)return false
  const q=p.clone().applyMatrix4(c.vp)
  return Math.abs(q.x)<1+margin&&Math.abs(q.y)<1+margin
}
function lookFrom(eye:Vector3,target:Vector3,roll=0){
  const m=M().lookAt(target,eye,V(0,1,0)).setPosition(eye)
  if(roll)m.multiply(Z(roll))
  return m
}
const level=(d:State['descent'],x:number,z:number)=>V(d.x+x,ground(d.x+x,d.z+z),d.z+z)

/** The bay frame, as the equipment draws it. */
function bayFrame(s:State,craft?:Matrix4){
  const d=s.descent,a=s.astronaut
  const cabin=craft??surfaceFrame(d.x,d.floor,d.z)
  const clock=s.phase==='eva'&&a.ladder<1?a.exitTime:resumeAt
  return carrier(cabin,bench(s),clock)
}
function mounts(s:State,craft?:Matrix4){
  const d=s.descent
  const bay=bayFrame(s,craft)
  const lens=bayMount.clone().applyMatrix4(bay)
  const foot=level(d,ladderFoot.x,ladderFoot.z).add(V(0,ladderFoot.y,0))
  // Upside down on its top cover, lens towards the ladder.
  const mesa=lookFrom(lens,foot,Math.PI)
  return {bay,mesa,exit:cableExit.clone().applyMatrix4(bay)}
}
// The close-up camera's change of place is never seen happening: it waits
// until the clock runs this many times faster than real time, or until
// neither the old nor the new place is on screen.
const fastClock=30
const seek=60
function settle(s:State,f:Frame,c:Camera,places:Vector3[]){
  const closeup=closeupPlace(s.time)
  let o=shown.get(s)
  if(!o){o={closeup,time:s.time,clock:f.clock};shown.set(s,o)}
  const dt=f.clock-o.clock,step=s.time-o.time
  const fast=Math.abs(step)>seek||dt>0&&step/dt>fastClock
  if(o.closeup!==closeup&&(fast||!places.some(p=>onScreen(c,p))))o.closeup=closeup
  o.time=s.time;o.clock=f.clock
  return o
}
/** Pose the crew on the camera, tripod and cable for this frame. Called
 * by the equipment, before the crew are drawn. */
export function televisionCrew(s:State,actor?:Actor,buddy?:Actor,craft?:Matrix4){
  const m=mounts(s,craft)
  return tvRig(s,m.bay,m.mesa,m.exit,actor,buddy)
}
const rig=(s:State,craft?:Matrix4)=>{
  const r=lastRig(s)
  if(r)return r
  const m=mounts(s,craft)
  return tvRig(s,m.bay,m.mesa,m.exit)
}

/** The television camera, its tripod and cable, and the close-up camera.
 * Call after the frame's camera is built. */
export function television(f:Frame,s:State,craft?:Matrix4){
  if(s.phase!=='eva'&&s.phase!=='return'&&s.phase!=='rise')return
  const d=s.descent
  const m=mounts(s,craft)
  drawTv(f as never,s,rig(s,craft))
  const a=s.astronaut
  if(a.gold||a.done<job.fetch||a.survey&&a.done===job.fetch)return // shown with the working crew
  const rock=closeupRock(),base=a.survey?onBoulder(s):M().setPosition(level(d,rock.x,rock.z))
  const rockAt=pos(base,0,0,0)
  const under=pos(m.bay,closeupUnder.x,closeupUnder.y,closeupUnder.z)
  under.y=ground(under.x,under.z)
  const stand=stereoStand(s)
  const o=settle(s,f,f.cam,[rockAt,under,pos(stand,0,.35,0)])
  if(o.closeup==='stowed'&&!s.astronaut.legacyTransfer)drawStereo(f,stand)
  else if(o.closeup==='rock')drawStereo(f,base)
  else if(o.closeup==='bay')drawStereo(f,M().setPosition(under))
}

/** The picture from the television camera: its place, aim, roll and lens,
 * wherever the camera is: in the bay, in the commander's hands, or on the
 * tripod as he carries it and once it stands. */
export function televisionView(s:State,aspect:number){
  const camera=rig(s).camera
  const eye=pos(camera,0,0,lensReach)
  const target=pos(camera,0,0,lensReach+10)
  const up=V(0,1,0).transformDirection(camera)
  // The horizontal field fills the 4:3 picture; a wider screen shows
  // black at the sides, a narrower one crops nothing vertically.
  const half=Math.tan(tvField(s.time)*DEG/2)/tvAspect
  const fov=2*Math.atan(half*Math.max(1,tvAspect/aspect))/DEG
  return {eye,target,fov,up}
}
