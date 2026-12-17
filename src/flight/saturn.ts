import { EARTH, ROT, atmosphere, fly } from './dynamics.ts'
import type { Orbit } from './dynamics.ts'
import { DEG, G0, clamp, interpolate, mix, smooth } from './math.ts'

import {launchAir} from './launchAir.ts'
import {datum} from './earthFigure.ts'
import {launchWind} from './launchWind.ts'
import {launchPropulsion,restraint,RELEASE,SECO,tank3} from './launchPropulsion.ts'
export {launchAir} from './launchAir.ts'
export {RELEASE,SEP1,RING,ESCAPE,SEP2,SECO,SECO_COMMAND,PARK_INSERTION,STACK,TO_ORBIT,ignition} from './launchPropulsion.ts'
export const TLI = 9856.2
// AS-506 §7.8 reports the command and 239,061 N·s from
// that instant to zero thrust. Linear shutdown with the measured area.
export const TLI_SHUTDOWN=10203.07
const tliExhaust=4211.17594467
export const TLI_MASS = 134_051
export const TLI_FINAL = 63_116
export const TLI_END=TLI_SHUTDOWN+2*239061*(TLI_SHUTDOWN-TLI-1.25)/((TLI_MASS-TLI_FINAL)*tliExhaust-239061)

// Integral of a linearly ramped valve position, from the start of opening to
// complete closure. This avoids propellant drift at time warp and partial steps.
function valve(t: number, open: number, full: number, close: number, shut: number) {
  const area = (shut + close - full - open) / 2
  if (t <= open) return [0, 0]
  if (t < full) return [(t - open)**2 / (2 * (full-open) * area), (t-open) / ((full-open)*area)]
  if (t <= close) return [(t - (open + full)/2) / area, 1 / area]
  if (t < shut) return [1 - (shut-t)**2 / (2*(shut-close)*area), (shut-t) / ((shut-close)*area)]
  return [1, 0]
}
export function stack(t:number,p:number,tuning=PERFORMANCE){
  if(t<TLI){
    const {stage,count,mass,capacity,prop,flow,thrust}=launchPropulsion(t,p,tuning)
    return {stage,count,mass,capacity,prop,flow,thrust}
  }
  const j2 = valve(t,TLI,TLI+2.5,TLI_SHUTDOWN,TLI_END)
  const loss = (TLI_MASS-TLI_FINAL) * j2[0]
  const flow = (TLI_MASS-TLI_FINAL) * j2[1]
  return { mass: TLI_MASS-loss, prop: TLI_MASS-TLI_FINAL-loss, capacity: tank3,
    flow, thrust: flow*tuning[4], count: flow>0?1:0, stage: 3 }
}

// Small residuals from a simultaneous fit to the AS-506 inertial state
// and Mach / peak-pressure observations. Indices are F-1 early boost,
// effective m/s for the four burns, drag factor and late S-II fraction.
// Unrounded values preserve the existing TLI handoff through two orbits.
export const PERFORMANCE = [20.8565407463297, 2993.8834915891157, 4151.456408474303, 4244.597267164744,
  tliExhaust, 0.9144727284925626, 0.013721083840634177]
// Pitch is elevation of the thrust axis above the local horizontal.
export const TIMES=[13.2,30,48,66,83,100,120,135.2,160,204.07,213.2,250,305,350,405,460.62,470,504,548.2,555.57,562.43,580,630,665.15,691.64,699.34]
export const PITCH=[90.0, 87.16543722577755, 77.82698372721623, 64.50622234729992,
  52.03738332525111, 41.841896288777946, 33.200456735500865, 28.5020443601884,
  22.772053529138553, 23.987954113257604, 31.10731766063133, 29.715788666446056,
  25.672092561082334, 21.682329197051153, 17.244355624105953, 13.114682077930475,
  15.26874208666289, 12.108057975368059, 9.063143758541685, 8.98847259835024,
  10.380293757442256, 10.565384514088105, 5.29902217198271, 1.8026929934731368,
  1.248178203651332, 2.7356453434021697]
// Refitted to the same injection state from the higher orbit the vent left
// (venting.ts). The burn pitches lower at first, where it starts 14 km up.
export const INJECTION = [-1.8848042742062228, -4.0858098208538545, 11.10480528759154]
// Shape-preserving Hermite interpolation removes angular-rate jumps
// at the fitted pitch stations. The initial vertical hold has zero slope.
export function pitchProgram(t:number,table=PITCH,injection=INJECTION){
  if(t>=TLI)return interpolate(t,[TLI,TLI+175,TLI_END],injection)
  const n=TIMES.length-1
  if(t<=TIMES[0])return table[0]
  if(t>=TIMES[n])return table[n]
  let i=0
  while(TIMES[i+1]<t)i++
  const duration=TIMES[i+1]-TIMES[i],u=(t-TIMES[i])/duration
  function rate(j:number){
    if(j===0||j===n)return 0
    const a=(table[j]-table[j-1])/(TIMES[j]-TIMES[j-1])
    const b=(table[j+1]-table[j])/(TIMES[j+1]-TIMES[j])
    return a*b<=0?0:2*a*b/(a+b)
  }
  return mix(table[i],table[i+1],u*u*(3-2*u))+duration*u*(1-u)*((1-u)*rate(i)-u*rate(i+1))
}
// Tower clearance. The program commanded 1.25 degrees of yaw from 1.7 to 9.7 s
// (AS-506 table 2-2, SA-507 manual p. 2-20). These are readings of the measured
// attitude in AS-506 figure 11-2, good to about a tenth of a degree.
const yawTimes=[1.7,4,7,10,12.5,15.5,21],yawAngles=[0,.5,1.45,1.05,0,-.4,0]
/** Lean of the stack away from the tower, degrees. */
export function towerYaw(t:number){
  let i=yawTimes.length-1
  if(t<=yawTimes[0]||t>=yawTimes[i])return 0
  while(yawTimes[i]>t)i--
  return mix(yawAngles[i],yawAngles[i+1],smooth(yawTimes[i],yawTimes[i+1],t))
}
// The lean also points the thrust. Integrate its sideways part over the manoeuvre,
// then coast. Crossrange is outside the planar orbit solver, so this only moves the pad.
const driftStep=.1,liftoffThrust=11.8 // m/s², 33.6 MN on 2,850 t
const drift=(()=>{
  const track=[0]
  let speed=0
  for(let t=0;t<yawTimes[yawTimes.length-1];t+=driftStep){
    speed+=liftoffThrust*Math.sin(DEG*towerYaw(t))*driftStep
    track.push(track[track.length-1]+speed*driftStep)
  }
  return {track,speed}
})()
/** Distance moved away from the tower by the lean, metres. */
export function towerDrift(t:number){
  const x=Math.max(0,t)/driftStep,last=drift.track.length-1
  if(x>=last)return drift.track[last]+drift.speed*(x-last)*driftStep
  const i=Math.floor(x)
  return mix(drift.track[i],drift.track[i+1],x-i)
}
// AS-506 tables 4-2, 4-3 and 4-5. Radius above a mean sphere is
// the common flight-state altitude convention. For map distance use
// the measured cross-track component and the local geocentric radius.
const crossTimes=[0,135.2,161.63,162.3,460.62,548.22,549,699.34]
const sideways=[0,5.4,12.6,12.8,111.9,174.1,174.7,274.3]
const latitudeTimes=[0,162.3,549,709.34]
const correction=[28.608389,28.865,31.883,32.672].map(a=>datum(a*DEG))
export function projectedArc(s:Orbit,t:number){
  const cross=interpolate(t,crossTimes,sideways)/Math.max(1,s.v)
  const radius=s.r+interpolate(t,latitudeTimes,correction)
  return Math.sqrt(Math.max(0,1-cross*cross))*s.r/radius
}
export function ascent(s: Orbit, time: number, dt: number, trim = 0, table = PITCH, tuning = PERFORMANCE, injection = INJECTION) {
  const t = time + .5*dt
  const h = s.r - EARTH.radius
  const air = t<SECO ? launchAir(h) : atmosphere(h)
  const wind = launchWind(h)
  const engine = stack(t, air.p, tuning)
  const pitch = pitchProgram(t,table,injection) + trim
  const thrust = (engine.thrust-restraint(t)) / engine.mass
  const vx = s.v - ROT*s.r - wind.along
  const speed = Math.hypot(vx, s.u, wind.cross)
  const mach = speed/air.sound
  const q = .5 * air.rho * speed**2
  const cd = interpolate(mach, [0,.7,.95,1.15,1.5,2,3,5,9],[.32,.34,.48,.57,.48,.4,.31,.24,.21])
  const drag = q * cd * (tuning[5] + .009*trim*trim) * 79.46 / engine.mass
  const k = speed>0 ? drag/speed : 0
  const ar = thrust * Math.sin(DEG*pitch) - k*s.u
  const at = thrust * Math.cos(DEG*pitch) - k*vx
  if(t>=RELEASE){
    const angle=s.theta
    fly(s,EARTH.mu,dt,ar,at)
    if(t<SECO)s.theta=angle+(s.theta-angle)*projectedArc(s,t)
  }
  return { ...engine, pitch, q, mach, g: t<RELEASE?1:Math.hypot(ar,at)/G0, drag }
}
