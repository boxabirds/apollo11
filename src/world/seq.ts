import type {Matrix4} from 'three'
import {V,Y,child,type Frame} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import {unloadClock} from '../flight/science.ts'

// Looking straight into Quad II, +X points towards the observer's right.
// The hinge lies outside the grip ends at Z=2.911 m. The lower leaf
// folds over the upper before either extraction track can move.
export const scienceBay=(lower:Matrix4)=>lower.clone().multiply(Y(.75*Math.PI))
export const doorZ=2.977
// The narrow door on the left has its own hinge (ALSJ 110:53:14). Its handle, and where its
// retract lanyard is tied, in its own frame. The eye for that lanyard is on the seal, m.
export const sideHandle=[.216,-.343,.05] as const
const sideTie=[.2,.46,.028] as const,sideEye=[-.79,2.267,3] as const
export const sideDoor=(bay:Matrix4,open:number)=>child(bay,-.804,1.799,doorZ,0,-1.824*open)
/** The lanyard of the narrow door, from its top edge to the eye. */
export const sideLanyard=(bay:Matrix4,open:number)=>
  [V(...sideTie).applyMatrix4(sideDoor(bay,open)),V(...sideEye).applyMatrix4(bay)] as const
export function seqDoors(f:Frame,bay:Matrix4,side=0,open=0,insulation?:Matrix4,unlatch=0){
  f.draw('seqSeal',bay)
  const cover=insulation??child(bay,.85,1.509,3.108)
  f.draw('seqBlanket',cover)
  for(const k of [-1,1])f.draw('seqStop',child(bay,.126+k*.391,1.271,3.031,0,0,Math.PI-k*1.627*unlatch))
  f.draw('seqSide',sideDoor(bay,side))
  const top=child(bay,.126,2.31,doorZ,-1.486*open)
  f.draw('seqUpper',top)
  f.draw('seqLower',child(top,0,-.51,0,2.839*open))
  return cover
}

export function bayMotion(t:number){
  const clock=unloadClock(t)
  const cover=smooth(2.221,2.78,clock)
  // He opened the narrow door first (110:53:14), on his way in. By hand: an estimate.
  const side=smooth(1.02,1.44,clock)*(1-smooth(24.385,24.709,clock))
  const unlock=cover*smooth(3.302,3.484,clock)*(1-smooth(24.713,24.765,clock))
  const door=unlock*side*smooth(3.947,5.432,clock)*(1-smooth(23.607,24.381,clock))
  return {clock,cover,unlock,side,door}
}

// Distances are measured from the stowed pallet in each channel.
// The first short motion brings the hook within reach. The boom can
// rise only once the pin has cleared both cheeks of its clevis.
export function palletMotion(t:number,pse:boolean){
  const {clock,door}=bayMotion(t)
  const u=clock-(pse?0:8.86)
  const age=t-(pse?7.934:20.28)
  const accessible=door===1||u>10.521
  const crack=accessible?smooth(.036,.583,age):0
  const unhook=crack*smooth(.649,1.103,age)
  const tug=unhook*smooth(2.023,2.543,age)
  const failed=pse?0:smooth(2.283,2.438,age)
  const manual=pse?0:smooth(3.482,3.977,age)
  const released=pse?tug:manual
  const out=clamp(.093*released)
  const free=out>=.087
  const lift=free?smooth(pse?2.594:4.024,pse?3.21:4.871,age):0
  const retract=smooth(3.21,3.73,age)*(pse?1:smooth(4.875,5.619,age))
  const travel=free&&lift===1?smooth(9.07,10.51,u):0
  const pivot=travel===1?smooth(10.521,11.981,u):0
  const lower=smooth(11.966,13.11,u)
  const shift=.087*crack+.698*travel
  return {clock,u,age,crack,unhook,tug,failed,manual,out,lift,retract,shift,pivot,lower}
}

