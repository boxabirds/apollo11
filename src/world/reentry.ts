import {Quaternion,type Matrix4,type Vector3} from 'three'
import {Frame,M,V,X,Y,Z} from '../gpu/geometry.ts'
import {between,type State} from '../flight/state.ts'
import {cg,toePitch,recoveryYaw,hullAt} from '../flight/flotation.ts'
import {firstContact,immersion,passage} from '../flight/hull.ts'
import {attitudeOf,rig} from '../flight/hang.ts'
import {mainSwitch,pressureAltitude,drogueAlt} from '../flight/entry.ts'
import {pacific,lee,windSpeed} from '../flight/sea.ts'
import {serviceMotion} from '../flight/service.ts'
import {shockGap} from '../flight/shock.ts'
import {crewYaw,yawOut} from '../flight/entryTurn.ts'
import {GET} from '../flight/transfer.ts'
import {clamp,DEG,mix,smooth,random} from '../flight/math.ts'
import {serviceAttitude,serviceView,stowedAntenna,serviceJets} from './vehicles.ts'
import {jet} from './plumes.ts'

function turn(a:Matrix4,b:Matrix4,t:number){
  if(t<=0)return a
  if(t>=1)return b
  const start=new Quaternion().setFromRotationMatrix(a)
  const end=new Quaternion().setFromRotationMatrix(b)
  return M().makeRotationFromQuaternion(start.slerp(end,t))
}

// Air velocity, positive lift and left in the rotating local frame.
// Body +Y points to the apex and +Z through the side hatch. Rotating
// the actual lift vector reproduces both bank directions without an
// Euler-angle singularity as the CM transitions to vertical descent.
export function airAxes(s:State){
  const h=s.heat,course=h.heading-h.track
  const angle=(180-h.alpha)*DEG,bank=h.bank*DEG
  const ahead=V(Math.cos(course),0,Math.sin(course))
  const v=ahead.clone().multiplyScalar(Math.cos(h.gamma))
  v.y=Math.sin(h.gamma)
  const left=V(ahead.z,0,-ahead.x)
  const up=v.clone().cross(left)
  const lift=up.multiplyScalar(Math.cos(bank)).addScaledVector(left,Math.sin(bank))
  const nose=v.clone().multiplyScalar(-Math.cos(angle)).addScaledVector(lift,Math.sin(angle))
  const wing=nose.clone().cross(lift).normalize()
  return {attitude:M().makeBasis(wing,nose,wing.clone().cross(nose)),v,lift}
}

const calm={h:0,sx:0,sz:0,vx:0,vy:0,vz:0}
export function returnPose(s:State,h:number){
  const b=s.sea
  // Precompute waterline sections under the mains, before the first
  // penetration step needs to resolve the entire water-impact load.
  if(s.phase==='mains'&&s.heat.mains>18)hullAt(toePitch)
  const water=between(s.phase,'splash','complete'),chute=between(s.phase,'drogue','complete')
  const seconds=water?b.seconds:s.time-GET.splash
  const hang=chute&&!water?rig(s.heat):undefined
  const x=water?b.x:seconds*windSpeed*lee.x+(hang?.x??0),z=water?b.z:seconds*windSpeed*lee.z+(hang?.z??0)
  const a=airAxes(s)
  const separation=serviceAttitude(s)
  const orient=s.phase==='orient'
  // Under the parachutes the hull hangs and swings by its forces (hang.ts).
  const pose=hang?attitudeOf(hang):b
  const surface=!water&&h<41?pacific().surface(x,z,seconds):undefined
  const wave=surface?surface.h*(1-smooth(7,41,h)):0
  const steady=Y(water?b.yaw:pose.yaw).multiply(X(pose.roll)).multiply(Z(pose.pitch)).multiply(Y(Math.PI/2))
  const vertical=chute?smooth(.47,6.76,s.heat.drogue):0
  const y=water?b.y:wave+firstContact(immersion(passage({...b,...pose},surface??calm,0,0)))
  const plane=chute?steady:a.attitude
  const start=orient||s.phase==='service'
  const elapsed=s.time-(s.approvedAt||GET.sm)
  const align=(t:number)=>orient&&s.shield?smooth(2,116,t-s.age+elapsed):0
  const approachPose=(t:number)=>turn(serviceAttitude(s,orient&&s.turn?s.turn.off/yawOut:crewYaw(t)),a.attitude,align(t))
  const aligned=align(s.age)
  const base=start?approachPose(s.age):plane
  // Pivot around the mass centre from EI onwards. Use a continuous
  // local origin as altitude references shift to the entry toe.
  const pivot=start?aligned:1
  const cm=M(0,mix(cg.y,y,vertical)*pivot,0).multiply(base).multiply(M(0,-cg.y*pivot,-cg.z*pivot))
  return {cm,x,y,z,seconds,v:a.v,lift:a.lift,separation,approachPose}
}
/** The conservative shock-volume bounds follow the air stream. The
 * split between visible air emission and incandescent ablator products
 * is illustrative. The material column and heat input are integrated
 * independently. The source strength follows the measured flight state. */
export function plasmaLayer(f:Frame,s:State,cm:Matrix4,velocity:Vector3,lift:Vector3){
  const h=s.heat
  if(h.plasma<.001||f.jetCount>=32)return
  const axis=velocity.clone().negate()
  const span=axis.clone().cross(lift).normalize()
  const source=V(0,.091,0).applyMatrix4(cm).addScaledVector(velocity,1.82)
  const incidence=180-h.alpha
  // Use elapsed entry time even when the camera keeps orbiting during
  // a hold. A unit gas flux here is 50 g/(m² s) of pyrolysis products.
  const gap=shockGap(h.nav.h,h.speed,incidence)
  f.params.set([h.elapsed,gap,h.gasRate/.05,h.shockRadiation/1e6],120)
  const strength=h.plasma*Math.sqrt(h.heat/1e6)
  f.jets.set([...source,2.84,...axis,27,...span,5,strength,Math.sin(incidence*DEG),
    smooth(3800,10400,h.speed),.04],16*f.jetCount++)
  wakeSparks(f,s,cm,axis,span)
}
// A few glowing flakes of char leave the shoulder and fall back down the wake:
// "a surprisingly small amount of material", a few sparks and no chunks
// (Aldrin, Flight Journal, day 9). Their number follows the rate at which
// the shield gives off material; how many flakes that makes is an estimate.
// Each flake is slowed by the air far more than the CM is: a char grain of
// about 5 mm and 500 kg/m³ has 0.6 m² of drag area per kg.
const sparkArea=.6 // m²/kg
const sparksPerFlux=3 // per second, for 50 g/(m² s) of gas from the shield
const sparkSlot=.05 // seconds
const sparkLife=.6
const glow=[2.6,1.25,.42] // char near 2,300 K, against the shield's own glow
function wakeSparks(f:Frame,s:State,cm:Matrix4,axis:Vector3,span:Vector3){
  const h=s.heat,rate=sparksPerFlux*h.gasRate/.05
  if(rate<=.01||h.q<=0)return
  const pull=h.q*sparkArea
  const other=axis.clone().cross(span).normalize()
  const shoulder=V(0,.091,0).applyMatrix4(cm)
  const now=h.elapsed
  for(let k=Math.floor((now-sparkLife)/sparkSlot);k<=Math.floor(now/sparkSlot);k++){
    const r=random(k*7919+11)
    if(r()>rate*sparkSlot)continue
    const age=now-(k+r())*sparkSlot
    if(age<=0||age>sparkLife)continue
    const a=r()*Math.PI*2,run=.5*pull*age*age,speed=pull*age
    const at=shoulder.clone().addScaledVector(span,1.95*Math.cos(a)).addScaledVector(other,1.95*Math.sin(a))
      .addScaledVector(axis,run+.3)
    // Drawn as the streak it makes in one sixtieth of a second.
    const length=Math.max(.06,speed/120)
    const fade=1-smooth(.6*sparkLife,sparkLife,age)
    f.effect(at.addScaledVector(axis,length*.5),axis.clone().multiplyScalar(length*.5),
      f.cam.forward.clone().cross(axis).normalize().multiplyScalar(.05),glow,7,fade*(.6+.8*r()),0)
  }
}
export function serviceRemnant(f:Frame,s:State,m:Matrix4){
  if(s.phase!=='orient'||s.age>118)return
  const q=serviceMotion(s.age)
  const body=m.clone().multiply(M(0,-q.distance,0)).multiply(Y(q.angle))
  f.draw('service',body);stowedAntenna(f,body)
  serviceJets(f,body)
  if(q.rolling)for(let i=0;i<4;i++){
    const quad=body.clone().multiply(Y((i*90+43)*DEG))
    jet(f,V(-.301,-1.01,2.204).applyMatrix4(quad),V(-1,0,0).transformDirection(quad),.087,1.62,4,.65,i+63,1)
  }
}

type Shot={at:Vector3,eye:Vector3,fov:number}
function betweenShots(a:Shot,b:Shot,t:number):Shot{
  const at=a.at.clone().lerp(b.at,t),eye=a.eye.clone().lerp(b.eye,t)
  return {at,eye,fov:mix(a.fov,b.fov,t)}
}
function shot(az:number,el:number,dist:number,y:number,fov=46,x=0){
  const at=V(x,y,0)
  const eye=V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(dist).add(at)
  return {eye,at,fov}
}

export function returnShot(s:State,mode:number,aspect:number,height:number,cm:Matrix4,y:number):Shot{
  const p=s.phase,h=s.heat,b=s.sea,chase=mode===1
  const water=p==='splash'||p==='complete'
  const t=water?b.elapsed:0
  const compressed=clamp(.869/aspect,1,1.32)
  const entry=chase?shot(1.104,.28,7.61,.93,45):shot(.733,.316,12.4*compressed,.873,44)
  if(p==='service'||p==='orient'){
    const raw=serviceView(serviceAttitude(s),mode,aspect)
    if(p==='service')return raw
    const elapsed=s.age
    const split=serviceMotion(elapsed)
    const pan=smooth(.22,6,elapsed)*(1-smooth(6,15,elapsed))
    const tangent=V(0,-1,0).transformDirection(serviceAttitude(s))
    const d=Math.min(10.4,split.distance)
    const adjusted=raw.at.addScaledVector(tangent,d*pan*.39)
    raw.eye.addScaledVector(tangent,d*pan*.39).sub(adjusted).multiplyScalar(1+.041*d*pan).add(adjusted)
    const slew=smooth(8,78,elapsed)
    const approach=chase?shot(-.18,.2,7.57,1.07,46):shot(-.473,.087,9.68*compressed,.78,47)
    const follow=betweenShots(raw,approach,slew)
    return betweenShots(follow,entry,smooth(111,GET.entry-GET.sm-29,elapsed))
  }
  const through=smooth(0,136,h.elapsed)
  const wake=smooth(118,344,h.elapsed)
  const stop=smooth(358,517,h.elapsed)
  const scene=chase?shot(1.104+.68*through-1.52*wake,.28-.6*through+.78*wake,7.61+2.5*through,.93,45)
    :shot(.733-1.04*through+1.45*wake,.316-.451*through+.384*wake,(12.4+4.74*through)*compressed,.873,44,-2.87*through)
  const before=betweenShots(scene,chase?shot(1.016,.44,7.9,1.22):shot(.732,.327,9.5*compressed,1.18),stop)
  const baro=pressureAltitude(height)
  const rate=Math.max(1,-h.nav.u*.948)
  const cover=h.cover>=0?h.cover:h.switchAt>=0?h.elapsed-h.switchAt-.4:Math.min(-.4,(drogueAlt-baro)/rate-.4)
  const mortar=h.drogue>=0?h.drogue:cover-1.6
  const main=h.mains>=0?h.mains:Math.min(0,(mainSwitch-baro)/rate)
  const release=smooth(-2.64,1.6,cover)
  const wide=chase?shot(.14,.176,9.67,1.95):shot(-.149,.098,18.47*compressed,4.76)
  const exposed=betweenShots(before,wide,release)
  if(cover<-.23)return exposed
  const arc=smooth(0,42,mortar)
  const pair=chase?shot(.14-.51*arc,.077-.26*arc,12.8,1.53)
    :shot(-.345-.32*arc,-.116+.275*arc,34.71*compressed,12.35)
  const drogues=betweenShots(exposed,pair,smooth(-1.6,.66,mortar))
  // Start pulling back before line stretch. Keep all three pilot
  // canopies in shot as they lift and reef the full ringsails.
  const cluster=chase?shot(-.38+.75*smooth(0,21,main),.132,12.1,1.49):
    shot(-.68+1.11*smooth(0,16,main),.109-.246*smooth(0,12,main),103.1*compressed,33.21,46)
  const opening=betweenShots(drogues,cluster,smooth(-1.72,1.52,main))
  if(main<9)return opening
  const orbit=smooth(3330,351,height)
  const coast=chase?shot(.387+1.5*orbit,-.13+.48*orbit,7.8,1.64)
    :shot(.43+1.64*orbit,-.132+.847*orbit,77.1*compressed,24.57)
  const moving=betweenShots(opening,coast,smooth(13.03,48,main))
  const close=chase?shot(1.56,.337,8.08*compressed,1.3):shot(1.174,.218,14.04*compressed,1.39)
  const descending=betweenShots(moving,close,smooth(486,36,height))
  if(!water)return descending
  const wash=smooth(0,8.74,t),clear=smooth(9.66,25.86,t)
  const upright=b.stableAt<0?0:smooth(0,9.33,t-b.stableAt)
  // Step back and look up for the helicopter that brings the swimmers.
  const team=b.stableAt<0?0:smooth(1.5,8,t-b.stableAt)
  const yaw=(chase?1.56:1.174)-.974*wash-.718*clear+1.042*upright
  const el=(chase?.337:.218)+.276*wash-.308*clear+.119*upright-.19*team
  const distance=(chase?8.08:14.04)-(chase?.68:3.96)*wash-1.13*clear+1.75*upright+(chase?3:5.5)*team
  const focus=1.39-.675*wash+.23*clear+.469*upright+1.25*team+.43*clamp(y-.54,-.84,.92)*wash
  return shot(yaw,el,distance*compressed,focus,46,-.524*wash+.36*clear)
}
