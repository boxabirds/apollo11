import {localDatum} from './lunarGravity.ts'
import { fly, MOON, MOON_G, type Orbit } from './dynamics.ts'
import { clamp, DEG, G0, interpolate } from './math.ts'
import { LB } from './transfer.ts'

// Mission report §§5.3, 9.8, 9.13 and table A-I. The guided descent fit
// uses an effective thrust and exhaust velocity over the full duty cycle.
// The gauge counts accessible propellant to first oxidizer starvation.
// Of 770 lb left after landing, 96 were in the manifolds and only about
// 435 could support the report's estimated 50 more seconds of hover.
export const DPS = { thrust:43354.6565, isp:300.1964849882, initial:33401.6*LB,
  beforeDOI:33669.6*LB, fuel:(18184-335)*LB }
// Apollo 11 press kit p. 110. Above the throttleable region the engine
// goes to the fixed-throttle position. The controller can request less.
export const throttleBand={minimum:1050*LB*G0/DPS.thrust,maximum:6300*LB*G0/DPS.thrust}
export const dpsAuxiliary = (t:number)=>({
  // RCS use was about 95 lb in powered descent, 51 in the manual phase.
  // Smooth the remaining 7.4 lb discrepancy in the consumables ledger.
  jets:LB*(t<P66?44/P66:51/(754.8-P66)),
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
export const P64 = 507
export const P66 = 617
// Table 5-III altitude over the planned local DEDA reference, in metres.
// Ignition speed and flight-path angle are now integrated from DOI.
export const PDI = 49376*.3048
export const SURFACE_V = -MOON.omega*localDatum
// Local axes are west (X), up (Y) and north (Z). A 180-degree turn
// around the thrust axis brings the +Z window from nadir to sky. Start
// near 45,900 ft and ramp up to the observed four degrees per second.
export const landingYaw=Math.PI/2
export function descentYaw(sincePDI:number){
  const t=clamp(sincePDI-214,0,49),ramp=4
  const triangular=(v:number)=>.5*v*v/ramp
  const sweep=t<ramp?triangular(t):t<45?t-ramp*.5:45-triangular(49-t)
  return -landingYaw+4*DEG*sweep
}
export const pitchTime = [0, 26, 120, 230, 320, 386, 440, 507, 550, 595, 617]
// P63 braking, P64 approach. Positive tilt is retrograde.
// Piecewise commands, fitted through the high-gate altitude and sink
// rate, terminal handover state and landing mass (docs/audit/landing.md).
export const pitchTable = [89.6796878305,89.1003359544,84.4934041152,78.2840968851,71.0757678711,66.8379631704,57.2638058023,48.2725594669,42.7719569486,26.0104331178,11.1620114723]
export const powerTable = [0.6036280716,0.6010118894,0.5939554149,0.5280964559,0.3722245764,0.3182892695]
export function descentProgram(t:number, angles = pitchTable, power = powerTable) {
  return {
    tilt: interpolate(t,pitchTime,angles),
    throttle: interpolate(t, [0, .45, 26, 27, 386, 387, 440, 507, 550, 595, 617],
      [0,.13,.13,1,1,...power])
  }
}
export function descend(p: Orbit, mass: number, throttle: number, tilt: number, roll: number, dt:number, auxiliary=0) {
  const thrust = DPS.thrust * clamp(throttle)
  const flow = thrust/(G0*DPS.isp)
  const loss=(flow+auxiliary)*dt
  const a = thrust / (mass-loss*.5)
  const ar = a*Math.cos(tilt*DEG)*Math.cos(roll*DEG)
  const at = -a*Math.sin(tilt*DEG)*Math.cos(roll*DEG)
  fly(p,MOON.mu,dt,ar,at)
  return { mass: mass-loss, thrust, flow, lateral: a*Math.sin(roll*DEG) }
}
export function verticalSpeedFor(h:number) {
  return -interpolate(h,[0,2,8,20,50,125,200],[.514,.526,.58,.69,.855,1.24,2.4])
}
export function hoverThrottle(mass: number, tilt = 0, roll = 0) {
  return mass*MOON_G/(DPS.thrust*Math.cos(tilt*DEG)*Math.cos(roll*DEG))
}
