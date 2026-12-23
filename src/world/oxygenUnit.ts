import {Quaternion,type Matrix4,type Vector3} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {clamp,EARTH_G} from '../flight/math.ts'
import {body as B} from '../flight/locomotion.ts'
import {footDepth,hoseLength,hoseRadius,hoseWeight,sockets,unitCase,unitMass} from '../data/oxygenUnit.ts'
import {ports} from '../data/umbilicals.ts'
import {fist,type Hook,type Pose,type Skeleton} from './body.ts'
import {block,locate,tubeBetween} from './contactGeometry.ts'
import {boxMass} from './handLoad.ts'
import type {Barrier} from './handSpace.ts'
import type {LooseSpec} from './loose.ts'
import type {LooseWorld} from './looseWorld.ts'

// The portable oxygen unit is a rigid body that hangs from the fist by one joint at
// its bar (LooseWorld.hang). The hand leads, and the case follows as its weight allows.
// The arm hangs almost straight, 0.61 m from the shoulder to the bar. A man who walks with a
// weight like this does not swing that arm, and holds the hand at one distance from the line
// he walks along, clear of his thigh. His hips sway in time with the swing of the case: a
// hand that swayed with them would set it going.
export const hang={side:.36,ahead:.03,length:.612} // m
/** Lean of the chest away from the load, rad. Estimate. */
const lean=.05
// Share of critical damping that the grip gives the swing, and the rate at which the hand
// turns the case to face ahead, rad/s. The wrist tips some 17° to either side before it stiffens. Estimates.
const damping=.3,facing=9
const {width,height,depth,drop}=unitCase,feet=(height+footDepth)/2
const inertia=boxMass(unitMass,width,height,depth,V(0,-drop,0))
/** Distance from the bar to the centre of oscillation, m, for a swing ahead and back. */
export const swingLength=drop+inertia.inertia.x/(unitMass*drop)
export const swingPeriod=2*Math.PI*Math.sqrt(swingLength/EARTH_G)
export const unitSpec:LooseSpec={mass:unitMass,inertia,friction:.4,restitution:0,
  parts:[block(width/2,feet,depth/2,M(0,-drop-footDepth/2,0))]}
export const wrist={friction:2*damping*unitMass*drop*swingLength*2*Math.PI/swingPeriod,turn:inertia.inertia.y*facing**2,free:.3,stiff:120}

const heading=(base:Matrix4)=>new Quaternion().setFromAxisAngle(up,Math.atan2(base.elements[8],base.elements[10]))
/** Which way the case is turned now. Before the solver has loaded it hangs plumb. */
export const unitTurn=(key:string,base:Matrix4,world?:LooseWorld)=>world?.turned(key)??heading(base)
export const barAxis=(turn:Quaternion)=>V(0,0,1).applyQuaternion(turn)
/** Middle of the bar in one fist. */
export const gripPoint=(glove:Matrix4)=>fist.clone().applyMatrix4(glove)
export const heldAt=(rig:Skeleton,k:number)=>gripPoint(rig.limbs.find(v=>v.k===k)!.glove)

/** A man on his feet with the unit at his side. `k` is 1 for the left hand. `share` is how much of
 * its weight he has. */
export function carryPose(base:Matrix4,pose:Pose,k:number,axis=V(0,0,1).transformDirection(base),share=1,to:Partial<Hook>={},reach=1):Pose{
  const hook:Hook={...hang,axis,shut:1,...to},trunkRoll=(pose.trunkRoll??0)+k*lean*share
  return k>0?{...pose,trunkRoll,hookLeft:hook,reachLeft:reach}:{...pose,trunkRoll,hookRight:hook,reachRight:reach}
}
/** The case with its bar at one place. */
export const unitFrame=(at:Vector3,turn:Quaternion)=>M().makeRotationFromQuaternion(turn).setPosition(at)
/** Give the hand's place to the solver. The hand carries the case along at `velocity` if
 * the case has just appeared. */
export function hangUnit(world:LooseWorld|undefined,key:string,at:Vector3,base:Matrix4,velocity:Vector3){
  world?.hang({key,spec:unitSpec,age:0,frame:()=>unitFrame(at,heading(base))},unitFrame(at,heading(base)),wrist,velocity)
}
// The layers of the suit, or the coveralls, over a leg. Estimates.
const cloth={mass:.5,give:.06}
/** The legs that the case can swing against. */
export function legBarriers(owner:string,rig:Skeleton):Barrier[]{
  return rig.limbs.flatMap(({leg,hip,ankle,k})=>{
    const knee=V(0,-B.thigh,0).applyMatrix4(leg.upper)
    return [[hip,knee,thigh],[knee,ankle,shin]].map(([a,b,r],i)=>({owner,name:owner+' leg '+k+i,travel:0,inverse:0,cloth,
      shape:locate(tubeBetween(a as Vector3,b as Vector3,r as number))}))
  })
}

const up=V(0,1,0)
export type Capsule={a:Vector3,b:Vector3,r:number}
const links=22
// A hose is stiff. It goes round the foot of the case in a bend this deep, m, and evens out in this many rounds.
const turnRoom=.14,rounds=6
const thigh=.128,shin=.108,trunk=.2 // outer garment, m
export function capsules(rig:Skeleton):Capsule[]{
  const list=rig.limbs.flatMap(({leg,hip,ankle})=>{
    const knee=V(0,-B.thigh,0).applyMatrix4(leg.upper)
    return [{a:hip,b:knee,r:thigh+hoseRadius},{a:knee,b:ankle,r:shin+hoseRadius}]
  })
  return [...list,{a:V(0,.02,-.02).applyMatrix4(rig.chest),b:V(0,.3,-.02).applyMatrix4(rig.chest),r:trunk}]
}
// Push a point out of a limb, towards the front if it is buried deep.
function clear(p:Vector3,ahead:Vector3,list:Capsule[]){
  for(const {a,b,r} of list){
    const u=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(u)/u.lengthSq())
    const d=p.clone().sub(a).addScaledVector(u,-t),n=d.length()
    if(n<r)p.addScaledVector(d.addScaledVector(ahead,.6*r).normalize(),r-n)
  }
}
// The case pushes the end of a hose along in front of its face.
function inFront(p:Vector3,unit:Matrix4,inside:Matrix4){
  p.applyMatrix4(inside)
  const side=width/2+hoseRadius,below=Math.max(0,-height/2-drop-footDepth-p.y)/turnRoom
  const face=(depth/2+hoseRadius)*(1-below**2)
  if(Math.abs(p.x)<side&&p.y<height/2-drop&&below<1&&p.z>-depth/4&&p.z<face)p.z=face
  p.applyMatrix4(unit)
}
/** A slack hose from a chest fitting to a socket on the unit. It hangs under its
 * own weight, in front of the legs, and is worked out afresh for every pose. */
export function hosePath(from:Vector3,to:Vector3,ahead:Vector3,out:Vector3,length:number,solids:Capsule[],floor:number,unit?:Matrix4){
  const inside=unit?.clone().invert()
  // Clear of the front of the case, the more so when the man holds it out ahead of him.
  const bulge=.13+.6*Math.max(0,to.clone().sub(from).dot(out)-.1)
  const curve=(sag:number)=>Array.from({length:links+1},(_,i)=>{
    const t=i/links,u=Math.sin(Math.PI*t)
    return from.clone().lerp(to,t).addScaledVector(ahead,.12*u*(1-t)).addScaledVector(out,bulge*u*t)
      .add(V(0,-sag*(1-(2*t-1)**4),0))
  })
  const reach=(points:Vector3[])=>points.reduce((sum,p,i)=>i?sum+p.distanceTo(points[i-1]):0,0)
  let low=0,high=length
  for(let i=0;i<18;i++){
    const mid=(low+high)/2
    if(reach(curve(mid))<length)low=mid;else high=mid
  }
  const path=curve(low)
  for(let pass=0;pass<rounds;pass++)for(let i=1;i<links;i++){
    if(pass)path[i].lerp(path[i-1].clone().add(path[i+1]).multiplyScalar(.5),.35)
    if(i>1)clear(path[i],ahead,solids)
    if(inside&&i>links/2&&i<links-1)inFront(path[i],unit!,inside)
    path[i].y=Math.max(path[i].y,floor+hoseRadius)
  }
  return path
}
export function drawHose(f:Frame,path:Vector3[],radius=hoseRadius){
  for(let i=1;i<path.length;i++){
    const d=path[i].clone().sub(path[i-1]),l=d.length()
    if(l<1e-6)continue
    const turn=new Quaternion().setFromUnitVectors(up,d.divideScalar(l))
    f.draw('hoseLink',M().makeRotationFromQuaternion(turn).setPosition(path[i].clone().add(path[i-1]).multiplyScalar(.5)).scale(V(radius,l,radius)))
  }
  for(const p of path)f.draw('hoseJoint',M(p.x,p.y,p.z).scale(V(radius,radius,radius)))
}
/** A slack line from a fitting on a seated man's chest to a fixed point in the cabin. */
export function chestLine(rig:Skeleton,port:readonly number[],anchor:Vector3,slack:number,floor:number){
  const [x,y,z]=port,ahead=V(0,0,1).transformDirection(rig.chest)
  const from=V(x,y,z+.045).applyMatrix4(rig.chest)
  return hosePath(from,anchor,ahead,ahead,from.distanceTo(anchor)*slack,capsules(rig),floor)
}
/** Both hoses leave the two fittings on the wearer's right, as photographed. */
export function suitHosePaths(rig:Skeleton,unit:Matrix4,floor:number){
  const solids=capsules(rig),ahead=V(0,0,1).transformDirection(rig.chest),socket=V(0,0,1).transformDirection(unit)
  ahead.y=0;ahead.normalize()
  return [ports.emergency,ports.purge].map(([x,y,z],i)=>{
    const [u,v,w]=sockets[i]
    return hosePath(V(x,y,z+.045).applyMatrix4(rig.chest),V(u,v,w).applyMatrix4(unit),ahead,socket,hoseLength*(1-.07*i),solids,floor,unit)
  })
}
const fittings=[ports.emergency,ports.purge]
const hoseSpec=(i:number)=>({length:hoseLength*(1-.07*i),radius:hoseRadius,weight:hoseWeight})
const hoseKey=(key:string,i:number)=>key+' hose '+i
const chestEnd=(rig:Skeleton,i:number)=>{
  const [x,y,z]=fittings[i]
  return {at:V(x,y,z+.045).applyMatrix4(rig.chest),way:V(0,0,1).transformDirection(rig.chest)}
}
/** Give the hoses of a carried unit to the solver, after `hangUnit`. */
export function hangHoses(world:LooseWorld|undefined,key:string,rig:Skeleton,unit:Matrix4,floor:number,velocity:Vector3){
  let paths:Vector3[][]
  sockets.forEach(([x,y,z],i)=>world?.trail(hoseKey(key,i),hoseSpec(i),chestEnd(rig,i),key,{at:V(x,y,z),way:V(0,0,-1)},
    ()=>(paths??=suitHosePaths(rig,unit,floor))[i],velocity))
}
/** What a hose hangs against: the legs, the trunk, and the thick cloth that fills the space between
 * the thighs. */
export function hoseBarriers(owner:string,rig:Skeleton):Barrier[]{
  const [a,b]=rig.limbs,knee=({leg}:typeof a)=>V(0,-B.thigh,0).applyMatrix4(leg.upper)
  const middle=(p:Vector3,q:Vector3)=>p.clone().add(q).multiplyScalar(.5)
  const part=(name:string,from:Vector3,to:Vector3,r:number):Barrier=>({owner,name:owner+' '+name,travel:0,inverse:0,hoses:true,shape:locate(tubeBetween(from,to,r))})
  // The cloth of a leg gives way to the case. A hose is far too light to press it in.
  const legs=rig.limbs.flatMap(v=>[part('front of leg '+v.k,v.hip,knee(v),thigh),part('front of shin '+v.k,knee(v),v.ankle,shin)])
  return [...legs,part('front',V(0,.02,-.02).applyMatrix4(rig.chest),V(0,.3,-.02).applyMatrix4(rig.chest),trunk),
    part('lap',middle(a.hip,b.hip),middle(knee(a),knee(b)),thigh)]
}
export function drawOxygen(f:Frame,unit:Matrix4,rig:Skeleton,floor:number,key='',world?:LooseWorld){
  f.draw('airUnit',unit)
  let paths:Vector3[][]
  sockets.forEach(([x,y,z],i)=>drawHose(f,world?.hosePoints(hoseKey(key,i),links,[chestEnd(rig,i).at,V(x,y,z).applyMatrix4(unit)])
    ??(paths??=suitHosePaths(rig,unit,floor))[i]))
}
