import {localDatum} from './lunarGravity.ts'
import { fly, MOON, MOON_G, type Orbit } from './dynamics.ts'
import { clamp, DEG, G0, interpolate, smooth } from './math.ts'
import { SITE_YAW } from './terrain.ts'
import { LB } from './transfer.ts'

// Mission report §§5.3, 9.8, 9.13 and table A-I. The guided descent fit
// uses an effective thrust and exhaust velocity over the full duty cycle.
// The gauge counts accessible propellant to first oxidizer starvation.
// Of 770 lb left after landing, 96 were in the manifolds and only about
// 435 could support the report's estimated 50 more seconds of hover.
export const DPS = { thrust:43354.6565, isp:300.788, initial:33401.6*LB,
  beforeDOI:33669.6*LB, fuel:(18184-335)*LB }
// Apollo 11 press kit p. 110. Above the throttleable region the engine
// goes to the fixed-throttle position. The controller can request less.
export const throttleBand={minimum:1050*LB*G0/DPS.thrust,maximum:6300*LB*G0/DPS.thrust}
export const dpsAuxiliary = (t:number)=>({
  // RCS use was about 95 lb in powered descent, 51 in the manual phase.
  // Smooth the remaining 7.4 lb discrepancy in the consumables ledger.
  jets:LB*(t<TAKEOVER?44/TAKEOVER:51/(754.8-TAKEOVER)),
  other:7.4*LB/755
})
// Effective ascent values fitted to the table A-I initial/final mass,
// table 7-V duration and 2-D insertion orbit. These are aggregate
// parameters (including RCS interconnect), not a bench test of the APS.
// 402 lb remained, of which §9.9 identifies 295 lb as usable.
// Fit at the survey site including its six-second leveling manoeuvre.
// Gross flow = 4,848 lb / 434.88 s. See docs/audit/flight.md.
export const APS = {thrust:15667.430004, isp:315.949863, initial:10776.6*LB,
  fuel:(5238-107)*LB, other:12*LB/434.88}
// Seconds from ignition at 102:33:05 (Mission Report table 5-I): program
// 64 at 102:41:32, attitude hold at 102:43:13 and program 66 at 102:43:22.
export const P64 = 507
export const TAKEOVER = 608
export const P66 = 617
// Table 5-III altitude over the planned local DEDA reference, in metres.
// Ignition speed and flight-path angle are now integrated from DOI.
export const PDI = 49376*.3048
export const SURFACE_V = -MOON.omega*localDatum
// Local axes are west (X), up (Y) and north (Z). A 180-degree turn
// around the thrust axis brings the +Z window from nadir to sky. Eagle
// yawed right, so the windows passed through south. Seconds from ignition
// at 102:33:05: "Rolling over" at 102:36:46, a marked increase in rate on
// the film at about 102:37:30 and complete at 102:37:59 (Surface Journal;
// Mission Report table 5-I). With the rate scale left on 5°/s the first
// part ran at "a couple of degrees per second", "jumping up to 3 degrees
// and back" and "stopping". Then "a 5-deg/sec command", with about 4°/s
// at radar lock-on. The pulses between those times are a reconstruction.
export const landingYaw=Math.PI/2
export const faceUp={start:221,faster:265,end:294}
const slowRate=1.3,pulse=8,spinUp=3,spinDown=4
const slowTurn=slowRate*(faceUp.faster-faceUp.start)
const slowEnd=slowRate*(1-Math.cos(2*Math.PI*(faceUp.faster-faceUp.start)/pulse))
const fastSpan=faceUp.end-faceUp.faster
// Plateau rate that completes the half turn by the recorded time.
const fastRate=(180-slowTurn-.5*slowEnd*spinUp)/(fastSpan-.5*spinUp-.5*spinDown)
/** Degrees turned since the yaw began. */
export function faceUpTurn(sincePDI:number){
  const t=clamp(sincePDI-faceUp.start,0,faceUp.end-faceUp.start),slow=faceUp.faster-faceUp.start
  if(t<=slow)return slowRate*(t-pulse/(2*Math.PI)*Math.sin(2*Math.PI*t/pulse))
  const u=t-slow,level=fastSpan-spinDown
  if(u<spinUp)return slowTurn+slowEnd*u+.5*(fastRate-slowEnd)*u*u/spinUp
  const risen=slowTurn+.5*(slowEnd+fastRate)*spinUp
  if(u<level)return risen+fastRate*(u-spinUp)
  const w=u-level
  return risen+fastRate*(level-spinUp)+fastRate*w*(1-.5*w/spinDown)
}
export const descentYaw=(sincePDI:number)=>landingYaw+(180-faceUpTurn(sincePDI))*DEG
// Degrees that the cabin has turned left of the westward ground track.
// "Since we were moving left, we were yawed slightly to the left so that
// I could get a good view of where we were going. I think we were yawed
// 13 degrees left" (Armstrong, 1969 debrief, in the Surface Journal at
// 102:45:40). The report gives the attitude at rest, not when the turn
// was made. Complete it above the height where the gear meets the ground.
export const restYaw=SITE_YAW/DEG
const yawFrom=75,yawTo=40
export const yawLeft=(h:number)=>restYaw*smooth(yawFrom,yawTo,h)
// Ascent stage, seconds from liftoff. The cabin turns back onto the
// track during the vertical rise, before pitching over (report §5.6).
export const ascentYaw=(age:number)=>restYaw*(1-smooth(2,9,age))
/** Rotate site-frame components into the axes of a cabin yawed this many
 * degrees left of the track: forward and to the crew's right. */
export function cabinAxes(x:number,z:number,yaw:number){
  const a=(restYaw-yaw)*DEG,c=Math.cos(a),s=Math.sin(a)
  return {forward:c*x+s*z,right:c*z-s*x}
}
// P63 braking, P64 approach. Positive tilt is retrograde. Piecewise
// commands, fitted through the high-gate altitude and sink rate, and then
// through the state at takeover: 541 ft above the datum (some 575 ft above
// the lower ground there), 18 ft/s down and 65 ft/s forward,
// 920 m short of the landing (docs/audit/landing.md). The cabin stands
// at 55.5° before high gate, pitches over to 45° and comes up to 17° by
// takeover ("about 20 degrees", Surface Journal notes on report fig. 5-5;
// the pilot's designator readings of 35° and 33° ask for a little less). The
// approach throttle follows a sink rate that eases from 125 to 18 ft/s.
/** The reverse: site-frame components from the cabin's forward and right. */
export function fromCabin(forward:number,right:number,yaw:number){
  const a=(restYaw-yaw)*DEG,c=Math.cos(a),s=Math.sin(a)
  return {x:c*forward-s*right,z:s*forward+c*right}
}
export const pitchTime = [0, 26, 120, 230, 320, 386, 440, 507, 513, 545, 580, 608]
export const pitchTable = [89.6796878305,89.1003359544,87.4933859455,75.966290871,68.294496517,66.1467198114,62.3952911352,55.5,45,36.5,26,17]
const powerTime = [0, .45, 26, 27, 386, 387, 440, 507, 513, 518, 523, 528, 533, 538, 543, 548, 553, 558, 563, 568, 573, 578, 583, 588, 593, 598, 603, 608]
export const powerTable = [0.6330645653,0.6330645653,0.6330645653,0.5761264556,0.555363228,0.5394327201,0.524406124,0.510204557,0.4967555628,0.4839919096,0.4712432412,0.4587745642,0.4469501587,0.4356959421,0.4249370914,0.4145942833,0.4045778008,0.3945706868,0.3845415315,0.3743971686,0.3636691764,0.3510860285,0.3301737705]
export function descentProgram(t:number, angles = pitchTable, power = powerTable) {
  return {
    tilt: interpolate(t,pitchTime,angles),
    throttle: interpolate(t,powerTime,[0,.13,.13,1,1,...power])
  }
}
/** Thrust acceleration along the local vertical, the track (west) and
 * across it (north). Pitch and roll turn with the cabin, which may be
 * yawed some degrees left of the track. */
export function thrustAxes(a:number,tilt:number,roll:number,yaw=0){
  const forward=-a*Math.sin(tilt*DEG)*Math.cos(roll*DEG),right=a*Math.sin(roll*DEG)
  const c=Math.cos(yaw*DEG),s=Math.sin(yaw*DEG)
  return {up:a*Math.cos(tilt*DEG)*Math.cos(roll*DEG),west:forward*c+right*s,north:right*c-forward*s}
}
export function descend(p: Orbit, mass: number, throttle: number, tilt: number, roll: number, dt:number, auxiliary=0, yaw=0) {
  const thrust = DPS.thrust * clamp(throttle)
  const flow = thrust/(G0*DPS.isp)
  const loss=(flow+auxiliary)*dt
  const axes=thrustAxes(thrust / (mass-loss*.5),tilt,roll,yaw)
  fly(p,MOON.mu,dt,axes.up,axes.west)
  return { mass: mass-loss, thrust, flow, lateral: axes.north }
}
// The pilot's readings of height and sink rate from takeover to contact,
// in feet and feet per second (Surface Journal 102:43:01 to 102:45:25).
// The rate at the ground is set a little above the report's 1.7 ft/s at
// contact (§5.4), which the engine then reaches as it follows. Two rates were
// called without a height, two seconds after one that had it. Their
// heights, 190 and 148 ft, are inferred from that.
const calledHeight=[0,20,30,40,60,75,100,148,160,190,200,220,250,270,300,330,350,400,540,600,700,750]
const calledSink=[1.8,.5,2.5,2.5,2.5,.5,3.5,5.5,6.5,5.5,4.5,3.5,2.5,1.5,3.5,3.5,4,9,15,19,21,23]
const foot=.3048
/** The recorded sink rate at this height, metres and metres per second. */
export function verticalSpeedFor(h:number) {
  return -foot*interpolate(h/foot,calledHeight,calledSink)
}
export function hoverThrottle(mass: number, tilt = 0, roll = 0) {
  return mass*MOON_G/(DPS.thrust*Math.cos(tilt*DEG)*Math.cos(roll*DEG))
}
