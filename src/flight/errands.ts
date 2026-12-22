import {inspectionStart} from './inspection.ts'
import {job} from './jobs.ts'
import {boardSite} from './mesa.ts'
import {footWidth} from './locomotion.ts'

// Where the pilot walks with his own time. During the bulk sample he tries
// the gaits, as Aldrin did from 110:13:15 (Lunar Surface Journal,
// "Mobility and Photography"): a run 10 to 15 m west, out of the
// television picture, and back towards the equipment bay; changes of
// direction "like a football player"; "the so-called kangaroo hop"; a
// sustained pace out to the television camera and a run back to Eagle.
// Then he stands where Aldrin kicked soil from 110:18:31: part way to the
// flag facing Eagle, the same place facing west, and past the flag facing
// north. See mobility.ts for his forward swings. Then the places where he spoke
// about the light (110:21:24, 110:28:40), took a panorama "about 30 to 40
// feet out" from the plus-Z strut (110:31:28) and looked over the minus-Y
// (south) strut (110:34:13). Earlier saves use the original order. Places,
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
  /** Work with the data camera there (dataCamera.ts). */
  camera?:CameraTask
}
/** take: from the table. shoot: pictures of the soil ahead. print: a boot
 * pressed into it. boot: pictures of his own boot, then onto his chest.
 * The inspection transfers follow separately. */
export type CameraTask='take'|'shoot'|'print'|'boot'
/** Seconds of the job: not before, and not worth setting off after. */
interface Leg extends Spot{from?:number,until:number}
export interface Errand{leg:number,t:number,stuck:number,spot?:Spot
  /** Place in the pilot's list on the true clock (trueClock.ts). */
  index?:number}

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
// The data camera. From 110:24:35 the pilot takes it from the table, where
// the commander left it, carries it in his right hand down-Sun (west) and
// photographs the undisturbed soil (AS11-40-5876), his print in it (5877,
// 5878), and his boot set just beyond the print (5879, 5880), done by
// 110:27:02 (Lunar Surface Journal, "Mobility and Photography"). The
// patch was in view of the 16 mm camera in his window, in sunlight. Its
// place here, the stances and the seconds are ours. At 110:52:16 he hands
// the camera back to the commander, who takes the next pictures.
// North-west of Eagle, in sunlight (the shadow covers the nearer ground),
// on ground nobody has trodden by then (checked against the game's prints).
export const printPatch={x:10,z:5.5}
// His centre stands a boot's offset to the left of the line of the print,
// so that his right boot comes down on it.
const sideStep=footWidth
/** How far ahead of where he stands he sets his right boot in the soil. */
export const lunge=.62
// Beside the table, clear of the commander's to and fro, looking at the
// camera where the commander set it down (closeout.ts cameraX).
const fetchSpot=look(4.05,2.6,3.41,2.53,3.2)
// ALSJ 110:35:56, west of the ladder as the box is being sealed.
export const ladderSpot={...inspectionStart,face:inspectionStart.heading}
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
  // The camera, while the commander is out with the scoop for the sixth
  // time (bulk.ts: he leaves the table 4 s into each 19.62 s stroke).
  leg(fetchSpot.x,fetchSpot.z,fetchSpot.face,fetchSpot.stay,walk,103,{from:100,camera:'take'}),
  leg(printPatch.x-lunge,printPatch.z-sideStep,west,5,walk,140,{camera:'shoot'}),
  leg(printPatch.x-lunge,printPatch.z-sideStep,west,2.6,.5,150,{camera:'print'}),
  leg(printPatch.x-.85,printPatch.z-sideStep,west,7,.5,160,{camera:'shoot'}),
  // Round the print, not over it, to set his right boot just beyond.
  leg(printPatch.x+.25,printPatch.z-.8,west,0,.5,165),
  leg(printPatch.x+.48,printPatch.z-sideStep,west,8,.5,175,{camera:'boot'}),
  leg(printPatch.x+1,printPatch.z-1,west,0,.5,180),
  // Keep the old leg numbers for saves. New walks visit these three
  // after the call, before fetching the camera (ALSJ 110:18:31).
  leg(6.9,6.4,kick,6,walk,195),
  leg(6.9,6.4,dueWest,5,walk,205),
  leg(10.6,10.2,dueNorth,6,walk,220),
  // In and out of Eagle's shadow, looking across and down Sun.
  leg(11.6,3.9,.6,6,walk,232),
  leg(10.8,.4,west,7,walk,248),
  leg(9.5,-4.4,-.6,6,walk,265),
  leg(12.1,-1.2,south,6,walk,280),
  leg(15.8,-3.6,-west,6,walk,296),
  leg(11.3,-6.8,-.9,6,walk,312),
  // Deadlines set for runs at Apollo 11's 1.04 m/s, not 1.35.
  leg(7.9,-2.9,-west,6,walk,322),
  leg(13.4,-.4,-.9,6,walk,334),
  leg(11.9,5.8,south,5,walk,346),
  // The panorama, 30 to 40 feet out.
  leg(14.6,1.6,-.9,5,walk,356),
  leg(14.6,1.6,.5,5,walk,364),
  leg(14.6,1.6,1.9,5,walk,372),
  // The south strut, then the front pad, then his mark.
  leg(1.3,-6.1,strut,7,run,400),
  leg(6.5,.9,-1.95,6,run,418),
  leg(6.8,2.6,west,2,walk,428),
  // Approach the plaque before the offer at 110:40:58.
  leg(ladderSpot.x,ladderSpot.z,ladderSpot.face,20,walk,446,{from:437})
]
/** The legs with the camera: taking it, the last boot picture. */
export const cameraLegs={take:bulkLegs.findIndex(l=>l.camera==='take'),boot:bulkLegs.findIndex(l=>l.camera==='boot')}
/** The legs of the gait trial, up to the run back to Eagle. */
export const gaitTrial=11
export const firstScuff=18,northScuff=20,lastScuff=21
const trialLegs:Record<number,Leg>={
  [firstScuff]:{...bulkLegs[firstScuff],face:dueNorth+Math.PI,stay:2.72},
  [firstScuff+1]:{...bulkLegs[firstScuff+1],stay:2.55},
  [northScuff]:{...bulkLegs[northScuff],stay:10.8},
  // ALSJ commentary before 110:20:06. About halfway from the flag
  // to the tripod, just outside the 35 degree television picture.
  [lastScuff]:leg(10.4,14.9,dueNorth,7.4,walk,230)
}
export const scuffStop=(leg:number)=>trialLegs[leg]
// The stops in the shadow now fill the gap before 110:24:35.
// Come back to the camera from the same side as on the earlier walk.
export function surveyLeg(workAt:number,from:number){
  if(from===firstScuff)return lastScuff+3
  if(from===lastScuff+3)return gaitTrial-1
  return nextLeg(workAt,from)
}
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
  if(done===job.bulk)return [look(6.45,.2,4,0,5),look(6.53,1.68,4.3,0,4),look(6.11,-1.3,4,0,5)]
  // Wait facing the open side of the bay. A half turn just as the
  // commander arrives could leave a boot turning at the first restraint.
  if(done===job.inspection)return [look(-3.4,-4.45,-1.5,-1.5,6),look(-4.95,-2.5,-1.5,-1.5,6),look(-5,-4.1,-2.11,-2.11,5),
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
