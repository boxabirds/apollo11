import {Quaternion,type Matrix4,type Vector3} from 'three'
import {type Frame,type Camera,V,M,Z} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import {resumeAt} from '../flight/firstStep.ts'
import {DEG} from '../flight/math.ts'
import {tvMount,tvSite,tvAim,tvField,tvAspect,closeupPlace,closeupRock} from '../flight/television.ts'
import {station as bench,pos,origin} from './fieldKit.ts'
import {carrier} from './mesaRelease.ts'
import {surfaceFrame} from './lander.ts'

// Where the camera rides in the bay, in the bench frame (x along the
// table, away from the ladder; y up from the work surface; z into the
// bay). Its case sits in the upper stowage bin on the ladder side, so
// only the lens and the front of the case show, as in S69-31060, where
// the lens peeks out of the blanket towards the foot of the ladder.
const bayMount=V(-.53,.76,.02)
const ladderFoot=V(4.3,.85,0)
// Lens front from the case centre, and the tripod head above the soil.
const lensReach=.19
const headHeight=1.06
// The cable leaves the bay's right-hand side, where it was stowed
// (ALSJ 109:54:40), and lies on the soil in gentle bends, nearly
// straight as in the window panorama AS11-37-5510 to 5517.
const cableExit=V(.66,-.25,-.1)
const cableRadius=.005
const cableSlack=.025
const cableStep=.25
// The close-up camera left standing under the bay, clear of the boots
// of a man working at the table (ALSJ 111:22:34). Place estimated.
const closeupUnder=V(.45,-.84,.15)
// A change of place is never seen happening. It waits until the clock
// runs this many times faster than real time, or until neither the old
// nor the new place is on screen.
const fastClock=30
const seek=60

type Shown={tv:'mesa'|'tripod',closeup:ReturnType<typeof closeupPlace>,time:number,clock:number}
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
  const stand=level(d,tvSite.x,tvSite.z)
  const head=stand.clone().add(V(0,headHeight,0))
  const aim=level(d,tvAim.x,tvAim.z).add(V(0,tvAim.y,0))
  const tripod=lookFrom(head,aim)
  return {bay,mesa,tripod,stand,aim,foot}
}
function settle(s:State,f:Frame,c:Camera,places:{tv:Vector3[],closeup:Vector3[]}){
  const tv=tvMount(s.time),closeup=closeupPlace(s.time)
  let o=shown.get(s)
  if(!o){o={tv,closeup,time:s.time,clock:f.clock};shown.set(s,o)}
  const dt=f.clock-o.clock,step=s.time-o.time
  const fast=Math.abs(step)>seek||dt>0&&step/dt>fastClock
  const hidden=(points:Vector3[])=>!points.some(p=>onScreen(c,p))
  if(o.tv!==tv&&(fast||hidden(places.tv)))o.tv=tv
  if(o.closeup!==closeup&&(fast||hidden(places.closeup)))o.closeup=closeup
  o.time=s.time;o.clock=f.clock
  return o
}
// Lay the cable from the bay to the tripod in a few shallow bends.
function cable(f:Frame,from:Vector3,to:Vector3){
  const run=V(to.x-from.x,0,to.z-from.z),length=run.length()
  const side=V(-run.z,0,run.x).normalize()
  const n=Math.max(2,Math.ceil(length/cableStep))
  let last=from.clone()
  for(let i=1;i<=n;i++){
    const u=i/n
    const bend=length*cableSlack*Math.sin(3*Math.PI*u)*Math.sin(Math.PI*u)
    const x=from.x+run.x*u+side.x*bend,z=from.z+run.z*u+side.z*bend
    const p=V(x,ground(x,z)+cableRadius,z)
    span(f,last,p)
    last=p
  }
}
function span(f:Frame,a:Vector3,b:Vector3){
  const offset=b.clone().sub(a),length=offset.length()
  if(length<.0001)return
  const turn=new Quaternion().setFromUnitVectors(V(0,1,0),offset.normalize())
  f.draw('cable',M().makeRotationFromQuaternion(turn).setPosition(a.clone().lerp(b,.5)).scale(V(cableRadius,length,cableRadius)))
}

/** The television camera, its tripod and cable, and the close-up camera.
 * Call after the frame's camera is built. */
export function television(f:Frame,s:State,craft?:Matrix4){
  if(s.phase!=='eva'&&s.phase!=='return'&&s.phase!=='rise')return
  const d=s.descent
  const m=mounts(s,craft)
  const rock=closeupRock(),rockAt=level(d,rock.x,rock.z)
  const under=pos(m.bay,closeupUnder.x,closeupUnder.y,closeupUnder.z)
  under.y=ground(under.x,under.z)
  const o=settle(s,f,f.cam,{tv:[origin(m.mesa),m.stand],closeup:[rockAt,under]})
  if(o.tv==='mesa')f.draw('tvCamera',m.mesa)
  else{
    f.draw('tvTripod',M().setPosition(m.stand))
    f.draw('tvCamera',m.tripod.clone().multiply(M(0,.043,0)))
    const exit=cableExit.clone().applyMatrix4(m.bay)
    const down=V(exit.x,ground(exit.x,exit.z)+cableRadius,exit.z)
    const back=pos(m.tripod,0,0,-.15)
    const foot=V(back.x,ground(back.x,back.z)+cableRadius,back.z)
    span(f,exit,down)
    cable(f,down,foot)
    span(f,foot,back)
  }
  if(o.closeup==='rock')f.draw('closeupCamera',M().setPosition(rockAt))
  else if(o.closeup==='bay')f.draw('closeupCamera',M().setPosition(under))
}

/** The picture from the television camera: its place, aim and lens. */
export function televisionView(s:State,aspect:number){
  const m=mounts(s)
  const o=shown.get(s)
  const tripod=(o?.tv??tvMount(s.time))==='tripod'
  const frame=tripod?m.tripod:m.mesa
  const eye=pos(frame,0,tripod?.043:0,lensReach)
  const target=tripod?m.aim:m.foot
  // The horizontal field fills the 4:3 picture; a wider screen shows
  // black at the sides, a narrower one crops nothing vertically.
  const half=Math.tan(tvField(s.time)*DEG/2)/tvAspect
  const fov=2*Math.atan(half*Math.max(1,tvAspect/aspect))/DEG
  return {eye,target,fov}
}
