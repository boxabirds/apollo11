// Scripted hands for the landing tests: what a player can do with the keys,
// one full deflection at a time: z is Fwd and Back, x is Right and Left. None of them reads anything a player
// cannot see on the display.
import {cabinAxes,hoverThrottle,verticalSpeedFor} from '../src/flight/eagle.ts'
import {forwardSpeed} from '../src/flight/landingRun.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {neutral,type Input,type State} from '../src/flight/state.ts'
import {fromCompass} from '../src/flight/terrain.ts'

const push=(error:number,band:number)=>error>band?1:error<-band?-1:0
/** Ground speed in the cabin's axes, m/s. */
export function cabinSpeed(s:State){
  const d=s.descent,v=fromCompass(d.vx,d.dz)
  return cabinAxes(v.x,v.z,d.yaw??0)
}
/** What the display gives: the spot's distance ahead and to the right of
 * the cabin, and the speed to hold at that range, from the record. */
function sight(s:State,spot:{x:number,z:number}){
  const d=s.descent,to=cabinAxes(spot.x-d.x,spot.z-d.z,d.yaw??0)
  const forward=to.forward>0?forwardSpeed(to.forward):-.3
  return {forward,right:clamp(.08*to.right,-1.2,1.2)}
}
/** Rate of descent with speed hold, as in Medium: Lift and Sink follow the
 * recorded sink rates, Fwd and Back the recorded speeds to a chosen spot. */
export function rateOfDescentHands(s:State,spot={x:0,z:0}):Input{
  const d=s.descent,i=neutral(),want=sight(s,spot),held=cabinAxes(d.speedX,d.speedZ,d.yaw??0)
  i.y=push(verticalSpeedFor(d.h)-d.rod,.08)
  i.z=push(want.forward-held.forward,.12)
  i.x=push(want.right-held.right,.1)
  return i
}
/** Direct throttle and attitude, as in Hard. */
export function directHands(s:State,spot={x:0,z:0}):Input{
  const d=s.descent,i=neutral(),want=sight(s,spot),v=cabinSpeed(s)
  const sink=verticalSpeedFor(d.h)
  // Throttle for the sink rate wanted, by the lever.
  const lever=hoverThrottle(s.telemetry.mass,d.tilt,d.roll)*(1+.9*(sink-s.orbit.u)/MOON_G)
  i.y=push(lever-d.powerTarget,.004)
  const limit=d.h>10?14:6
  // Pitch back to slow down. Positive tilt brakes.
  const tilt=clamp(-Math.atan(.5*(want.forward-v.forward)/MOON_G)/DEG,-limit,limit)
  i.z=push(d.tiltTarget-tilt,.4)
  const roll=clamp(Math.atan(.5*(want.right-v.right)/MOON_G)/DEG,-limit,limit)
  i.x=push(roll-d.rollTarget,.4)
  return i
}
