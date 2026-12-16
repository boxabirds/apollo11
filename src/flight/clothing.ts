import type {State} from './state.ts'

// Apollo 11 flight plan 3-001/2/6, 3-063..067, 3-093..098. These are
// time windows for completing a change of gear, not individual stopwatch
// readings. The LMP took his pressure garment off first (crew debrief 6.2).
// The flight surgeon put it at about 7 h for the LMP and about an hour later
// for the other two (Flight Journal, 009:16 PAO). The seat order is CDR, LMP, CMP.
export type Clothing='sealed'|'open'|'coveralls'
export type Seat=0|1|2
const met=(h:number,m:number)=>h*3600+m*60
const suitOff=[met(8,0),met(7,0),met(8,0)]
export const entrySeatChange=met(194,27)
// Collins had the left couch for the first docking (Flight Journal 003:16:28).
// The swaps themselves are not timed. Start with the turn to the separation
// attitude (003:05:04). Armstrong was at his left window again by 003:53:05.
const firstDocking=[met(3,5),met(3,40)]
export function columbiaClothes(t:number,seat:Seat):Clothing{
  if(t<met(0,15))return 'sealed'
  if(t<met(1,55))return 'open'
  // Helmets and gloves came off once Eagle was extracted.
  if(t<met(5,9))return 'sealed'
  if(t<suitOff[seat])return 'open'
  if(t<[met(96,18),met(97,35),met(95,46)][seat])return 'coveralls'
  if(t<(seat===2?met(97,40):met(98,1)))return 'open'
  if(t<met(98,14))return 'sealed'
  if(t<met(99,15))return 'open'
  if(t<met(100,25))return 'sealed'
  if(t<met(127,37))return 'open'
  if(t<met(128,21))return 'sealed'
  if(t<met(132,19))return 'open'
  return 'coveralls'
}
export function cabinSeats(s:State){
  // During the LM transfer and the solo orbit, the CM pilot is the only
  // operator still at the panel. He also has the left couch for both
  // dockings and on entry.
  const solo=s.time>=met(97,42)&&s.time<met(128,34)
  return {solo,pilot:solo||s.time>=entrySeatChange||s.time>=firstDocking[0]&&s.time<firstDocking[1]}
}
export function cabinLook(s:State){
  const {solo,pilot}=cabinSeats(s)
  if(solo)return 'solo'+columbiaClothes(s.time,2)
  return (pilot?'cmp':'cdr')+columbiaClothes(s.time,0)+columbiaClothes(s.time,1)+columbiaClothes(s.time,2)
}
