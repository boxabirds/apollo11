import {Quaternion} from 'three'
import type {State} from '../flight/state.ts'
import {DEG,TAU,angle,mix,smooth,smoother} from '../flight/math.ts'
import {earthAxes} from '../flight/geography.ts'
import {earthFix,greenwich,separationArc} from '../flight/transferFrame.ts'
import {GET,moonAt,relative} from '../flight/transfer.ts'
import {clearance,courseSeed,captureEngine} from '../flight/guidance.ts'
import {M,V,Z,Y} from '../gpu/geometry.ts'
import {transferOrientation} from './celestial.ts'

export const capturePitch=162.15544694
export const platform=(s:State)=>180+s.orbit.theta/DEG-separationArc
export const rootOrientation=(pitch:number,yaw=0,twist=0)=>Z(pitch*DEG).multiply(Y(-TAU/4-yaw*DEG)).multiply(Z(twist))

// Apollo 11 Flight Plan pp. 1-16 to 1-18. The longitudinal axis
// points towards the north ecliptic pole on the way out and south
// on the way home. ECI uses the mean equator of July 1969.
const eps=23.44326*DEG
function poleAttitude(out:boolean){
  // Estimated roll about that pole. Centre the commander’s side window
  // on the departure arc before the three-revolutions-per-hour spin.
  const a=(out?147:92)*DEG
  const x=V(Math.cos(a),Math.sin(a)*Math.cos(eps),Math.sin(a)*Math.sin(eps))
  const z=V(0,-Math.sin(eps),Math.cos(eps)).multiplyScalar(out?-1:1)
  return M().makeBasis(x,z.clone().cross(x),z)
}
const north=poleAttitude(true),south=poleAttitude(false)
// Unit vector in command-module coordinates for a settled pre-roll
// view. Only the camera uses this reference. The outside pass renders
// the actual inertial sightline through the physical aperture.
export function departureSight(s:State){
  const out=s.phase==='outward',p=out?s.path!:relative(s.path!,moonAt(s.time))
  const basis=out?north:south
  const d=V(-p.x,-p.y,-p.z).transformDirection(basis.clone().transpose())
  return V(d.x,-d.z,d.y)
}
// Both sides of the glass use the same final zoom. Keep that lens while
// following the receding Earth. Opening the photo viewer is a separate action.
export const portZoom=(out:boolean)=>out?.658:.772
// The side-port camera is inertially stabilised once clear of the glass.
// Retain the orientation at release across passive thermal-control rolls.
export function portAxes(s:State){
  return M().makeRotationFromQuaternion(transferOrientation(s).local).multiply(s.phase==='outward'?north:south)
}
export const spinUp=120
function spinTime(t:number){
  return t<=0?0:t<spinUp?.5*t*t/spinUp:t-.5*spinUp
}
// The Flight Journal reports initial PTC at 010:58:19 and its stop
// at 024:02:13. Inbound the crew were cleared at 137:45:45. Collapse
// the many later interruptions for TV, star sightings and rest into
// two periods separated by the midcourse correction on each leg.
const get=(h:number,m=0,s=0)=>3600*h+60*m+s
export function rollTimes(out:boolean,origin:number){
  const fix=out?GET.outboundFix:GET.inboundFix
  return {
    align:out?GET.clearance+48:origin+1610,settled:out?get(5):origin+2810,
    first:out?get(10,58,19)-spinUp:get(137,48),
    stop:out?get(24,2,13)+spinUp:fix-1120,
    turn:fix-1080,resume:fix+48,aligned:out?get(27,7,35):get(150,43,43),
    second:(out?get(27,35,59):get(153,39,47))-spinUp,
    // Houston at 071:07:05: "At 73 hours, 00 minutes, stop PTC" (Flight Journal).
    // The crew turned away at 073:09:14. Here the ship holds still until the Sun is back, so that it
    // frames the view of the Moon.
    last:out?get(73):GET.sm-12600,leave:out?get(73,40):GET.sm-12600,exit:out?get(74,30):GET.sm-10800
  }
}
// At the estimated AS11-36-5355 epoch a constant 1,200 s period
// would put Earth behind the couch. A 0.62% longer first period
// (36 turns + 18.6°) clears the side port. This is a phase fit.
function thermalRoll(t:number,start:number,stop:number,period=1200){
  return TAU/period*(spinTime(t-start)-spinTime(t-stop+spinUp))
}

// Express the inertial command in the same Earth tangent frame used
// by the camera. The SPS pushes forward. Four minus-X jets push aft.
function pointForBurn(s:State,clear:boolean){
  const p=s.path!,out=s.phase==='outward'
  const v=p.pulse??(clear?clearance:courseSeed(out))
  const b=earthAxes(earthFix(p,s.time))
  const g=greenwich(s.time)
  const x=v.x*Math.cos(g)+v.y*Math.sin(g),y=v.y*Math.cos(g)-v.x*Math.sin(g)
  const value=(i:number)=>(b[i]*x+b[i+3]*y+b[i+6]*v.z)*(out?1:-1)
  const u=value(0),r=value(1)
  return {pitch:Math.atan2(r,u)/DEG,yaw:Math.atan2(value(2),Math.hypot(u,r))/DEG}
}
// Accumulated passive thermal-control roll about the long axis, in radians.
export function coastRoll(s:State,t:number){
  const out=s.phase==='outward'
  const r=rollTimes(out,t-(s.age+t-s.time))
  return thermalRoll(t,r.first,r.stop,out?1207.46:1200)+thermalRoll(t,r.second,r.last)
}
export function coastOrientation(s:State,t:number){
  const out=s.phase==='outward'
  const age=s.age+t-s.time
  const retro=180+Math.atan2(s.orbit.u,s.orbit.v)/DEG
  const r=rollTimes(out,t-age)
  const fix=out?GET.outboundFix:GET.inboundFix
  const clear=out&&t<=r.settled
  const spin=coastRoll(s,t)
  const blend=Math.min(smoother(r.align,r.settled,t),1-smoother(r.leave,r.exit,t),
    1-smoother(r.turn,fix-24,t)+smoother(r.resume,r.aligned,t))
  let hold
  if(s.path&&blend>0){
    const {local}=transferOrientation(s)
    hold=M().makeRotationFromQuaternion(local).multiply(out?north:south).multiply(Z(-spin))
    if(blend===1)return hold
  }
  const loi=smooth(GET.loi-2700,GET.loi-280,t)
  const coast=smooth(140,1610,age)
  let pitch=out?mix(platform(s),retro,smooth(75,1200,age)):mix(s.burn!.endAngle,0,coast)
  let yaw=out?captureEngine.yaw*loi:(s.burn!.yaw??0)*(1-coast)
  const aim=clear?smooth(GET.clearance-580,GET.clearance-24,t):Number(t>=r.turn&&t<=r.aligned)
  if(aim&&s.path){
    const command=pointForBurn(s,clear)
    pitch+=angle((command.pitch-pitch)*DEG)/DEG*aim
    yaw=mix(yaw,command.yaw,aim)
  }
  pitch=out?mix(pitch,capturePitch,loi):mix(pitch,retro,smooth(GET.sm-2700,GET.sm-315,t))
  const root=rootOrientation(pitch,yaw,t>r.leave?(out?.91:Math.PI):0)
  if(!hold)return root
  const q=new Quaternion().setFromRotationMatrix(root)
  return root.makeRotationFromQuaternion(q.slerp(new Quaternion().setFromRotationMatrix(hold),blend))
}
