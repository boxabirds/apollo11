import {distributeDamping,initFirings,jetFlow,rollChannel} from './cmControl.ts'
import { EARTH, type Orbit } from './dynamics.ts'
import { clamp, DEG, smooth, interpolate, angle } from './math.ts'
import { CM, LB } from './transfer.ts'
import { initAvcoat, type HeatProfile, initProfile, faceLoss, heatFace } from './entryThermal.ts'
export { conduct, heatFlux } from './entryThermal.ts'
import { enter, entryFix, entryOrbit, entryGamma, motionStep, parachuteArea, vehicleMass,
  drogueAlt, releaseDelay, drogueDelay, pressureAltitude } from './entryMotion.ts'
import type { State } from './state.ts'
import type { Hang } from './hang.ts'
import type { Mission } from './mission.ts'
export { EI, drogueAlt, entryOrbit, entrySpeed, entryGamma, canopy, mainAlt, pressureAltitude } from './entryMotion.ts'

// The switch names denote nominal pressure altitudes. Apollo 8 entry
// reconstruction table 3.4-2 gives an uncertainty band of 9700–11900 ft
// for the main event. Fit within this interval to the Apollo 11 elapsed
// time. The onboard tape recorder was unavailable (report §7.5).
export const mainSwitch=11057*.3048
export const recoveryTrack=51.3*DEG

/** The swing under the parachutes comes with the first of them. */
export function initShield():ReturnType<typeof newShield>&{hang?:Hang} { return newShield() }
function newShield() {
  return { ...initAvcoat(),profile:null as HeatProfile|null, peakG:0, drogue:-1, mains:-1, bank:0, q:0, g:0, speed:0, mach:0, blackout:false,
    nav:enter(entryOrbit()), alpha:160.06, gamma:entryGamma, heading:entryFix.hdg, cover:-1, elapsed:0,
    mass:CM, firings:initFirings(), rollRate:0, rollFuel:0, damperFuel:0, dumped:0, canopyArea:0, plasma:0, distance:0, switchAt:-1,
    circularAt:-1, entryGAt:-1, secondG:0, track:entryFix.hdg, program:63 }
}
export type Shield = ReturnType<typeof initShield>


/** The planar solver did not store geodetic motion or the chute timers.
 * Re-fly just the current phase to the previous progress on the new path,
 * preserving crew activity, scores and consumables from earlier phases. */
export function migrateEntry(s:State,start:typeof Mission.start){
  s.heat.firings??=initFirings()
  if(s.heat.nav&&s.heat.virgin&&s.heat.rollRate!=null){
    // A single-column checkpoint already in flight has no off-axis
    // history. Preserve its mass and wall state. New entries use all five.
    if(s.heat.removed==null){
      const old=s.heat as Shield&{vaporized?:number}
      Object.assign(old,{...initAvcoat(),...old,profile:null,removed:old.vaporized??0})
      delete old.vaporized
    }
    return
  }
  const p=s.phase
  if(p==='splash'||p==='complete'){
    const old=s.heat
    const sh=s.heat={...initShield(),...old,profile:null}
    sh.nav={lat:13.30*DEG,lon:-169.15*DEG,h:0,n:0,e:0,u:0}
    sh.track=sh.heading=recoveryTrack
    sh.elapsed=Math.max(0,(s.stats.waterAt||s.time)-s.entryAt)
    sh.mass=10873*LB
    return
  }
  // Legacy 20-node shield arrays cannot be mixed into the new 49-node
  // material grid. Before EI the virgin shield is the correct state.
  s.heat=initShield()
  if(!['depart','inward','service','orient','entry','drogue','mains'].includes(p))return
  const replay=start(p,'easy',s.flag)
  const next=replay.s
  if(p==='orient'&&s.shield)replay.act()
  if(p==='inward'&&s.leg){next.order=true;replay.expedite()}
  const end=next.target?Math.min(next.time+Math.max(0,s.age-next.age),next.target-.1):next.time+Math.max(0,s.age)
  const armed=s.order||s.level==='easy'
  while(next.running&&next.phase===p&&!next.failure&&next.time<end-1e-6){
    const alt=next.orbit.r-EARTH.radius
    if(p==='entry'&&(armed?next.heat.cover>=0:alt<9600))break
    if(p==='drogue'&&(armed?pressureAltitude(alt)<mainSwitch+10:alt<4100))break
    if(p==='mains'&&alt<1)break
    replay.step(Math.min(p==='inward'?600:1/60,end-next.time))
  }
  const state=next.phase===p&&!next.failure?next:start(p,'easy',s.flag).s
  for(const key of ['orbit','path','age','time','leg','target','telemetry','smRcs','sps','burn','burnMass',
    'entryAt','heat','mcc','signal','trim','trimTarget','transferOrigin','departureAngle'] as const)Object.assign(s,{[key]:state[key]})
}

// EI-relative bank history fitted to the mission-report end conditions,
// the crew's two load peaks and the observed shallow skip. Positive bank
// tilts lift to the left. No recorded time series survived to replay.
const times=[0,28,45,65,89,110,128,153,192,239,288,324,345,360,376,411,453,486]
const banks=[0.0,0.0,-23.831576,-27.40896,35.019112,131.550759,112.62943,-3.935404,
  -47.878667,-60.346277,-66.006918,-91.052914,-96.576468,-64.485373,-52.082977,-84.347798,-87.346845,-81.618268]
export function entryBank(_s:Orbit, sh:Shield) {
  // Guidance commands lead the response of the predictive roll DAP.
  return sh.elapsed<28-1e-6?0:interpolate(sh.elapsed+6.997867,times,banks)
}

// One active channel during entry (report §8.7.2). Mass properties
// from A-I, nominal jet data from R-537 table 6.4. The damper duty
// is calibrated to the total CM propellant in report section 8.11.2.
export const entryPropellant=(245.9-11.9)*LB
export function bankStep(sh:Shield,target:number,dt:number,manual=false){
  if(dt<=0)return sh.bank
  const available=(123.2-11.9)*LB-sh.rollFuel-sh.damperFuel
  if(sh.switchAt>=0||available<=0){
    sh.rollRate*=Math.exp(-dt*.9)
    return sh.bank+sh.rollRate*dt
  }
  const error=angle((target-sh.bank)*DEG)/DEG
  const time=available/jetFlow
  const motion=rollChannel(sh.firings,sh.rollRate,sh.speed>304.8?error:0,dt,sh.elapsed,time,manual)
  sh.rollRate=motion.rate
  sh.rollFuel+=jetFlow*motion.used
  const damp=Math.min(time-motion.used,.3374*sh.q/(sh.q+8000)*dt)
  distributeDamping(sh.firings,damp,sh.elapsed)
  sh.damperFuel+=jetFlow*damp
  return sh.bank+motion.angle
}

export function updateMass(sh:Shield){
  const spent=sh.rollFuel+sh.damperFuel
  // After full main inflation all jets except the two positive-pitch
  // jets expend residual propellant (Block II handbook, pp. 2.5-39–40).
  sh.dumped=Math.min(entryPropellant-spent,10*jetFlow*Math.max(0,sh.mains-13))
  sh.mass=vehicleMass(sh.cover,sh.drogue,sh.mains,spent+sh.dumped+faceLoss(sh),!sh.profile)
}

export function beginEntry(o:Orbit,sh:Shield,fix=entryFix){
  sh.profile=initProfile()
  sh.nav=enter(o,fix)
  entryStep(o,sh,0,0)
}

// Interpolate local angular errors. Interpolating absolute bearings
// would flip the view when the dying ground vector crosses ±180°.
function stableBearing(previous:number,bearing:number,weight:number,dt:number){
  const turn=weight*angle(bearing-previous)+(1-weight)*angle(recoveryTrack-previous)
  const limit=2*DEG*dt
  return previous+(dt>0?clamp(turn,-limit,limit):turn)
}

export function entryStep(s:Orbit,sh:Shield,dt:number,bank:number) {
  const p=sh.nav
  updateMass(sh)
  sh.canopyArea=parachuteArea(sh.drogue,sh.mains)
  const r=motionStep(p,dt,(sh.bank+bank)*.5,sh.mass,sh.canopyArea)
  s.r=EARTH.radius+p.h
  s.u=p.u*Math.cos(r.tilt)-p.n*Math.sin(r.tilt)
  s.v=Math.hypot(p.n*Math.cos(r.tilt)+p.u*Math.sin(r.tilt),p.e+r.spin)
  s.theta+=dt*r.theta
  sh.distance+=dt*r.track
  sh.elapsed+=dt
  sh.bank=bank
  sh.alpha=r.alpha
  sh.gamma=Math.atan2(p.u,r.vh)
  // Keep a common frame as horizontal airspeed approaches zero. This
  // avoids a spurious camera spin as the CM settles into the trade wind.
  sh.heading=stableBearing(sh.heading,Math.atan2(r.ve,r.vn),smooth(95,370,r.vh),dt)
  const azimuth=Math.atan2(p.e+r.spin,p.n*Math.cos(r.tilt)+p.u*Math.sin(r.tilt))
  sh.track=stableBearing(sh.track,azimuth,smooth(18000,42500,p.h),dt)
  sh.q=r.q
  sh.speed=r.speed
  sh.mach=r.mach
  sh.g=r.load
  sh.peakG=Math.max(sh.peakG,r.load)
  if(sh.entryGAt<0&&r.load>=.05)sh.entryGAt=sh.elapsed
  if(sh.circularAt<0&&Math.hypot(s.u,s.v)<Math.sqrt(EARTH.mu/s.r))sh.circularAt=sh.elapsed
  if(sh.circularAt>=0&&sh.elapsed>210&&sh.drogue<0)sh.secondG=Math.max(sh.secondG,r.load)
  sh.program=sh.entryGAt<0?63:sh.circularAt<0?64:
    sh.program!==67&&(sh.elapsed-sh.circularAt<35||p.u>0)?65:67
  heatFace(sh,r.rho,r.speed,r.airTemp,r.mach,180-r.alpha,dt,255+35*(1-smooth(1000,9000,p.h)))
  // A density × activation proxy for signal attenuation, fitted to the
  // S-band blackout estimates. Visible plasma outlasts loss of carrier.
  sh.blackout=r.rho*Math.exp(2.7054e8*(1/10692**2-1/Math.max(1,r.speed**2)))>4.1e-7
  sh.plasma=smooth(8000,220000,sh.heat)*smooth(2700,4800,r.speed)
  if(sh.cover>=0)sh.cover+=dt
  if(sh.drogue>=0)sh.drogue+=dt
  if(sh.mains>=0)sh.mains+=dt
}

// Pressure-switch closure latches the sequencer. Jettison and mortar
// firing are separate physical events with a short free-flight interval.
export function recoveryEvent(sh:Shield,armed:boolean){
  const h=pressureAltitude(sh.nav.h)
  if(sh.drogue<0){
    if(armed&&h<=drogueAlt&&sh.switchAt<0)sh.switchAt=sh.elapsed
    if(sh.switchAt>=0&&sh.cover<0&&sh.elapsed-sh.switchAt>=releaseDelay-1e-7)sh.cover=0
    if(sh.cover>=drogueDelay-1e-7)return 'drogue'
  }else if(sh.mains<0&&armed&&h<=mainSwitch)return 'mains'
}
