import type {Vector3} from 'three'
import type {State} from '../flight/state.ts'
import {angle,clamp,mix,smooth} from '../flight/math.ts'
import {body as B} from '../flight/locomotion.ts'
import {job} from '../flight/jobs.ts'
import {pilotEase} from '../flight/eva.ts'
import {tasks} from '../flight/fieldwork.ts'
import {collectFoilTime} from '../flight/operations.ts'
import {V} from '../gpu/geometry.ts'
import type {Actor} from './fieldKit.ts'
import {chestOf} from './carried.ts'

// A crew member with nothing in his hands does not stand like a statue.
// What the pilot does here are quiet versions of things Aldrin did while
// the commander worked (Lunar Surface Journal, "Mobility and Photography"):
// he probably read the checklist sewn on his left glove (AS11-40-5903, note
// at 109:26:54), looked down at the soil and his bootprints (110:16 to 110:27),
// described the light across and down Sun (110:28:40) and inspected Eagle
// and its footpads (110:34:13, 110:51:29). Which of these he does at which
// moment, and every angle below, is ours. Where he walks meanwhile is in
// flight/errands.ts. The deliberate kicks and photographs have their own scripts.
//
// Everything is a function of the mission state and its clock, so a
// rewind, a saved game or a replay shows the same thing. On the Moon the
// head turns unseen inside the fixed helmet, so the life is in the trunk,
// the knees and the arms.
const slot=3.8 // seconds for one thing to look at or do
const fadeIn=[.04,.3] as const,fadeOut=[.7,.96] as const
const twistLimit=.3 // rad: a pressurised A7L turns little at the waist
const behind=[2.1,2.9] as const // rad
const ahead=.2 // rad: nearer than this he is already looking at it
const handover=1.2 // seconds
const yieldBy=.12 // a task's own reach weight at which it has the hand to itself
const hash=(k:number,salt:number)=>{
  const x=Math.sin(k*127.1+salt*311.7)*43758.5453
  return x-Math.floor(x)
}
// Odd and even slots draw from different lists, so that nothing is ever
// done twice running.
const turns=[[0,2,4,6],[1,3,5]] as const
function choice(k:number,salt:number){
  const list=turns[k&1]
  return list[Math.floor(hash(k,salt)*list.length)]
}
/** For measurements: the same walk with and without it. */
export const standing={alive:true}
interface Life{twist:number,lean:number,bend:number,shift:number,roll:number,left?:Vector3,right?:Vector3,grip:number}

/** Give a standing crew member something to do. Call it after every task
 * has set its targets for this frame: a task always wins its hand. */
export function standingLife(s:State,actor:Actor,pilot:boolean){
  const a=s.astronaut,{pose}=actor
  if(!standing.alive)return
  if(!pose.eva||pose.rail||pose.crawl||pose.stroke||pose.pocket||pose.deck)return
  const speed=pilot?a.partnerSpeed:Math.hypot(a.dx,a.dz)
  const turning=Math.abs((pilot?a.partnerTurn:a.turnSpeed)??0)
  // It stops as soon as he walks, turns, jumps or carries a load.
  let free=(1-smooth(.01,pilot?.5:.06,speed))*(1-smooth(.05,1.5,turning))*(1-smooth(0,.03,pose.airborne??0))
  // Nor on the ladder. It eases in once he has stood a moment: a job that
  // has just ended, or his last step, must not bring it on at full.
  free*=(1-clamp(pose.climb??0))*(1-clamp(pose.departure??0))*smooth(0,pilotEase,(pilot?a.pilotRest:a.leadRest)??0)
  // Precision work is braced on the task's own clock.
  free*=1-.8*(pose.taskSway?.weight??0)
  // The pilot has it between jobs, and through the bulk sample, which is
  // the commander's alone. Inside his own jobs a script moves him, starts
  // him walking within one frame and eases a hold on a tool to nothing
  // between two grasps. Anything of his own would be cut short there.
  // The player starts a job at any moment, so it is let down over the
  // job's first moments.
  // So is the seal: the pilot waits at the foot of the ladder meanwhile.
  const during=pilot&&a.work&&!a.staging&&a.work!==job.bulk&&a.work!==job.seal?a.workAt:-1
  const reel=pilot&&a.done>=job.coreB?smooth(0,handover,a.foilTime)*(1-smooth(collectFoilTime-handover,collectFoilTime,a.foilTime)):0
  free*=(during<0?1:1-smooth(0,handover,during))*(1-reel)
  if(free<=0)return
  const held=(w:number|undefined,at:Vector3|undefined)=>at?smooth(0,yieldBy,w??1):0
  const busy=[held(pose.reachRight,pose.right),held(pose.reachLeft,pose.left)]
  // With something in a hand, or a case in each, he does not turn away
  // from it. He eases his weight from one boot to the other instead: the
  // hands stay where the task has them and the body moves under them.
  const loaded=Math.max(...busy,pose.carrying??0)
  const body=free*(pilot?1:.45)
  const salt=pilot?1:2,time=s.age+(pilot?1.7:0)
  const k=Math.floor(time/slot),u=time/slot-k
  const e=smooth(...fadeIn,u)*(1-smooth(...fadeOut,u))
  const side=hash(k,salt+1)<.5?-1:1,much=.85+.15*hash(k,salt+2)
  const life:Life={twist:0,lean:0,bend:0,shift:0,roll:0,grip:0}
  const me=pilot?{x:a.partnerX,z:a.partnerZ,yaw:a.partnerAngle}:{x:a.x,z:a.z,yaw:a.heading}
  // Not over the shoulder: what lies behind him he leaves alone, and the
  // turn must not flip from one side to the other as he passes it.
  const toward=(x:number,z:number)=>{
    const round=angle(Math.atan2(x-me.x,z-me.z)-me.yaw)
    return clamp(round,-twistLimit,twistLimit)*(1-smooth(behind[0],behind[1],Math.abs(round)))
  }
  const planted=1-smooth(0,.06,speed)
  // A hand of his own only where nothing can call him away within the
  // moment: through the bulk sample he stands on his mark until it ends.
  // An arm with a target does not swing, so a hand still coming down as
  // he set off would snap to his side.
  const bulk=tasks[job.bulk-1].seconds,t=a.workAt
  const reading=pilot&&a.work===job.bulk&&!a.staging?smooth(1,2.5,t)*(1-smooth(bulk-3,bulk-1.2,t))*planted:0
  const front=(x:number,down:number,ahead:number)=>V(x,B.shoulderY-down,B.shoulderZ+ahead).applyMatrix4(chestOf(actor))
  const kind=choice(k,salt)
  switch(kind){
    case 0: // the light across the Sun and down it
      life.twist=side*twistLimit*much*e;life.shift=side*.02*e;break
    case 1: // the soil and his own bootprints
      life.lean=.42*much*e;life.bend=.12*e;life.twist=side*.08*e;break
    case 2: // the checklist on the left glove
      // As he puts the cuff down, transfer his weight at the same rate.
      // Otherwise both knees shift on the frame the glove is free.
      if(reading>0)life.left=front(.04,.14,.46)
      life.grip=e*reading
      life.lean=.12*life.grip
      life.twist=.06*life.grip
      life.shift=side*.06*e*(1-reading)
      life.roll=side*.045*e*(1-reading)
      break
    case 3:{ // Eagle and its footpads: round to it, or down at the pad in front
      const round=toward(0,0)
      const far=smooth(.6*ahead,1.4*ahead,Math.abs(round))
      life.twist=mix(side*.12,round,far)*e;life.lean=.4*much*e*(1-far)
      break
    }
    case 4: // easing from one boot to the other
      life.shift=side*.07*much*e;life.roll=side*.05*e;life.twist=-side*.18*much*e;break
    case 5: // trying the knees of the suit, twice
      life.bend=.6*much*e*Math.sin(2*Math.PI*u)**2;life.lean=.1*e;break
    default:{ // where the other man is
      const round=toward(pilot?a.x:a.partnerX,pilot?a.z:a.partnerZ)
      const far=smooth(.6*ahead,1.4*ahead,Math.abs(round)),near=(1-far)*e
      life.twist=mix(side*.18*much,round,far)*e;life.shift=-side*.07*much*near;life.roll=-side*.05*near
    }
  }
  // With a case in each hand he gives at the knees as he shifts his weight.
  // The gloves and the cases stay exactly where they were.
  const kept={shift:side*.105*much*e,roll:side*.05*e,bend:.42*much*e}
  // Not with a tool or a staff in the hand, though: the trunk already
  // balances against a hand held near it, and swaying under that makes
  // the hips twitch. Only the two cases, which hang at his sides.
  const free1=body*(1-loaded),under=body*(pose.carrying??0)*(1-Math.max(...busy.map((b,j)=>(j?pose.left:pose.right)&&!pose.carrying?b:0)))
  pose.life=free*(1-loaded)
  pose.trunkYaw=(pose.trunkYaw??0)+free1*life.twist
  pose.reach=(pose.reach??0)+free1*life.lean
  pose.crouch=(pose.crouch??0)+free1*life.bend+under*kept.bend
  pose.shift=(pose.shift??0)+free1*life.shift+under*kept.shift
  const roll=free1*life.roll+under*kept.roll
  if(roll)pose.trunkRoll=(pose.trunkRoll??0)+roll
  for(const [j,want] of [life.right,life.left].entries()){
    if(!want)continue
    const key=j?'left':'right',reach=j?'reachLeft':'reachRight'
    const task=pose[key],given=pose[reach]??1,weight=free*life.grip
    // A task that is taking this hand draws it over as its own weight
    // rises, and lets it back the same way. Neither ever snaps.
    if(!task&&weight<=0)continue
    pose[key]=task?want.lerp(task,busy[j]):want
    pose[reach]=task?mix(weight,given,busy[j]):weight
  }
}
