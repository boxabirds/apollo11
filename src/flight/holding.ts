import {job} from './jobs.ts'
import {collectFoilTime} from './operations.ts'
import type {State} from './state.ts'

// Two waits in which the pilot has something in his hand and nowhere to
// go: the lower flag staff, from the table until the commander joins him
// at the flag site, and his left glove on the sample table, from packing
// the solar wind foil until the box is sealed. What he does meanwhile is
// in world/holding.ts. Only the seconds he has stood there are kept here,
// so that a save, a rewind or a replay shows the same thing.
export type Holding='staff'|'table'
type Crew=State['astronaut']
export function holding(a:Crew):Holding|undefined{
  if(a.pilotAt<0)return
  const waiting=(id:number)=>!a.work||a.work===id&&a.staging
  if(a.done===job.station&&waiting(job.flag))return 'staff'
  if(a.done>=job.coreB&&a.done<job.seal&&a.foilTime>=collectFoilTime&&
    (waiting(job.seal)||a.work===job.tools||a.work===job.basalt))return 'table'
}
/** The wait he is in, or has just left and is still easing out of. */
export function heldFor(a:Crew):Holding|undefined{
  const now=holding(a)
  if(now||!(a.holdRest>0))return now
  return a.done>=job.coreB?'table':a.done===job.station?'staff':undefined
}
/** Seconds to ease in, and in about two thirds of that out again. 1.5 s
 * let a gesture already under way come in fast enough to jerk the helmet
 * at 1.01 m/s as he came to rest at the flag site (holding.test.ts), once
 * the television camera's setting up moved the clock on (17 December). */
export const holdEase=2
const still=.01 // m/s
export function holdClock(a:Crew,dt:number){
  const resting=!!holding(a)&&a.partnerSpeed<still&&Math.abs(a.partnerTurn??0)<still&&!a.partnerJump
  a.holdRest=resting?Math.min(holdEase,(a.holdRest??0)+dt):Math.max(0,(a.holdRest??0)-1.5*dt)
}
