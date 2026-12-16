import type {Mission} from '../flight/mission.ts'
import {captureTarget,injectionTarget} from '../flight/guidance.ts'
import {asked,isCutoff,offered,type Cutoff} from '../flight/handsOn.ts'
import {clearTime,handover} from '../flight/entryTurn.ts'
import {speed} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'

/** The speed at which the plan stops each engine, m/s. */
export const goalSpeed:Record<Cutoff,number>={capture:speed(captureTarget()),depart:speed(injectionTarget())}
// Half the width of the scale and of the good zone in the middle. The zone is
// about a second of the burn on each side.
const scale={capture:{span:30,band:3},depart:{span:45,band:6},orient:{span:60,band:handover.angle}}
export interface Aim{at:number,band:number,left:string,right:string,good:boolean}
/** How well a hands-on task is going, as a needle between -1 and 1. Hard has only the instruments. */
export function aim(m:Mission):Aim|undefined{
  const s=m.s,p=s.phase
  if(m.hard||m.autoPlay)return
  const show=(k:keyof typeof scale,x:number,left:string,right:string)=>
    ({at:clamp(x/scale[k].span,-1,1),band:scale[k].band/scale[k].span,left,right,good:Math.abs(x)<=scale[k].band})
  if(isCutoff(p)){
    if(!offered(m)&&!asked(m))return
    const over=speed(s.orbit)-goalSpeed[p]
    return p==='capture'?show(p,-over,'Too fast','Too slow'):show(p,over,'Too slow','Too fast')
  }
  if(p==='orient'&&s.turn&&!s.shield&&s.hands!=='crew'&&s.age>=clearTime)return show('orient',-s.turn.off,'Too far left','Too far right')
}
