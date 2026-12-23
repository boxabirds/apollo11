import {Quaternion,type Matrix4,type Vector3} from 'three'
import {child,M,V,X,type Frame} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {visorTimes,tvTime} from '../flight/tvTimes.ts'
import {DEG,mix,smooth} from '../flight/math.ts'
import {startBulk,cycle} from '../flight/bulk.ts'
import {job} from '../flight/fieldwork.ts'
import shape from '../data/glove.json' with {type:'json'}
import {phase,type Actor} from './fieldKit.ts'
import {drawHead,type HeadName} from './heads.ts'

// The gold visor of the commander's outer helmet (models/leva.mjs).
//
// What the record has. Up: on the 16 mm film, 109:35:08 to 109:35:43, and in
// AS11-40-5894 at the MESA, about 110:34. "Verify EV visor is up" is on the
// checklist at 108:30:56. When he moved it is not recorded, so these are estimates. He
// lowers it as he carries the television camera out of Eagle's shadow, raises it in the
// shade at the table between two scoops before that photograph, and
// lowers it there again before he goes out into the sunlight for the inspection.

type Move={
  /** Where he is in the job. */
  at:(s:State)=>number,right:boolean,raise:boolean,
  /** The hand goes to the visor, takes it along, and comes back: seconds of the job. */
  reach:readonly [number,number],turn:readonly [number,number],back:readonly [number,number],
  /** For so long after it the note about the estimate stays. The scoops run fast. */
  note:number}
const pouredBefore=16 // scoops
// The Director runs the scoops up to 41 times as fast and holds him from afar, so this one is
// over in a few pictures. Nearer the start his left hand is free only as he walks into the sun.
const atTable=startBulk+pouredBefore*cycle,inShade=15
const taking=(from:number)=>({reach:[from,from+1.45],turn:[from+1.5,from+2.3],back:[from+2.35,from+3.8]}) as const
export const visorMoves:readonly Move[]=[
  {at:s=>tvTime(s.astronaut),right:true,raise:false,reach:visorTimes.reach,turn:visorTimes.lower,back:visorTimes.back,note:3},
  // The right hand has the scoop.
  {at:s=>phase(s,job.bulk),right:false,raise:true,...taking(atTable-.7),note:55},
  {at:s=>phase(s,job.inspection),right:true,raise:false,...taking(inShade),note:3},
]

// It turns about the middle of its own ellipsoid, on the pivots at the ears.
const hinge={y:.162,z:.021}   // m, in the helmet's frame
const raised=107*DEG          // leaves its lower edge just under the brow of the hood
const tuck=.94                // of its size, once inside: it is longer than it is high, and the hood is not
const tucked=.2               // share of the turn over which it draws in
const neck=.624               // m, the neck ring above the chest's origin (body.ts)

/** 1 with the gold visor up under the hood, 0 with it down over the face. */
export const visorUp=(s:State)=>visorMoves.reduce((up,m)=>mix(up,Number(m.raise),smooth(...m.turn,m.at(s))),1)

/** Where the gold visor is, turned up by this share. */
export function goldVisorAt(helmet:Matrix4,up:number){
  const size=1-(1-tuck)*smooth(0,tucked,up)
  return child(helmet,0,hinge.y,hinge.z).multiply(X(-raised*up))
    .multiply(M().makeScale(size,size,size)).multiply(M().makeTranslation(0,-hinge.y,-hinge.z))
}

export function drawOpenHelmet(f:Frame,head:HeadName,helmet:Matrix4,up:number,reflect:number,gaze?:Vector3){
  f.draw('openHelmet',helmet)
  drawHead(f,head,helmet,false,gaze)
  f.draw('carrier',helmet)
  f.draw('goldVisor',goldVisorAt(helmet,up),1,reflect)
  f.draw('clearVisor',helmet,1,reflect,false)
}

/** The place on the visor's lower edge that his glove takes, to his right or his left. */
export const visorLip=(right:boolean)=>V(right?-.095:.095,.07,.12)
const fingers=.34             // curl: flat fingers behind the edge
// How the glove lies on that edge with the visor up, and the way the elbow points: found by a
// search over all of them for the one that stays well within every stop of the suited arm, and
// clear of the chest pack, through the whole stroke. Mirrored for the left hand.
const palm={down:60*DEG,inward:15*DEG},point=30*DEG // the palm's normal; the fingers, from upright towards the nose
const follows=.3              // share of the visor's turn that the hand makes with it
const elbow=[.5,-1,.1] as const // out, up, forward
const anchor=V(...shape.anchor as [number,number,number])
/** His glove on the edge of the visor, in the chest's frame. */
export function gloveOnVisor(right:boolean,up:number){
  const side=right?-1:1,turn=new Quaternion().setFromAxisAngle(V(1),-raised*up*follows)
  const face=V(-side*Math.sin(palm.inward),-Math.sin(palm.down),-Math.cos(palm.down)).normalize()
  const back=V(side*Math.sin(point),-Math.cos(point))
  back.addScaledVector(face,-back.dot(face)).normalize()
  face.applyQuaternion(turn);back.applyQuaternion(turn)
  const glove=M().makeBasis(V().crossVectors(back,face),back,face)
  const lip=visorLip(right).applyMatrix4(goldVisorAt(child(M(),0,neck,0),up))
  return glove.setPosition(lip.sub(anchor.clone().applyMatrix4(glove)))
}
/** How much of the hand the visor has: none at first, all on the lip. */
const held=(m:Move,t:number)=>smooth(...m.reach,t)*(1-smooth(...m.back,t))
/** The same for the right hand on the mast of the television camera. */
export const visorHand=(u:number)=>held(visorMoves[0],u)
/** His own glove moves the visor. The other one keeps what it has: the television
 * camera, which weighs 8 N here, or the scoop. */
export function moveVisor(s:State,{pose}:Actor){
  for(const m of visorMoves){
    const weight=held(m,m.at(s))
    if(weight<=0)continue
    pose[m.right?'gestureRight':'gestureLeft']={weight,glove:gloveOnVisor(m.right,visorUp(s)),toward:V(m.right?-elbow[0]:elbow[0],elbow[1],elbow[2]),grip:fingers}
  }
}
/** The move that is on the picture now, for the note that its time is an estimate. */
export function visorNote(s:State){
  const before=1 // s
  const m=visorMoves.find(m=>m.at(s)>=m.turn[0]-before&&m.at(s)<m.turn[1]+m.note)
  return m?(m.raise?'raises':'lowers'):undefined
}
