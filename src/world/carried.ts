import {Quaternion,type Matrix4,type Vector3} from 'three'
import type {Actor} from './fieldKit.ts'
import {solveTrunk} from './body.ts'
import {child,M,V} from '../gpu/geometry.ts'
import {body as B,footWidth} from '../flight/locomotion.ts'
import {carryHands} from '../flight/carry.ts'
import {stance} from '../flight/steps.ts'
import {smooth} from '../flight/math.ts'

/** Displacement of each shoulder joint caused by the gait: the bob of
 * the hips, the lean into a lope, the twist and sway of the thorax. A
 * hand hangs from its shoulder, so whatever the hand holds moves by the
 * same amount. Solved once for each crew member and frame. */
type Follow={shift:[Vector3,Vector3],from:Vector3,to:Vector3,turn:Quaternion,active:number}
const solved=new WeakMap<Actor,({result:Follow|null,poise:number}|undefined)[]>()
const still=new Quaternion()
const toeOut=.075 // as the solver stands a resting boot
const cadenceLoad=[.019,1.084] as const // steps a second, as solveTrunk loads a stance
/** `shared` is 1 for one load in both hands: the solver then turns the
 * thorax less and stands it more upright, and the reference must too. */
function follow(actor:Actor,shared:number){
  const known=solved.get(actor)??[]
  solved.set(actor,known)
  const pose=actor.gait,poise=pose?.poise?.weight??0
  if(known[shared]?.poise===poise)return known[shared].result
  let result:Follow|null=null
  if(pose?.eva&&pose.stride&&!pose.climb&&!pose.rail&&!pose.crawl){
    const time=actor.clock??0
    const joints=(trunk:ReturnType<typeof solveTrunk>)=>
      [-1,1].map(k=>V(k*B.shoulder,B.shoulderY,B.shoulderZ).applyMatrix4(trunk.chest))
    // The same crew member standing at ease on the same spot.
    // Level soles: a dip under one boot lowers the real shoulders, and
    // the load with them, so it must not lower this reference as well.
    // Held quite still. The idle sway dies away in a walking body, so a
    // reference that kept swaying would push the load the other way.
    const rest=joints(solveTrunk(actor.frame,{eva:true,step:0,move:0,stride:stance(pose.stride.previous),sharedLoad:shared,poise:pose.poise,
      treads:[-1,1].map(k=>child(actor.frame,k*footWidth,0,0,0,k*toeOut)),phase:pose.phase,taskSway:{t:-(pose.phase??0),weight:1},
      // The stoop and lean of a heavy carry are posture, not gait.
      crouch:pose.stroke?0:pose.crouch,shift:pose.shift,trunkRoll:pose.trunkRoll},time,true))
    // Starting or ending a task changes the stance, not what the hands hold.
    // Ground speed as the feet have actually covered it, lightly smoothed.
    // A scripted walker's nominal speed can change in a single frame.
    const tool=pose.stride.tool,pace=tool?Math.hypot(tool.vx,tool.vz):pose.stride.speed
    const now=joints(solveTrunk(actor.frame,{...pose,work:false,move:pace,sharedLoad:shared},time,true))
    const from=rest[0].clone().lerp(rest[1],.5),to=now[0].clone().lerp(now[1],.5)
    const turn=new Quaternion().setFromUnitVectors(rest[1].clone().sub(rest[0]).normalize(),now[1].clone().sub(now[0]).normalize())
    // Standing still, every load stays exactly where its task put it.
    // While the boots keep stepping the trunk keeps its gait: through a
    // stop and turn, a pivot on the spot and the steps that settle a halt,
    // so the load goes with the shoulders until the last boot is down.
    // Speed alone let go of it there, and it hung still while the
    // shoulders sank as much as 70 mm. Stepping is weighed as the trunk
    // weighs its stance loading (solveTrunk) and ends with the steps.
    const stepping=smooth(...cadenceLoad,pose.stride.cadence)
    const active=Math.max(smooth(.05,.45,pace),stepping,smooth(0,.05,pose.airborne??0),pose.stroke?1:0)
    to.lerpVectors(from,to,active)
    result={shift:[now[0].sub(rest[0]).multiplyScalar(active),now[1].sub(rest[1]).multiplyScalar(active)],from,to,turn:still.clone().slerp(turn,active),active}
  }
  known[shared]={result,poise}
  return result
}
/** Move a world frame with the hand or hands that hold it. Side is +1
 * for the left glove, −1 for the right and 0 for both: a two-handed load
 * also turns with the line through the shoulders. */
export function withBody(actor:Actor,frame:Matrix4,side:number,weight=1){
  const f=weight>0?follow(actor,side?0:1):null
  if(!f)return frame
  const e=frame.elements,p=V(e[12],e[13],e[14])
  if(side)return frame.clone().setPosition(p.addScaledVector(f.shift[side<0?0:1],weight))
  const turn=still.clone().slerp(f.turn,weight)
  p.sub(f.from).applyQuaternion(turn).add(f.from).addScaledVector(f.to.clone().sub(f.from),weight)
  return M().makeRotationFromQuaternion(turn).multiply(frame).setPosition(p)
}

// What is left of the six-axis spring once the hands' own motion, which
// now comes from the shoulders, is taken out: the load's lag behind them.
function lag(actor:Actor){
  const g=actor.pose.stride,q=g?.carriage?.q
  if(!g||!q)return [0,0,0,0,0,0]
  // Only while the shoulders are supplying that motion. At rest the
  // spring's own settled offset is the whole of it, as it always was.
  const hands=carryHands(g),moving=follow(actor,1)?.active??0
  return q.map((v,j)=>j<3?v-moving*hands[j]:v)
}
// As the trunk settles when it stands holding the box: hips back as far
// as they go and the back a little more upright.
const boxStance={dz:-.128,da:-.1}
/** Take up the stance for the box in front of the chest, by weight. */
export function brace(actor:Actor,weight:number){
  const poise={...boxStance,weight:Math.max(weight,actor.pose.poise?.weight??0)}
  actor.pose.poise=poise
  if(actor.gait)actor.gait.poise=poise
}
/** Both gloves solve to the two handles of one moving object. Contents,
 * lid and guide lines use the same rigid frame throughout the transfer. */
export function supportedBox(actor:Actor){
  const {frame,pose}=actor
  const [x,y,z,rx,ry,rz]=lag(actor)
  return withBody(actor,child(frame,x,1.029+y-.128*(pose.crouch??0),.484+z,rx,ry,rz),0)
}
export function carryGrip(actor:Actor,k:number){
  const [x,y,z,rx,ry,rz]=lag(actor)
  return withBody(actor,child(actor.frame,x*.67,y+rz*k*.217,z-ry*k*.32,rx*.85,ry*.74,rz*.658),k)
}
/** The thorax as the solver will pose it with the targets set so far. */
export const chestOf=(actor:Actor)=>solveTrunk(actor.frame,actor.pose,actor.clock??0).chest
