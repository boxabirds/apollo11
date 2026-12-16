import {cmPorts} from './cmControl.ts'
import {approach,clamp,smooth} from './math.ts'
import type {Difficulty} from './state.ts'

// Collins turned Columbia 45° to the left, let the service module go and
// turned back by hand with short pulses: "When I got a yaw rate started, the
// water boiler would fight me, the rate would reduce to near zero, and I would
// then have to make another input." (1969 debrief, Flight Journal 194:50:52.)
export interface Turn{off:number,rate:number,jet:number}
export const yawOut=45
/** The crew's own checks of the attitude allowed 5° (194:24:43). */
export const handover={angle:5,rate:1.5}
/** Watch the service module leave first. By now the camera is back on Columbia (reentry.ts). */
export const clearTime=13
/** A turn begun in Easy and left unfinished ends here, in seconds after the
 * separation. The player keeps the job until then. Nobody counts down. */
export const turnLimit=120
// One ring of jets. Port 4 and port 5 are the yaw pair of the active system.
export const yawPower=Math.min(Math.abs(cmPorts[4].acceleration[2]),Math.abs(cmPorts[5].acceleration[2]))
// The push of the steam vent has no recorded size. This stops a slow turn of
// 1° a second in 20 seconds, which fits his description.
export const vent=.05
const top:Record<Difficulty,number>={easy:4,medium:6,hard:20}
const crewRate=1.5
/** The turn that the crew makes by itself, in seconds after the separation. */
export const crewYaw=(age:number)=>1-smooth(2.5,68,age)
export const startTurn=(age=0):Turn=>({off:yawOut*crewYaw(age),rate:0,jet:0})
export const squared=(t:Turn)=>Math.abs(t.off)<=handover.angle&&Math.abs(t.rate)<=handover.rate

/** `stick` is positive to the right, which brings the shield to the front.
 * In Easy the jets stop the turn when the stick is released. Otherwise the
 * capsule keeps turning, and the vent slowly pushes it back to the left. The
 * crew holds it still until the service module is clear and it is `free`. */
export function stepTurn(t:Turn,stick:number,dt:number,level:Difficulty,computer:boolean,free=true){
  const before=t.rate,push=yawPower*dt
  if(computer)t.rate=approach(t.rate,clamp(-t.off*.5,-crewRate,crewRate),push)
  else if(stick)t.rate=approach(t.rate,-Math.sign(stick)*top[level],push)
  else if(level==='easy')t.rate=approach(t.rate,0,push)
  else if(free)t.rate+=vent*dt
  const change=t.rate-before
  t.jet=!computer&&!stick&&level!=='easy'||Math.abs(change)<.2*push?0:Math.sign(change)
  t.off+=(before+t.rate)*.5*dt
  if(t.off>180)t.off-=360
  if(t.off<-180)t.off+=360
}
