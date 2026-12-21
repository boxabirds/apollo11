// ALSJ 111:09:18–111:15:13 and the crew debrief §10.41. The pilot
// returns to MESA, opens the second container and gets a tube onto its
// handle while the commander is away. The times between grips are
// estimates. Reuse the latch motion and the start of the first core.
// https://apollojournals.org/alsj/a11/a11.clsout.html#1111049
import {job} from './jobs.ts'
import {clamp} from './math.ts'
import {cdrStation,lmpStation,tableYaw} from './mesa.ts'
import {surfaceRoute,type Key} from './surfaceRoute.ts'
import type {State} from './state.ts'

type Crew=State['astronaut']
export const openedAt=5.46,checked=12.19,rackAt=14.34,takeAt=22.43,departAt=3.05
// Sit the extension down onto the male adapter before turning the lock.
// The pilot locates both caps first (crew debrief §10.41). He has time
// to check the assembly before he needs to take the hammer out.
const headingTime=2.031,turnDuration=2.03
export const readyAt=takeAt+headingTime+turnDuration
export const toolBeat=(t:number)=>t<headingTime?t:
  headingTime+(departAt-headingTime)*clamp((t-headingTime)/turnDuration)
const transfer:Key[]=[
  [checked,{...cdrStation,heading:tableYaw}],
  [rackAt-.18,{...lmpStation,heading:tableYaw}]
]
export const stepAcross=(t:number)=>surfaceRoute(transfer,t)
export const settingUp=(a:Crew)=>a.boxPrep!=null&&a.done===job.reflector&&(!a.work||a.staging)
export const preparingTube=(a:Crew)=>settingUp(a)&&a.boxPrep!>takeAt
export function tubeTime(a:Crew){
  if(settingUp(a))return toolBeat(Math.max(0,a.boxPrep!-takeAt))
  return a.work===job.coreA&&a.boxPrep===readyAt?Math.max(departAt,a.workAt):a.workAt
}
export function setupNote(a:Crew){
  if(!settingUp(a))return
  const t=a.boxPrep!
  return t===0?'The pilot is returning to the equipment table.':
    t<openedAt?'The pilot is opening sample box 1004.':
    t<checked?'The pilot checks where the two caps are.':
    t<rackAt?'Stepping over to the tube rack.':
    t<takeAt?'Fitting the extension to the first tube.':
    t===takeAt?'The first tube is ready at the rack.':
    t<readyAt?'The pilot is getting the hammer and first core tube.':
    'The pilot has the hammer and first tube ready.'
}
