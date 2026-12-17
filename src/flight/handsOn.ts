import type {Mission} from './mission.ts'
import type {Difficulty,Phase,State} from './state.ts'
import {GET} from './transfer.ts'
import {MOON,elements,type Orbit} from './dynamics.ts'

// Two engine cutoffs and the lunar liftoff are timed by hand. On Apollo 11 the
// computer stopped both burns. Collins counted down the first and was ready to
// throw the switches (Flight Journal 075:55:34 to 075:55:50). At the second he
// threw them in the same second as the computer (135:26:16 and his debrief).
// In the count for liftoff Armstrong had two switches and Aldrin one key
// (Lunar Surface Journal 124:21:15).
export type Cutoff='capture'|'depart'
export const isCutoff=(p:Phase):p is Cutoff=>p==='capture'||p==='depart'
/** The clock runs at 1× for this long before the moment, in seconds. Long
 * enough to read the offer, take it and still work the count. */
export const standby=20
/** How early and how late a cut may be. Easy and Medium stay inside what the
 * next burn can repair. In Hard only the resulting orbit sets a limit. */
export const margin:Record<Cutoff,Record<Difficulty,{early:number,late:number}>>={
  capture:{easy:{early:4,late:3},medium:{early:8,late:5},hard:{early:Infinity,late:60}},
  depart:{easy:{early:1.5,late:1},medium:{early:2,late:1.5},hard:{early:Infinity,late:4}}
}
/** The three controls of the liftoff, in order. */
export const launchSteps=['Abort Stage','Engine Arm','Proceed'] as const
/** "At five seconds I'm gonna get Abort Stage and Engine Arm. You're going to get Proceed." */
export const armFrom=5
// Columbia passes over on its own clock. Eagle can still catch up after a
// liftoff 45 s late. The crew does not let it get that far except in Hard.
export const liftoffLate:Record<Difficulty,number>={easy:3,medium:10,hard:60}
/** How far a player's pitch may stray from the program in the departure burn, degrees. */
export const pitchAuthority:Record<Difficulty,number>={easy:.42,medium:2.1,hard:12}
/** Within this, degrees, the pitch reads as matched: two steps of the tenth on the display. */
export const pitchMatch=.2
/** Lowest pass that clears the mountains, in metres above the mean radius. */
export const clearOfHills=15000

/** Is this one of the moments that the player can time? */
export const timed=(s:State)=>isCutoff(s.phase)||s.phase==='return'&&s.order
/** The planned instant, which does not move when the player is late. */
export const moment=(s:State)=>s.moment||(s.phase==='return'?GET.liftoff:s.target)
/** Seconds until that instant. Negative when it has passed. */
export const untilMoment=(s:State)=>moment(s)-s.time
/** The player has this one, and not the computer. Above Easy it starts with the player. */
export const mine=(m:Mission)=>timed(m.s)&&!m.autoPlay&&m.s.hands!=='crew'&&(m.s.hands==='player'||!m.guided)
/** Easy offers the task and does not assume it. */
export const offered=(m:Mission)=>timed(m.s)&&!m.autoPlay&&m.guided&&!m.s.hands&&untilMoment(m.s)<=standby&&!m.s.moment
/** Above Easy there is no offer. Hard gives no hint of when to look. */
export const asked=(m:Mission)=>mine(m)&&(m.hard&&m.s.phase!=='return'||m.s.hands==='player'||untilMoment(m.s)<=standby)

/** What Enter does in a timed task, if it does anything. */
export function timedStep(m:Mission){
  const cutoff=isCutoff(m.s.phase)
  return offered(m)?cutoff?'I’ll stop the engine':'I’ll launch Eagle':asked(m)?cutoff?'Stop engine':'Proceed':undefined
}

/** The orbit around the Moon if the engine stopped now, in metres. */
export function lunarOrbit(o:Orbit){
  const {peri,apo}=elements(MOON,o)
  return {low:peri,high:apo}
}
