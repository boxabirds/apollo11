import {Quaternion,Vector3} from 'three'
import {M,type Camera} from '../gpu/geometry.ts'
import {DEG,clamp,mix,smoother} from '../flight/math.ts'

// Interpolate the physical camera rig, never screen samples. The optical
// centre follows an arc about the aim point. Interpolating eye and target
// independently would run through the subject on a 180° change of side.
export type Pose={
  aim:Vector3
  rotation:Quaternion
  distance:number
  tangent:number
  near:number
  shift:number
}

export function capturePose(c:Camera):Pose{
  const frame=M().makeBasis(c.right,c.up,c.forward.clone().negate())
  return {
    aim:c.target.clone(),rotation:new Quaternion().setFromRotationMatrix(frame),
    distance:c.eye.distanceTo(c.target),tangent:Math.tan(c.fov*DEG*.5),
    near:c.near,shift:c.shift
  }
}

export function place(c:Camera,pose:Pose,aspect:number){
  c.eye.set(0,0,pose.distance).applyQuaternion(pose.rotation).add(pose.aim)
  c.target.copy(pose.aim)
  c.vertical.set(0,1,0).applyQuaternion(pose.rotation)
  c.fov=2*Math.atan(pose.tangent)/DEG
  c.near=pose.near
  c.shift=pose.shift
  c.build(aspect)
}

export function logMix(a:number,b:number,u:number){
  return a*Math.pow(b/a,u)
}

export function arc(from:Pose,to:Pose,t:number):Pose{
  return {
    aim:from.aim.clone().lerp(to.aim,t),
    rotation:from.rotation.clone().slerp(to.rotation,t),
    distance:logMix(from.distance,to.distance,t),
    tangent:logMix(from.tangent,to.tangent,t),
    near:logMix(from.near,to.near,t),
    shift:mix(from.shift,to.shift,t)
  }
}

// The arriving camera continues to track its subject. Rapid key presses
// start again at the current pose, including during the previous arc.
export class ExteriorMove{
  private start?:Pose
  private elapsed=0
  private seconds=1
  reset(){this.start=undefined}
  /** How far through the move the camera is, 1 when it is not moving. */
  get progress(){return this.start?smoother(0,this.seconds,this.elapsed):1}
  begin(c:Camera){
    this.start=capturePose(c)
    this.elapsed=0
  }
  update(c:Camera,dt:number){
    const a=this.start
    if(!a)return
    const b=capturePose(c)
    if(!this.elapsed){
      this.seconds=clamp(.66+a.rotation.angleTo(b.rotation)*.48+Math.abs(Math.log(a.distance/b.distance))*.17,.78,2.5)
    }
    this.elapsed+=dt
    if(this.elapsed>=this.seconds){this.reset();return}
    const t=smoother(0,this.seconds,this.elapsed)
    const q=arc(a,b,t)
    // Hold clearance as the pivot travels between widely spaced points
    // of interest, for example the gantry and the launch pad.
    const reach=a.aim.distanceTo(b.aim)*.59
    q.distance+=Math.max(0,reach-q.distance)*16*t*t*(1-t)*(1-t)
    place(c,q,c.aspect)
  }
}

// The sign of q records the side already taken. A shortest-path slerp
// would reverse a partially completed turn as it passes 180 degrees.
export function partialTurn(q:Quaternion,t:number){
  const half=Math.acos(clamp(q.w,-1,1)),size=Math.sin(half)
  if(Math.abs(size)<1e-9)return new Quaternion()
  const k=Math.sin(half*t)/size
  return new Quaternion(q.x*k,q.y*k,q.z*k,Math.cos(half*t))
}

// A crossing normally starts and ends on the tracking shot by itself.
// When a speed or view is chosen partway, travel there in this time.
const handoverSeconds=2
const liftRate=2 // radians per second toward a new horizon
/** How much of the wide camera is in use. Starts full when the shot is
 * joined at its beginning and empty when it is joined in the middle. */
export class Handover{
  share=0
  private last?:Quaternion
  private dt=0
  readonly lift=new Quaternion()
  settle(){this.lift.identity();this.last=undefined}
  join(midway:boolean){this.share=midway?0:1;this.settle()}
  /** Keep a continuous correction as the line from ship to camera
   * passes through vertical and the direction of the horizon reverses. */
  liftTowards(goal:Quaternion,weight:number){
    return this.lift.rotateTowards(goal,liftRate*this.dt*weight)
  }
  /** Turn from a to b. They can face opposite ways while the ship rolls,
   * where the shorter way round changes side. Keep to the side taken. */
  turn(a:Quaternion,b:Quaternion,t:number){
    const q=a.clone().invert().multiply(b).normalize()
    const side=this.last?this.last.dot(q):q.w
    if(side<0)q.set(-q.x,-q.y,-q.z,-q.w)
    this.last=q.clone()
    return a.clone().multiply(partialTurn(q,t))
  }
  advance(wanted:boolean,dt:number){
    this.dt=clamp(dt,0,.12)
    this.share=clamp(this.share+(wanted?1:-1)*this.dt/handoverSeconds)
    return smoother(0,1,this.share)
  }
}
