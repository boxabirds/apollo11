import type {State} from './state.ts'

// Apollo 11 flight plan 3-001/2/6, 3-063..067, 3-093..098. These are
// time windows for completing a change of gear, not individual stopwatch
// readings. The LMP took his pressure garment off first (crew debrief 6.2).
export type Clothing='sealed'|'open'|'coveralls'
export type Seat=0|1|2
const met=(h:number,m:number)=>h*3600+m*60
export const entrySeatChange=met(194,27)
export function columbiaClothes(t:number,seat:Seat):Clothing{
  if(t<met(0,15))return 'sealed'
  if(t<met(1,55))return 'open'
  if(t<met(5,9))return 'sealed'
  if(t<met(5,[21,14,28][seat]))return 'open'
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
  // During the LM transfer and the solo orbit, the CM pilot is the
  // only operator still at the panel. He flies from the left couch on entry.
  const solo=s.time>=met(97,42)&&s.time<met(128,34)
  return {solo,pilot:solo||s.time>=entrySeatChange}
}
export function cabinLook(s:State){
  const {solo,pilot}=cabinSeats(s)
  if(solo)return 'solo'+columbiaClothes(s.time,2)
  return (pilot?'cmp':'cdr')+columbiaClothes(s.time,0)+columbiaClothes(s.time,1)+columbiaClothes(s.time,2)
}
