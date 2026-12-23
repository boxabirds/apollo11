import type {State} from './state.ts'

// Apollo 11 flight plan 3-001/2/6, 3-063..067, 3-093..098. These are
// time windows for completing a change of gear, not individual stopwatch
// readings. The LMP took his pressure garment off first (crew debrief 6.2).
// The flight surgeon put it at about 7 h for the LMP and about an hour later
// for the other two (Flight Journal, 009:16 PAO). The seat order is CDR, LMP, CMP.
export type Clothing='sealed'|'open'|'coveralls'
export type Seat=0|1|2
const met=(h:number,m:number)=>h*3600+m*60
const lastSuitsOff=met(132,19)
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
  // Aldrin came back from Eagle to put on his suit (PAO after 096:58) and was in Eagle
  // again by 097:24:48. Collins closed the forward hatch from 097:41:21 to 097:47:14,
  // so his helmet goes on in his couch after that (the journal does not time it).
  if(t<[met(96,18),met(97,0),met(95,46)][seat])return 'coveralls'
  if(t<(seat===2?met(97,50):met(98,1)))return 'open'
  if(t<met(98,14))return 'sealed'
  if(t<met(99,15))return 'open'
  if(t<met(100,25))return 'sealed'
  if(t<met(127,37))return 'open'
  if(t<met(128,21))return 'sealed'
  if(t<lastSuitsOff)return 'open'
  return 'coveralls'
}
/** Without suits for the entry, pads on the headrests raise the men's heads to where a helmet holds
 * them (Apollo Operations Handbook, Block II, volume 1, 2.12.5.4.9). That they go on as the last suit
 * comes off is an assumption: the handbook says only that they are there at entry. */
export const headrestPads=(t:number,clothing:Clothing)=>clothing==='coveralls'&&t>=lastSuitsOff
export function cabinSeats(s:State){
  // Alone in Columbia, the CM pilot takes the left couch once the forward hatch is
  // closed (097:47:14, Flight Journal) and keeps it until all three are strapped in
  // for the burn home (TEI 135:23:42 less the 30 min the belts are fastened; when he
  // actually moved is not in the journal). He also has the left couch for both
  // dockings and on entry.
  const solo=s.time>=met(97,47)+14&&s.time<met(134,55)
  return {solo,pilot:solo||s.time>=entrySeatChange||s.time>=firstDocking[0]&&s.time<firstDocking[1]}
}
export function cabinLook(s:State){
  const {solo,pilot}=cabinSeats(s)
  if(solo)return 'solo'+columbiaClothes(s.time,2)
  return (pilot?'cmp':'cdr')+columbiaClothes(s.time,0)+columbiaClothes(s.time,1)+columbiaClothes(s.time,2)
}
