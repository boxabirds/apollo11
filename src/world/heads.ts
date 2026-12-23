import type {Matrix4,Vector3} from 'three'
import {V,type Frame} from '../gpu/geometry.ts'
import {capMesh,fringes,headNames,headParts,type HeadName} from './headMeshes.ts'
export type {HeadName}
import {DEG,clamp,mix,smooth} from '../flight/math.ts'

// The men's heads (models/heads.json, built by scripts/heads.py), their
// distance levels and the small life of their eyes.
const faceAt=[0,.16,.05] as const // m in the head's frame
const headHeight=.23              // m, chin to crown
/** Share of the picture's height from which a head is drawn in full. */
// A touch screen's smaller graphics chip keeps the far mesh until a face fills the view.
const touch=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
const closeUp=touch?.6:.17
/** Is this head large enough in the picture for the near mesh? */
export function closeHead(f:Frame,at:Vector3){
  const d=Math.max(.01,f.cam.eye.distanceTo(at))
  return headHeight/(2*d*Math.tan(f.cam.fov*Math.PI/360))>closeUp
}

// Idle eyes. A man blinks about 15 times a minute, a fifth of a second each.
// The eyes rest on a point for a second or two and jump, mostly to what he is
// doing. Rates are general physiology; the mix of places is my choice.
const blinkEvery=4.1,blinkSeconds=.23,closing=.3 // s, s, share of the blink spent closing
const restSeconds=1.35,jumpSeconds=.045
const wander=[.2,.09],tremble=[.02,.012]         // radians across and up
// People end a look with the eyes within 44 degrees, counted from side to side, and turn the head for the
// rest (Stahl, Experimental Brain Research 126, 1999, 41-54). Up and down is an estimate.
const reach=[22*DEG,.3]                           // radians the eyes turn at most
const held=15*DEG                                 // radians to the side beyond which the head turns: room for small jumps
const easing=.1                                   // radians, how gently it takes over
const attention=.62                               // share of rests spent on the task
const work=.16                                    // radians below level, with no task given
const span=[.6,.45]                               // as gazeSpan in skin.wgsl
const meetStep=.0115,meetMost=7                   // radians each eye turns in, per step of three bits: as skin.wgsl
const eyesApart=.063                              // m
const hash=(n:number)=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x)}
const face=V(),goal=V()
export type Sight={blink:number,yaw:number,pitch:number,meet?:number}
const sight:Sight={blink:0,yaw:0,pitch:0},from:Sight={blink:0,yaw:0,pitch:0}
function rest(out:Sight,cell:number,seed:number,yaw:number,pitch:number){
  const pick=hash(cell+seed*31.7),a=hash(cell*1.7+seed)-.5,b=hash(cell*2.3+seed*5.1)-.5
  const at=pick<attention?tremble:wander
  const hold=pick<attention?1:.45
  out.yaw=clamp(yaw*hold+2*a*at[0],-reach[0],reach[0])
  out.pitch=clamp(pitch*hold+2*b*at[1],-reach[1],reach[1])
}
/** Where the eyes are at a time, with a task at yaw and pitch in the head's frame. */
export function eyesAt(time:number,seed:number,yaw=0,pitch=-work,out=sight){
  const t=time/restSeconds+seed*7.3,cell=Math.floor(t)
  // Rests differ in length: move each jump within its cell.
  const start=.55*hash(cell+seed*3.1),into=(t-cell-start)*restSeconds
  rest(from,into<0?cell-2:cell-1,seed,yaw,pitch);rest(out,into<0?cell-1:cell,seed,yaw,pitch)
  const u=into<0?1:smooth(0,jumpSeconds,into)
  const far=Math.abs(out.yaw-from.yaw)+Math.abs(out.pitch-from.pitch)
  out.yaw=mix(from.yaw,out.yaw,u);out.pitch=mix(from.pitch,out.pitch,u)
  const b=time/blinkEvery+seed*3.9,beat=Math.floor(b)
  const age=(b-beat-.7*hash(beat+seed*17.3))*blinkEvery/blinkSeconds
  const shut=(x:number)=>x<=0||x>=1?0:x<closing?smooth(0,closing,x):1-smooth(closing,1,x)
  // Now and then a second blink follows at once. A large jump of the eyes hides in a half blink.
  const twice=hash(beat*3.3+seed)>.85?shut(age-1.25):0
  const cover=into>=0&&far>.3?.7*shut(into/blinkSeconds):0
  out.meet=0
  out.blink=Math.max(shut(age),twice,cover)
  return out
}
/** How much farther a head has to turn, about its own axis, for its eyes to rest on a point in comfort, radians. */
export function headFollows(head:Matrix4,target:Vector3){
  const e=head.elements
  goal.copy(target).sub(face.set(...faceAt).applyMatrix4(head))
  const yaw=Math.atan2(goal.x*e[0]+goal.y*e[1]+goal.z*e[2],goal.x*e[8]+goal.y*e[9]+goal.z*e[10])
  const over=(by:number)=>(by+Math.hypot(by,easing))/2
  return Math.sign(yaw)*(over(Math.abs(yaw)-held)-over(-held))
}
/** Six bits of blink, seven of yaw, eight of pitch and three of how far the two eyes turn in to
 * meet on something near. Exact in a float (headSight in skin.wgsl). */
export function packSight({blink,yaw,pitch,meet=0}:Sight){
  const part=(x:number,limit:number,most:number)=>Math.round((clamp(x/limit,-1,1)+1)*most/2)
  return Math.round(63*clamp(blink,0,1))+2**6*part(yaw,span[0],127)+2**13*part(pitch,span[1],255)+2**21*clamp(Math.round(meet/meetStep),0,meetMost)
}
const eyeAhead=.03 // m, the eyes are in front of the point the gaze is measured from
/** What the eyes attend to, seen from the head. Out of reach, they rest ahead. */
function toward(head:Matrix4,target:Vector3|undefined,seed:number,time:number){
  if(!target)return eyesAt(time,seed)
  const e=head.elements
  goal.copy(target).sub(face)
  const x=goal.x*e[0]+goal.y*e[1]+goal.z*e[2],y=goal.x*e[4]+goal.y*e[5]+goal.z*e[6],z=goal.x*e[8]+goal.y*e[9]+goal.z*e[10]
  const yaw=Math.atan2(x,z),pitch=Math.atan2(y,Math.hypot(x,z))
  if(Math.abs(yaw)>1.1||Math.abs(pitch)>1.1)return eyesAt(time,seed)
  const eyes=eyesAt(time,seed,yaw,pitch)
  eyes.meet=Math.atan(eyesApart/2/Math.hypot(x,y,z-eyeAhead))
  return eyes
}
/** A head in the communications cap, with the hair that falls out from under it. */
export function drawCapped(f:Frame,name:HeadName,head:Matrix4,target?:Vector3){
  drawHead(f,name,head,false,target)
  f.draw(capMesh(name),head)
  const fringe=fringes.get(name)
  if(fringe&&closeHead(f,V(...faceAt).applyMatrix4(head)))f.draw(fringe,head)
}
/** The head and, where no cap covers it, the hair. */
export function drawHead(f:Frame,name:HeadName,head:Matrix4,hair:boolean,target?:Vector3,exterior=false){
  const p=headParts.get(name)!,seed=headNames.indexOf(name)+1
  face.set(...faceAt).applyMatrix4(head)
  const near=closeHead(f,face)
  const eyes=packSight(toward(head,target,seed,f.clock))
  f.draw(near?p.near:p.far,head,1,0,true,eyes,exterior)
  if(hair)f.draw(near?p.hair:p.thin,head,1,0,true,eyes,exterior)
}
