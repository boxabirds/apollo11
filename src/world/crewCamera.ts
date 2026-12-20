import {angle,clamp,DEG,mix,smooth,smoother} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {job} from '../flight/jobs.ts'
import {exchanges,inspectingEagle} from '../flight/inspection.ts'
import {traverseSeconds} from '../flight/science.ts'
import {handoverFrame} from './pilotCamera.ts'
import {ground} from '../flight/terrain.ts'
import {V,type Camera} from '../gpu/geometry.ts'
import {solvePose} from './body.ts'
import {origin,pos,type Actor} from './fieldKit.ts'
import {arc,capturePose,Handover,place,type Pose} from './cameraPath.ts'

// Both helmet views use the eyes of the actual suit, including its lean,
// reach and boot supports. A separate, stable bearing leaves room to look
// around without transferring head bob to the player's steering.
export const bearing=(actor:Actor)=>Math.atan2(actor.frame.elements[8],actor.frame.elements[10])
export function eyes(actor:Actor,clock:number){
  const rig=solvePose(actor.frame,actor.pose,clock)
  // The head can move inside the fixed EVA helmet. Let the eyes come
  // forward to see past the neck ring. The bubble ends at z = .179 m.
  const lean=actor.pose.watchGround??0
  return pos(rig.helmet,0,.179-.014*lean,.034+.082*lean)
}
function lookDown(actor:Actor,eye:ReturnType<typeof V>){
  const p=actor.pose
  const base=.19+.28*(p.climb??0)+(p.neckPitch??0)*.75
  // Aim down toward a tool when either glove is deliberately reaching.
  // The camera on the chest can also be operated while facing ahead.
  if(p.camera?.held||p.crawl)return base
  const hand=V()
  let total=0,weight=0
  for(const [target,q] of [[p.left,p.reachLeft],[p.right,p.reachRight]] as const){
    if(!target||!q)continue
    hand.addScaledVector(target,q)
    total+=q;weight=Math.max(weight,q)
  }
  if(!total)return base
  hand.multiplyScalar(1/total).sub(eye)
  return mix(base,clamp(Math.atan2(-hand.y,Math.hypot(hand.x,hand.z))-.12,-.33,1.08),smooth(.02,.95,weight))
}

export function gaze(s:State,actor:Actor,eye:ReturnType<typeof V>,pilot:boolean){
  const a=s.astronaut
  let down=lookDown(actor,eye),turn=0
  // With both packages in his gloves the pilot needs to see the ground
  // ahead of him. The grip alone must not pull his gaze into his chest.
  if(pilot&&a.carryTime>0&&(a.work===job.fetch||a.done===job.fetch)){
    const walking=smooth(0,1.31,a.carryTime)*(1-smooth(traverseSeconds-1.31,traverseSeconds,a.carryTime))
    down=mix(down,.34,walking)
  }
  // Watch the arc leave the toe and land ahead of the suit. Keep the
  // gaze steady over repeated kicks, then look up before walking on.
  if(actor.pose.watchGround)down=mix(down,1.376,actor.pose.watchGround)
  if(inspectingEagle(a))for(const {offer,take} of exchanges){
    const q=smooth(offer[0],offer[1],a.workAt)*(1-smooth(take[0]+.93,take[1],a.workAt))
    if(!q)continue
    const camera=origin(handoverFrame(s)).sub(eye)
    turn=q*angle(Math.atan2(camera.x,camera.z)-bearing(actor))
    down=mix(down,Math.atan2(-camera.y,Math.hypot(camera.x,camera.z))-.23,q)
  }
  return {down,turn}
}

// Fit both helmets and feet on the short axis. Use a fixed compass
// orientation so the ground stays still as the astronauts pass one another.
export function together(a:Actor,b:Actor,aspect:number){
  const left=origin(a.frame),right=origin(b.frame)
  const gap=left.distanceTo(right),at=left.lerp(right,.5).add(V(0,.8,0))
  const fov=45
  const half=Math.tan(fov*DEG*.5)*Math.min(1,Math.max(.78,aspect))
  const distance=Math.max(4.6,(gap*.5+1.06)/(.76*half))
  const eye=at.clone().addScaledVector(V(.31,1,.215).normalize(),distance)
  return {at,eye,fov}
}

// A follow view stays on the selected astronaut during an operation, even
// when the other astronaut handles the equipment. Ease around the working
// side of the suit rather than pivoting with each step of a panorama.
export class FollowSuit{
  private last=-1
  private yaw?:number
  reset(){this.yaw=undefined}
  shot(actor:Actor,s:State,clock:number){
    const center=origin(actor.frame),dx=center.x-s.descent.x,dz=center.z-s.descent.z
    const toward=bearing(actor)+2.26
    const radial=Math.atan2(dx,dz)
    const yaw=toward+angle(radial-toward)*(1-smooth(4,9,Math.hypot(dx,dz)))
    const dt=clamp(clock-this.last,0,.1)
    this.last=clock
    if(this.yaw==null)this.yaw=yaw
    else this.yaw=angle(this.yaw+clamp(angle(yaw-this.yaw),-.98,.98)*(1-Math.exp(-1.46*dt)))
    const at=center.add(V(0,.97,0))
    return {at,eye:at.clone().add(V(4.16*Math.sin(this.yaw),1.15,4.16*Math.cos(this.yaw))),fov:43}
  }
}

// A surface change starts at the last rendered eye, even on a second
// selection mid-flight. The landing site and its ascent stage can lie
// between widely separated crew members. Lift the eye on longer moves.
export class MoonMove{
  private start?:Pose
  private elapsed=0
  private previous=0
  private duration=0
  private turn=new Handover()
  private lift=0
  reset(){this.start=undefined}
  get progress(){return !this.start?1:this.duration?smoother(0,this.duration,this.elapsed):0}
  begin(c:Camera,clock:number){
    this.start=capturePose(c)
    this.elapsed=0
    this.previous=clock
    this.duration=0
    this.turn.join(false)
  }
  update(c:Camera,s:State,clock:number){
    const a=this.start
    if(!a)return
    const b=capturePose(c)
    if(!this.duration){
      const from=V(0,0,a.distance).applyQuaternion(a.rotation).add(a.aim)
      const gap=from.distanceTo(c.eye)
      const delta=c.eye.clone().sub(from).setY(0)
      const offset=from.clone().sub(V(s.descent.x,from.y,s.descent.z))
      const crossing=clamp(-offset.dot(delta)/Math.max(1e-6,delta.lengthSq()))
      const clearance=offset.addScaledVector(delta,crossing).length()
      const aboveEagle=smooth(.04,.21,Math.min(crossing,1-crossing))*(1-smooth(3.47,5.72,clearance))
      this.lift=clamp(Math.max(.22*gap,8.45*aboveEagle),.17,13)
      this.duration=clamp(.68+a.rotation.angleTo(b.rotation)*.29+Math.sqrt(gap)*.24,.82,3.6)
    }
    this.elapsed+=clamp(clock-this.previous,0,.09);this.previous=clock
    if(this.elapsed>=this.duration){this.reset();return}
    const q=this.progress,pose=arc(a,b,q)
    pose.rotation=this.turn.turn(a.rotation,b.rotation,q)
    const rise=16*q*q*(1-q)*(1-q)
    pose.aim.y+=this.lift*rise
    place(c,pose,c.aspect)
    // Clear the ground, including on a turn up out of a close detail.
    const bed=ground(c.eye.x,c.eye.z)
    const radial=Math.hypot(c.eye.x-s.descent.x,c.eye.z-s.descent.z)
    const extra=(1-smooth(3.2,5.6,radial))*smooth(2.1,4.8,this.lift)*rise
    const safe=Math.max(0,bed+.018+7.18*extra-c.eye.y)
    if(safe){c.eye.y+=safe;c.target.y+=safe;c.build(c.aspect)}
  }
}
