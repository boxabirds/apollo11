import {job} from './jobs.ts'
import {bulkSeconds} from './bulk.ts'
import {firstClearance} from './firstStep.ts'
import {clamp} from './math.ts'
import type {State} from './state.ts'

// The silver 70 mm Hasselblad EL Data Camera. Lunar Surface Journal:
// it came down on the conveyor once the commander had unhooked himself,
// about 109:26, and he "hooked it up" on his chest controller before the
// contingency sample (1969 debrief, quoted at 109:32:26). At 110:24:35
// the pilot took it from the equipment table, where the commander had
// left it to dig the bulk sample, and at 110:52:16 handed it back.
// The pilot's own pictures are not played yet, so here the camera waits
// on the table through the bulk sample and the commander takes it again.
// The second trip to the table, before the magazine comes off, is ours.
export const lineDown=[1.2,4.4] as const
export const mountAfter=[4.4,6.6] as const
const setDown=[.3,2.3] as const
const takeUp=[bulkSeconds-2.1,bulkSeconds-.2] as const
export const lastSetDown=[8.45,9.85] as const

export type CameraPlace='cabin'|'line'|'chest'|'table'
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
  if(a.work===job.bulk&&working)return t<takeUp[0]?move('chest','table',t,setDown):move('table','chest',t,takeUp)
  if(a.work===job.seal&&working)return move('chest','table',t,lastSetDown)
  return rest('chest')
}
