import {job} from './fieldwork.ts'
import {overview,firstCut,cycle} from './bulk.ts'
import type {State} from './state.ts'
import {GET} from './transfer.ts'
import {directedRate,onTrueClock,recordTime} from './trueClock.ts'
import {angle,DEG} from './math.ts'
import {horizon,lunarDirection,lunarTrack,skyPositions} from './lunar.ts'
import {attitude,events,releaseTime,turning,turnRate} from './rendezvous.ts'
import {turnEnd,inspectTime} from './docking.ts'
import {SEP2,TLI_END} from './saturn.ts'
import {faceUp,P64,TAKEOVER} from './eagle.ts'

// Flight seconds to the feature of interest. The rate grows in proportion
// to the distance, so each second on the wall multiplies it by the same
// factor. A change from 100x to 1x looks as even at its end as at its start.
// The integrator continues to run its normal fixed powered-flight steps.
export const gentleness=2.2 // e-foldings in one nominal ramp time
export const ramp=(limit:number,seconds:number,wall=1.6,base=1)=>
  Math.min(limit,base+gentleness*Math.max(0,seconds)/wall)
const pass=(limit:number,since:number,left:number,wall=1.65,base=1)=>
  ramp(limit,Math.min(since,left),wall,base)
// Eastbound Atlantic coast crossing through Columbia's left window.
// Keep this nominal GET cue independent of the chosen camera.
export const coastCrossing=1226
export const coastWindowRate=8
/** Screen seconds for the camera to go through a spacecraft window. */
export const windowPass=3.4
// Screen seconds looking out from the seat, between the passes in and out.
const coastWatch=2.1
export const coastWindowSeconds=windowPass+coastWatch
export const coastWindowHalf=coastWindowSeconds*coastWindowRate/2
// Armstrong in Eagle after the walk, with his helmet off, as Aldrin photographed him
// (AS11-37-5528). The record has no time for the picture. They took their helmets off to
// eat, and had finished by 113:17:52. The time here is an estimate.
const hour=3600,minute=60
export const restAt=112*hour+30*minute
const look=11            // s that the camera stays with him
const settling=1.05      // s on the wall for one ramp of the clock, as on the rest of the stay
/** The camera goes out again from here, seconds after `restAt`. All of it is in real time. */
export const leaving=windowPass+look
export const restSeconds=leaving+windowPass
/** Seconds into the scene, in the hours between the walk and the ascent. */
export const restTime=(s:State)=>s.phase==='return'?s.time-restAt:NaN
/** The clock runs down to real time before the scene, and up again after it. */
export const restRate=(t:number,limit:number)=>ramp(limit,Math.max(restAt-t,t-restAt-restSeconds),settling)
// Geometric half-disk crossings from scripts/audit-lighting.mjs.
// Slant extinction shifts the brightest colour changes several
// seconds toward the day side. Keep those inside the slower pass.
export const lastSunset=7925.08
export const firstLight=10108.32
export const firstEarthrise=274533
export const descentSunrise=365913.5 // Mean-radius horizon.
// Fixed presentation cue at nominal half illumination over the LOLA
// ridge. Pacing remains independent of device detail and map loading.
export const ridgeSunrise=365927.5
export const splitAt=362392.9
// In the Moon's shadow on the way out. Armstrong at 073:17:24 called this view
// "worth the price of the trip" (Flight Journal). The crossing slows to a
// fixed rate for a fixed time there, then closes on the Moon in view of the ship.
export const shadowAt=73*3600+17*60+24
export const shadowRate=24,shadowSeconds=6,closingSeconds=5
export const shadowStart=shadowAt-shadowRate*shadowSeconds/4
export const shadowEnd=shadowStart+shadowRate*shadowSeconds

// Estimate flight time to the solar limb from the actual orbit. Keep
// several display frames across the Sun's 0.53° diameter even on a
// compressed coast, without widening the physical penumbra.
function daylight(s:State,limit:number,fast:boolean){
  const o=s.orbit
  const y=lunarDirection(lunarTrack(s),skyPositions(s.time).sun)[1]
  const arc=Math.abs(Math.asin(y)-Math.asin(horizon(o.r)))
  const seconds=arc*o.r/Math.max(1,o.v)
  return ramp(limit,seconds-6,.73,Math.min(limit,fast?25:11.5))
}

// Keep the two camera slews short in orbital angle. At ordinary
// automatic speed each has 2.5 s to travel from metres to megametres.
// The centre of each map interval still follows the fast coast clock.
export const mapTurn=315
export function orbitWindow(s:State){
  const link=s.phase==='link'&&s.order
  const departing=s.phase==='tei'&&s.leg===3
  if(!link&&!departing&&(s.phase!=='orbit'||s.leg===1))return
  const a=link?s.time-s.age+634:departing?GET.finalSep+21:s.leg===0?firstEarthrise+750:GET.loi2+38
  const b=s.target-(link?700:departing?1190:s.leg===0?550:2800)
  if(b-a>2*mapTurn)return {a,b}
}

/** Adaptive clock used by the live flight. A pilot-selected rate takes
 * precedence, apart from the existing landing and staging guardrails. */
export function adaptive(s:State,fast=false,autoPlay=false){
  const rate=baseRate(s,fast,autoPlay)
  const window=orbitWindow(s)
  if(!window||rate<=126||s.level==='hard'&&!autoPlay)return rate
  const {a,b}=window,t=s.time
  // Rejoining the map after a fixed speed needs the same short slew
  // as its first appearance. Otherwise Adaptive can fly several orbits
  // during the two seconds between the tracking shot and the map.
  const resume=s.lastFixedOrbit
  const start=resume>=a&&resume<=t?resume:a
  const edge=Math.max(a-t,Math.min(t-start-mapTurn,b-t-mapTurn),t-b)
  return Math.min(rate,ramp(rate,edge,fast?.42:.84,fast?219:126))
}
function baseRate(s:State,fast:boolean,autoPlay:boolean){
  const p=s.phase,age=s.age,left=s.target-s.time,t=s.time,leg=s.leg
  if(p==='eva'&&onTrueClock(s.astronaut)&&(s.level!=='hard'||autoPlay))return s.astronaut.pilotWalk?1:directedRate(recordTime(s))*(fast?2:1)
  const easy=s.level==='easy'
  const scale=easy?1:.68
  const speed=(rate:number)=>rate*(fast?2.8:scale)
  const start=fast?.3:2.2
  const end=fast?.23:1.13
  const wall=fast?.81:1.72
  if(p==='eva'&&s.astronaut.work===job.bulk&&!s.astronaut.staging){
    // The first and last scoop are visible at 1×. Remain overview-wide
    // for the intervening traverses. Manual rates bypass this function.
    const t=s.astronaut.workAt
    const left=easy?overview(t):Math.min(overview(t),Math.abs(t-firstCut-10*cycle-5.12)-7.06)
    // Allow the director to establish a wide shot before accelerating.
    // This short shoulder also decelerates ahead of the middle prompt.
    return left<1.71?ramp(1.31,left,1.472):ramp(speed(26),left-1.71,1.76,1.31)
  }
  if(p==='park'){
    if(!s.order&&!fast)return 1
    const elapsed=s.approvedAt>0?t-s.approvedAt:age
    const solarEdge=Math.min(Math.abs(t-2619.73),Math.abs(t-4863.35),Math.abs(t-lastSunset+6))
    return Math.min(pass(speed(785),elapsed-1,left-1,wall),
      ramp(speed(785),solarEdge-10.5,1.05,fast?16:8),
      (easy||autoPlay)&&!fast?ramp(speed(785),Math.abs(t-coastCrossing)-coastWindowHalf,1.04,coastWindowRate):Infinity)
  }
  if(p==='tli'){
    if(s.manualInjection)return easy?5:3
    const top=speed(24)
    return Math.min(pass(top,age-start,left-end,wall),
      ramp(top,Math.abs(t-firstLight-3)-7.5,1.22,fast?6:3.5))
  }
  if(p==='separate')return pass(speed(146),age-start,left-end,wall)
  if(p==='extract')return pass(speed(392),age-2,left-end,wall)
  if(p==='transpose'&&s.docking.roll>0)return pass(speed(14),age-(fast?.9:3.66),turnEnd-age-.43,wall)
  if((p==='transpose'||p==='dock')&&s.docking.auto&&s.docking.contactAge<0){
    // Close slowly enough to see the probe seat. Reversing away from
    // the port accelerates time again without crossing a step threshold.
    const gap=s.docking.range
    const top=speed(p==='dock'?11.6:17)
    // Take up speed from real time too, whenever the crew starts to close.
    const since=p==='dock'?age:age-turnEnd
    return Math.min(top,ramp(top,since,wall),ramp(top,gap*6,5.32,1.05),1.3+gap*1.55)
  }
  if(p==='capture'||p==='depart'||p==='rise'){
    const top=speed(p==='rise'?22:24)
    const limit=pass(top,age-(p==='rise'&&!fast?5.5:start),left-end,wall)
    return p==='rise'?Math.min(limit,ramp(top,age-24,wall,fast?12:4.6)):limit
  }
  if(p==='rendezvous'&&s.encounter){
    // The ascent stage rolls into attitude before each firing. Give
    // the short course corrections enough screen time for a visible
    // pair of jets even when the coast spans thousands of seconds.
    const since=leg?t-events[leg-1]:age
    const top=speed([625,831,681,575,112,98][leg])
    let rate=pass(top,since-(leg?.11:start),left-.33,wall)
    for(const pulse of s.encounter.pulses){
      const away=Math.max(pulse.begin-t,t-pulse.end)
      if(away>top*wall)continue
      const burn=Math.max(1,Math.min(15,(pulse.end-pulse.begin)/(fast?1.37:2.8)))
      rate=Math.min(rate,ramp(top,away-.12,fast?.31:.8,burn),burn+8*Math.max(0,away-.1))
      if(t<pulse.begin&&leg<4)rate=Math.min(rate,ramp(top,pulse.begin-t-116,1,speed(78)))
    }
    if(leg===4)rate=Math.min(rate,ramp(top,Math.max(460096-t,t-460277),.84,speed(29)))
    if(leg===5)rate=Math.min(rate,ramp(top,t-turning.settled,1.24,speed(28)))
    // The flight computer can slew nearly 180° before a burn. Limit
    // apparent angular velocity, preserving the actual attitude law.
    const turn=Math.hypot(Math.abs(angle(attitude(s,t+1)-attitude(s,t-1)))/2,turnRate(s,t))
    rate/=Math.hypot(1,turn*rate/((fast?92:55)*DEG))
    return Math.max(1,daylight(s,rate,fast))
  }
  if(p==='landed'||p==='return'){
    const rate=pass(speed(p==='landed'?8250:11000),age,left,fast?.4:1.05)
    return p==='return'&&(easy||autoPlay)&&!fast?restRate(t,rate):rate
  }
  if(p==='link')return pass(speed(1160),age-.64,left-1,wall)
  if(p==='tei'){
    if(!leg)return pass(speed(10.8),age-(fast?.53:2.4),left-.25,wall)
    if(leg===1)return pass(speed(388),age-releaseTime-.12,left-1,wall)
    if(leg===2)return pass(fast?3.17:easy?2.22:1.46,t-GET.finalSep,left,wall)
    const top=speed(4740)
    const rate=Math.min(pass(top,t-GET.finalSep-8.6,left-.94,wall),ramp(top,left-815,.91,speed(431)))
    return left<1600?daylight(s,rate,fast):rate
  }
  if(p==='orbit'){
    if(leg===1)return pass(fast?6:2.9,t-GET.loi2-start,left-end,1)
    if(leg===2){
      const rate=Math.min(pass(speed(6270),t-GET.loi2-17,left-2,wall),ramp(speed(6270),left-2800,1.2,speed(646)))
      return left<3400?daylight(s,rate,fast):rate
    }
    const rise=firstEarthrise
    const top=speed(158),post=speed(1600)
    const light=ramp(top,Math.abs(t-rise)-18,1.54,fast?19:8)
    const after=t>rise+445?ramp(post,t-rise-445,1.42,top):light
    const frame=ramp(post,Math.max(rise-295-t,t-rise-418),1,speed(62))
    return Math.min(ramp(post,left-1.65,wall),t<=rise?ramp(top,age-1.1,wall):post,after,frame)
  }
  if(p==='undock'&&s.gear){
    if(leg===1)return daylight(s,Math.min(pass(speed(505),t-GET.undock-inspectTime-1,left-1.5,wall),
      ramp(speed(505),Math.max(splitAt-666-t,t-splitAt-36),1,speed(137)),
      ramp(speed(505),Math.abs(t-GET.doi+437)-271,1.22,speed(96))),fast)
    return pass(speed(14),age-3.4,inspectTime-age-.5,wall)
  }
  if(p==='doi')return pass(fast?9:3.45,age-start,left-end,wall)
  if(p==='low'){
    const top=speed(298)
    // Hold the second limb crossing long enough to see Earth emerge,
    // then give the director time to round Eagle into the braking shot.
    return Math.min(pass(top,age-1,left-1,wall),ramp(top,Math.abs(t-ridgeSunrise)-6,wall,fast?12:5),
      ramp(top,left-1024,1.35,speed(112)))
  }
  if(p==='splash'){
    const b=s.sea
    if(b.stableAt>=0||b.pumpAt<0)return 1
    return pass(fast?5.25:1.83,b.elapsed-b.pumpAt-1.2,(b.pitch-1.47)*12,1.68)
  }
  if(p==='brake'){
    const top=speed(20)
    const rotation=Math.max(faceUp.start-age,age-faceUp.end)
    return Math.min(pass(top,age-start,P64-age-1,wall),ramp(top,rotation,wall,fast?13:6.4))
  }
  if(p==='final'&&easy&&!s.descent.manual&&!s.descent.pilot){
    const remaining=(s.descent.h-31)/Math.max(.6,-s.orbit.u)
    return pass(2.85,age-3,remaining,2.8)
  }
  if(p==='approach')return pass(speed(7.1),age-.86,TAKEOVER-P64-age-1.5,wall)
  if(p==='sii')return pass(speed(19),age-start,SEP2-t-end,wall)
  if(p==='sivb')return pass(speed(10),age-start,left-end,wall)
  if(p==='sic')return pass(speed(10),t-(fast?2:11),left-end,wall)
  if(p==='outward'&&age<14&&t>TLI_END)return fast?6:pass(1.8,age-2,14-age)
  return 0
}
