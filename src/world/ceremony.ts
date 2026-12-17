import type {State} from '../flight/state.ts'
import {job} from '../flight/jobs.ts'
import {leadSalute,pilotSalute,planted} from '../flight/ceremony.ts'
import {V} from '../gpu/geometry.ts'
import {pos,type Actor} from './fieldKit.ts'

/** The right glove to the brim of the helmet, by weight 0 to 1. The pose
 * is the one the pilot has always used at the flag (flagKit.ts). */
export function salute(actor:Actor,w:number){
  if(w<=0)return
  const {pose,frame}=actor
  pose.right=pos(frame,-.251,1.597,.374)
  pose.reachRight=w
  pose.gripRight=.554-.514*w
  pose.axisWeight=.39
  pose.rightAxis=V(-.739,-.31,.387).transformDirection(frame)
  pose.signedRight=true
  pose.palmRight=V(.71,.21,.4).transformDirection(frame)
}
/** The salutes after the flag stands (flight/ceremony.ts). */
export function ceremonyPoses(s:State,lead?:Actor,pilot?:Actor){
  const a=s.astronaut
  if(a.work!==job.flag||a.staging||a.workAt<=planted)return
  if(pilot)salute(pilot,pilotSalute(a.workAt))
  if(lead)salute(lead,leadSalute(a.workAt))
}
