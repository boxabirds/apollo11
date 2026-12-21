import {deployingTv,tv,tvTime} from '../flight/tvTimes.ts'
import {markWind,stowTV,takingWind} from '../flight/windTimes.ts'
import {onScoop,onHandle} from '../flight/cableSnags.ts'
import {exchangingFilm} from '../flight/goldFilm.ts'
import {angle,clamp,DEG,mix,smooth,smoother} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {onTrip,panSeconds,posing,returningForCamera} from '../flight/crater.ts'
import {settingUp,takeAt} from '../flight/coreSetup.ts'
import {cdrStation,tableYaw} from '../flight/mesa.ts'
import {job} from '../flight/jobs.ts'
import {exchanges,inspectingEagle} from '../flight/inspection.ts'
import {traverseSeconds} from '../flight/science.ts'
import {bayElapsed,deploymentElapsed} from '../flight/scienceSurvey.ts'
import {handoverFrame} from './pilotCamera.ts'
import {ground} from '../flight/terrain.ts'
import {V,type Camera} from '../gpu/geometry.ts'
import {solvePose} from './body.ts'
import {origin,phase,pos,type Actor} from './fieldKit.ts'
import {arc,capturePose,Handover,place,type Pose} from './cameraPath.ts'

// Both helmet views use the eyes of the actual suit, including its lean,
// reach and boot supports. A separate, stable bearing leaves room to look
// around without transferring head bob to the player's steering.
export const bearing=(actor:Actor)=>Math.atan2(actor.frame.elements[8],actor.frame.elements[10])
export function eyes(actor:Actor,clock:number){
  const rig=solvePose(actor.frame,actor.pose,clock)
  // The head can move inside the fixed EVA helmet. Let the eyes come
  // forward to see past the neck ring. The bubble ends at z = .179 m.
  const lean=actor.pose.watchGround??actor.pose.leanForward??0
  return pos(rig.helmet,0,.179-.014*lean,.034+.082*lean)
}

// A glove or tool can become a target in a single frame. Turn the gaze
// inside the helmet without delaying the player's look or moving the eye.
const gazeRate=2.85 // rad/s, a quarter turn in just over half a second
export class HelmetAim{
  private last?:number
  yaw=0
  down=0
  reset(){this.last=undefined}
  follow(clock:number,yaw:number,down:number){
    if(this.last==null||clock<this.last){
      this.yaw=yaw;this.down=down
    }else{
      const dx=angle(yaw-this.yaw),dy=down-this.down
      const distance=Math.hypot(dx,dy),step=gazeRate*Math.min(clock-this.last,.09)
      const t=distance>step?step/distance:1
      this.yaw=angle(this.yaw+dx*t);this.down+=dy*t
    }
    this.last=clock
    return this
  }
}

function ahead({pose}:Actor){
  return .19+.28*(pose.climb??0)+.75*(pose.neckPitch??0)
}
function lookDown(actor:Actor,eye:ReturnType<typeof V>){
  const p=actor.pose
  const base=ahead(actor)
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
  if(!pilot&&a.ladder<1){
    // Look through the opening, then out over the right rail. Anticipate
    // the lift so the near hand crossing the eye line cannot whip the view.
    const t=a.exitTime
    const accept=smooth(6.34,7.874,t)*(1-smooth(8.317,9.054,t))
    const watch=smooth(8.429,9.548,t)*(1-smooth(10.938,12.178,t))
    const drop=smooth(10.053,11.689,t)
    turn=-.227*accept-1.526*watch
    down=mix(mix(down,.107,accept),.42+.766*drop,watch)
  }
  // With both packages in his gloves the pilot needs to see the ground
  // ahead of him. The grip alone must not pull his gaze into his chest.
  if(pilot&&a.carryTime>0&&(a.work===job.fetch||a.done===job.fetch)){
    const walking=smooth(0,1.31,a.carryTime)*(1-smooth(traverseSeconds-1.31,traverseSeconds,a.carryTime))
    down=mix(down,.34,walking)
  }
  // Between survey photographs the left hand still carries the stereo
  // camera. Watch the scene until lowering the camera onto the boulder.
  if(!pilot&&a.survey&&(a.work===job.fetch||a.done===job.fetch)){
    const t=bayElapsed(phase(s,job.fetch)),u=deploymentElapsed(phase(s,job.reflector))
    const carry=smooth(1.43,2.71,t)*(1-smooth(2.46,4.21,u))
    down=mix(down,ahead(actor),carry)
  }
  // Look ahead when carrying the stereo camera. Look down to
  // place it on the rim and to collect it after the panorama.
  if(!pilot&&a.gold&&(onTrip(s)||returningForCamera(a))){
    const stoop=posing(s)?smooth(-3.6,-1.57,a.tripAt)*(1-smooth(panSeconds+3.51,panSeconds+4.76,a.tripAt))*
        (1-smooth(-.7,.81,a.tripAt)+smooth(panSeconds-.33,panSeconds+1.71,a.tripAt)):
      returningForCamera(a)?1-smooth(20.07,21.46,a.gold.lift):0
    if(!actor.pose.camera?.held)down=mix(.259,down,stoop)
  }
  if(!pilot&&deployingTv(a)){
    // Once both hands are steady on the mast, sight across the top of
    // the camera. Keep the sweep in view through Houston’s final trim.
    const u=tvTime(a)
    const pan=smooth(tv.look[1]-.35,tv.aim[0]+1.63,u)*(1-smooth(tv.final[1],tv.back[0],u))
    down=mix(down,.149,pan)
  }
  if(takingWind(a)){
    const t=a.windAt!
    if(pilot){
      // ALSJ 110:03:36. Look down alongside the pole to check its
      // shadow. The head angle and the point on the ground are estimates.
      const sight=smooth(stowTV-.41,stowTV+1.82,t)*(1-smooth(stowTV+3.04,stowTV+4.88,t))
      down=mix(down,1.26,sight)
      turn=-.492*sight
    }else{
      const photograph=smooth(markWind-5.07,markWind-2.81,t)*(1-smooth(stowTV-.73,stowTV+1.05,t))
      down=mix(down,.061,photograph)
    }
  }
  if(pilot&&settingUp(a)){
    const t=a.boxPrep!
    const bench=smooth(0,1.14,t)*(1-smooth(takeAt+1.43,takeAt+2.75,t))
    down=mix(down,Math.max(.641,down),bench)
    down=mix(down,.328,smooth(takeAt+1.7,takeAt+3.73,t))
  }
  // The journals describe the pilot directing both releases. The
  // commander could not see his own feet through the front of the suit.
  if(onScoop(a)){
    const t=a.wire!.scoop
    const watch=smooth(0,1.29,t)*(1-smooth(13.4,16.74,t))
    const lift=smooth(7.96,10.691,t)
    const focus=pilot?smooth(5.481,8.508,t)*(1-smooth(11.14,12.86,t)):watch
    const take=smooth(9.064,10.669,t)
    down=mix(down,pilot?1.107+.217*take:1.08-.297*lift,focus)
    turn=(pilot?.331+.326*take:-.36)*focus
  }
  if(onHandle(a)){
    const t=a.wire!.core
    const watch=smooth(.294,2.614,t)*(1-smooth(12.902,14.6,t))
    const bend=smooth(8.814,11.147,t)
    down=mix(down,pilot?.858+.434*bend:.84,watch)
    turn=watch*(pilot?.016+.156*bend+.29*smooth(12.178,12.762,t):-.446)
  }
  if(exchangingFilm(a)){
    const t=a.filmAt!
    const task=pilot?smooth(6.93,8.83,t)*(1-smooth(12.22,13.52,t)):0
    const travel=pilot?smooth(12.97,13.71,t)*(1-smooth(20.38,21.84,t)):0
    const undo=pilot?smooth(21.37,22.72,t)*(1-smooth(30.71,31.92,t)):0
    const pocket=smooth(34.43,36.29,t)*(1-smooth(46.58,47.8,t))
    down=mix(down,.32,travel)
    down=mix(down,1.293,task)
    down=mix(down,1.241,undo)
    down=mix(down,pilot?.806:1.247,pocket)
    turn=-.32*task+.107*undo+(pilot?.327:-.231)*pocket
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
  private bench=0
  reset(){this.yaw=undefined}
  shot(actor:Actor,s:State,clock:number,pilot=false){
    const center=origin(actor.frame),dx=center.x-s.descent.x,dz=center.z-s.descent.z
    const toward=bearing(actor)+2.26
    const radial=Math.atan2(dx,dz)
    // Beside Eagle a view from directly behind shows only the pack.
    // Come around the end of the table before the latches open.
    const close=pilot&&settingUp(s.astronaut)?1-smooth(1.08,3.1,Math.hypot(dx-cdrStation.x,dz-cdrStation.z)):0
    // Stay on the sunlit flank during unloading. Looking straight
    // along the bay normal puts both latches behind the backpack.
    const a=s.astronaut
    const bay=pilot&&a.work===job.fetch&&!a.staging?1-smooth(.5,4,a.carryTime):0
    const yaw=toward+angle(radial-toward)*(1-smooth(4,9,Math.hypot(dx,dz)))-1.452*close+1.16*bay
    const dt=clamp(clock-this.last,0,.1)
    this.last=clock
    if(this.yaw==null){this.yaw=yaw;this.bench=close}
    else{
      this.yaw=angle(this.yaw+clamp(angle(yaw-this.yaw),-.98,.98)*(1-Math.exp(-1.46*dt)))
      // He can already be at the table when the checklist changes.
      // Allow at least 0.8 seconds to travel the last 1.42 m.
      const step=dt/.8
      this.bench+=clamp(close-this.bench,-step,step)
    }
    const bench=this.bench
    const at=center.add(V(.258*bench*Math.sin(tableYaw),.97+.131*bench,.258*bench*Math.cos(tableYaw)))
    const radius=mix(4.16,2.74,bench)
    return {at,eye:at.clone().add(V(radius*Math.sin(this.yaw),1.15+.14*bench,radius*Math.cos(this.yaw))),fov:43}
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
