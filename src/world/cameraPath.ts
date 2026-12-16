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
