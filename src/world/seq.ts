import type {Matrix4,Vector3} from 'three'
import {V,Y,child,type Frame} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import {unloadClock} from '../flight/science.ts'

// Looking straight into Quad II, +X points towards the observer's right.
// The hinge lies outside the grip ends at Z=2.911 m. The lower leaf
// folds over the upper before either extraction track can move.
export const scienceBay=(lower:Matrix4)=>lower.clone().multiply(Y(.75*Math.PI))
export const doorZ=2.977
// The narrow door on the left has its own hinge (ALSJ 110:53:14). Its handle, in its own frame, m.
export const sideHandle=[.216,-.343,.05] as const
export const sideDoor=(bay:Matrix4,open:number)=>child(bay,-.804,1.799,doorZ,0,-1.824*open)
/** The two leaves of the wide door: the lower one folds up over the upper one. */
export function wideDoor(bay:Matrix4,open:number){
  const upper=child(bay,.126,2.31,doorZ,-1.486*open)
  return {upper,lower:child(upper,0,-.51,0,2.839*open)}
}
// Where the two tapes of the loop run through the seal on the right, white and striped, m. From there the white
// one goes to the lower leaf, just under the fold, which it lifts. The striped one goes round a post of the jamb to
// the upper leaf, and over the doors to the narrow one, and draws both shut. They are tied near the hinges:
// a short pull at the loop turns a door all the way. No photograph shows these ends: estimates.
export const fairlead=(k:number)=>[.874+k*.014,2.267,3.114] as const
const liftTie=[.651,-.06,.034] as const,shutTie=[.668,-.34,.012] as const,post=[.866,1.592,3.108] as const
const sideTie=[.05,.46,.028] as const,sideEye=[-.54,2.35,2.995] as const,overDoors=[.86,2.37,2.995] as const
// The white one also works the latches, by a cable in a sleeve along the sill.
const latchCable=[[.85,1.385,2.995],[.85,1.258,3.012],[-.265,1.258,3.012]] as const
type Point=readonly [number,number,number]
/** The way of the tapes from the seal to the doors. */
export function doorTapes(bay:Matrix4,side:number,open:number){
  const at=(p:Point,m=bay)=>V(...p).applyMatrix4(m),{upper,lower}=wideDoor(bay,open)
  return {
    lift:[at(fairlead(1)),at(liftTie,lower)],
    latch:[at(fairlead(1)),...latchCable.map(p=>at(p))],
    shut:[at(fairlead(-1)),at(post),at(shutTie,upper)],
    side:[at(fairlead(-1)),at(overDoors),at(sideEye),at(sideTie,sideDoor(bay,side))],
  }
}
const long=(way:Vector3[])=>way.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(way[i]),0)
/** How much tape the loop has drawn out of the seal, m: the white one to open the wide door, the striped one to
 * shut both. */
export function drawnOut(bay:Matrix4,side:number,open:number){
  const now=doorTapes(bay,side,open),shut=doorTapes(bay,1,0),wide=doorTapes(bay,1,1)
  return {white:long(shut.lift)-long(now.lift),striped:long(wide.shut)-long(now.shut)+long(wide.side)-long(now.side)}
}
export function seqDoors(f:Frame,bay:Matrix4,side=0,open=0,insulation?:Matrix4,unlatch=0){
  f.draw('seqSeal',bay)
  const cover=insulation??child(bay,.85,1.509,3.108)
  f.draw('seqBlanket',cover)
  for(const k of [-1,1])f.draw('seqStop',child(bay,.126+k*.391,1.271,3.031,0,0,Math.PI-k*1.627*unlatch))
  f.draw('seqSide',sideDoor(bay,side))
  const {upper,lower}=wideDoor(bay,open)
  f.draw('seqUpper',upper)
  f.draw('seqLower',lower)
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

