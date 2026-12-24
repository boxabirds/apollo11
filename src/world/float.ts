import {Quaternion,Vector3,type Matrix4} from 'three'
import {M,V,child} from '../gpu/geometry.ts'
import {TAU,mix,smoother} from '../flight/math.ts'
import {body as B} from '../flight/locomotion.ts'
import {chain,type Seated} from './body.ts'

/** Out of the couch in weightlessness. `weight` runs from strapped in (0) to adrift (1). */
export interface Drift{
  weight:number
  /** Hip position and body directions in the cabin, metres. */
  at:Vector3
  up:Vector3
  ahead:Vector3
  /** Turn and nod of the head, radians. */
  look:readonly [number,number]
  /** Handholds in the cabin for the man's right and left hand. */
  hands?:readonly [Vector3?,Vector3?]
  /** How firmly each hand takes its hold, 0 (relaxed in front) to 1 (default). */
  grip?:readonly [number,number]
  /** How far a free hand is drawn in to the chest, 0 to 1, to pass through an opening. */
  fold?:number
  /** Forward lean of the trunk, radians. */
  lean?:number
  /** Hip and knee bend, radians, where the relaxed posture will not fit: legs
   * hang nearly straight in the forward tunnel. */
  legs?:readonly [number,number]
  /** How far the hips wander, metres. */
  wander:number
}
// Relaxed posture in weightlessness: hips and knees part bent, forearms raised in front.
// The angles are estimates by eye, not measurements.
export const couchLean=-.084
const hipBend=.9,kneeBend=1.05,trunkLean=.1,pointedToes=.42
const wrists=V(.17,.33,.405) // from the lower spine, in the chest frame
const folded=V(.13,.27,.28) // the same, arms drawn in
const ankleHeight=.128
const protraction=.04 // shoulders drawn forward and down by the raised arms, as in the outer couches
// Breathing and air currents. Periods are long and unequal, so the motion never repeats plainly.
const turns=[31,43,37] // seconds

const spot=(m:Matrix4)=>V().setFromMatrixPosition(m)
function between(a:Matrix4,b:Matrix4,u:number){
  if(u<=0)return a.clone()
  const q=new Quaternion().setFromRotationMatrix(a).slerp(new Quaternion().setFromRotationMatrix(b),u)
  return M().makeRotationFromQuaternion(q).setPosition(spot(a).lerp(spot(b),u))
}
export function facing(at:Vector3,up:Vector3,ahead:Vector3){
  const y=up.clone().normalize(),z=ahead.clone().addScaledVector(y,-ahead.dot(y)).normalize()
  return M().makeBasis(y.clone().cross(z),y,z).setPosition(at)
}
// The room in front of the trunk that a wrist keeps, in the chest's frame, m: how far forward, and
// where to the side, above and below it ends.
const front={ahead:.27,side:[.2,.28],above:[.6,.75],below:[-.22,-.08]} as const
/** On its way from one hold to the next a hand goes round the front of him, not through him. */
function aroundTrunk(wrist:Vector3,chest:Matrix4,u:number){
  const p=wrist.clone().applyMatrix4(chest.clone().invert())
  const near=u*(1-smoother(...front.side,Math.abs(p.x)))*(1-smoother(...front.above,p.y))*smoother(...front.below,p.y)
  if(p.z<front.ahead)wrist.copy(p.setZ(mix(p.z,front.ahead,near)).applyMatrix4(chest))
}
/** Ease a seated skeleton off the couch. Bones keep their lengths at every weight, and
 * weight 0 returns the seated pose itself, so leaving and returning are one movement. */
export function adrift(rest:Seated,base:Matrix4,d:Drift,time:number):Seated{
  if(d.weight<=0)return rest
  const u=smoother(0,1,d.weight),wave=(i:number,shift=0)=>Math.sin(TAU*time/turns[i]+shift)
  const goal=facing(d.at.clone().add(V(wave(0),wave(1,1.1),wave(2,2.3)).multiplyScalar(d.wander)),d.up,d.ahead).premultiply(base)
  const wobble=d.wander*1.6
  const pelvis=between(rest.pelvis,child(goal,0,0,0,wobble*wave(1),wobble*wave(2),wobble*wave(0,.7)),u)
  const lumbar=child(pelvis,0,B.lumbarY,B.lumbarZ)
  const chest=child(pelvis,0,.002*Math.sin(2.12*time),0,mix(couchLean,d.lean??trunkLean,u))
  const seat=rest.chest.clone().invert()
  // From the way his head lay in the couch.
  const lay=chest.clone().multiply(seat).multiply(rest.helmet)
  const helmet=between(lay,child(chest,0,.624,0,d.look[1]+.05*wave(1,.4),d.look[0]+.11*wave(0,2)),u)
  const limbs=rest.limbs.map(old=>{
    const {k}=old,hip=V(k*B.hip,0,0).applyMatrix4(pelvis)
    const bend=(d.legs?.[0]??hipBend)+.07*wave(1,k),shin=bend-(d.legs?.[1]??kneeBend)-.06*wave(2,k)
    const free=V(k*(B.hip+.05),-B.thigh*Math.cos(bend)-B.shin*Math.cos(shin),B.thigh*Math.sin(bend)+B.shin*Math.sin(shin)).applyMatrix4(pelvis)
    const knee=V(-k*.082,1,.186).transformDirection(base).lerp(V(k*.12,.1,1).transformDirection(pelvis),u)
    const leg=chain(hip,old.ankle.clone().lerp(free,u),knee,B.thigh,B.shin,true)
    const ankle=leg.end
    const sole=between(old.sole,child(leg.lower,0,-B.shin,0,pointedToes),u).setPosition(ankle).multiply(M(0,-ankleHeight,0))
    const shoulder=old.shoulder.clone().applyMatrix4(seat).lerp(V(k*B.shoulder,B.shoulderY-protraction,B.shoulderZ+protraction),u).applyMatrix4(chest)
    const held=d.hands?.[k<0?0:1]
    const easy=wrists.clone().lerp(folded,d.fold??0)
    const relaxed=V(k*easy.x,easy.y+.02*wave(1,2*k),easy.z+.015*wave(0,k)).applyMatrix4(chest)
    const hold=d.grip?.[k<0?0:1]??1
    if(held&&hold>0)relaxed.lerp(held.clone().add(V(wave(0,k),wave(1,2*k),wave(2,k)).multiplyScalar(d.wander)).applyMatrix4(base),hold)
    const reach=old.arm.end.clone().lerp(relaxed,u)
    aroundTrunk(reach,chest,u)
    const arm=chain(shoulder,reach,old.elbow.clone().transformDirection(base).lerp(V(k*.36,-1,-.05).transformDirection(chest),u),B.humerus,B.forearm,false)
    const wrist=child(arm.lower,0,-B.forearm,0)
    const glove=between(old.glove,child(wrist,0,0,0,-.2,-k*.95,-k*.06),u).setPosition(arm.end)
    return {...old,hip,leg,ankle,sole,shoulder,arm,wrist,glove,curl:mix(old.curl,.5,u),holding:old.holding&&d.weight<.12}
  })
  return {...rest,pelvis,lumbar,chest,helmet,limbs}
}
