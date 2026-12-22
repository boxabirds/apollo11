// One clock for the bulk sample, 110:12 to 110:36 (docs/decisions.md, 13).
// Everywhere else on the walk the mission clock is worked out from how far
// an animation has got. Here both men and the clock advance together, and a
// recorded time is a point that a task cannot pass early. Between points
// they move at their natural speed. The Director decides how
// fast the whole scene is played (novelty.ts).
// Times: Lunar Surface Journal, "Mobility and Photography".
// https://apollojournals.org/alsj/a11/a11.mobility.html#1101232
import {job} from './jobs.ts'
import {beforeCut,pullAside} from './cableSnags.ts'
import {bulkSeconds,bulkStroke,cutFrom,cutTo,cycle,firstCut,firstOfTrip,lapTime,lastOfTrip,returnAt,sealBulk,startBulk,stepBetween,tripCount} from './bulk.ts'
import {honorAt,presidentAt,thanksAt,ceremonyEnd} from './ceremonyTimes.ts'
import type {State} from './state.ts'
import {lastScuff,type Errand,type Spot} from './errands.ts'
import {direct,type Activity,type Kind} from './novelty.ts'

type Crew=State['astronaut']
const met=(m:number,s:number)=>110*3600+m*60+s
const firstStroke=(trip:number)=>[0,3,6,8,11,13,16,18,20][trip]
/** With the bag in the box, before the lid. Packing and sealing took him five minutes. */
const packed=6.4
/** Set from ?clock=1 before a flight starts. A job keeps the clock it began with. */
export const trial={on:false}
export const onTrueClock=(a:Crew)=>!!a.trueClock&&a.work===job.bulk&&!a.staging

// When the player takes one of the men, he moves at 1× and the other carries
// on with his own work. Mission time never stops. Whatever needs both men
// waits, and the rest of the record slides back by as much. Afterwards the
// crew makes the time up by pausing less between trips.
/** Where the crew has got to on the recorded timeline. */
export const recordTime=(s:State)=>s.time-(s.astronaut.lag??0)
/** Share of the elapsed time a crew can win back in the repeated trips. */
const catchUp=.25
const patience=20 // s after Houston asks before the record waits
const overdue=(a:Crew,t:number)=>a.mobility?.stage==='trial'?t>cue.toFlag+patience:a.mobility?.stage==='scuff'&&t>cue.prepare+patience
/** What is going on before the collection starts, in a line for the player. */
export function clockGuide(s:State){
  const a=s.astronaut,stage=a.mobility?.stage,t=recordTime(s)
  if(!onTrueClock(a)||!stage||stage==='collect')return
  // Houston asks at the recorded time. Joint work then waits for the player.
  if(a.pilotWalk?.active){
    if(stage==='trial'&&t>=cue.toFlag)return 'Houston wants both of you in the picture. Rejoin when you are ready: they will wait.'
    if(stage==='scuff'&&t>=cue.prepare)return 'The commander is ready to start collecting. Rejoin when you are ready: he will wait.'
    return 'The pilot is yours. The commander carries on with his work.'
  }
  return shotAt(t).why+'.'
}
export function keepTime(s:State,dt:number){
  const a=s.astronaut,lag=a.lag??0,t=s.time-lag,stage=a.mobility?.stage
  if(!onTrueClock(a))return
  const waiting=overdue(a,t)
  a.lag=waiting?lag+dt:stage==='collect'&&t>cue.firstCut+60&&!a.pilotWalk?Math.max(0,lag-catchUp*dt):lag
}
/** The pilot can be taken at any time except in the middle of a joint job. */
export const pilotFree=(a:Crew)=>onTrueClock(a)&&(a.mobility?.stage==='trial'||a.mobility?.stage==='scuff'||
  a.mobility?.stage==='collect'&&(a.wire?.scoop??pullAside)>=pullAside)

/** A task coordinate and the mission time it may not pass before. */
export type Beat=readonly [at:number,get:number]
/** Move a task on by dt at its natural speed, holding at the next beat
 * until its time comes. Late crews are never hurried: they carry on. */
export function advance(beats:readonly Beat[],at:number,now:number,dt:number,rate=1){
  let next=at+dt*rate
  for(const [stop,get] of beats)if(stop>=at&&now<get)next=Math.min(next,stop)
  return Math.max(at,next)
}

export const cue={
  trial:met(13,2),toFlag:met(15,47),call:met(16,30),honor:met(17,44),salute:met(18,11),thanks:met(18,21),callEnd:met(18,31),
  scuffEnd:met(21,3),prepare:met(22,26),snag:met(22,38),watchIt:met(22,41),firstCut:met(23,5),camera:met(24,35),
  print:met(25,49),lastPrint:met(27,1),panorama:met(31,28),strut:met(34,13),seal:met(35,56),end:met(36,7)
}
// Nine trips. When he set off for each from the second on, read from the
// restored television and 16 mm film, to within about 5 s (docs/moonwalk-record).
// Armstrong remembered "probably 20 trips", which is the number of scoops.
const setOff=[met(24,45),met(25,20),met(25,58),met(27,22),met(28,18),met(30,18),met(31,10),met(31,58)]
const packAt=met(32,30)
/** Back at the table, facing out. */
const tableAt=.05
const collect:Beat[]=[[0,cue.prepare],[beforeCut,cue.snag],[firstCut,cue.firstCut],[returnAt+packed,cue.seal-(sealBulk-returnAt-packed)],[sealBulk,cue.seal],[bulkSeconds,cue.end]]
setOff.forEach((get,k)=>collect.push([startBulk+firstStroke(k+1)*cycle+tableAt,get]))
/** Walking share of natural speed, out with an empty scoop and back with a full one. */
const outward=.8,loaded=.65
const sideStep=.45 // m/s, between two cuts
export function bulkStep(a:Crew,now:number,dt:number){
  const t=a.workAt,n=bulkStroke(t),lap=lapTime(t,n)
  if(t>=startBulk&&t<returnAt&&n!==lastOfTrip(n)&&lap>=cutTo-1e-6){
    // The scoop is not full yet. A step to the side and another cut.
    a.sideStep=Math.min(1,(a.sideStep??0)+dt*sideStep/Math.max(.3,stepBetween(n)))
    if(a.sideStep<1)return t
    a.sideStep=0
    return startBulk+(n+1)*cycle+cutFrom
  }
  const rate=t<startBulk||t>=returnAt?1:lap>1.2&&lap<6.4&&n===firstOfTrip(n)?outward:lap>10.7&&lap<15.8?loaded:1
  const next=advance(collect,t,now,dt,rate)
  return t<startBulk||t>=returnAt||n===lastOfTrip(n)?next:Math.min(next,startBulk+n*cycle+cutTo)
}
/** The snag starts when the pilot calls out, then runs at its own pace. */
export const snagStep=(at:number,now:number,dt:number)=>Math.min(pullAside,advance([[calledOut,cue.watchIt]],at,now,dt))
const calledOut=1.04

// On the coordinates of ceremony.ts: before and after the pilot's first salute.
const firstSalute=67.4,saluted=71.1,settle=6
/** The call from the President on the ceremony's coordinates, after the walk. */
export function callStep(at:number,walk:number,now:number,dt:number){
  const from=(t:number)=>walk+t-presidentAt
  // Aldrin salutes as Armstrong finishes. Until the next line nobody moves.
  const quiet=at>from(saluted)&&at<from(thanksAt)
  return advance([[from(presidentAt),cue.call],[from(honorAt),cue.honor],[from(firstSalute),cue.salute],[from(thanksAt),cue.thanks],[from(ceremonyEnd),cue.callEnd]],at,now,dt,quiet?settle:1)
}

// Where the pilot is and from when. A number is a leg of errands.ts: the
// kicks, the camera and the panorama. The mobility trial has its own places.
// Eight legs and seven turns, timed on the restored television and film to
// about 2 s: west and back, at the camera, cuts to the side "like a football
// player", the two-footed hop, a lope, and three fast runs. Speeds from the
// nine in Carr and McGee's table, 0.52 to 1.04 m/s. His exact line is ours.
type Outing=readonly [place:number|Spot,get:number]
const west=Math.PI/2,pace=1.02
const via=(x:number,z:number,more:Partial<Spot>={}):Spot=>({x,z,face:0,stay:0,pace,...more})
// A turn at either end of a lap. He slows over the last few paces.
const atMesa=(face:number)=>via(6.9,5.2,{face,stay:.5}),atCamera=(face:number)=>via(10.1,19.6,{face,stay:.5})
const toCamera=.22,toEagle=toCamera+Math.PI
const gaits:Outing[]=[
  [via(1.2,8.4,{pace:.82}),met(12,6)],[via(3.4,10.4,{pace:.82}),met(12,34)],[via(6.9,5.2,{face:west,stay:4,pace:.82}),met(12,44)],
  [via(15.8,8.6,{face:west+Math.PI,stay:.4,pace:.62}),cue.trial],[via(6.9,5.2,{face:toCamera,stay:.5,pace:.78}),met(13,25)],
  [via(10.1,19.6,{face:toEagle,stay:.5,pace:.8}),met(13,45)],
  // Across the picture on the camera's side of the flag, one way and the other.
  [via(10.4,15.4,{pace:.75}),met(14,13)],[via(6.4,14.5,{pace:.75}),met(14,20)],
  [via(10.2,12.3,{hop:true,pace:.9}),met(14,27)],
  [via(7,20.1,{pace:.8}),met(14,38)],[via(5.6,19,{face:Math.PI,stay:.5,pace:.7}),met(14,50)],
  [atMesa(toCamera),met(14,57)],[atCamera(toEagle),met(15,18)],[atMesa(toEagle),met(15,37)],[10,met(15,53)]]
const kicks:Outing[]=[[via(7.5,5,{face:toEagle,stay:1,pace:.8}),cue.callEnd],[18,met(18,52)],[19,met(18,59)],[20,met(19,4)],[lastScuff,met(19,52)],[24,cue.scuffEnd]]
const survey:Outing[]=[[11,cue.camera-12],[12,met(24,50)],[13,cue.print],[14,met(26,0)],[15,met(26,14)],[16,met(26,24)],
  [17,cue.lastPrint],[21,met(27,20)],[22,met(28,10)],[23,met(28,50)],[25,met(29,30)],[28,met(30,20)],[29,met(30,50)],
  [30,cue.panorama-12],[31,met(31,58)],[32,met(32,28)],[33,met(33,40)],[34,met(34,50)],[35,met(35,20)],[36,met(35,40)]]
const outingsFor=(stage:string|undefined)=>stage==='trial'?gaits:stage==='scuff'?kicks:survey
/** An errand for a place in his list. Leg -1 is a place of the trial. */
export function outing(stage:string|undefined,index:number):Errand{
  const [place]=outingsFor(stage)[index]
  return {leg:typeof place==='number'?place:-1,t:0,stuck:0,index}
}
export const placeOf=(stage:string|undefined,index:number)=>{
  const [place]=outingsFor(stage)[index]
  return typeof place==='number'?undefined:place
}
/** Where to pick up his list after he has been elsewhere. He needs the
 * camera from the table before any of its pictures. */
export function resumeAt(a:Crew,now:number){
  const stage=a.mobility?.stage,list=outingsFor(stage)
  return stage==='collect'&&!a.pilotCamera?0:Math.max(0,list.findLastIndex(([,get])=>now>=get))
}
export const lastOuting=(stage:string|undefined,index:number)=>index===outingsFor(stage).length-1
export const startsAt=(stage:string|undefined)=>outingsFor(stage)[0][1]
/** The errand to be on now: the next in the list once its time has come. */
export function nextOuting(stage:string|undefined,index:number,now:number){
  const list=outingsFor(stage)
  return index+1<list.length&&now>=list[index+1][1]?index+1:index
}

// Everything that goes on in the scene, for the Director (novelty.ts).
const act=(from:number,to:number,who:Activity['who'],kind:Kind,what:string):Activity=>({from,to,who,kind,what})
const trips:Activity[]=setOff.map((from,k)=>({from,to:setOff[k+1]??packAt+6,who:'commander',kind:'repeat',
  what:'Trip '+(k+2)+' of '+tripCount,nth:k+1,of:tripCount}))
trips.unshift({from:cue.firstCut-3,to:cue.firstCut+26,who:'commander',kind:'repeat',what:'The first three scoops',nth:0,of:tripCount})
trips[1]={...trips[1],to:trips[1].from+33}
export const activities:readonly Activity[]=[
  act(met(12,0),cue.end,'both','wait','Getting ready'),
  act(cue.trial,met(13,22),'pilot','first','The first run on the Moon'),
  act(met(13,22),met(13,46),'pilot','travel','Back to Eagle'),
  act(met(13,46),met(14,13),'pilot','work','A run at the television camera'),
  act(met(14,13),met(14,27),'pilot','first','Changing direction like a football player'),
  act(met(14,27),met(14,38),'pilot','first','The kangaroo hop'),
  act(met(14,38),met(14,58),'pilot','travel','A lope past the camera'),
  act(met(14,58),met(15,13),'pilot','first','The first fast run'),
  act(met(15,13),met(15,38),'pilot','travel','Out to the camera again'),
  act(met(15,38),met(15,53),'pilot','first','The last run and the fastest'),
  act(met(15,53),cue.call-2,'both','work','Houston wants both men in the picture'),
  act(cue.call-2,cue.call+13,'both','event','The President calls'),
  act(cue.honor-1,cue.honor+16,'both','event','Armstrong answers'),
  act(cue.salute-2,cue.callEnd,'both','event','The salutes'),
  act(cue.callEnd,met(18,53),'pilot','travel','Back out from the table'),
  act(met(18,53),met(19,4),'pilot','first','Aldrin kicks the soil to see how it flies'),
  act(met(19,4),met(19,52),'pilot','work','Eight more kicks to the north'),
  act(met(19,52),cue.scuffEnd,'pilot','travel','Five more, nearer the camera'),
  act(cue.watchIt-1,met(23,1),'commander','mishap','The television cable catches his boot'),
  act(cue.print-1,cue.print+8,'pilot','first','A bootprint made to be photographed'),
  ...trips,
  act(cue.seal-8,cue.end,'commander','work','Sealing the first box')
]
export const shots=direct(activities)
export const shotAt=(now:number)=>shots.findLast(s=>now>=s.from)??shots[0]
/** Playing speed: the shot's own, eased over the seconds of screen time on
 * either side of a change so that it slows before the moment, not after. */
const ease=1.1
export function directedRate(now:number){
  const i=Math.max(0,shots.findLastIndex(s=>now>=s.from)),here=shots[i]
  let rate=here.rate
  // The rate falls in proportion to the time left, so that every second on
  // screen takes off the same share. pace.ts uses the same rule.
  const near=(base:number,left:number)=>{rate=Math.min(rate,base+Math.max(0,left)*2.2/ease)}
  for(const k of [1,2])if(shots[i+k])near(shots[i+k].rate,shots[i+k].from-now)
  if(i)near(shots[i-1].rate,now-here.from)
  return rate
}
