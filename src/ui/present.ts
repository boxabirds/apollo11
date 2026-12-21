import {firstTime,lastTime,readGET,signedGET} from '../flight/missionTime.ts'
import type {Phase,State} from '../flight/state.ts'
import {keyAfter,keyNow,keyStarts,keyTimes} from '../world/tension.ts'
import {rateText} from './rateNotice.ts'

/** In Present use the director's events, plus the start of the two
 * journeys, first steps and recovery. Leave long coasts uncluttered.
 * The duration is viewing time, even when a frame spans many GET seconds. */
const chapters=new Set<Phase>(['count','outward','undock','final','eva','entry','complete'])
export class PresentationTime {
  private phase?:Phase
  private time=-Infinity
  private contact=false
  private print=false
  private flag=false
  private remaining=0
  update(s:State,dt:number,rate:number,compressedClock?:string){
    const phase=s.phase,crew=s.astronaut,contact=keyNow(s)
    const entered=phase!==this.phase
    const crossed=keyTimes(s).some(t=>this.time<t&&t<=s.time)
    const surface=phase==='eva'&&((crew.firstPrint&&!this.print)||(crew.flag&&!this.flag))
    const moment=!this.phase||entered&&(keyStarts[phase]||chapters.has(phase))||
      crossed||contact&&!this.contact||surface
    this.phase=phase
    this.time=s.time
    this.contact=contact
    this.print=crew.firstPrint
    this.flag=crew.flag
    this.remaining=moment?keyAfter:Math.max(0,this.remaining-dt)
    // A rounded 1× would imply real time before the ramp has ended.
    const speed=compressedClock??(rate>1?rate<=1.025?(rate<1.005?'>1×':rate.toFixed(2)+'×'):rateText(rate):'')
    return {clock:this.remaining>0||phase==='count',speed}
  }
}

/** Two ways to see only the picture.
 * - Hidden controls (Tab): the flight goes on as before and every key, drag
 *   and button still works. Tab or Esc, or the small eye on a touchscreen,
 *   brings the controls back.
 * - Present follows the director from the chosen chapter, with flight
 *   paths visible and controls hidden. Esc or a long press pauses it.
 *   Resuming and returning home both preserve the player's save. */

/** `?present` starts a presentation at once, from `&chapter=` or `&eva=` if given (kit.ts). */
export const presentOnLoad=(search:string)=>new URLSearchParams(search).has('present')
/** No t uses the selected chapter. An invalid t stays on the menu so
 * a typing error cannot start a full flight at the access arm. */
export function presentationStart(search:string){
  const query=new URLSearchParams(search)
  const time=query.get('t')??query.get('time')
  return time===null?undefined:readGET(time)
}
export function presentationLink(page:string,seconds:number){
  const base=new URL(page)
  base.hash=''
  const t=signedGET(Math.max(firstTime,Math.min(lastTime,seconds)))
  base.search='?present&t='+t.slice(1).replace('−','-').replace('+','')
  return base.href
}

/** Hold to pause a presentation on a touchscreen, in ms. */
export const longPress=800

/** What a key does while presenting or with the controls hidden. */
export function pictureKey(key:string,shift:boolean,state:{presenting:boolean,hidden:boolean,flying:boolean,menu?:boolean}):'pause'|'toggle'|'show'|'swallow'|'pass'{
  if(state.presenting){
    if(key==='Escape')return 'pause'
    if(state.menu&&['Tab','Enter',' '].includes(key))return 'pass'
    return 'swallow'
  }
  if(key==='Tab'&&!shift&&state.flying)return 'toggle'
  if(key==='Escape'&&state.hidden)return 'show'
  return 'pass'
}
