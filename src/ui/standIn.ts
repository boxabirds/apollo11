import type {Mission} from '../flight/mission.ts'
import type {State} from '../flight/state.ts'
import {timeLeft,type Brief} from './task.ts'

/** One job, from the walk to it to its last step. The wait is for the
 * whole of it, not for each prompt along the way. */
export function exercise(s:State){
  const a=s.astronaut
  return s.phase+(s.phase!=='eva'?'':a.ladder<1?'/ladder':'/'+(a.work||a.done+1))
}
// Steering that the player asked for by taking it away from the computer.
const overridden=(s:State)=>s.hands==='player'||s.phase==='tli'&&s.manualInjection||s.phase==='final'&&!s.hold
const pause=.9 // seconds between the steps of a job that the crew is doing

/** The crew member who steps in when the player leaves a job alone in Easy.
 * Having stepped in, he finishes it unless the player touches the controls.
 * Once the player has, the job is his own and the offer is not repeated. */
export class StandIn{
  private job=''
  private waited=0
  private flown=false
  private doing=false
  private own=false
  /** The player has done something himself. */
  touched(){this.waited=0;this.doing=false;this.own=true}
  /** Seconds left to show, if any, and whether the crew acts now.
   * Looking around is not leaving it alone, but it is not steering either. */
  update(m:Mission,task:Brief|undefined,dt:number,steering:boolean,looking:boolean):{left?:number,act:boolean}{
    const job=exercise(m.s)
    if(job!==this.job){this.job=job;this.waited=0;this.flown=this.doing=this.own=false}
    if(steering)this.touched()
    if(steering||overridden(m.s))this.flown=true
    if(!task||this.own)return {act:false}
    this.waited=steering||looking?0:this.waited+dt
    const left=timeLeft(task,m.guided,this.waited,this.flown)
    if(left===undefined)return {act:false}
    if(this.doing&&this.waited<pause)return {act:false}
    if(!this.doing&&left>0)return {left,act:false}
    this.doing=true;this.waited=0
    return {act:true}
  }
}
