import {planted,photoAt,calledAt} from './ceremonyTimes.ts'
import {flagPartner,walkPath,type Station} from './operations.ts'
import {tvSite} from './television.ts'
import {angle,smooth} from './math.ts'
export * from './ceremonyTimes.ts'
import type {State} from './state.ts'

// What the crew did between the flag standing and the first scoop of the
// bulk sample, across the flag and bulk tasks (Lunar Surface Journal,
// "One Small Step" and "Mobility and Photography").
//
// The photographed salute. At about 110:11 the commander "backs away
// toward the north, in the general direction of the TV camera", the
// pilot moves "to the flagstaff side", and the commander takes
// AS11-40-5874, the pilot saluting, and 5875, the pilot turned slightly
// to look over at him, "possibly having lowered his right hand". The
// photogrammetry (section 4.4.3) and its site map put the pilot about
// 1.2 m west and 0.9 m north of the staff, on the side away from the fly,
// facing the flag; the commander about 3 m from him for 5874, and about
// 6.2 m from him and 7.5 m from the flag for 5875, further north. The
// pilot's salute is with the right hand. The earlier salute in the 16 mm
// film, from the fly end while the
// commander still held the staff, stays where it was (flagProgram.ts).
//
// The President's call. At 110:15:47 Houston asked for "both of you on
// the camera". The call ran from 110:16:30 to 110:18:21. The 16 mm film
// shows the pilot on the left saluting at about 110:17:54, the
// commander to the right and nearer Eagle, both facing the television
// camera; after 110:18:21 "Buzz salutes a second time, as does Neil a
// few seconds later". Then both return to the equipment bay. The
// commander starts preparing the bulk sample before the call. Movement
// to and from the call now belongs to mobility.ts. Earlier saves use
// the original paths below.
// Places, in the flag's frame: x along the fly, z across it towards the
// television camera, metres. From the site map, its scale taken from the
// 7.5 m in the text.
const near={x:-2.6,z:3.45},far={x:-4.2,z:6.1}
const saluting={x:-1.6,z:.4}
// The call, along the line from Eagle to the flag: across it, positive to
// the left as seen from Eagle, and along it, positive away from Eagle.
const pilotCall={across:1.6,along:0},leadCall={across:-2.1,along:-1.4}

type Crew=Pick<State['astronaut'],'flagX'|'flagZ'|'flagYaw'|'stanceX'|'stanceZ'|'stanceAngle'>
function frame(a:Crew){
  const c=Math.cos(a.flagYaw),h=Math.sin(a.flagYaw)
  // Towards the television camera, across the fly. Eagle is at the origin.
  const tv=Math.sign((tvSite.x-a.flagX)*h+(tvSite.z-a.flagZ)*c)||1
  const at=(x:number,z:number)=>({x:a.flagX+c*x+h*z*tv,z:a.flagZ-h*x+c*z*tv})
  // The same, on the side where the staff bundle was carried (flagPartner).
  const carried=(x:number,z:number)=>({x:a.flagX+c*x+h*z,z:a.flagZ-h*x+c*z})
  const d=Math.hypot(a.flagX,a.flagZ)||1,ux=a.flagX/d,uz=a.flagZ/d
  const call=(p:{across:number,along:number})=>({x:a.flagX+ux*p.along+uz*p.across,z:a.flagZ+uz*p.along-ux*p.across})
  return {at,call,carried}
}
const facing=(from:{x:number,z:number},to:{x:number,z:number})=>Math.atan2(to.x-from.x,to.z-from.z)
const toTv=(p:{x:number,z:number})=>facing(p,tvSite)

// For a flag planted far outside the TV picture the crew still meet
// in view of the camera, at the corresponding spot from the landing map.
export function callSites(a:Crew){
  const visible=Math.hypot(a.flagX-6.03,a.flagZ-8.12)<2.12
  const {call}=frame(visible?a:{...a,flagX:6.03,flagZ:8.12})
  const target=(p:typeof leadCall)=>{const q=call(p);return {...q,heading:toTv(q)}}
  return {commander:target(leadCall),pilot:target(pilotCall)}
}

/** Where the commander stands and faces through the flag job. */
export function leadSpot(a:Crew,t:number):Station{
  const start={x:a.stanceX,z:a.stanceZ}
  if(t<=planted)return {...start,heading:a.stanceAngle}
  const {at,call}=frame(a)
  const first=at(near.x,near.z),second=at(far.x,far.z),pilot=at(saluting.x,saluting.z),mark=call(leadCall)
  return walkPath(t,start,a.stanceAngle)
    .turn(facing(start,first),planted+.3,planted+1.4)
    .move(first,planted+.9,31.5)
    .turn(facing(first,pilot),30.8,32.2)
    .turn(facing(first,second),35.6,36.4)
    .move(second,36,40)
    .turn(facing(second,pilot),39.4,40.8)
    .turn(facing(second,mark),calledAt,calledAt+1)
    .move(mark,calledAt+.6,51.5)
    .turn(toTv(mark),50.6,52.2)
    .result()
}
/** Where the pilot stands and faces through the flag job. */
export function pilotSpot(a:Crew,t:number):Station{
  const p=flagPartner(a as State['astronaut'],Math.min(t,planted))
  if(t<=planted)return p
  const {at,call,carried}=frame(a)
  const place=at(saluting.x,saluting.z),flag=at(.45,0),mark=call(pilotCall)
  // Along the carried side, clear of the staff and under the fly, then
  // round the back of the staff, away from the cloth.
  const past=carried(-.6,-.75),round=carried(-1.4,-.6)
  return walkPath(t,p,p.heading)
    .turn(facing(p,past),27,28)
    .move(past,27.5,30.2)
    .move(place,29.9,32.4,round)
    .turn(facing(place,flag),31.2,32.6)
    // For 5875 he has turned slightly towards the commander.
    .turn(facing(place,flag)+.35*Math.sign(angle(facing(place,at(far.x,far.z))-facing(place,flag))),38.6,39.6)
    .turn(facing(place,mark),calledAt+.8,calledAt+1.8)
    .move(mark,calledAt+1.2,49.5)
    .turn(toTv(mark),48.4,50.2)
    .result()
}
// Salutes, 0 to 1, right hand to the brim of the helmet.
const raise=(t:number,a:number,b:number)=>smooth(a,a+.8,t)*(1-smooth(b-.8,b,t))
export const pilotSalute=(t:number)=>raise(t,33,38.2)+raise(t,67.5,71)+raise(t,80.3,83.6)
export const leadSalute=(t:number)=>raise(t,82.4,85.6)
/** Both hands up to the camera on the chest bracket for each picture. */
export const leadPhoto=(t:number)=>photoAt.reduce((q,at)=>Math.max(q,smooth(at-.9,at-.2,t)*(1-smooth(at+.3,at+1,t))),0)
