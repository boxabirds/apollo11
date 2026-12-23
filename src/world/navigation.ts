import {lunarTrack} from '../flight/lunar.ts'
import {Quaternion,type Vector3} from 'three'
import {M,V,X,Z,type Camera,type Frame} from '../gpu/geometry.ts'
import {angle as wrap,clamp,DEG,mix,smooth,smoother} from '../flight/math.ts'
import {EARTH,MOON} from '../flight/dynamics.ts'
import {GET,moonAt} from '../flight/transfer.ts'
import {magnitude} from '../flight/ephemeris.ts'
import type {State} from '../flight/state.ts'
import type {Point,transit} from '../flight/journey.ts'
import {earthPhotos} from '../data/earthPhotos.ts'
import {arc,capturePose,partialTurn,place,type Handover,type Pose} from './cameraPath.ts'
import {eclipseLight,transferOrientation} from './celestial.ts'
import {portAxes,portZoom} from './coastAttitude.ts'
import {lightDeparture} from './marble.ts'

type Journey=ReturnType<typeof transit>
export type Controls={yaw:number,pitch:number,panX:number,panY:number,zoom:number}
const origin=V()
const departureSpan=magnitude(moonAt(GET.clearance))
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
    if(c.eye.length()<50e3){
      lightDeparture(f,s)
      return
    }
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
  const tangent=Math.tan(.597)*portZoom(out)
  if(out&&u>0){
    const north=V().fromArray(f.basis!,6)
    const q=M().lookAt(origin,body,north).multiply(Z(earthPhotos[11].roll*DEG))
    rotation.slerp(new Quaternion().setFromRotationMatrix(q),smoother(0,1,u))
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
  const tilt=(out?Math.max(1.24,Math.atan(1/aspect)):1.24)*smooth(1.04,2.05,1/aspect)
  const rotation=new Quaternion().setFromRotationMatrix(M().makeBasis(x,y,z).multiply(Z(-tilt)))
  const midpoint=.5,offset=(out?.084:-.063)*(1-smooth(.28,.92,tilt))
  const aim=b.earth.clone().addScaledVector(x,span*midpoint).addScaledVector(y,span*offset)
  // Limit off-axis distortion during the pan on a panoramic display.
  const tangent=Math.tan(16*DEG)/(out?Math.max(1,aspect/2):1)
  // Leave at least 60% of the departure span across the short edge.
  // Otherwise on ultrawide displays the map zooms back in on Earth.
  const fit=Math.max((Math.cos(tilt)+.08)/(.79*aspect),(Math.sin(tilt)+.22)/.76,
    out?.60/Math.min(1,aspect):0)
  // The Moon is approaching Earth. Hold the chart observer at the
  // same range from Earth while the real separation decreases.
  const reference=out?departureSpan:span
  const distance=Math.sqrt((.5*reference*fit/tangent)**2+
    (midpoint**2+offset**2)*(reference**2-span**2))
  const map={rotation,aim,distance,tangent,near:.05,shift:0}
  let arrival=q.arrive
  if(out&&q.full&&arrival>0){
    // First track across the chart until the last of Earth has left
    // the frame. Measure the nearest edge along the Earth–Moon axis.
    const u=span*midpoint/distance,v=span*offset/distance
    const edge=Math.min((aspect*tangent+v*Math.sin(tilt))/Math.cos(tilt),
      (tangent-v*Math.cos(tilt))/Math.sin(tilt))
    const pan=smoother(0,.20,arrival)
    const slide=mix(u,edge+.2*tangent*Math.min(1,aspect),pan)
    // A sphere at the edge stretches by sec(angle). Back the camera
    // away by that ratio to keep the disc from growing as it leaves.
    map.distance*=Math.hypot(1,slide,v)/Math.hypot(1,u,v)*(1+.01*pan)
    aim.copy(b.earth).addScaledVector(x,slide*map.distance).addScaledVector(y,v*map.distance)
    arrival=clamp((arrival-.17)/.83)
  }
  adjust(map,controls)
  let pose=map
  if(q.pull<1){
    const t=smoother(0,1,q.pull)
    pose=q.full?lockArc(adjust(watch(f,s,b,q.lookBack??1),controls),map,t,out?b.earth:b.moon):lockArc(near,map,t)
  }else if(arrival>0){
    // Acquire the tracking direction while the body is still behind the
    // vehicle. Leaving the turn until close range loses the limb entirely.
    const t=smoother(0,1,arrival)
    pose=lockArc(map,near,t,origin,smoother(0,q.eclipse?.5:.76,arrival))
    const eye=V(0,0,pose.distance).applyQuaternion(pose.rotation).add(pose.aim).normalize()
    const zenith=(out?b.moon:b.earth).clone().normalize().negate()
    const track=smoother(.12,.49,arrival)*smoother(.93,.64,arrival)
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

// The camera can sweep directly below the spacecraft after a pan. At
// that instant there is no horizontal direction to normalise. Continue
// lifting on the previous side and keep the sightline tangent to the Moon.
const raised=.35,letGo=.9 // share of the way: the lift is whole by the first and eases out from the second. Sooner, the Moon comes into the way
function clearLimb(eye:Vector3,radius:number,t:number,offset:number,hand?:Handover){
  const floor=MOON.radius+16e3
  const horizon=Math.acos(Math.min(1,floor/radius))
  const angle=(v:Vector3)=>Math.atan2(-v.y,Math.hypot(v.x,v.z))
  const raise=(v:Vector3,radians:number)=>{
    const axis=V(-v.z,0,v.x)
    if(!axis.lengthSq())axis.set(1,0,0)
    return new Quaternion().setFromAxisAngle(axis.normalize(),radians)
  }
  const start=horizon*.66,width=horizon-start,over=angle(eye)-start
  const goal=over>0?raise(eye,over-width*Math.tanh(over/width)):new Quaternion()
  // t is quintic with a cubic start and finish. Undo that compression
  // for big pans and flatten the middle of the easing curve, so the
  // correction has time to turn without a late spike in angular speed.
  const ease=(part:number)=>{
    const x=clamp(Math.cbrt(part)/.8)
    return mix(smooth(0,1,x),smoother(0,1,x),-.5)
  }
  const broad=ease(t)*ease(1-t)
  const weight=mix(smoother(0,raised,t)*smoother(1,letGo,t),broad,offset)
  // Close to the ship or beyond the far limb, hold a large lift until
  // it eases out. Chasing the moving horizon here can add a half turn.
  const distance=eye.length(),clearance=Math.max(1,radius-floor)
  const beyond=smooth(2,2.5,distance/radius)+smooth(.5,.12,distance/clearance)
  const follow=1-beyond*smooth(.68,.53,hand?.lift.w??1)
  const track=1-.85*offset*smooth(.23,-.04,over)
  const lift=hand?.liftTowards(goal,weight*follow*track)??goal
  const moved=eye.clone().applyQuaternion(lift),extra=angle(moved)-horizon
  if(extra>0)lift.premultiply(raise(moved,extra*follow))
  const turn=partialTurn(lift,weight)
  // At very wide zoom the lens can approach the far limb while the
  // lift is easing out. Bound the actual radius by the cosine rule.
  const limit=(radius*radius+distance*distance-floor*floor)/(2*radius)
  eye.applyQuaternion(turn)
  if(-eye.y>limit)turn.premultiply(raise(eye,angle(eye)-Math.asin(limit/distance)))
  return turn
}

export function lunarCamera(f:Frame,s:State,t:number,controls:Controls,hand?:Handover){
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
  // At a completed move, discard the previous orbit’s choice of side.
  const moving=t>1e-10&&t<1-1e-10
  const facing=moving?hand?.turn(near.rotation,map.rotation,t):undefined
  const pose=lockArc(near,map,t,origin,t,facing)
  if(moving){
    // Gain altitude early enough to finish turning clear of the far
    // limb. Scale and turn the entire rig about the ship to keep its
    // screen position, including the player's pan and zoom.
    const {yaw,pitch,panX,panY,zoom}=controls
    const offset=smooth(0,.7,Math.hypot(wrap(yaw),pitch,panX,panY,Math.log(zoom)))
    const scale=Math.pow(map.distance/near.distance,.84*offset*t*(1-t))
    pose.aim.multiplyScalar(scale)
    pose.distance*=scale
    const eye=V(0,0,pose.distance).applyQuaternion(pose.rotation).add(pose.aim)
    const turn=clearLimb(eye,s.orbit.r,t,offset,hand)
    pose.rotation.premultiply(turn)
    pose.aim.applyQuaternion(turn)
  }else hand?.settle()
  place(c,pose,c.aspect)
  observe(f,s,b)
  // Conic and marker occupy the same local axes as the ship and Sun.
  // At q == a and r == current radius the result is the origin.
  const point=(q:number,r:number)=>V(Math.sin(q-a)*r,Math.cos(q-a)*r,0).applyQuaternion(plane).sub(V(0,s.orbit.r,0))
  return {b,point}
}
