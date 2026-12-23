import type {Matrix4,Vector3} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {angle,clamp,mix,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {armLevel} from './access.ts'
import {CrewMember,type Pose} from './astronaut.ts'
import type {Skeleton} from './body.ts'
import {gantryWalk,walker} from './gantryWalk.ts'
import {carryPose,drawOxygen,heldAt,unitFrame} from './oxygenUnit.ts'
import {handleRadius,unitCase} from '../data/oxygenUnit.ts'
import {helping} from './ingressOrder.ts'

// The people around the hatch on launch morning. Their clothes follow the
// White Room photograph KSC-69PC-338 of 3 July 1969: white coveralls, black
// shoes, white cloth caps and a pale yellow cap for the pad leader. Their faces
// are of nobody in particular. Places and gestures are invented.
const roomFloor=.1345 // top of the White Room floor beside the steps, m above the arm
// The two ceiling lamps end 4.1 m from the hatch. A man who looks out along the arm from
// under their ends has the light behind him, so both stand farther in.
const leaderAt={x:2.8,z:-1,heading:.5},helperAt={x:3.5,z:-.75,heading:.42}
// Aldrin's chair beside the lift door (Flight Journal T−2:40).
const chairAt={x:21.35,z:1.5,heading:-Math.PI/2}
/** Part of the walk in which the commander's unit passes to the technician. */
export const handover=[13.46,14.36] as const
const released=.56,taken=.44
// Within reach of the commander's left arm and the technician's left arm.
const meeting=V(3.76,armLevel+1.1,-.32)

export const standing=(at:{x:number,z:number,heading:number},floor=roomFloor)=>child(M(),at.x,armLevel+floor,at.z,0,at.heading)
const feet=(base:Matrix4,wide=.115)=>[-1,1].map(k=>child(base,k*wide,0,k*.035,0,k*.14))
/** Turn the head, and a little of the chest, towards a point. */
export function attend(base:Matrix4,target:Vector3,eyes=1.66){
  const p=target.clone().applyMatrix4(base.clone().invert())
  const yaw=angle(Math.atan2(p.x,p.z)),turn=clamp(yaw,-1.5,1.5)
  return {gaze:target,trunkYaw:.3*turn,look:clamp(.62*turn,-1,1),neckPitch:clamp(Math.atan2(eyes-p.y,Math.hypot(p.x,p.z))+.08,-.4,.42)}
}
const local=(base:Matrix4,x:number,y:number,z:number)=>V(x,y,z).applyMatrix4(base)
const still=(base:Matrix4,team:'member'|'leader',phase:number):Pose=>
  ({step:0,move:0,eva:false,deck:true,treads:feet(base),clothing:'coveralls',team,phase})

export function leaderPose(position:number,target:Vector3,time=0):{base:Matrix4,pose:Pose}{
  const base=standing(leaderAt)
  // Waves the commander towards the hatch, then rests the hand on the rail.
  const wave=smooth(11.2,12.2,position)*(1-smooth(14.3,15,position))
  const beat=.035*Math.sin(2.1*time)*wave
  const rail=V(2.287,armLevel+1.33,-.801),sweep=local(base,-.36+beat,1.2+.5*beat,.4)
  const arc=Math.sin(Math.PI*wave)*.06
  return {base,pose:{...still(base,'leader',2.1),...attend(base,target),shift:.02,
    right:rail.clone().lerp(sweep,wave).add(V(0,arc,arc)),reachRight:1,gripRight:mix(.72,.2,wave)}}
}
export function helperPose(position:number,target:Vector3,handle:Vector3):{base:Matrix4,pose:Pose}{
  const base=standing(helperAt),u=passing(position)
  const reach=smooth(.02,taken-.04,u)
  const pose:Pose={...still(base,'member',.6),...attend(base,target),shift:-.015}
  if(!reach)return {base,pose}
  return {base,pose:{...pose,left:handle,leftAxis:V(-1),reachLeft:reach,radiusLeft:handleRadius}}
}
export const passing=(position:number)=>smooth(handover[0],handover[1],position)
/** Where both men aim for the handle while it changes hands. */
export function passingPoint(position:number,from:Vector3){
  const u=passing(position)
  // He keeps it in front of him, and follows the commander to the hatch with it
  // so that the hoses stay slack.
  const follow=smooth(14.2,15.4,position),to=local(standing(helperAt),mix(.12,-.04,follow),mix(1,1.09,follow),.42)
  return u<.5?from.clone().lerp(meeting,smooth(0,taken,u)):meeting.clone().lerp(to,smooth(released,1,u))
}
export function waitingPose(look:Vector3){
  const base=child(M(),chairAt.x,armLevel,chairAt.z,0,chairAt.heading)
  const pelvis=child(base,0,.6,-.06,-.05),chest=child(base,0,.6,-.06,.1)
  const sole=(k:number)=>child(base,k*.13,0,.42,0,k*.16)
  const pose:Pose={step:0,move:0,eva:false,deck:true,treads:[sole(-1),sole(1)],phase:4.2,...attend(base,look,1.3),trunkYaw:0,
    crawl:{pelvis,chest,tuck:.2,clear:0},left:local(base,.17,.77,.32),right:local(base,-.17,.77,.3),gripLeft:.45,gripRight:.45}
  return {base,pose}
}
const deckUnit=unitCase.drop+unitCase.height/2+.016 // m from its foot to the handle

// Haise went aboard first to set the switches, then waited in the lower
// equipment bay below the couches and helped each man in (Flight Journal).
// He looks out between the middle couch and the right one.
export function backupPose(m:Matrix4,look:Vector3,time=0){
  const base=child(m,.31,-.07,-.98)
  const pelvis=child(base,0,.46,-.16,.3),chest=child(base,0,.46,-.16,.5+.02*Math.sin(.7*time),.05*Math.sin(.43*time))
  const sole=(k:number)=>child(base,k*.17,0,k*.05+.12,0,k*.22)
  const pose:Pose={step:0,move:0,eva:false,deck:true,treads:[sole(-1),sole(1)],clothing:'coveralls',team:'member',phase:7.4,
    ...attend(base,look,1.25),trunkYaw:0,crawl:{pelvis,chest,tuck:.35,clear:0},
    left:local(base,.2,.8+.02*Math.sin(.9*time),.42),right:local(base,-.2,.78,.44),gripLeft:.5,gripRight:.55}
  return {base,pose}
}

export class WhiteRoomCrew{
  private leader:CrewMember
  private helper:CrewMember
  private suitTech:CrewMember
  private backup:CrewMember
  constructor(device:GPUDevice){
    [this.leader,this.helper,this.suitTech,this.backup]=(['leader','helper','technician','technician'] as const).map(head=>new CrewMember(device,undefined,head)) as [CrewMember,CrewMember,CrewMember,CrewMember]
  }
  /** The commander's arms for this point of the walk, with the unit in his left hand. */
  static commander(position:number,base:Matrix4,pose:Pose):Pose{
    const u=passing(position),own=carryPose(base,pose,1)
    if(u<=0)return own
    const hold=1-smooth(released,.82,u)
    if(!hold)return pose
    return carryPose(base,pose,1,passingPoint(position,own.left!),hold)
  }
  draw(f:Frame,s:State,walking:number,commander:CrewMember,pilot:CrewMember,lander:CrewMember){
    const p=s.armPosition,{base,pose}=gantryWalk(p,walking),rig=commander.skeleton!
    const face=V(0,.17,.05).applyMatrix4(rig.helmet)
    const own=carryPose(base,pose,1),handle=passingPoint(p,own.left!)
    const leader=leaderPose(p,face,f.clock),helper=helperPose(p,face,handle)
    this.leader.render(f,leader.base,leader.pose)
    this.helper.render(f,helper.base,helper.pose)
    // One case, always at the glove that has it. It changes hands over a few
    // centimetres, where both gloves are on the bar.
    const u=passing(p),held=heldAt(rig,1).lerp(heldAt(this.helper.skeleton!,1),smooth(taken,released,u))
    drawOxygen(f,unitFrame(held,base,u<1?pose:undefined),rig,armLevel+(u?roomFloor:0))

    const second=gantryWalk(p,walking,walker.pilot),third=gantryWalk(p,walking,walker.technician)
    const pilotPose=carryPose(second.base,{...second.pose,look:.1*Math.sin(.9*f.clock)},-1)
    pilot.render(f,second.base,pilotPose)
    drawOxygen(f,unitFrame(heldAt(pilot.skeleton!,-1),second.base,second.pose),pilot.skeleton!,armLevel)
    const helperWalk:Pose={...third.pose,clothing:'coveralls',team:'member',phase:3.3,look:.2+.12*Math.sin(.7*f.clock)}
    this.suitTech.render(f,third.base,carryPose(third.base,helperWalk,-1))
    const spare=unitFrame(heldAt(this.suitTech.skeleton!,-1),third.base,third.pose)
    f.draw('airUnit',spare);f.draw('airCoil',spare)

    const waiting=waitingPose(face)
    f.draw('padChair',waiting.base)
    lander.render(f,waiting.base,waiting.pose)
    drawOxygen(f,child(waiting.base,-.42,deckUnit,.12),lander.skeleton!,armLevel)
  }
  /** In the cabin's own frame, on the pad and while the crew get in. */
  inside(f:Frame,s:State,m:Matrix4,look:Vector3){
    if(!helping(s.phase,s.time))return
    const {base,pose}=backupPose(m,look,f.clock)
    this.backup.render(f,base,pose)
  }
}
