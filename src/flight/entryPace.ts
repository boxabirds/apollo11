import { drogueAlt, mainSwitch, pressureAltitude } from './entry.ts'
import { releaseDelay, drogueDelay } from './entryMotion.ts'
import { gentleness } from './pace.ts'
import type { State } from './state.ts'

// Flight seconds to rate, as in pace.ts. The fixed bound keeps a low-frame-
// rate display from stepping straight over the small deployment intervals.
const steepest=6
const hurry=2.4 // a player who skips ahead wants it over with
const eased=(fast:boolean)=>(top:number,seconds:number,wall:number,base=1)=>
  Math.min(top,base+Math.min(steepest,gentleness*(fast?hurry:1)/wall)*Math.max(0,seconds))

// Distance outside an event that should be shown at the given speed.
const around=(t:number,a:number,b:number)=>Math.max(a-t,t-b,0)

export function entryPace(s:State,fast=false){
  const ramp=eased(fast),phase=s.phase,t=s.age,remaining=s.target-s.time
  const medium=s.level==='medium', scale=fast?2.25:medium?.78:1
  if(phase==='orient'){
    if(!s.shield)return 1
    const since=s.approvedAt?s.time-s.approvedAt:t
    const top=146*scale
    // Track separation, then keep the slew readable before accelerating
    // the long approach. Ease back to real time before crossing 400 kft.
    return Math.min(ramp(top,Math.min(t-(fast?2:8),since-1),1.7),
      ramp(top,since-88,1.25,Math.min(top,21*scale)),
      ramp(top,remaining-35,1.9,Math.min(top,16*scale)),
      ramp(top,remaining-(fast?.22:1.2),5.7))
  }
  if(phase!=='entry'&&phase!=='drogue'&&phase!=='mains')return 0
  const h=s.heat,alt=h.nav.h,sink=Math.max(1,-h.nav.u)
  const opening=fast?.78:.54
  if(phase==='entry'){
    if(h.switchAt>=0){
      // A real 0.4 s delay precedes cover release. The drogues have
      // their own mortars 1.6 s later. Keep both events visible.
      const since=h.elapsed-h.switchAt
      return ramp(fast?1.35:.87,Math.min(since-1.09,releaseDelay+drogueDelay-since),.51,opening)
    }
    const top=32*scale
    const close=(pressureAltitude(alt)-drogueAlt)/(.948*sink)
    const arm=!medium?top:s.order?ramp(top,s.time-s.approvedAt-.2,1.45):ramp(top,(alt-9700)/sink,2.2)
    const steering=top/Math.hypot(1,h.rollRate*top/(fast?85:45))
    const pulse=Math.min(around(t,75,88),around(t,378,398))
    return Math.min(arm,steering,ramp(top,t-(fast?.22:1.35),1.62),
      ramp(top,pulse,.92,9*scale),ramp(top,close-1.2,2.6),ramp(top,close,.51,opening))
  }
  if(phase==='drogue'){
    const top=7.7*scale
    const close=(pressureAltitude(alt)-mainSwitch)/(.948*sink)
    const arm=!medium?top:s.order?ramp(top,s.time-s.approvedAt-.2,1.15):ramp(top,(alt-4260)/sink,1.43)
    return Math.min(arm,ramp(top,t-.69,.94,opening),
      ramp(top,t-(fast?1.2:1.63),1.31,.92),
      ramp(top,around(t,10.3,11.46),1.16,fast?1.86:1),
      ramp(top,close-.53,1.67),ramp(top,close,.62,opening))
  }
  // Pilot chutes, line stretch, first inflation, then both disreefings.
  // The long steady descent can run much faster. Slow again using actual
  // height and vertical velocity so a late manual release still works.
  const top=65*scale,reef=fast?1.75:1
  const water=alt/sink
  return Math.min(
    ramp(top,t-.7,1.12,opening),ramp(top,t-(fast?2.14:2.94),1.4,.85),
    ramp(top,around(t,7.28,8.59),1.4,reef),
    ramp(top,around(t,11.23,13.42),1.4,reef),
    ramp(top,t-13.42,2.66,fast?2:1.22),
    ramp(top,water-16,2.88,7.3*scale),
    ramp(top,water-(fast?2:4.3),8.26))
}
