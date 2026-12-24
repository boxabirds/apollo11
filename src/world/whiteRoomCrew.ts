import type {Matrix4,Vector3} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {angle,clamp,mix,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {armLevel} from './access.ts'
import {CrewMember,type Pose} from './astronaut.ts'
import type {Skeleton} from './body.ts'
import {gantryWalk,walker} from './gantryWalk.ts'
import {barAxis,carryPose,drawOxygen,hang,hangHoses,hangUnit,heldAt,hoseBarriers,legBarriers,unitFrame,unitTurn} from './oxygenUnit.ts'
import {footDepth,unitCase} from '../data/oxygenUnit.ts'
import type {LooseScene} from './loose.ts'
import type {LooseWorld} from './looseWorld.ts'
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
export const handover=[13.15,14.15] as const
export const released=.5,taken=.28
// He bends his arm, brings the case up ahead of him, so that it clears his knees, and turns
// his chest to the technician. A suited arm does not go across the chest: the turn brings the
// hand over, and it stays out in front of him until he lets go. Positions along the walk.
const offer={ahead:[11.9,12.9],across:[12.3,13.4],meet:[12.6,13.4],turn:[12.1,13.3],leave:[13.8,14.45],back:[13.85,14.7]} as const
const offered={side:.12,ahead:.42,length:.5} // m
// The technician leans in and turns his left shoulder forward to take it, so that he need not reach
// across himself either. rad. Estimates.
const receive={from:[12.6,13.5],until:[14.1,14.9],turn:-.35,lean:.25} as const
const offeredTurn=.7 // rad, to his right. Estimate.
// The two fists lie side by side on the bar, each this far from its middle, m.
const apart=.053
// Within reach of the commander's left arm and the technician's left arm: this far ahead of the
// commander, who walks on while both hold it, and to his right. The technician draws
// it aside before he lets go, or he would walk into the back of the case.
const meeting={ahead:.43,height:armLevel+1.14,right:.24,aside:.36,draw:[13.35,13.75]} as const
const letsGo=mix(...handover,released)
const meetingAt=(position:number)=>V(gantryWalk(position,0).x-meeting.ahead,meeting.height,-mix(meeting.right,meeting.aside,smooth(...meeting.draw,position)))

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
  // His head alone follows the man: with his chest turned too, his hand on the rail would be behind his back.
  return {base,pose:{...still(base,'leader',2.1),...attend(base,target),trunkYaw:0,shift:.02,
    right:rail.clone().lerp(sweep,wave).add(V(0,arc,arc)),reachRight:1,gripRight:mix(.72,.2,wave)}}
}
export function helperPose(position:number,target:Vector3,middle:Vector3,axis=V(-1)):{base:Matrix4,pose:Pose}{
  const base=standing(helperAt),u=passing(position)
  const reach=smooth(.02,taken-.04,u),shut=smooth(taken-.06,taken,u)
  const near=smooth(...receive.from,position)*(1-smooth(...receive.until,position)),eyes=attend(base,target)
  const pose:Pose={...still(base,'member',.6),...eyes,trunkYaw:mix(eyes.trunkYaw,receive.turn,near),deckLean:receive.lean*near,shift:-.015}
  if(!reach)return {base,pose}
  // His open hand waits level. It turns with the bar once it is there.
  axis=V(-1).lerp(axis,smooth(taken-.2,taken,u)).normalize()
  const at=middle.clone().addScaledVector(axis,fists(u).helper)
  return {base,pose:carryPose(base,pose,1,axis,smooth(taken,released,u),{at,aim:1,shut},reach)}
}
export const passing=(position:number)=>smooth(handover[0],handover[1],position)
/** Where each fist is on the bar, m from its middle towards the face with the hoses. */
export const fists=(u:number)=>({commander:-apart*smooth(0,taken,u),helper:apart*(1-smooth(released,1,u))})
/** Where the middle of the bar should be while it changes hands, and after. */
export function passingPoint(position:number){
  const u=passing(position)
  // He keeps it in front of him, and follows the commander to the hatch with it
  // so that the hoses stay slack.
  const follow=smooth(14.2,15.4,position),to=local(standing(helperAt),mix(.12,-.04,follow),mix(1,1.09,follow),.39)
  // From where the commander lets go it is the technician's alone, and goes along with nobody.
  return meetingAt(Math.min(position,letsGo)).lerp(to,smooth(released,.8,u))
}
export function waitingPose(look:Vector3){
  const base=child(M(),chairAt.x,armLevel,chairAt.z,0,chairAt.heading)
  const pelvis=child(base,0,.6,-.06,-.05),chest=child(base,0,.6,-.06,.1)
  const sole=(k:number)=>child(base,k*.13,0,.42,0,k*.16)
  const pose:Pose={step:0,move:0,eva:false,deck:true,treads:[sole(-1),sole(1)],phase:4.2,...attend(base,look,1.3),trunkYaw:0,
    crawl:{pelvis,chest,tuck:.2,clear:0},left:local(base,.17,.77,.32),right:local(base,-.17,.77,.3),gripLeft:.45,gripRight:.45}
  return {base,pose}
}
const deckUnit=unitCase.drop+unitCase.height/2+footDepth // m from its foot to the handle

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

const unitOf={commander:'oxygen unit, Armstrong',pilot:'oxygen unit, Collins',spare:'oxygen unit, spare',lander:'oxygen unit, Aldrin'}
export class WhiteRoomCrew{
  private leader:CrewMember
  private helper:CrewMember
  private suitTech:CrewMember
  private backup:CrewMember
  constructor(device:GPUDevice){
    [this.leader,this.helper,this.suitTech,this.backup]=(['leader','helper','technician','technician'] as const).map(head=>new CrewMember(device,undefined,head)) as [CrewMember,CrewMember,CrewMember,CrewMember]
  }
  /** The commander's arms for this point of the walk, with the unit in his left hand. */
  static commander(position:number,base:Matrix4,pose:Pose,world?:LooseWorld):Pose{
    const u=passing(position),over=(k:keyof typeof offer)=>smooth(offer[k][0],offer[k][1],position),hold=1-over('leave')
    const turn=offeredTurn*over('turn')*(1-over('back'))
    pose={...pose,trunkYaw:(pose.trunkYaw??0)-turn}
    if(!hold)return pose
    const axis=barAxis(unitTurn(unitOf.commander,base,world))
    return carryPose(base,pose,1,axis,1-smooth(taken,released,u),{at:meetingAt(position).addScaledVector(axis,fists(u).commander),
      aim:over('meet'),shut:1-smooth(released,.66,u),side:mix(hang.side,offered.side,over('across')),ahead:mix(hang.ahead,offered.ahead,over('ahead')),length:mix(hang.length,offered.length,over('ahead'))},hold)
  }
  /** Middle of the bar of the commander's unit, wherever the two fists have it. */
  static bar(position:number,axis:Vector3,commander:Skeleton,helper:Skeleton){
    const u=passing(position),{commander:a,helper:b}=fists(u)
    return heldAt(commander,1).addScaledVector(axis,-a).lerp(heldAt(helper,1).addScaledVector(axis,-b),smooth(taken,released,u))
  }
  draw(f:Frame,s:State,walking:number,commander:CrewMember,pilot:CrewMember,lander:CrewMember,loose:LooseScene){
    const p=s.armPosition,{base,pose}=gantryWalk(p,walking),rig=commander.skeleton!
    const face=V(0,.17,.05).applyMatrix4(rig.helmet)
    const world=loose.world,axis=barAxis(unitTurn(unitOf.commander,base,world))
    const leader=leaderPose(p,face,f.clock),helper=helperPose(p,face,passingPoint(p),axis)
    this.leader.render(f,leader.base,leader.pose)
    this.helper.render(f,helper.base,helper.pose)
    const second=gantryWalk(p,walking,walker.pilot),third=gantryWalk(p,walking,walker.technician)
    pilot.render(f,second.base,carryPose(second.base,{...second.pose,look:.1*Math.sin(.9*f.clock)},-1,barAxis(unitTurn(unitOf.pilot,second.base,world))))
    const helperWalk:Pose={...third.pose,clothing:'coveralls',team:'member',phase:3.3,look:.2+.12*Math.sin(.7*f.clock)}
    this.suitTech.render(f,third.base,carryPose(third.base,helperWalk,-1,barAxis(unitTurn(unitOf.spare,third.base,world))))

    // The hands are placed. Now each case swings from its hand, against its bearer's legs.
    const held=WhiteRoomCrew.bar(p,axis,rig,this.helper.skeleton!)
    const load=(key:string,at:Vector3,base:Matrix4,speed=s.armSpeed??0,wearer?:Skeleton,floor=armLevel)=>{
      const velocity=V(0,0,speed).transformDirection(base).multiplyScalar(Math.abs(speed))
      hangUnit(world,key,at,base,velocity)
      if(wearer)hangHoses(world,key,wearer,unitFrame(at,unitTurn(key,base,world)),floor,velocity)
      return ()=>unitFrame(at,unitTurn(key,base,world))
    }
    const u=passing(p),floor=armLevel+(u?roomFloor:0),own=load(unitOf.commander,held,base,u<taken?s.armSpeed:0,rig,floor)
    const his=load(unitOf.pilot,heldAt(pilot.skeleton!,-1),second.base,s.armSpeed,pilot.skeleton),spare=load(unitOf.spare,heldAt(this.suitTech.skeleton!,-1),third.base)
    loose.end([],[rig,this.helper.skeleton!,pilot.skeleton!,this.suitTech.skeleton!].flatMap((rig,i)=>[...legBarriers('man '+i,rig),...hoseBarriers('man '+i,rig)]))
    drawOxygen(f,own(),rig,floor,unitOf.commander,world)
    drawOxygen(f,his(),pilot.skeleton!,armLevel,unitOf.pilot,world)
    const coil=spare()
    f.draw('airUnit',coil);f.draw('airCoil',coil)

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
