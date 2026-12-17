import type {Mission} from '../flight/mission.ts'
import {captureTarget,injectionTarget} from '../flight/guidance.ts'
import {asked,isCutoff,offered,pitchAuthority,pitchMatch,type Cutoff} from '../flight/handsOn.ts'
import {clearTime,handover} from '../flight/entryTurn.ts'
import {pitchProgram} from '../flight/saturn.ts'
import {speed} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'
import {axes} from './axes.ts'

/** The speed at which the plan stops each engine, m/s. */
export const goalSpeed:Record<Cutoff,number>={capture:speed(captureTarget()),depart:speed(injectionTarget())}
// Half the width of the scale and of the good zone in the middle. The zone is
// about a second of the burn on each side.
const scale={capture:{span:30,band:3},depart:{span:45,band:6},orient:{span:60,band:handover.angle}}
/** A number the player steers onto a target: the value now and the target,
 * as shown to a tenth, and the control and its key for each direction, from axes(). */
export interface Match{name:string,now:number,goal:number,unit:string,matched:boolean,raise:string,lower:string}
export interface Aim{at:number,band:number,left:string,right:string,good:boolean,match?:Match}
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
  if(p==='tli'&&s.manualInjection){
    // The scale is as wide as the level lets the nose stray from the program.
    const now=s.telemetry.pitch,goal=pitchProgram(s.time),span=pitchAuthority[s.level]
    // Matched as the player reads it: the shown values, each to a tenth.
    const matched=Math.abs(tenth(now)-tenth(goal))<=pitchMatch+1e-9
    return {at:clamp((now-goal)/span,-1,1),band:pitchMatch/span,left:'Nose low',right:'Nose high',good:matched,
      match:{name:'Pitch',now,goal,unit:'°',matched,raise:control(s,'Nose up'),lower:control(s,'Nose down')}}
  }
}
const tenth=(v:number)=>Math.round(v*10)/10
/** The gap as shown: the difference of the two shown values. */
export const shownGap=(x:Match)=>tenth(tenth(x.now)-tenth(x.goal))
/** A control as the player finds it: its name on the button, and its key
 * for a keyboard. Touch screens show only the name. */
export function control(s:Mission['s'],name:string){
  const key=axes(s).find(([,n])=>n===name)?.[0]
  return key?name+' ('+key.toUpperCase()+')':name
}
/** What to do now, in one line. `away` when the gap has been growing. */
export function advice(x:Match,away=false){
  if(x.matched)return 'Matched. Stay with the target as it moves.'
  const gap=shownGap(x),high=gap>0
  return (away?'Going the wrong way. ':x.name+' '+Math.abs(gap).toFixed(1)+x.unit+' too '+(high?'high':'low')+'. ')+'Use '+(high?x.lower:x.raise)+'.'
}
// Judge the trend over at least this much mission time, s, so that a single
// frame's jitter does not flip it. A gap must grow by this much, in the value's
// unit (half the tenth shown), to count; a steady one is not going anywhere.
const trendWindow=.4,trendStep=.05
/** Whether the gap to the target is growing, from samples of it over time. */
export class Trend{
  private off=NaN
  private time=-Infinity
  private growing=false
  update(off:number,time:number){
    if(Number.isNaN(this.off)||time<this.time){this.off=off;this.time=time;this.growing=false;return false}
    if(time-this.time<trendWindow)return this.growing
    const change=Math.abs(off)-Math.abs(this.off)
    this.growing=change>=trendStep
    this.off=off;this.time=time
    return this.growing
  }
}
/** The line under the needle: value, target and gap as shown, and the advice.
 * The trend follows the true gap; the shown one moves in steps of a tenth. */
export function readout(x:Match,trend:Trend,time:number){
  // No "-0.0": a value that rounds to zero is shown as zero.
  const shown=(v:number)=>(Math.abs(v)<.05?0:v).toFixed(1)+x.unit,gap=shownGap(x)
  const away=trend.update(x.now-x.goal,time)&&!x.matched
  return {now:shown(x.now),goal:shown(x.goal),gap:x.matched?'On target':shown(Math.abs(gap))+(gap>0?' high':' low'),away,advice:advice(x,away)}
}
