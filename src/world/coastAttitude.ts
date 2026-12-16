import type {State} from '../flight/state.ts'
import {DEG,TAU,angle,mix,smooth} from '../flight/math.ts'
import {earthAxes} from '../flight/geography.ts'
import {earthFix,greenwich,separationArc} from '../flight/transferFrame.ts'
import {GET} from '../flight/transfer.ts'
import {clearance,courseSeed,captureEngine} from '../flight/guidance.ts'
import {Z,Y} from '../gpu/geometry.ts'

export const capturePitch=162.15544694
export const platform=(s:State)=>180+s.orbit.theta/DEG-separationArc
export const rootOrientation=(pitch:number,yaw=0,twist=0)=>Z(pitch*DEG).multiply(Y(-TAU/4-yaw*DEG)).multiply(Z(twist))

// Passive thermal control. Choose the nearest full number of turns
// compatible with the next burn. The quads accelerate and brake over
// two minutes each, then stay quiet for the long coast in between.
export const spinUp=120
function spinTime(t:number){
  return t<=0?0:t<spinUp?.5*t*t/spinUp:t-.5*spinUp
}
function thermalRoll(t:number,start:number,stop:number,final:number){
  const dt=stop-start-spinUp
  const turns=Math.round(dt/1200-final/TAU)
  const rate=(turns*TAU+final)/dt
  return rate*(spinTime(t-start)-spinTime(t-stop+spinUp))
}
export function rollTimes(out:boolean,origin:number){
  const fix=out?GET.outboundFix:GET.inboundFix
  return {first:out?GET.clearance+60:origin+80,stop:fix-90,second:fix+105,last:out?GET.loi-770:GET.sm-890}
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
export function coastOrientation(s:State,t:number){
  const out=s.phase==='outward'
  const age=s.age+t-s.time
  const retro=180+Math.atan2(s.orbit.u,s.orbit.v)/DEG
  const coast=smooth(140,3800,age)
  const loi=smooth(GET.loi-2700,GET.loi-280,t)
  let pitch=out?mix(platform(s),retro,smooth(75,1200,age)):mix(s.burn!.endAngle,0,coast)
  let yaw=out?captureEngine.yaw*loi:(s.burn!.yaw??0)*(1-coast)
  const fix=out?GET.outboundFix:GET.inboundFix
  const clear=out&&t<GET.clearance+630
  const at=clear?GET.clearance:fix
  const aim=smooth(at-580,at-24,t)*(1-smooth(at+48,at+630,t))
  if(aim&&s.path){
    const command=pointForBurn(s,clear)
    pitch+=angle((command.pitch-pitch)*DEG)/DEG*aim
    yaw=mix(yaw,command.yaw,aim)
  }
  pitch=out?mix(pitch,capturePitch,loi):mix(pitch,retro,smooth(GET.sm-2700,GET.sm-315,t))
  const roll=rollTimes(out,t-age)
  const twist=thermalRoll(t,roll.first,roll.stop,0)+
    thermalRoll(t,roll.second,roll.last,out?.91:Math.PI)
  return rootOrientation(pitch,yaw,twist)
}
