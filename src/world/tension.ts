import {job} from '../flight/jobs.ts'
import {landmarks} from '../flight/missionTime.ts'
import {firstView} from '../flight/firstStep.ts'
import {GET} from '../flight/transfer.ts'
import {isDock,type Phase,type State} from '../flight/state.ts'

/** How tightly the director holds the picture when the player borrows it.
 * The director decides what matters. The player's turn, zoom and pan are
 * an elastic offset on top of the director's picture.
 * - key: a key moment. Taut. The view glides back the moment the player lets go.
 * - task: the player has a job. A brief look, then back to the view the job needs.
 * - quiet: an orbit or a coast. Slack. The player may linger, then it glides
 *   back, always in time for the next key moment.
 * - free: the player walks. For now the same return as a quiet stretch.
 * The owner corrects this list. Nothing else needs to change. */
export type Tension='key'|'task'|'quiet'|'free'

/** Wall-clock seconds that a quiet scene waits after the player lets go
 * before it starts back. TO BE SETTLED BY PLAYTEST. */
export const quietLinger=8
/** Wall-clock seconds of a brief look during a task. */
export const taskLook=1.5
export const linger:Record<Tension,number>={key:0,task:taskLook,quiet:quietLinger,free:quietLinger}
/** Wall-clock seconds for the glide back to close 99 % of the offset. */
export const returnSeconds=1.2
/** The leash is taut for this many wall-clock seconds before a key moment,
 * which leaves the glide time to finish before it, and after it. */
export const keyLead=2*returnSeconds,keyAfter=4

export const sceneTension:Record<Phase,Tension>={
  arm:'free',               // crew ingress, walking the access arm
  hatch:'quiet',            // cabin checks
  ready:'quiet',            // waiting for launch readiness
  count:'key',              // final count, engine start and liftoff
  sic:'task',sii:'task',sivb:'task', // powered flight to orbit
  park:'quiet',             // Earth parking orbit
  tli:'task',               // translunar injection burn
  separate:'task',transpose:'task',extract:'task', // turnaround and docking
  outward:'quiet',loi:'quiet', // coast to the Moon
  capture:'task',           // lunar orbit insertion burn
  orbit:'quiet',            // lunar orbit
  undock:'task',doi:'task', // Eagle leaves and burns
  low:'quiet',              // low lunar orbit
  pdi:'task',brake:'task',approach:'task',final:'task', // landing
  landed:'quiet',           // Tranquility Base before the moonwalk
  eva:'free',               // see jobTension
  return:'quiet',           // ascent checks
  rise:'task',              // ascent burn
  rendezvous:'quiet',       // coasts between rendezvous burns
  dock:'task',              // docking with Eagle
  link:'quiet',             // crew transfer
  tei:'task',depart:'task', // Eagle jettison and the burn home
  inward:'quiet',           // coast to Earth
  service:'task',orient:'task',entry:'task', // heat shield forward
  drogue:'key',mains:'key', // parachutes
  splash:'task',            // splashdown and uprighting
  complete:'quiet',
}
/** Moonwalk jobs. Walking between them is free. */
export const jobTension:Record<number,Tension>={
  [job.idle]:'free',
  [job.contingency]:'task',[job.station]:'task',[job.flag]:'task',[job.bulk]:'task',
  [job.inspection]:'task',[job.fetch]:'task',[job.reflector]:'task',[job.coreA]:'task',[job.coreB]:'task',
  [job.tools]:'task',[job.basalt]:'task',[job.seal]:'task',[job.board]:'task',
}
/** Scenes whose first instant is a key moment. */
export const keyStarts:Partial<Record<Phase,string>>={
  sic:'Liftoff',sii:'First stage cutoff and staging',sivb:'Second stage cutoff and staging',
  park:'Third stage cutoff',tli:'Third stage restart',separate:'Translunar injection cutoff',
  capture:'Lunar orbit insertion, engine start',orbit:'Lunar orbit insertion, engine stop',
  doi:'Descent orbit insertion, engine start',low:'Descent orbit insertion, engine stop',
  brake:'Powered descent, engine start',landed:'Touchdown and engine stop',
  rise:'Liftoff from the Moon',rendezvous:'Ascent engine stop',link:'Docking with Eagle',
  depart:'Transearth injection, engine start',inward:'Transearth injection, engine stop',
  drogue:'Drogue parachutes',mains:'Main parachutes',splash:'Splashdown',
}
const landmark=(name:string)=>landmarks.find(e=>e.name===name)!.time
/** Key moments inside a scene, as mission times. */
export function keyTimes(s:State):number[]{
  if(s.phase==='count')return [landmark('Engine start command'),landmark('Liftoff')]
  if(s.phase==='sic')return [landmark('Liftoff')]
  if(s.phase==='orbit')return [GET.loi2]
  if(s.phase==='rendezvous'&&s.encounter)return s.encounter.pulses.flatMap(p=>[p.begin,p.end])
  return []
}
/** Key moments that the state shows as they happen. */
export function keyNow(s:State){
  return isDock(s.phase)&&s.docking.contactAge>=0
}
/** Tension of the scene itself, before any nearby key moment. */
export function tensionOf(s:State):Tension{
  if(s.cabin&&s.cabin.stage!=='done')return s.cabin.stage==='burn'&&s.age<6&&s.cabin.crew?'key':'task'
  if(s.phase!=='eva')return sceneTension[s.phase]
  const a=s.astronaut
  // The climb down and the first step are one key moment.
  if(a.ladder<1||firstView(s))return 'key'
  return a.staging?'free':jobTension[a.work]??'task'
}
// Faster than the sway of a planted stance, m/s.
const strolling=.05
/** The player walks the commander, free of any job. The director then tracks
 * him: the walking shot swings in behind (chase.ts) and a look the player
 * took is given back at once, with no wait after release. */
export function walking(s:State){
  const a=s.astronaut
  return s.phase==='eva'&&a.ladder>=1&&!a.work&&Math.hypot(a.dx,a.dz)>strolling
}
/** The picture changes with the scene. An offset is never carried into the next one. */
export function sceneOf(s:State){
  const a=s.astronaut
  return s.phase+(s.phase==='eva'?'/'+a.work+'/'+a.done+'/'+(a.ladder<1?'ladder':''):'')
}
/** Mission time of the next key moment or the end of the scene, if known. */
export function nextKey(s:State){
  let t=s.target>s.time?s.target:Infinity
  for(const k of keyTimes(s))if(k>s.time)t=Math.min(t,k)
  return t
}
