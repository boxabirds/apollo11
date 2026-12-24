import {easeOf} from './body.ts'
import {hookedBoot,pull} from '../flight/cableTools.ts'
import {onScoop} from '../flight/cableSnags.ts'
import {settingUp} from '../flight/coreSetup.ts'
import {collectFoilTime} from '../flight/operations.ts'
import {equipmentDust} from './soil.ts'
import {boxContacts} from './boxContact.ts'
import {holdingLife} from './holding.ts'
import {ceremonyPoses} from './ceremony.ts'
import {padActor,plaqueScene} from './plaque.ts'
import {moveVisor,visorUp} from './visor.ts'
import {televisionCrew} from './television.ts'
import {bulkCollection} from './bulk.ts'
import access from '../data/egress.json' with {type:'json'}
import {plantedFeet} from '../flight/experimentSteps.ts'
import {walkingWithLoads} from '../flight/scienceSurvey.ts'
import {traverseSeconds} from '../flight/science.ts'
import {seismicWeight,retroWeight,suitedWeight} from '../flight/bootSoil.ts'
import {footing} from '../flight/soleSupport.ts'
import {bootContact} from '../flight/bootContact.ts'
import {jumpStroke} from '../flight/leap.ts'
import {footWidth} from '../flight/locomotion.ts'
import {dropTime,dropAt,rungPhase,repeatAt,firstPad} from '../flight/ladder.ts'
import {facingEagle,footSite,leftAt,offAt,padAt,rightAt,testAt,stepTime,mesaPause,resumeAt,freeAt,bothAt} from '../flight/firstStep.ts'
import {releaseGrip,mesaRig,carryTools,carrier} from './mesaRelease.ts'
import {surfaceFrame,padContact,hatchFrames} from './lander.ts'
import type {Matrix4,Vector3} from 'three'
import {instruments} from './instruments.ts'
export {seismicStation} from './instruments.ts'
import {job,tasks,boardSite,secondExit,padApproach} from '../flight/fieldwork.ts'
import {flagAssembly} from './flagKit.ts'
import {solarWind} from './solarWind.ts'
import {contingency,kick} from './contingency.ts'
import {tether} from './tether.ts'
import {protectCamera} from './cameraContact.ts'
import {stereoCamera} from './closeupCamera.ts'
import {standingLife} from './idle.ts'
import {jettisonBag} from './jettison.ts'
import type {Pouch} from '../cloth/pouch.ts'
import {grasp,station as bench,showStation,type Actor} from './fieldKit.ts'
import {collect} from './rockSample.ts'
import {cores} from './driveTube.ts'
import type {SampleBag} from '../cloth/sampleBag.ts'
import {ladderTime,buddyReturn} from '../flight/eva.ts'
import {atHatch,boardActor,exitLadder,ingressHatch,blendFrame} from './boarding.ts'
import {mix,clamp,smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {Frame,V,M,Y,X} from '../gpu/geometry.ts'
import type {CrewMember,Pose} from './astronaut.ts'
import type {State} from '../flight/state.ts'

const local=(m:Matrix4,x:number,y:number,z:number)=>V(x,y,z).applyMatrix4(m)
// One stationary boot per transfer. Both boots take the high tread
// before alternating through the others. Going directly from the porch
// to the second tread would force the trailing foot to travel 84 cm.
export function ladder(s:State,time:number,buddy=false,climbing=false,release=false):Actor{
  const d=s.descent
  const hold=surfaceFrame(d.x,d.floor,d.z)
  const face=hold.clone().multiply(Y(Math.PI))
  const flight=dropTime,leave=dropAt
  const t=clamp((time-leave)/flight)
  const {steps,skip}=rungPhase(time,climbing,buddy)
  const start=Math.floor(steps),u=steps-start
  const last=access.treadCount-skip
  const stair=(j:number)=>{
    if(j<=0)return V(0,access.porchY,access.porchFoot)
    const rise=(access.treadCount-clamp(j-1,1,last))*access.rise
    return V(0,access.bottom+rise,access.bottomZ-rise*access.railSlope+access.toe)
  }
  const feet=[-1,1].map((k,i)=>{
    const swing=(start+i)%2===0&&start<last+2
    const planted=start-(swing?1:0)
    const phase=swing?smooth(.088,.897,u):0
    const from=stair(planted),to=stair(start+1)
    const lift=Math.sin(phase*Math.PI)
    // Most swings pass an intermediate rung. Lift off the tube before
    // dropping the toe. The first and last moves span only one rise.
    const double=from.y-to.y>1.5*access.rise
    const clearance=mix(double?.232:.162,.113,smooth(.125,.82,phase))
    const location=from.lerp(to,phase)
    // Lead the tip out past the grating and settle on the ball of
    // the boot. Each rotation is zero throughout double support.
    const porch=planted<=0
    // Swing the second boot past the edge before turning the instep
    // towards the shin as the hips lower.
    // Drawing the heel straight back first would force the other
    // leg past full extension and make the trunk jerk sideways.
    const heel=porch&&i===1
    if(heel)location.z=mix(access.porchFoot,to.z,phase**1.52)
    const away=(heel?.066:porch?.193:.164)*lift
    location.y+=(heel?.044:porch?.116:clearance)*lift
    location.z+=away
    location.x=-k*(porch?mix(.149,access.foot,phase)+.083*lift:access.foot)
    const pitch=porch?-.441-.63*(1-smooth(.113,.328,phase)):.35
    const free=porch?smooth(.115,.681,lift):0
    return {location,away,free,pitch:heel?-1.066*Math.sin(Math.PI*phase**.62):pitch*lift}
  })
  const [a,b]=feet
  const mid=a.location.clone().lerp(b.location,.5)
  const launch=smooth(leave-.39,leave-.124,time)*(1-smooth(leave-.115,leave+.16,time))
  // Smooth lower bound for two legs sharing one pelvis. The suspended
  // foot should not pull the pack upwards as the boot clears the tread.
  mid.y-=.5*(Math.hypot(.126,b.location.y-a.location.y)-.126)
  mid.z-=.084+.5*(a.away+b.away)
  mid.z+=.213*(1-smooth(0,.775,steps))+.304*smooth(.183,.868,steps)*(1-smooth(1.19,2.045,steps))
  mid.z+=.071*smooth(1.46,1.93,steps)*(1-smooth(2.82,3.48,steps))
  // Transfer the combined mass of the torso and PLSS towards the
  // supporting knee before releasing the opposite boot. The knee
  // yields at pickup and settles as the next sole takes the load.
  const walking=steps<last+2
  const phase=climbing?1-u:u
  const weight=walking?Math.sin(Math.PI*u)**2:0
  const side=start%2?-1:1
  const shift=.063*side*weight
  const lower=walking?Math.sin(Math.PI*phase)**2*(.217+.121*Math.cos(2*Math.PI*phase)):0
  const settle=walking?smooth(.638,.879,phase)*(1-smooth(.879,1,phase)):0
  const crouch=.61*launch+lower+.108*settle
  const base=mid.applyMatrix4(hold)
  if(t>0){
    const landing=buddy?buddyReturn:boardSite
    const x=d.x+landing.x,z=d.z+landing.z
    const y=ground(x,z)
    base.lerp(V(x,y,z),t)
    base.y+=.5*MOON_G*flight*flight*t*(1-t)
  }
  const frame=face.clone().setPosition(base)
  const pose:Pose={eva:true,rail:true,step:0,move:0,climb:1-smooth(.009,.276,t),look:.078,crouch,
    shift,trunkYaw:-.056*weight*side,airborne:.49*Math.sin(Math.PI*t)}
  // Bring the doorway into the arm solver before the hands reach
  // the vertical rails. Ease out idle torso sway while bracing for
  // the head-first crawl. The changing hand and leg supports remain.
  if(steps<2.73)pose.aperture={cabin:hold,door:hatchFrames(hold,ingressHatch(s)).door,
    active:1-smooth(.72,2.73,steps),still:1-smooth(.02,.511,steps)}
  if(t<=0){
    pose.freeFoot=feet.map(foot=>foot.free)
    pose.treads=feet.map(({location,pitch})=>
      face.clone().setPosition(location.applyMatrix4(hold)).multiply(X(pitch)))
  }
  if(t<.034){
    for(const k of [-1,1]){
      // The upper grips wrap around the hatch, followed by the two
      // straight rails fixed to the main strut. Keep one hand locked
      // as the other releases, clears the tube and takes a new grip.
      const place=(j:number)=>{
        if(j<2)return V(-.487*k,j?4.235:4.402,2.312)
        if(j<=5){
          const [x,y,z]=access.handrail[j]
          return V(-x*k,y,z)
        }
        const y=j>=last+1?1.752+skip*access.rise+(k<0?.125:0):Math.min(access.porchY-access.railEndGap-.036,4.497-.262*j)
        return V(-access.railHalfWidth*k,y,access.railBaseZ-(y-access.railBase)*access.railSlope)
      }
      const tangent=(j:number)=>{
        if(j<2)return V(0,1,0)
        if(j<=5){
          const n=Math.min(4,j)
          const [x,y,z]=access.handrail[n],next=access.handrail[n+1]
          return V((next[0]-x)*k,y-next[1],z-next[2]).normalize()
        }
        return V(0,1,-access.railSlope).normalize()
      }
      // Hold the upper grip until the commander's left glove has
      // returned from the release ring. The two soles are stationary.
      const shift=k<0&&release?.395*smooth(1.281,1.989,steps)*(1-smooth(2.034,2.779,steps)):0
      // Make the change to the splayed rail when the shoulder is
      // level with its foot. Keep the other hand planted throughout.
      const fork=.437*smooth(3.175,3.946,steps)*(1-smooth(6.155,7.296,steps))
      const cue=steps-shift-fork
      let j=k<0?0:1
      while(j+2<=last+2&&cue>=j+1.625)j+=2
      const q=j===0?smooth(.024,.512,cue):j===1?smooth(.54,1.38,cue):smooth(j-.369,j+.411,cue)
      const next=Math.min(j+2,last+2-(k<0?1:0))
      const p=next===j?0:q
      const origin=place(j)
      const hand=origin.lerp(place(next),p)
      const axis=tangent(j).lerp(tangent(next),p).normalize()
      const arc=Math.sin(Math.PI*p)
      hand.z+=.081*arc
      hand.x-=k*.032*arc
      const radius=(j<2||j>5)?.022:.018
      const grip=hand.applyMatrix4(hold)
      axis.transformDirection(hold)
      pose[k<0?'right':'left']=grip
      pose[k<0?'rightAxis':'leftAxis']=axis
      pose[k<0?'radiusRight':'radiusLeft']=radius
      pose[k<0?'gripRight':'gripLeft']=1-.864*smooth(.005,.537,arc)
      if(arc<.57){
        const center=place(p>.5?next:j).applyMatrix4(hold)
        pose[k<0?'shaftRight':'shaftLeft']={a:center.clone().addScaledVector(axis,-.12),b:center.addScaledVector(axis,.12),r:radius}
      }
    }
  }
  return {frame,pose}
}
/** Grip the rail through the drop, check the climb, then transfer weight
 * from the pad to the left boot. The footpad moves on the same shock strut
 * as the rendered landing gear, including its local soil depression. */
export function firstDescent(s:State,time:number,pilot=false):Actor{
  const t=pilot?time+mesaPause-Math.min(repeatAt-firstPad,Math.max(0,time-firstPad)):time
  const fall=dropTime,release=padAt-fall
  if(t<=release){
    const actor=ladder(s,pilot?time:stepTime(t),false,false,!pilot)
    if(!pilot&&actor.pose.left){
      const d=s.descent
      releaseGrip(actor.pose,surfaceFrame(d.x,d.floor,d.z),t)
    }
    return actor
  }
  const d=s.descent
  const hold=surfaceFrame(d.x,d.floor,d.z)
  const {shoe}=padContact(hold,undefined,d.impact)
  const face=hold.clone().multiply(Y(Math.PI))
  const upAt=padAt+.58,backAt=padAt+3.19
  const drop=clamp((t-release)/fall),check=clamp((t-upAt)/fall),back=clamp((t-backAt)/fall)
  // ALSJ 109:42:53–109:43:08. The pilot's first jump falls about an
  // inch short. Treat the two feet as free between support impulses.
  const clearance=local(hold,0,access.bottom,access.bottomZ+access.toe).y-local(shoe,0,.163,4.478).y
  const attempt=pilot?clamp((time-firstPad-.461)/Math.sqrt(8*(clearance-.0254)/MOON_G)):0
  const short=4*attempt*(1-attempt)*(1-.0254/clearance)
  const flight=drop-check+back-short
  const airborne=Math.sin(Math.PI*flight)
  const along=smooth(0,1,flight)
  // Apply gravity about the world vertical to each boot. A tilted
  // strut or uneven pad alters the two endpoint heights independently.
  const arc=.5*MOON_G*fall*fall*(drop*(1-drop)+check*(1-check)+back*(1-back))
  const low=flight-arc/clearance
  const left=smooth(testAt+.62,leftAt,t)
  const right=smooth(rightAt-1.97,rightAt,t)
  // One glove comes off, he squares up to Eagle and takes both rails
  // again for the knee bends. Only then does he let go for good.
  const letGo=smooth(offAt-1.25,offAt-.1,t)
  const loose=smooth(freeAt-.45,freeAt,t)*(1-smooth(bothAt-.7,bothAt,t))
  const again=smooth(bothAt-.7,bothAt,t)
  // With both boots on the soil he stands nearly straight and reaches
  // for the rails. The ladder pose would fold him over at the waist.
  const upright=.55
  const bend=(t0:number)=>smooth(t0-.42,t0,t)*(1-smooth(t0,t0+.5,t))
  const shoeFrame=shoe.clone().multiply(Y(Math.PI))
  const soles=[-1,1].map((k,i)=>{
    const foot=k===1?left:right,lift=Math.sin(foot*Math.PI)
    const onRung=local(hold,-k*access.foot,access.bottom,access.bottomZ+access.toe)
    const onPad=local(shoe,-k*.173,.163,4.478)
    const p=onRung.clone().lerp(onPad,along)
    p.y=mix(onRung.y,onPad.y,flight)+arc
    const floor=bootContact(s,{x:footSite,z:k*footWidth,yaw:facingEagle+.075*k,clearance:0},i)
    // Step backwards over the raised lip. Lead with the heel, clear the
    // rim with the toe, then lower the sole onto its measured footprint.
    const height=mix(p.y,floor.elements[13],smooth(.48,1,foot))
    p.lerp(V().setFromMatrixPosition(floor),foot+.136*lift)
    p.y=height+lift*(k>0?.135:.126)
    p.z+=lift*k*.086
    const sole=blendFrame(blendFrame(face,shoeFrame,along),floor,foot)
    return sole.setPosition(p).multiply(X(.076*airborne+.123*lift*(1-2*foot)))
  })
  const center=V().setFromMatrixPosition(soles[0]).lerp(V().setFromMatrixPosition(soles[1]),.5)
  // Ease the hips towards the rail. A rigid vertical torso leaves the
  // gloves out of reach as the supporting boot crosses the pad rim.
  const offset=(.084+.091*along+.027*airborne+.079*left+.04*right)*(1-letGo)
  center.addScaledVector(V(0,0,1).transformDirection(hold),-offset)
  center.z+=.067*Math.sin((left+right)*Math.PI/2)*(2*left-1)
  const landing=(t0:number)=>smooth(t0-.14,t0+.14,t)*(1-smooth(t0+.14,t0+.41,t))
  const releaseCrouch=1-smooth(release,release+.16,t)
  const firstTouch=pilot?smooth(firstPad-.14,firstPad+.14,time)*(1-smooth(firstPad+.14,firstPad+.41,time)):landing(padAt)
  const preload=pilot?smooth(firstPad+.122,firstPad+.271,time)*(1-smooth(firstPad+.271,firstPad+.461,time)):0
  const crouch=.379*releaseCrouch+.56*(firstTouch+landing(backAt+fall))+.467*(landing(upAt-.23)+preload)
      +.2*landing(rightAt+.3)+.27*(bend(bothAt+.6)+bend(bothAt+1.5))
  const observe=smooth(testAt-.5,leftAt-.25,t)*(1-smooth(freeAt,bothAt-.2,t))
  const pose:Pose={step:0,move:0,eva:true,rail:true,treads:soles,
    climb:(1-.267*along)*(1-upright*right)*(1-letGo),crouch,reach:(.432*left+.34*right)*(1-upright*right)*(1-letGo),
    look:.259*observe,neckPitch:.233*observe,trunkYaw:.47*observe}
  center.y=mix(center.y,ground(d.x+footSite,d.z),letGo)
  pose.departure=1-letGo
  const frame=blendFrame(face,Y(facingEagle),letGo).setPosition(center)
  for(const k of [-1,1]){
    const y=mix(1.752,1.199,clamp(low))-.231*smooth(leftAt+8.5,rightAt,t)+(k<0?.125*releaseCrouch:0)
    const grip=local(hold,-access.railHalfWidth*k,y,access.railBaseZ-(y-access.railBase)*access.railSlope)
    const axis=V(0,1,-.596).transformDirection(hold)
    const power=(k===1?Math.max(1-smooth(testAt-.35,testAt+.97,t),again):1-loose)*(1-letGo)
    if(power>0){
      handle(pose,k<0,grip,axis)
      pose[k<0?'radiusRight':'radiusLeft']=.022
      pose[k<0?'shaftRight':'shaftLeft']={a:grip.clone().addScaledVector(axis,-.131),b:grip.clone().addScaledVector(axis,.131),r:.022}
      if(k<0)pose.reachRight=power
      else pose.reachLeft=power
    }
  }
  return {frame,pose}
}
function walkingTreads(s:State,pilot:boolean,scripted=plantedFeet(s.astronaut,pilot,true),free?:number[]){
  const gait=pilot?s.astronaut.partnerFeet:s.astronaut.feet
  const feet=scripted??gait?.pads.map(p=>p.sole)
  const a=s.astronaut,air=pilot?a.partnerJump?.h??0:a.h
  return feet?.map((p,i)=>{
    // A choreographed step has its own clock. Use the swing that
    // positions this sole, even when the walking gait is waiting.
    if(free&&!air&&!gait?.liftoff){
      const step=scripted?('swing' in p?p.swing:undefined):gait?.pads[i]
      if(step?.moving)free[i]=smooth(.045,.287,step.u)*smooth(.95,.716,step.u)
    }
    const m=bootContact(s,p,i,scripted?undefined:gait??undefined,air,pilot?{x:a.partnerX,z:a.partnerZ,dy:a.partnerJump?.dy??0}:a)
    return pilot||i?m:hookedBoot(s,m)
  })
}
function taskSway(a:State['astronaut'],pilot:boolean){
  // During recovery the pilot reaches the table on a separate clock.
  // A wait by the commander must not change this grasp on the reel.
  if(pilot&&a.done>=job.coreB){
    const t=a.foilTime
    if(t>20.5&&t<collectFoilTime)
      return {t,weight:smooth(20.5,21.136,t)*(1-smooth(collectFoilTime-.636,collectFoilTime,t))}
    return
  }
  const id=a.work
  if(!id||a.staging||id===job.board||id===job.contingency||id===job.station||pilot&&id===job.bulk)return
  const t=a.workAt,end=tasks[id-1].seconds
  return {t,weight:smooth(0,.636,t)*(1-smooth(end-.636,end,t))}
}
/** On the ladder and at the hatch he keeps the mission's clock, as he does on
 * the soil. On another clock his arms forget where they were at the change. */
const timed=(actor:Actor,s:State):Actor=>{actor.clock??=s.age;return actor}
export function lead(s:State):Actor{
  const a=s.astronaut,d=s.descent
  if(a.ladder<1)return timed(exitLadder(s,a.exitTime,false,firstDescent),s)
  if(a.work===job.board&&!a.staging&&a.workAt>=secondExit-padApproach)return timed(boardActor(s,false,ladder,walkingTreads(s,false)),s)
  return padActor(s,()=>afoot(s))??afoot(s)
}
/** The commander on the soil, walking or at work. */
function afoot(s:State):Actor{
  const a=s.astronaut,d=s.descent
  const jump=smooth(0,.406,a.h)
  const stroke=jumpStroke(a.jumpDelay,a.h,a.landedAgo,Math.hypot(a.dx,a.dz))
  const crouch=stroke?.crouch??0
  const frame=M(d.x+a.x,ground(d.x+a.x,d.z+a.z)+(a.feet?.relief??0)+a.h,d.z+a.z).multiply(Y(a.heading))
  const speed=(a.work===job.contingency||a.work===job.station||a.work===job.inspection||a.work===job.fetch||a.work===job.reflector||a.work===job.bulk||a.work===job.seal||a.work===job.board)&&!a.staging?a.sweepSpeed:Math.hypot(a.dx,a.dz)
  const freeFoot=[0,0]
  const pose:Pose={step:a.step,move:speed,freeFoot,eva:true,stride:a.feet??undefined,work:!!a.work&&!a.staging,treads:walkingTreads(s,false,undefined,freeFoot),contacts:{marks:a.prints,id:0,x:d.x,z:d.z},crouch,stroke,airborne:jump}
  pose.taskSway=taskSway(a,false)
  return {frame,pose,gait:{...pose},clock:s.age}
}
function handle(pose:Pose,right:boolean,grip:Vector3,axis:Vector3){
  pose[right?'right':'left']=grip
  pose[right?'rightAxis':'leftAxis']=axis
}

// The closed carrier contains the same two boxes, clipped tools and
// fabric as the surface workshop. Before contact, the outside shelf,
// blanketing and the stored payload all follow Eagle's actual attitude.
function workshop(s:State,f:Frame,delta:Matrix4|undefined,actor?:Actor,buddy?:Actor,bag?:SampleBag,bulkBag?:SampleBag){
  const start=f.count
  const station=showStation(s,f,actor,buddy)
  stereoCamera(f,s,station.table,actor,buddy)
  const sample=collect(s,f,station.table,station.box,actor,bag)
  const core=cores(s,f,station.table,station.box,actor,buddy)
  const bulk=bulkCollection(s,f,station.table,core.handle,station.bulkBox,actor,bulkBag,buddy)
  const wind=solarWind(f,s,station.box,buddy)
  if(delta){
    carryTools(f,start,delta)
    wind.reel.premultiply(delta)
    sample.rim.premultiply(delta)
    bulk?.rim.premultiply(delta)
  }
  return {station,sample,core,bulk,wind}
}
export function storedPayload(s:State,f:Frame,craft:Matrix4,bag?:SampleBag,bulkBag?:SampleBag){
  const target=bench(s)
  const delta=carrier(craft,target,0).multiply(target.invert())
  return workshop(s,f,delta,undefined,undefined,bag,bulkBag)
}
export function equipment(s:State,f:Frame,actor?:Actor,buddy=actor?assistant(s):undefined,bag?:SampleBag,pouch?:Pouch,bulkBag?:SampleBag,craft?:Matrix4,live=false){
  const a=s.astronaut,d=s.descent
  if(actor&&a.work===job.board&&!a.staging)actor.pose.rail=true
  const cabin=craft??surfaceFrame(d.x,d.floor,d.z)
  const target=bench(s)
  const clock=s.phase==='landed'?0:s.phase==='eva'&&a.ladder<1?a.exitTime:resumeAt
  const base=mesaRig(f,cabin,target,clock)
  // Every scene that asks where a trunk is must get the one that is drawn.
  const control=actor?.control
  if(control)for(const [i,who] of [actor,buddy].entries()){
    const was=easeOf(control.hands[i])
    // Not his balance: the scenes place hands by this trunk, and the hands
    // then move the trunk. With a memory in that circle it would swing.
    if(who&&was)who.pose.ease={was:{...was,balance:undefined},dt:control.bench.dt}
  }
  const {station,sample,core,bulk,wind}=workshop(s,f,clock<resumeAt?base.multiply(target.invert()):undefined,actor,buddy,bag,bulkBag)
  if(buddy&&onScoop(a)){
    const {grip,hand,throwing}=pull(s)
    const p=buddy.pose
    p.reach=.24*grip
    p.leanForward=.814*grip
    p.neckPitch=.29*grip
    p.trunkYaw=-.09*grip
    p.shift=.03*grip
    p.crouch=.085*grip
    p.gripLeft=1-.76*throwing
    grasp(buddy,false,M().setPosition(hand).multiply(Y(a.partnerAngle)),[0,0,0],V(1,0,0),grip,.006)
  }
  const early=contingency(s,f,actor,pouch,live)
  tether(s,f,actor)
  // Cabin crew have no surface task, waypoint, or exterior camera.
  const inside=s.phase==='eva'&&a.pilotAt<0&&!buddy?atHatch(s):undefined
  jettisonBag(s,f,actor,inside)
  if(buddy)kick(s,buddy)
  const flag=flagAssembly(s,f,actor,buddy)
  plaqueScene(s,f,actor)
  // The television camera, its tripod and cable, and the hands on them.
  if(s.phase==='eva'){
    televisionCrew(s,actor,buddy,craft)
    if(actor){moveVisor(s,actor);actor.pose.visor=visorUp(s)}
  }
  const science=instruments(s,f,actor,buddy)
  boxContacts(s,station,bulk?.lid,core.hammer,core.handle,sample.holder,actor,buddy)
  // Last of all: a hand left resting on the table is spoken for too.
  if(actor)standingLife(s,actor,false)
  if(buddy)standingLife(s,buddy,true)
  if(buddy)holdingLife(s,buddy,flag.lower)
  ceremonyPoses(s,actor,buddy)
  if(actor)protectCamera(actor,buddy)
  if(buddy)protectCamera(buddy,actor)
  return {sample,core,bulk,station,buddy,early,wind,flag,science,inside}
}
export type Field=ReturnType<typeof equipment>

export function assistant(s:State):Actor|undefined{
  const a=s.astronaut,d=s.descent
  if(a.pilotAt<0||s.age<a.pilotAt)return
  if(s.age<a.pilotAt+ladderTime)return timed(exitLadder(s,s.age-a.pilotAt,true,firstDescent),s)
  if(a.work===job.board&&!a.staging)return timed(boardActor(s,true,ladder,walkingTreads(s,true)),s)
  const x=d.x+a.partnerX,z=d.z+a.partnerZ
  const hopping=a.partnerJump,height=hopping?.h??0
  const frame=M(x,ground(x,z)+(a.partnerFeet?.relief??0)+height,z).multiply(Y(a.partnerAngle))
  // Once the second core is ready the pilot follows the collector’s
  // own clock. Putting the basalt away and sealing the box must not
  // move the pilot's pelvis from a walking stance to a tool stance.
  const work=a.done<job.coreB?settingUp(a)&&a.boxPrep!>0||!!a.work&&!a.staging&&a.work!==job.bulk&&!walkingWithLoads(a):a.foilTime>=5.915&&a.foilTime<collectFoilTime
  const planned=plantedFeet(a,true,true)
  const freeFoot=[0,0],treads=walkingTreads(s,true,planned,freeFoot)
  const pose:Pose={step:a.partnerStep,phase:2.61,move:a.partnerSpeed,eva:true,stride:a.partnerFeet??undefined,
    work,treads,freeFoot,contacts:{marks:a.prints,id:1,x:d.x,z:d.z},look:.13*Math.sin(.61*s.age)}
  pose.taskSway=taskSway(a,true)
  if(hopping){
    const stroke=jumpStroke(hopping.delay,height,hopping.ago,a.partnerSpeed)
    pose.stroke=stroke;pose.crouch=stroke?.crouch??0
    pose.airborne=smooth(0,.406,height)
  }
  if((a.done===job.fetch||walkingWithLoads(a))&&!work&&planned&&treads){
    // The two handles and shoulders follow the supporting grade. Do not
    // drive the entire load up and down over a hollow between the boots.
    const u=smooth(0,.86,a.carryTime)*(1-smooth(traverseSeconds-1.31,traverseSeconds,a.carryTime))
    // The cases follow the grade between successive supporting
    // contacts. Raising one boot over a stone cannot lift both cases.
    const plane=(i:number)=>{
      const p=planned[i],arc='swing' in p?p.swing:undefined
      if(!arc)return treads[i].elements[13]
      return mix(footing(d,arc.origin).height,footing(d,arc.target).height,smooth(0,1,arc.u))
    }
    frame.elements[13]=mix(frame.elements[13],.5*(plane(0)+plane(1)),u)
    // Offset part of the asymmetric moment of the heavier left pallet.
    // The rest is borne by the feet. The hip and trunk gains are estimates.
    const imbalance=u*(seismicWeight-retroWeight)/suitedWeight
    pose.crouch=.36*u*(seismicWeight+retroWeight)/suitedWeight
    pose.shift=-.20*imbalance
    pose.trunkRoll=.27*imbalance
  }
  return {frame,pose,gait:{...pose},clock:s.age}
}

/** Two suits can share a handle, never a sleeve. The next reach
 * competes for room against the other arm's last loaded position. */
function partner(actor:Actor,other:CrewMember['skeleton']){
  if(!other)return
  actor.pose.partnerChest=other.chest
  const guards=actor.pose.guards??=[]
  for(const limb of other.limbs){
    const shoulder=limb.shoulder,elbow=V().setFromMatrixPosition(limb.arm.lower)
    const wrist=V().setFromMatrixPosition(limb.wrist)
    guards.push(
      {a:shoulder,b:elbow,r:.08,solid:true,rigid:true,partner:true},
      {a:elbow,b:wrist,r:.045,solid:true,rigid:true,partner:true},
      {a:V(0,-.034,.006).applyMatrix4(limb.glove),b:V(0,-.107,.006).applyMatrix4(limb.glove),r:0.046,solid:true,rigid:true,partner:true}
    )
  }
}

export function poseSurface(f:Frame,crew:CrewMember[],actor?:Actor,buddy?:Actor){
  const near=actor&&buddy&&V().setFromMatrixPosition(actor.frame).distanceToSquared(V().setFromMatrixPosition(buddy.frame))<1.19**2
  // Use the same simulation instant for the glove, the handle and the
  // suit. Rendering extra views of a paused frame cannot re-solve a grasp.
  const bench=actor?.control?.bench
  const clock=actor?.clock??buddy?.clock??f.clock
  if(actor&&buddy&&near&&!bench?.seeking&&clock-crew[0].lastTime<.18)partner(buddy,crew[0].skeleton)
  const second=buddy&&crew[1].prepare(f,buddy.frame,buddy.pose,clock,bench?.paused)
  if(actor&&near)partner(actor,second?.skeleton)
  const first=actor&&crew[0].prepare(f,actor.frame,actor.pose,clock,bench?.paused)
  return {first,second}
}
export function surfaceMission(f:Frame,s:State,crew:CrewMember[],actor?:Actor,wearer=-1,buddy=actor?assistant(s):undefined,
  prepared?:ReturnType<typeof poseSurface>){
  if(s.astronaut.soil)equipmentDust(f,s.astronaut.soil)
  if(actor)actor.pose.direct=wearer===0
  if(buddy)buddy.pose.direct=wearer===1
  const {first,second}=prepared??{}
  if(actor)crew[0].render(f,actor.frame,actor.pose,false,s.astronaut.soil,s.astronaut.support?.crew[0],first)
  if(buddy)crew[1].render(f,buddy.frame,buddy.pose,true,s.astronaut.soil,s.astronaut.support?.crew[1],second)
}
export {dust} from './soil.ts'
