import {closedCarrier} from './flagCarrier.ts'
import g from '../data/spacecraft.json'
import {M,V,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {mesaLatch} from './mesaRelease.ts'
import {scienceBay,seqDoors} from './seq.ts'
import {angles,seat,type Support} from '../flight/footpads.ts'
import {footprint,SITE_YAW} from '../flight/terrain.ts'
import {ascentYaw,landingYaw,restYaw} from '../flight/eagle.ts'
import {DEG,TAU,smooth} from '../flight/math.ts'
import {between,type State} from '../flight/state.ts'
import {extension,linkage} from '../flight/gear.ts'
import {probePosition,seatedFoot} from '../flight/scuffs.ts'
import {sensorHeight,sensorOutboard} from '../flight/landing.ts'
import type {Matrix4} from 'three'

const [py,pz]=g.knee,[hy,hz]=g.trussRoot,[ty,tz]=g.trussJoint,[fy,fz]=g.socket

export function surfaceFrame(x:number,h:number,z:number){
  const bed=footprint(x,z)
  return M(x,h,z).multiply(Z(Math.atan(bed.dx))).multiply(X(-Math.atan(bed.dz))).multiply(Y(landingYaw))
}

/** The tangent frame turns from the compass onto the landed cabin while
 * the renderer pivots onto the survey site. Gives the horizontal position
 * in that frame and the cabin's heading from the frame's x axis, radians.
 * Descent and surface positions are kept in the site frame already.
 * Orbital ones, as on the ascent, are metres west and north. */
export function siteTurn(s:State,site:{x:number,z:number},pivot:number){
  const turn=SITE_YAW*pivot
  const a=(between(s.phase,'pdi','return')?SITE_YAW:0)-turn,c=Math.cos(a),k=Math.sin(a)
  const yaw=s.phase==='rise'?ascentYaw(s.age):between(s.phase,'final','return')?s.descent.yaw??restYaw:0
  return {x:(c*site.x+k*site.z)*pivot,z:(c*site.z-k*site.x)*pivot,heading:yaw*DEG-turn}
}

export function padContact(leg:Matrix4,yaw=landingYaw,support?:Support|null){
  // Crush stroke along the slider. The pad swivels about its socket so
  // its contact plane follows the local slope independently of the bus.
  const contact=V(0,0,fz).applyMatrix4(leg)
  let piston=leg, shoe=leg
  {
    const dir=V(0,py-fy,pz-fz).transformDirection(leg)
    const stroke=seat(contact,dir,support)
    piston=leg.clone().setPosition(V().setFromMatrixPosition(leg).addScaledVector(dir,stroke))
    const ball=V(0,fy,fz).applyMatrix4(piston)
    const {x,z}=ball
    const {bank,pitch}=angles(x,z)
    shoe=M(ball.x,ball.y,ball.z).multiply(Z(bank)).multiply(X(pitch)).multiply(Y(yaw)).multiply(M(0,-fy,-fz))
  }
  return {piston,shoe}
}

// The plaque on the ladder strut, as models/landingGear.mjs stair() places
// it, and its cover closed over it. The cover mesh is built about its
// hinge at the plaque's left edge (models/equipment.mjs plaqueCover).
export const plaqueFrame=(leg:Matrix4)=>child(leg,0,1.56,3.5537,-30.98*DEG)
const coverRadius=.1016+.006,coverHalf=.1183
export const coverHinge=[-coverRadius*Math.sin(coverHalf/coverRadius),0,coverRadius*Math.cos(coverHalf/coverRadius)-.1016] as const
/** The cover on its hinge, opened by an angle in radians. */
export const plaqueCoverAt=(leg:Matrix4,open=0)=>child(plaqueFrame(leg),coverHinge[0],0,coverHinge[2],0,-open)
/** The ladder leg of the landed Eagle, as lowerStage() draws it. */
export function ladderLeg(m:Matrix4,deploy=2){
  const q=linkage(extension(deploy,0))
  return child(m,0,py,pz,q.theta).multiply(M(0,-py,-pz))
}
export function ladderBracket(leg:Matrix4){
  // Tight against the left rail and behind it (AS11-40-5863, 5866), above the lower stay of
  // the rail and outside the secondary strut.
  return child(leg,-.29,.829,3.91,-.537)
}
export function closedFlag(f:Frame,leg:Matrix4){
  closedCarrier(f,ladderBracket(leg))
}
// Once a sensor touches regolith, rotate the simplified boom outboard
// until its tip clears the actual ground. Rotating about the mount
// avoids a visible stretch or a premature bend beneath a tilted cabin.
function switchAt(mount:Matrix4){
  const m=mount.elements
  const vector=(j:number)=>({x:m[j],y:m[j+1],z:m[j+2]})
  return probePosition(vector(12),vector(4),vector(8))
}
export function bendProbe(mount:Matrix4){
  return switchAt(mount)?.angle??0
}
export function lowerStage(f:Frame,m:Matrix4,deploy:number,h=Infinity,landed=false,support?:Support|null){
  f.draw('descent',m)
  if(!landed||f.mode!==3||f.menu||h>=240){
    seqDoors(f,scienceBay(m))
    f.draw('mesaCase',m)
    mesaLatch(f,m)
  }
  for(let k=0;k<4;k++){
    const frame=m.clone().multiply(Y(k*TAU/4))
    const spread=extension(deploy,k)
    const q=linkage(spread)
    const leg=child(frame,0,py,pz,q.theta).multiply(M(0,-py,-pz))
    const rocker=child(frame,0,hy,hz,q.rocker).multiply(M(0,-hy,-hz))
    const pair=child(frame,0,q.jointY,q.jointZ,q.brace).multiply(M(0,-ty,-tz))
    f.draw('strut',leg)
    f.draw('truss',rocker)
    f.draw('strutPair',pair)
    if(k===0){
      f.draw('stair',leg)
      if(!landed||f.mode!==3||f.menu||h>=240){closedFlag(f,leg);f.draw('plaqueCover',plaqueCoverAt(leg))}
    }

    const {piston,shoe}=landed?padContact(leg,landingYaw+k*TAU/4,support):{piston:leg,shoe:leg}
    f.draw('piston',piston)
    f.draw('shoe',shoe,1,k)
    if(landed&&f.scour)(f.scour.pads??=[])[k]=seatedFoot(V(0,0,fz).applyMatrix4(shoe))
    // The ladder side carried no sensing boom on Apollo 11. Approximate
    // plastic bending once the switch at the tip has met the terrain.
    if(k){
      const mount=child(shoe,0,sensorHeight,fz+sensorOutboard)
      const contact=h>4?undefined:switchAt(mount),bend=contact?.angle??0
      if(landed&&f.scour&&contact)(f.scour.tips??=[])[k-1]=contact.tip
      const fold=-(1-smooth(.44,1,spread))*(Math.PI+.05+q.theta)
      f.draw('feeler',mount.multiply(X(fold-bend)))
    }
  }
}
export interface HatchPose{angle:number,latch:number}
// Y is the hinge pin axis and Z is the through-shaft of the two handles.
// Both meshes use the same closed-door datum as the upper Sculta model.
export function hatchFrames(m:Matrix4,pose:HatchPose){
  const door=child(m,-.459,0,2.034,0,pose.angle).multiply(M(.459,0,-2.034))
  const lock=child(door,.086,4.168,0,0,0,pose.latch).multiply(M(-.086,-4.168,0))
  return {door,lock}
}
export function eagle(f:Frame,m:Matrix4,lower:boolean,deploy=2,h=Infinity,landed=false,hatch:HatchPose|false=false,stowed=false,support?:Support|null){
  if(lower)lowerStage(f,m,deploy,h,landed,support)
  f.draw('upper',m)
  f.draw(stowed?'stowed':'drogue',m)
  const frames=hatch?hatchFrames(m,hatch):undefined
  f.draw('lunarHatch',frames?.door??m)
  f.draw('lunarLatch',frames?.lock??m)
}
