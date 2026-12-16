import {lunarTrack} from '../flight/lunar.ts'
import {Quaternion,type Vector3} from 'three'
import {M,V,X,Z,type Camera,type Frame} from '../gpu/geometry.ts'
import {DEG,smooth,smoother} from '../flight/math.ts'
import {EARTH,MOON} from '../flight/dynamics.ts'
import {moonAt} from '../flight/transfer.ts'
import type {State} from '../flight/state.ts'
import type {Point,transit} from '../flight/journey.ts'
import {earthPhotos} from '../data/earthPhotos.ts'
import {arc,capturePose,logMix,place,type Handover,type Pose} from './cameraPath.ts'
import {eclipseLight,transferOrientation} from './celestial.ts'
import {portAxes} from './coastAttitude.ts'
import {lightDeparture} from './marble.ts'

type Journey=ReturnType<typeof transit>
export type Controls={yaw:number,pitch:number,panX:number,panY:number,zoom:number}
const origin=V()
function worldToMoon(f:Frame){
  const phi=f.latitude*DEG,lambda=f.longitude*DEG
  const up=V(Math.cos(phi)*Math.cos(lambda),Math.cos(phi)*Math.sin(lambda),Math.sin(phi))
  const west=V(Math.sin(lambda),-Math.cos(lambda),0)
  const north=west.clone().cross(up)
  return new Quaternion().setFromRotationMatrix(M().makeBasis(west,up,north))
}

// Doubles, metres, origin at the live spacecraft. Downstream GPU rays
// use a unit direction and sine of the actual angular radius. This keeps
// the relative accuracy of a metre-scale docking camera on a 400 Mm trip.
export function centres(f:Frame){
  const earth=f.earth.clone().multiplyScalar(EARTH.radius/f.earthSize)
  const moon=f.moon.clone().multiplyScalar(MOON.radius/f.moonSize)
  return {earth,moon}
}
type Centres=ReturnType<typeof centres>
function observe(f:Frame,s:State,b:Centres){
  const c=f.cam
  f.earth.copy(b.earth).sub(c.eye)
  const range=f.earth.length()
  f.earthSize=EARTH.radius/range
  f.earth.normalize()
  if(f.mode===2){
    if(c.eye.length()<50e3)return
    // Beyond the near-field patch trace the full globe from the same
    // height field, preserving selenographic axes at the LOD boundary.
    f.params.set(worldToMoon(f).toArray(),124)
    f.draws=f.draws.filter(call=>f.names[call.start]!=='lunarRelief')
  }
  f.moon.copy(b.moon).sub(c.eye)
  f.moonSize=MOON.radius/f.moon.length()
  f.moon.normalize()
  f.mode=7
  f.altitude=range-EARTH.radius
  lightDeparture(f,s)
  if(f.params[138]===1)eclipseLight(f)
}

// Move through the side window. The exterior pass already shares this
// camera via the crew module's transform, including all the glazing.
export function leavePort(f:Frame,u:number){
  if(!f.outside||u<=.58)return
  const c=f.cam,d=.97*smoother(.58,1,u)
  c.eye.addScaledVector(c.forward,d)
  c.target.addScaledVector(c.forward,d)
  c.build(c.aspect)
  f.syncOutside()
}

export function synodic(s:State,b:Centres){
  const moon=moonAt(s.time),x=b.moon.clone().sub(b.earth)
  const span=x.length()
  x.normalize()
  const velocity=V(moon.vx,moon.vy,moon.vz).applyQuaternion(transferOrientation(s).local)
  const z=x.clone().cross(velocity).normalize(),y=z.clone().cross(x)
  const point=(p:Point)=>b.earth.clone().addScaledVector(x,p.x*span).addScaledVector(y,p.y*span).addScaledVector(z,p.z*span)
  return {x,y,z,span,point}
}

function watch(f:Frame,s:State,b:Centres,u:number):Pose{
  const out=s.phase==='outward',body=out?b.earth:b.moon
  const port=portAxes(s).multiply(X(-Math.PI/2))
  const ray=body.clone().normalize()
  const eye=V(-1.002,.924,.675).applyMatrix4(port).addScaledVector(ray,.97-.356)
  const up=V(0,0,1).transformDirection(port)
  const rotation=new Quaternion().setFromRotationMatrix(M().lookAt(origin,ray,up))
  let tangent=Math.tan(.597)*(out?.658:.772)
  if(out&&u>0){
    const north=V().fromArray(f.basis!,6)
    const q=M().lookAt(origin,body,north).multiply(Z(earthPhotos[11].roll*DEG))
    rotation.slerp(new Quaternion().setFromRotationMatrix(q),smoother(0,1,u))
    const final=Math.tan(Math.asin(f.earthSize))/.304
    tangent=logMix(tangent,final,smoother(0,1,u))
  }
  const distance=body.length()
  return {rotation,aim:eye.addScaledVector(ray,distance),distance,tangent:tangent/Math.min(1,f.cam.aspect),shift:0,near:.012}
}

// Express both aim points as offsets from the vehicle in camera units.
// For very large changes in scale a linear world-space interpolation
// would send the target many screen widths beyond the edge of the frame.
export function lockArc(a:Pose,b:Pose,t:number,pivot=origin,turn=t,facing?:Quaternion){
  const pose=arc(a,b,t)
  if(facing)pose.rotation.copy(facing)
  else if(turn!==t)pose.rotation.copy(a.rotation).slerp(b.rotation,turn)
  const local=(p:Pose)=>p.aim.clone().sub(pivot).applyQuaternion(p.rotation.clone().invert()).divideScalar(p.distance)
  pose.aim.copy(local(a)).lerp(local(b),t).multiplyScalar(pose.distance).applyQuaternion(pose.rotation).add(pivot)
  return pose
}

export function adjust(p:Pose,input:Controls){
  const turn=new Quaternion().setFromAxisAngle(V(0,1,0),input.yaw)
  turn.multiply(new Quaternion().setFromAxisAngle(V(1,0,0),-input.pitch))
  p.rotation.multiply(turn)
  p.tangent*=input.zoom
  p.aim.addScaledVector(V(input.panX,input.panY,0).applyQuaternion(p.rotation),2*p.distance*p.tangent)
  return p
}

// amount is the share of the crossing camera. Below 1 the rig is on its
// way to or from the tracking shot after a change of flight speed.
export function transferCamera(f:Frame,s:State,q:Journey,controls:Controls,amount=1,handover?:Handover){
  const c=f.cam,aspect=c.aspect,near=capturePose(c)
  const b=centres(f),axes=synodic(s,b)
  const {x,y,z,span}=axes,out=s.phase==='outward'
  const tilt=1.24*smooth(1.04,2.05,1/aspect)
  const rotation=new Quaternion().setFromRotationMatrix(M().makeBasis(x,y,z).multiply(Z(-tilt)))
  const midpoint=.5,offset=(out?.084:-.063)*(1-smooth(.28,.92,tilt))
  const aim=b.earth.clone().addScaledVector(x,span*midpoint).addScaledVector(y,span*offset)
  const tangent=Math.tan(16*DEG)
  const fit=Math.max((Math.cos(tilt)+.08)/(.79*aspect),(Math.sin(tilt)+.22)/.76)
  const map=adjust({rotation,aim,distance:.5*span*fit/tangent,tangent,near:.05,shift:0},controls)
  let pose=map
  if(q.pull<1){
    const t=smoother(0,1,q.pull)
    pose=q.full?lockArc(adjust(watch(f,s,b,q.lookBack??1),controls),map,t,out?b.earth:b.moon):lockArc(near,map,t)
  }else if(q.arrive>0){
    // Acquire the tracking direction while the body is still behind the
    // vehicle. Leaving the turn until close range loses the limb entirely.
    const t=smoother(0,1,q.arrive)
    pose=lockArc(map,near,t,origin,smoother(0,q.eclipse?.5:.76,q.arrive))
    const eye=V(0,0,pose.distance).applyQuaternion(pose.rotation).add(pose.aim).normalize()
    const zenith=(out?b.moon:b.earth).clone().normalize().negate()
    const track=smoother(.12,.49,q.arrive)*smoother(.93,.64,q.arrive)
    // The view of the Moon's shadow already faces the Moon.
    const tip=new Quaternion().slerp(new Quaternion().setFromUnitVectors(eye,zenith),q.eclipse?0:.41*track)
    pose.rotation.premultiply(tip)
    pose.aim.applyQuaternion(tip)
  }
  if(amount<1)pose=lockArc(near,pose,amount,origin,amount,handover?.turn(near.rotation,pose.rotation,amount))
  place(c,pose,aspect)
  observe(f,s,b)
  return {b,axes}
}

// Same off-axis projection as the WebGPU sky. Never project through the
// camera or ask the close-up depth buffer to span the Earth–Moon distance.
export function projection(c:Camera,width:number,height:number){
  const focal=.5*height/Math.tan(.5*c.fov*DEG)
  const delta=V()
  return (p:Vector3,radius=0)=>{
    delta.copy(p).sub(c.eye)
    const depth=delta.dot(c.forward)
    if(depth<=c.near)return
    const x=width*(.5+c.shift*.5)+focal*delta.dot(c.right)/depth
    const y=height*.5-focal*delta.dot(c.up)/depth
    const r=radius*focal/Math.sqrt(Math.max(1,depth*depth-radius*radius))
    return {x,y,r}
  }
}

// Angle in radians between the ground track and due west. The orbit is
// inclined by little more than a degree to the lunar equator.
function trackSlope(s:State){
  const step=.01,at=(d:number)=>lunarTrack({...s,orbit:{...s.orbit,theta:s.orbit.theta+d}}).lat
  return Math.atan2(at(step)-at(-step),2*step)
}
export function lunarCamera(f:Frame,s:State,t:number,controls:Controls){
  const c=f.cam,b=centres(f)
  const near=capturePose(c),a=s.orbit.theta
  const tangent=Math.tan(16*DEG)
  // Look square onto the plane of the orbit, which is fixed in space. The
  // local north axis would make the stars nod once per revolution.
  const plane=new Quaternion().setFromAxisAngle(V(0,1,0),-trackSlope(s))
  const rotation=plane.clone().multiply(new Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2+a))
  const fill=Math.min(.31,.38*c.aspect)
  const distance=s.orbit.r*Math.hypot(1,.5/(tangent*fill))
  const aim=b.moon.clone().addScaledVector(V(0,1,0).applyQuaternion(rotation),-.10*distance*tangent)
  const map=adjust({rotation,aim,distance,tangent,near:.05,shift:0},controls)
  const pose=lockArc(near,map,t)
  // Keep the complete sightline to the ship above the highest terrain.
  // Turning the rig as a unit retains the spacecraft's screen position.
  const eye=V(0,0,pose.distance).applyQuaternion(pose.rotation).add(pose.aim)
  const horizon=Math.acos(Math.min(1,(MOON.radius+16e3)/s.orbit.r))
  const angle=Math.atan2(-eye.y,Math.hypot(eye.x,eye.z))
  const start=horizon*.66
  if(angle>start&&t>0&&t<1){
    const width=horizon-start
    const correction=angle-start-width*Math.tanh((angle-start)/width)
    const axis=V(-eye.z,0,eye.x).normalize()
    const turn=new Quaternion().setFromAxisAngle(axis,correction*smoother(0,.35,t)*smoother(1,.94,t))
    pose.rotation.premultiply(turn)
    pose.aim.applyQuaternion(turn)
  }
  place(c,pose,c.aspect)
  observe(f,s,b)
  // Conic and marker occupy the same local axes as the ship and Sun.
  // At q == a and r == current radius the result is the origin.
  const point=(q:number,r:number)=>V(Math.sin(q-a)*r,Math.cos(q-a)*r,0).applyQuaternion(plane).sub(V(0,s.orbit.r,0))
  return {b,point}
}
