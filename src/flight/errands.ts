import {job} from './jobs.ts'
import {boardSite} from './mesa.ts'

// Where the pilot walks with his own time. During the bulk sample he tries
// the gaits, as Aldrin did from 110:13:15 (Lunar Surface Journal,
// "Mobility and Photography"): a run 10 to 15 m west, out of the
// television picture, and back towards the equipment bay; changes of
// direction "like a football player"; "the so-called kangaroo hop"; a
// sustained pace out to the television camera and a run back to Eagle.
// Then he stands where Aldrin kicked soil from 110:18:31: part way to the
// flag facing Eagle, the same place facing west, and past the flag facing
// north. The kicks are not played. Then the places where Aldrin spoke
// about the light (110:21:24, 110:28:40), took a panorama "about 30 to 40
// feet out" from the plus-Z strut (110:31:28) and looked over the minus-Y
// (south) strut (110:34:13). The game plays the first ten minutes of the
// sample in ten seconds, so all of this comes later than it did. Places,
// lengths and the walks between the other jobs are ours, see
// docs/audit/surface.md. Positions are in Eagle's frame: x out from the
// ladder (west), z to the north leg.
export interface Spot{
  x:number,z:number,face:number
  /** Seconds there. With none he turns past it without stopping. */
  stay:number
  /** Top speed in m/s, at most 1.04 (eva.ts). Over about 0.98 he lopes. */
  pace:number
  hop?:boolean
}
/** Seconds of the job: not before, and not worth setting off after. */
interface Leg extends Spot{from?:number,until:number}
export interface Errand{leg:number,t:number,stuck:number,spot?:Spot}

const walk=.82,run=1.35,hopping=.9
const west=Math.PI/2,south=Math.PI
// Compass directions in Eagle's frame (terrain.ts, fromCompass).
const dueWest=1.339,dueNorth=-.231
const leg=(x:number,z:number,face:number,stay:number,pace:number,until:number,more:Partial<Leg>={}):Leg=>
  ({x,z,face,stay,pace,until,...more})
const look=(x:number,z:number,tx:number,tz:number,stay:number,pace=walk):Spot=>
  ({x,z,face:Math.atan2(tx-x,tz-z),stay,pace})
const strut=look(1.3,-6.1,0,-4.2,9).face
const kick=look(6.9,6.4,0,0,0).face
export const bulkLegs:readonly Leg[]=[
  // Round the solar wind foil and the commander's patch, then west.
  leg(.3,8.6,0,0,walk,30),
  leg(2.6,10.4,dueWest,0,walk,35),
  leg(13.5,13,-2.4,.7,run,45),
  leg(7.4,5.9,0,.8,run,55),
  // Cutting from one direction to another.
  leg(9.2,8,0,0,1,62),
  leg(8,10.2,0,0,1,66),
  leg(9.4,11.6,0,.6,1,70),
  leg(8.8,16.2,0,.8,hopping,85,{hop:true}),
  leg(9.9,18.2,south,1,walk,92),
  leg(9,10,south,0,run,98),
  leg(7.6,4.9,-2.3,.8,run,104),
  // Where he kicked the soil.
  leg(6.9,6.4,kick,7,walk,120),
  leg(6.9,6.4,dueWest,6,walk,130),
  leg(10.6,10.2,dueNorth,7,walk,150),
  // In and out of Eagle's shadow, looking across and down Sun.
  leg(11.6,3.9,.6,10,walk,175),
  leg(10.8,.4,west,12,walk,200),
  leg(9.5,-4.4,-.6,11,walk,225),
  leg(12.1,-1.2,south,10,walk,245),
  leg(15.8,-3.6,-west,11,walk,265),
  leg(11.3,-6.8,-.9,12,walk,285),
  // Deadlines set for runs at Apollo 11's 1.04 m/s, not 1.35.
  leg(7.9,-2.9,-west,11,walk,282),
  leg(13.4,-.4,-.9,12,walk,296),
  leg(11.9,5.8,south,9,walk,312),
  // The panorama, 30 to 40 feet out.
  leg(14.6,1.6,-.9,7,walk,320,{from:290}),
  leg(14.6,1.6,.5,7,walk,330),
  leg(14.6,1.6,1.9,7,walk,340),
  // The south strut, then the front pad, then his mark.
  leg(1.3,-6.1,strut,9,run,385,{from:352}),
  leg(6.5,.9,-1.95,8,run,408),
  leg(6.8,2.6,west,3,walk,420)
]
/** The legs of the gait trial, up to the run back to Eagle. */
export const gaitTrial=11
/** The next leg there is still time for. */
export function nextLeg(workAt:number,from:number){
  let i=from
  while(i<bulkLegs.length&&bulkLegs[i].until<workAt)i++
  return i
}
// Where he may go between jobs. The first few of each list are a pace or
// two from his mark, so a job can call him back at once. The rest are for
// when the commander still has some way to come.
export const nearby=1.37
const clearOfBox=1.4 // m
const pad={front:{x:4.25,z:0},north:{x:0,z:4.25},rear:{x:-4.25,z:0},south:{x:0,z:-4.25}}
// The plaque is on the front leg, behind the ladder.
const around=[look(6.4,.5,3.2,0,8),look(2.6,4.75,pad.north.x,pad.north.z,6),look(1.2,-6,pad.south.x,pad.south.z,8),
  look(8.6,-2.4,2,-1,7),look(10.5,3.4,0,0,7)]
export function outings(done:number):readonly Spot[]{
  if(done===job.contingency)return [look(6.4,1.35,pad.front.x,pad.front.z,6),look(6.15,2.05,0,0,5),
    look(6.35,.7,pad.front.x,pad.front.z,6),look(5.75,2.35,12,9,5),...around]
  if(done===job.flag)return [look(1.1,5.4,pad.north.x,pad.north.z,6),look(.1,7,pad.north.x,pad.north.z,5),
    look(1.5,7.75,4,14,5),look(2.5,6.1,0,0,5),look(-5.9,1.2,pad.rear.x,pad.rear.z,8),look(-3.6,7.6,-1,1,7)]
  if(done===job.bulk)return [look(-3.4,-4.45,-1.5,-1.5,6),look(-4.95,-2.5,-1.5,-1.5,6),look(-5,-4.1,-9,-12,5),
    look(-5.8,-1.2,pad.rear.x,pad.rear.z,7),look(-1.2,-5.9,pad.south.x,pad.south.z,7)]
  if(done===job.reflector||done===job.coreA)return [look(4.8,2.35,4.1,.2,6),look(4.85,3.75,9,8,5),look(4.4,4.2,0,0,5),...around]
  // At the foot of the ladder: up under Eagle, and its north side. Not
  // where the commander comes to stand with the box.
  if(done>=job.seal)return [look(6.1,1.9,2,0,6),look(4.6,2.3,0,0,5),...around.filter(p=>Math.hypot(p.x-boardSite.x,p.z-boardSite.z)>clearOfBox)]
  // With the flag staff in his hand and at the table after the cores he
  // stays where the jobs leave him.
  return []
}
export const spotOf=(e:Errand|undefined):Spot|undefined=>e&&(e.spot??bulkLegs[e.leg])
export const pick=(n:number,salt:number)=>{
  const x=Math.sin(n*127.1+salt*311.7)*43758.5453
  return x-Math.floor(x)
}
