import {job} from './jobs.ts'
import {exchanges,inspectingEagle,setCamera,takeCamera} from './inspection.ts'
import {firstClearance} from './firstStep.ts'
import {clamp} from './math.ts'
import type {State} from './state.ts'
import type {Errand,Spot} from './errands.ts'

// The silver 70 mm Hasselblad EL Data Camera. Lunar Surface Journal:
// it came down on the conveyor once the commander had unhooked himself,
// about 109:26, and he "hooked it up" on his chest controller before the
// contingency sample (1969 debrief, quoted at 109:32:26). He put it on the
// equipment table for the bulk sample (110:12:32). At 110:24:35 the pilot
// took it from there, photographed his bootprints with it in his right
// hand (errands.ts). The inspection has two direct passes and a return
// via the table. See docs/audit/surface-record.md for the uncertainty.
export const lineDown=[1.2,4.4] as const
export const mountAfter=[4.4,6.6] as const
const setDown=[.3,2.3] as const
export const lastSetDown=[8.45,9.85] as const
// Seconds into the pilot's own camera stops (Errand.t, errands.ts).
export const pilotTake={reach:[.3,1.1],close:[1.1,1.4],lift:[1.4,2.6],release:[2.4,3]} as const
export const pilotShoot={raise:[.6,1.4],lower:1.1} as const
export const pilotMount=[5.4,7.4] as const
// The right boot goes forward, presses into the soil and comes back.
export const pilotPrint={out:[.3,.9],back:[1.6,2.2]} as const
// Fraction of a direct pass when the commander's glove engages and the pilot's releases. Where the
// hands themselves are known, each waits for the other (film.ts, pilotCamera.ts).
export const handOver={commander:[.2,.28],pilot:.28} as const

export type CameraPlace='cabin'|'line'|'chest'|'table'|'pilot'
/** Where the camera is going, where it came from, and how far along. */
export interface CameraMove{to:CameraPlace,from:CameraPlace,u:number}
const move=(from:CameraPlace,to:CameraPlace,t:number,[a,b]:readonly [number,number]):CameraMove=>({from,to,u:clamp((t-a)/(b-a))})
const rest=(at:CameraPlace):CameraMove=>({from:at,to:at,u:1})
/** Seconds since the commander let go of the ladder. */
export const sinceStepOff=(s:State)=>s.astronaut.printAt<0?Infinity:s.age-s.astronaut.printAt+firstClearance
export function dataCamera(s:State):CameraMove{
  const a=s.astronaut,t=a.workAt,working=!a.staging
  if(a.legacyTransfer||a.done>=job.seal)return rest('table')
  if(a.ladder<1)return rest('cabin')
  if(!a.done&&!a.work){
    const since=sinceStepOff(s)
    if(since<lineDown[1])return move('cabin','line',since,lineDown)
    return move('line','chest',since,mountAfter)
  }
  if(a.work===job.bulk&&working){
    if(a.pilotCamera)return rest('pilot')
    const m=a.mobility
    return m&&m.stage!=='trial'?rest('table'):move('chest','table',m?m.time:t,setDown)
  }
  if(a.done===job.bulk){
    if(!inspectingEagle(a))return rest('pilot')
    const [first,last]=exchanges
    if(t<first.take[0])return rest('pilot')
    if(t<first.take[1])return move('pilot','chest',t,first.take)
    if(t<setCamera[0])return rest('chest')
    if(t<setCamera[1])return move('chest','table',t,setCamera)
    if(t<takeCamera+pilotTake.close[1])return rest('table')
    if(t<last.take[0])return rest('pilot')
    if(t<last.take[1])return move('pilot','chest',t,last.take)
  }
  if(a.work===job.seal&&working)return move('chest','table',t,lastSetDown)
  return rest('chest')
}
/** The pilot's hold on the camera as his camera stops run their course. */
export function cameraStep(a:State['astronaut'],spot:Spot,e:Errand){
  if(spot.camera==='take'&&!a.pilotCamera&&e.t>=pilotTake.close[1])a.pilotCamera=1
  if(spot.camera==='boot'&&a.pilotCamera===1&&e.t>=pilotMount[1])a.pilotCamera=2
}
