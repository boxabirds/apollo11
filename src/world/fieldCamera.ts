import {instance} from './handling.ts'
import type {Transfer} from './filmHandoff.ts'
import {bagTime,takingWind,atTable,atRack,bagOut,backAtTable,markWind,stowTV} from '../flight/windTimes.ts'
import {beforeCut,afterPull,pullAside,turnRight} from '../flight/cableSnags.ts'
import {exchangingFilm,filmEnd} from '../flight/goldFilm.ts'
import {lastScuff} from '../flight/errands.ts'
import {atWork,finishFlag,type Mobility} from '../flight/mobility.ts'
import {elapsedOutside,firstMinutes,meetingEnd,walkOut} from '../flight/firstMinutes.ts'
import {closest,farthest,nearest,widest} from './lensLimits.ts'
import {staff} from '../data/flagKit.ts'
import {windStance} from '../flight/operations.ts'
import {stationDelay} from '../flight/mesa.ts'
import {scoops,returnAt,sealBulk,surveys,packDelay,cycle,cutFrom,bulkSeconds} from '../flight/bulk.ts'
import {type Matrix4,type Vector3} from 'three'
import {V,X,Y,type Frame} from '../gpu/geometry.ts'
import {type State} from '../flight/state.ts'
import {angle,clamp,DEG,mix,smooth} from '../flight/math.ts'
import {job,scoopTime,closeAt,dropAt,inspectAt,inspecting,rockFocus,isCore,strokesAt,pullAt,tasks,pilotRoute} from '../flight/fieldwork.ts'
import {type Tracking,composeView} from './firstCamera.ts'
import {origin,pos,tableTape,stationFrame,type Actor} from './fieldKit.ts'
import type {Field} from './moonwalk.ts'
import {surveyActive,surveyTime} from '../flight/scienceSurvey.ts'
import {seismicSite,reflectorSite,traverseSeconds,unloadClock,deployTurn} from '../flight/science.ts'
import {frameTogether} from './alignView.ts'
import {place} from './fieldKit.ts'
import {tubeTop} from './driveTube.ts'
import {getCamera,onTrip,panSeconds,pickUp,putDown,returningForCamera,rimSite,trip} from '../flight/crater.ts'
import {calledAt,leadSpot,pictureEnd,planted} from '../flight/ceremony.ts'
import {ladderTime} from '../flight/fieldwork.ts'
import {plaque,plaqueTime,unveiling} from '../flight/plaque.ts'
import {ladderLeg,plaqueFrame,surfaceFrame} from './lander.ts'
import {tvSite} from '../flight/television.ts'
import {aimHeading,along,carried,deployingTv,tv,tvSeconds,tvTime} from '../flight/tvDeploy.ts'
import {lastRig} from './tvDeploy.ts'
import {bearing as facing,PairSide} from './crewCamera.ts'
import {FrontSide} from './frontSide.ts'

// Walking can leave the camera many turns around the astronaut. A
// director's view uses its own orbit and pan. Dragging it never changes
// the heading used for controls when the player resumes walking.
class WorkLens{
  amount=0
  /** How much of the player's own adjustment counts. It is whole from the
   * first moment of a job, and fades only as the walking camera returns. */
  grip=0
  private az=0
  private el=0
  private range=1
  private dx=0
  private dy=0
  private id=0
  get yaw(){return this.az}
  set yaw(q:number){this.az=q}
  get pitch(){return this.el}
  set pitch(q:number){this.el=clamp(q,-1.4,1.4)}
  get zoom(){return this.range}
  set zoom(q:number){this.range=clamp(q,closest,widest)}
  get panX(){return this.dx}
  set panX(q:number){this.dx=q}
  get panY(){return this.dy}
  set panY(q:number){this.dy=q}
  reset(){
    this.id=this.amount=this.grip=this.az=this.el=this.dx=this.dy=0
    this.range=1
  }
  track(s:State,mode:number){
    const {work:id,staging,workAt:t}=s.astronaut
    const task=s.phase==='eva'&&!mode&&!staging?id:0
    if(this.id!==task){this.reset();this.id=task}
    if(!task)return
    const duration=task===job.flag?finishFlag(s.astronaut):tasks[task-1].seconds
    this.amount=now(t,0,1.33,duration-1.59,duration)
    this.grip=t<duration/2?1:this.amount
  }
}

// How much farther back than the close view of a single cut.
const roomToCut=1.7
export class SurveyLens{
  readonly work=new WorkLens()
  /** The Director's own shot of both men, apart from the player's Together view. */
  readonly pair=new PairSide()
  /** Walks a composed shot round to the front of the men. */
  readonly front=new FrontSide()
  wide=0
  last=-1
  pitch=0
  yaw=0
  zoom=1
  panX=0
  panY=0
  active=false
  light=false
  elevation=0
  tilt(angle:number){this.pitch=clamp(this.pitch+angle,-1.511-this.elevation,1.511-this.elevation)}
  reset(){
    this.pitch=this.yaw=this.panX=this.panY=0
    this.zoom=1
    this.light=false
  }
}
// A rear-quarter traverse can put the walking camera inside a foil
// panel. Pull the boom in along the same bearing, then lift it enough
// to keep the boots in frame. Deliberate yaw and walking keep a common
// reference. Ease the response near the tangent and at first contact.
export function clearEagle(eye:Vector3,at:Vector3,lm:{x:number,z:number},amount:number){
  if(amount<=0)return
  const dx=eye.x-at.x,dz=eye.z-at.z,r=Math.hypot(dx,dz)
  const x=at.x-lm.x,z=at.z-lm.z
  const entry=smooth(2.98,3.451,Math.hypot(x,z))
  if(!entry||r<.44)return
  const along=-(x*dx+z*dz)/r
  const across=Math.abs((x*dz-z*dx)/r)
  const edge=3.5+clamp(.342*r,.99,3.72)
  if(along<=0||across>=edge)return
  const square=3.672**2-across**2
  const near=along-Math.sqrt(.5*(square+Math.hypot(square,1.38))+.31)
  const over=r-Math.max(.42,near)
  const reduction=over>.71?over:Math.max(0,over+.71)**2/2.84
  const move=reduction*(1-smooth(3.501,edge,across))*smooth(0,clamp(.17*r,1.13,1.701),along)*entry*amount*smooth(.44,.91,r)
  if(move<=0)return
  eye.x-=dx*move/r
  eye.z-=dz*move/r
  eye.y+=smooth(0,2.96,move)*Math.max(0,2.36-(eye.y-at.y))
}
// Integrate a smooth ramp into and out of a constant-speed orbit.
// Both angular speed and acceleration are continuous at the joins.
function sweep(t:number,start:number,end:number,ramp=.188){
  const u=clamp((t-start)/(end-start))
  const v=Math.min(u,1-u)/ramp
  if(v>=1)return (u-.5*ramp)/(1-ramp)
  const edge=ramp*v*v*v*(1-.5*v)/(1-ramp)
  return u<.5?edge:1-edge
}
// Metres the eye stands ahead of the pilot as he carries the seismometer
// out of the bay: 3 cm clear of his helmet at every phase of his stride.
const barLead=.3
const now=(t:number,on:number,high:number,until:number,end:number)=>smooth(on,high,t)*(1-smooth(until,end,t))
// When the lens leaves the cutter for the hammer, in seconds of the core.
// Any later and it has to jump back to be in place for the first blow.
const pullBack=6.9
// And when it lets go of the cutter again, before the pilot turns about.
const letGo=18.2
export function fieldCamera(f:Frame,s:State,view:Tracking,aspect:number,actor:Actor,field:Field,lens:SurveyLens,manual=false,rate=1){
  const {work:id,staging,workAt:t}=s.astronaut
  lens.active=inspecting(s)
  const elapsed=clamp(f.clock-lens.last,0,.1)
  lens.last=f.clock
  if(id!==job.bulk||staging)lens.wide=0
  else {
    const target=rate>1.043?1:0
    lens.wide+=clamp(target-lens.wide,-elapsed*.797,elapsed*.734)
  }
  // A full close-up of the latch ends only 0.6 s before the operator
  // is free to walk. Ease back from the stationary case as they leave.
  function caseView(at:number){
    if(manual||!field.bulk)return
    const q=smooth(sealBulk+.872,sealBulk+1.797,at)*(1-sweep(at,sealBulk+2.513,bulkSeconds+1.18,.286))
    if(!q)return
    const offset=V(-.079,.472,-.06)
    const distance=offset.length()
    offset.transformDirection(field.station.table).multiplyScalar(distance)
    const angle=2*Math.atan(Math.tan(61*Math.PI/360)*clamp(1.18/aspect,1,2.56))*180/Math.PI
    composeView(view,pos(field.bulk.box,0,.094,-.153),offset,angle,q)
    if(at>sealBulk+2.51) {
      // The helmet and PLSS are between the levers and the normal
      // walking shot. Crane out past the left end of the work surface.
      const side=pos(field.station.table,-.905,.579,.108).sub(origin(field.station.table))
      view.eye.addScaledVector(side,4*q*(1-q))
    }
  }
  // Stand behind the commander's shoulder on Eagle's side, high enough
  // to look over the rim and down into the bowl.
  function craterView(){
    const a=s.astronaut,p=rimSite(s),left=Math.hypot(a.x-p.x,a.z-p.z)
    const q=a.trip===trip.pictures?1:1-smooth(2.5,17,left)
    if(!q)return
    const scale=clamp(1.2/aspect,1,1.9)
    const goal=origin(actor.frame).add(V(-3.4,.35,.2))
    composeView(view,goal,V(8.6,3.9,3.1).multiplyScalar(scale),55,q)
    if(a.gold&&a.trip===trip.pictures){
      // See the small stereo camera touch down beside the first
      // exposure. Widen to reveal the bowl between the two reaches.
      const low=now(a.tripAt,-putDown,-2.13,.09,3.61)+now(a.tripAt,panSeconds-2.56,panSeconds+.92,panSeconds+3.5,panSeconds+pickUp)
      const aim=origin(actor.frame).add(V(-.121,.467,.218))
      composeView(view,aim,V(1.886,.532,1.831).multiplyScalar(scale**.76),46,low)
      f.shadowAt.lerp(aim,low)
      f.shadowWidth=mix(f.shadowWidth,4.9,low)
    }
  }
  if(!id||staging){
    const a=s.astronaut
    if(!manual&&onTrip(s))craterView()
    if(a.done===job.bulk&&a.boxClosedAt>=0)caseView(bulkSeconds+s.age-a.boxClosedAt)
    // Keep the loaded pilot in the travelling shot while the assisted
    // traverse is under way. Leave manual steering in its normal frame.
    if(!manual&&s.astronaut.done===job.fetch&&field.buddy&&s.level!=='hard'){
      const q=now(s.astronaut.carryTime,0,2.32,traverseSeconds-4,traverseSeconds-2.96)
      const pilot=origin(field.buddy.frame),lead=origin(actor.frame)
      const gap=pilot.distanceTo(lead)
      const offset=view.eye.clone().sub(view.at)
      const aim=pilot.lerp(lead,.586).add(V(0,.938,0))
      const pull=1+Math.min(.51,.082*gap)
      composeView(view,aim,offset.multiplyScalar(pull),51,q*(1-smooth(4.87,7.21,gap)))
    }
    return
  }
  const duration=id===job.flag?finishFlag(s.astronaut):tasks[id-1].seconds
  const {sample,core,station,buddy}=field
  // Use the full approach to the tongs before the focus moves to the bag.
  // At the tools the bag swings back under the lens as he turns: stay until it is past.
  const focus=now(t,0,id===job.tools?1.55:1.33,duration-(id===job.tools?1.3:1.59),duration)
  // Retain the outline of a held object on narrow portrait displays.
  const widen=Math.max(1,.894/Math.max(.365,aspect))**.27
  function stage(at:Vector3,relative:Matrix4,x:number,y:number,z:number,fov:number,q:number,scale=widen,via?:number){
    if(manual)return
    const offset=V(x,y,z),dist=offset.length()
    offset.transformDirection(relative).multiplyScalar(dist*scale)
    composeView(view,at,offset,fov,q,via)
  }
  function watchWire(){
    if(manual||!buddy||!s.astronaut.wire)return
    const w=s.astronaut.wire,first=id===job.bulk
    const u=first?t-beforeCut+w.scoop:2*(t-afterPull)+w.core
    const q=first?now(u,-1.81,1.153,17.294,pullAside):now(u,-2.25,2.064,12.742,turnRight)
    if(q){
      // Off the path of the approaching pilot, looking across the
      // cable. Stay on this side until it is out of both men's hands.
      const scale=clamp(.83/aspect,1,1.81)
      const boot=origin(actor.frame)
      if(first){
        const join=smooth(3.403,6.637,u),away=smooth(11.332,14.72,u)
        const detail=now(u,7.036,9.673,11.021,12.854)
        const aim=boot.add(V(-.197,.111,.199)).lerp(origin(actor.frame).add(V(.188,.653,.658)),join)
        const offset=V(.423,.424,1.045).lerp(V(2.643,.726,-.536),join)
        aim.lerp(origin(buddy.frame).add(V(-.231,.747,.059)),.52*away)
        offset.lerp(V(2.023,3.143,-2.547),away)
        if(field.bulk)aim.lerp(pos(field.bulk.pan,0,-.028,0),detail)
        offset.lerp(V(1.031,.143,-.447),detail)
        composeView(view,aim,offset.multiplyScalar(scale),46,q,1.196)
      }else{
        const toe=smooth(2.34,4.763,u)
        const bend=smooth(6.11,9.338,u)
        const close=smooth(9.537,11.406,u)
        const aim=boot.add(V(.477,.79,-.041)).lerp(origin(actor.frame).add(V(-.187,.182,.047)),toe)
        aim.lerp(origin(actor.frame).add(V(.46,.572,-.038)),bend)
        aim.lerp(origin(actor.frame).add(V(.278,.112,.049)),close)
        const offset=V(.839,.562,2.783).lerp(V(.189,.531,1.309),toe)
        offset.lerp(V(.126,.578,1.911),bend).lerp(V(.404,.509,.838),close)
        composeView(view,aim,offset.multiplyScalar(scale),47,q,1.22)
      }
      f.shadowAt.lerp(view.at,q)
      f.shadowWidth=mix(f.shadowWidth,5.67,q)
    }
  }
  // The way in and out of a close-up under the shelf of the table. The posts of
  // the blanket roll stand beside it: come out towards the open side first, and
  // rise after that. `q` is the share of the close-up.
  function roundPost(q:number){
    if(manual||q<=0||q>=1)return
    const out=pos(station.table,...pastPost).sub(origin(station.table))
    view.eye.addScaledVector(out,q**4*(1-q)/mostPast)
  }
  function table(q:number){
    const side=isCore(id)||id===job.station?-1:1
    const aim=pos(station.table,side*.359,.299,-.302)
    stage(aim,station.table,side*1.324,.591,-.066,46,q)
  }
  const mobility=atWork(s.astronaut)
  if(mobility&&buddy&&!manual){
    trialCamera(s,f,view,actor,buddy,aspect,mobility,lens.front)
    return
  }
  if(firstMinutes(s)&&!manual){
    // See the photographer clear the ladder. Stay to the north of his
    // line of sight on the way down. Leave headroom for the high jumps.
    const u=elapsedOutside(s),p=origin(actor.frame),d=s.descent
    const hatch=V(d.x+2.93,d.floor+3.78,d.z)
    const climb=now(u,-5,.1,22,30)
    const up=smooth(ladderTime+16,meetingEnd,u)
    // The pilot first appears inside the hatch. Pick him up from the
    // existing sight line instead of moving the eye a metre on entry.
    const other=hatch
    if(buddy)other.lerp(origin(buddy.frame).add(V(0,.95-(s.astronaut.partnerJump?.h??0),0)),smooth(0,1.38,u))
    // Keep the horizon steady during the three high jumps.
    p.y+=.96-s.astronaut.h
    const separation=p.distanceTo(other)
    const aim=p.lerp(other,.58)
    const scale=clamp(.91/aspect,1,1.65)
    const turn=.17+.28*climb+.67*up
    const range=(3.38+.84*separation)*scale,own=Math.PI/2-turn
    const round=buddy?own+(1-climb)*lens.front.turn('outside',own,aim,range,[man(actor),man(buddy)],d,f.clock):own
    const offset=V(Math.sin(round),.19-.18*climb,Math.cos(round)).multiplyScalar(range)
    composeView(view,aim,offset,50,now(u,-walkOut,-walkOut+2.74,meetingEnd-2.13,meetingEnd))
    return
  }
  if(id===job.inspection&&buddy&&!manual){
    // Track the pair from outside the struts. Move alongside the MESA
    // to see the gloves change places. Let the commander fill the frame
    // for the first stereo pair, then draw back to see the turning pan.
    const lead=origin(actor.frame),pilot=origin(buddy.frame)
    const tableSide=now(t,30,35,48,54)
    const hood=now(t,49,54,57.3,61.7)
    const pan=now(t,55,62,79,89)
    const pass=now(t,13,16.5,21,24)+now(t,119,123,127.8,130)
    const plaque=now(t,1,6,12,16)
    const aim=lead.clone().lerp(pilot,.5+.35*plaque-.39*hood-.26*tableSide+.045*pan)
    const radial=aim.clone().sub(V(s.descent.x,aim.y,s.descent.z)).normalize()
    const own=Math.atan2(radial.x,radial.z)+.55*tableSide-.59*plaque-.73*hood-.92*pan
    const gap=lead.distanceTo(pilot)
    const margin=1-.91*hood-.76*plaque-.57*tableSide
    const scale=clamp(.88/aspect,1,1.56)
    const range=(2.48+Math.max(0,gap-1)*(.91*margin+.2*pan)-.44*pass+.31*hood)*scale
    // On the way round Eagle, see them come. At the table, the plaque and
    // the cameras the shot has its own side.
    const free=1-clamp(tableSide+plaque+hood+pan+pass)
    const bearing=own+free*lens.front.turn('inspection',own,aim,range,[man(actor),man(buddy)],s.descent,f.clock)
    const offset=V(Math.sin(bearing),.32+.13*margin-.27*pass,Math.cos(bearing)).multiplyScalar(range)
    aim.y+=1.01+.055*pass-.44*hood-.31*pan
    composeView(view,aim,offset,49,focus)
    // Look along the front rail, clear of the backpacks. Follow the
    // gloves to the second camera at the other end of the bench.
    const onTable=now(t,31.7,34,36.4,38.7)+now(t,39.3,42.5,48.7,51.5)
    const across=smooth(44.8,47.25,t)
    const target=pos(station.table,mix(-.576,.399,across),mix(.194,.474,across),-.26)
    stage(target,station.table,mix(-1.37,1.54,across),.73+.7*Math.sin(across*Math.PI),-.314-.68*Math.sin(across*Math.PI),48,onTable)
    return
  }
  if(id===job.bulk&&field.bulk){
    const b=field.bulk,tour=b.local
    const begin=1-smooth(2.887,4.881,t)
    const finish=smooth(returnAt-.033,returnAt+1.993,t)
    // On one clock he steps aside to the next cut, and the job then goes on
    // from its start. Be there when he is.
    const step=smooth(0,1,s.astronaut.sideStep??0),next=scoops[Math.min(b.id+1,scoops.length-1)]
    const during=(local:number)=>now(local,4.782,6.979,8.394,10.694),moving=(local:number)=>now(local,.19,4.74,11.42,15.777)
    const cut=mix(during(tour),during(cutFrom),step)
    // Keep following the fixed rim as the blade turns back. A lap
    // boundary must not yank the camera back to the next site.
    const pour=b.id&&tour<1?tour+cycle:tour
    const pouring=smooth(14.4,16.973,pour)*(1-sweep(pour,18.82,20.604,.263))
    const swing=mix(moving(tour),moving(cutFrom),step)
    const frame=station.table
    const tools=focus*(1-smooth(sealBulk+1.84,sealBulk+2.41,t))
    stage(pos(actor.frame,0,.879,.173),frame,-1.887,.619,-2.879,46,tools)
    const joint=pos(b.tool,0,.325,0)
    // Keep the T, both hands, the socket and the parked pan in the
    // same frame while the bayonet is seated.
    stage(pos(b.tool,0,.218,0),frame,-.859,.216,.096,62,begin*focus)
    // On one clock he cuts from every side, so keep the view on the open
    // side of the scoop, off his boots, and take in the ground he works.
    const blade=V(.302,.287,.423).multiplyScalar(widen)
    if(s.astronaut.trueClock)blade.applyAxisAngle(V(0,1,0),scoops[b.id].heading+angle(next.heading-scoops[b.id].heading)*step-scoops[0].heading).multiplyScalar(roomToCut)
    composeView(view,pos(b.pan,0,.086,.041),blade,37,cut)
    const lip=smooth(16.879,17.96,pour)*(1-smooth(18.855,20.12,pour))
    stage(pos(b.rim,0,.121-.038*lip,0),frame,.629-.111*lip,.471-.352*lip,-.362+.448*lip,38,pouring)
    const packing=t-packDelay
    const load=smooth(returnAt+3.139,returnAt+5.507,t)
    const latch=smooth(returnAt+5.849,returnAt+7.981,packing)
    const aim=joint.clone().lerp(pos(b.rim,0,-.103,0),load).lerp(pos(b.box,0,.172,0),latch)
    // Cross above the sample case while the left arm is changing grip.
    // Stay on the free side of the pilot and clear of the MESA rail.
    const rack=smooth(returnAt+2.217,returnAt+4.686,t)
    const over=smooth(returnAt+4.114,returnAt+6.147,packing)
    aim.lerp(pos(b.box,0,.231,-.063),rack*(1-over))
    const overhead=smooth(returnAt+5.848,returnAt+7.306,packing)
    stage(aim,frame,-.539+.49*rack-.029*overhead,.285+.298*rack+.115*overhead,.006-.093*rack-.027*overhead,52+4*over,finish*tools,1)
    caseView(t)
    // A stable overview during the repeated traverses shows the entire
    // path and the changing disturbed area without racing the crew.
    const wide=surveys(t)*smooth(0,1,lens.wide)
    const overview=place(s.descent,{x:3.538,z:5.739})
    overview.y+=.294
    const distance=Math.max(1,1.137/Math.max(.42,aspect))**.39
    // From west of north: the flag stands to the left of all their work, and
    // not in front of it.
    composeView(view,overview,V(-1.85,9.666,2.21).multiplyScalar(distance),41,wide)
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(23,mix(9.17,2.017,Math.max(cut,pouring,begin*.66,finish*.71)),focus*(1-wide))
    f.shadowDepth=mix(76,mix(18,5.91,Math.max(cut,pouring)),focus*(1-wide))
    f.exposure=mix(f.exposure,mix(mix(2.37+.409*finish,1.16,swing)+.862*cut,1.287,wide),focus)
    watchWire()
    return
  }
  if(id===job.contingency){
    const {pocket,pouch,grip,ring,handle,stake,sweep:travel}=field.early
    const frame=actor.frame,u=scoopTime(t)
    const extract=sweep(t,0,1.038,.229)*(1-smooth(3.398,5.203,t))
    const open=now(t,3.94,5.14,7.728,8.69)
    const collect=now(u,3.812,4.985,16.134,17.539)
    const release=now(u,16.64,17.765,18.571,19.536)
    const planting=now(u,18.243,19.679,19.902,20.996)
    const toss=now(u,19.972,20.865,21.895,23.677)
    const stow=smooth(22.831,23.978,u)*(1-sweep(u,33.916,35.44,.283))
    const wide=now(u,25.134,26.324,27.787,29.18)
    const center=origin(ring).add(V(0,.111,0))
    // Hand the shot directly between the walking view and the pocket.
    // Retire the tool angle while the pocket shot has full weight,
    // otherwise the two nested pullbacks can orbit in opposite directions.
    const tool=now(u,.563,1.32,24.05,25.1)
    stage(pos(frame,.03,.98,.291),frame,-1.302,.459,1.952,46,tool)
    // Look over the mouth. Keep the far wall and the near binding
    // visible as the hand comes in from outside the thigh.
    stage(pos(pocket,0,.116,0).lerp(origin(grip),.32),frame,.494,.397,.637,37,extract)
    stage(origin(handle).lerp(origin(grip),.51),frame,.426,.405,1.49,48,open)
    // Hold a low, forward three-quarter view across all five scoops.
    composeView(view,center,V(.668,.341,.487).multiplyScalar(widen*(1.34-.39*travel)),39,collect)
    stage(origin(ring).lerp(origin(grip),.387),frame,-.022,.426,1.309,43,release)
    stage(origin(stake).lerp(origin(grip),.62),frame,-.543,.44,1.584,42,planting)
    // Widen from the side as the empty hoop travels under the LM.
    // Following its flight downrange would put the eye in the stage.
    const throwArc=smooth(21.33,22.975,u)
    // Nor may it follow far from him: the flag's bundle on the ladder and the tools
    // on the table stand behind the lens.
    stage(origin(pouch).lerp(origin(ring),.433-.24*throwArc),frame,-.458-.44*throwArc,.216+.34*throwArc,1.51-.12*throwArc,46+18*throwArc,toss)
    // The 16 mm film shows his face here, with the gold visor up, as he takes the
    // handle off (109:35:08 to 109:35:43). Hold his hands and his helmet, and stand
    // back as he bends to push the handle into the soil.
    const bent=smooth(17.6,19,u)
    stage(pos(frame,-.03,1.4-.32*bent,.26),frame,-.2,.2-.04*bent,1.62+.62*bent,43,now(u,16.9,18.2,20.2,21.5))
    const target=pos(pocket,0,.127,0).lerp(origin(pouch),.13+.395*wide+.215*now(u,27.91,28.66,29.57,30.35))
    stage(target,frame,.534+.188*wide,.467-.081*wide,.601+.306*wide,37+4*wide,stow)
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(23,4.52-2.56*(extract+stow),focus)
    f.shadowDepth=mix(240,18.4-9*(extract+stow),focus)
    f.exposure=mix(f.exposure,2,focus)
    f.macroFocus=.58*collect+.274*(extract+stow)
  }else if(id===job.basalt){
    const frame=actor.frame,rock=origin(sample.rock)
    const middle=origin(sample.rim)
    const pickup=now(t,.57,closeAt-.37,6.409,6.951)
    const transfer=now(t,inspectAt+.49,dropAt-.64,dropAt+1.122,16.944)
    const macro=rockFocus(t)
    stage(pos(frame,-.054,1.056,.284),frame,-1.86,.518,1.577,47,focus)
    const jaw=rock.clone().add(V(0,.024,0))
    stage(jaw,frame,-.171,.142,.29,35,pickup)
    const raised=now(t,closeAt+.818,6.39,dropAt-.58,dropAt+.14)
    stage(rock.clone().add(V(0,.068,0)),frame,-.302,.185,.873,41,raised)
    // Put the eye over the open mouth before release and follow the
    // ballistic drop. Retain enough frame for the rim and both gloves.
    const tilt=now(t,dropAt-1.45,dropAt+.124,dropAt+1.013,16.873)
    const center=middle.clone().lerp(rock,.41*(1-tilt)).add(V(0,.083-.156*tilt,0))
    stage(center,frame,.352-.311*tilt,.34+.532*tilt,.784-.673*tilt,37-12*tilt,transfer)
    if(macro>0){
      const top=V(.034,.792,.61).transformDirection(sample.holder)
      const az=Math.atan2(top.x,top.z)+lens.yaw
      lens.elevation=Math.asin(top.y)
      const el=clamp(lens.elevation+lens.pitch,-1.511,1.511)
      const dir=V(0,0,1).applyMatrix4(X(-el)).applyMatrix4(Y(az))
      const size=clamp(lens.zoom,nearest,farthest)*mix(1.097,1,smooth(.7,1.3,aspect))
      composeView(view,rock,dir.multiplyScalar(.214*size),34,macro)
      f.examine=macro
      f.cam.near=mix(f.cam.near,.0037,macro)
    }else lens.reset()
    const cover=manual?macro:Math.max(pickup,macro,transfer)
    f.shadowAt.lerp(rock,manual?cover:Math.max(cover,focus*.76))
    f.shadowWidth=mix(manual?f.shadowWidth:mix(16,3.1,focus),.314+1.45*transfer,cover)
    f.shadowDepth=mix(manual?f.shadowDepth:43,3.3,cover)
    f.exposure=mix(f.exposure,mix(1.12+.72*pickup+.253*raised,1.48,macro),manual?macro:focus)
    f.macroFocus=manual?macro:Math.max(pickup*.84,macro,transfer*.52)
  }else if(isCore(id)&&buddy&&core.tube){
    const carrier=buddy.frame
    const rise=now(t,1.433,3.025,23.248,25.483)
    // Clear the intermediate table framing behind the close-up so
    // the last pullback has just one destination, even on a seek.
    table(focus*(1-smooth(31.36,31.98,t)))
    // Pan around the pilot over the whole walking leg instead of
    // inheriting the sharp turn of the hips as they leave the table.
    const second=id===job.coreB
    const heading=pilotRoute(second,8).heading
    // Follow the free side of the MESA until the pilot clears Eagle.
    // The hammer swings across the body. Watch perpendicular to that
    // plane from the open side of the tube, clear of the collector.
    const driveAz=heading+1.347
    const departure=2.216-1.326*smooth(1.79,3.43,t)
    const around=mix(departure,driveAz,smooth(3.347,second?4.74:5.03,t))
    const returning=mix(driveAz,1.969,smooth(18.451,second?20.792:21.821,t))
    const follow=t<16?around:returning+.184*smooth(22.29,24.88,t)
    stage(pos(carrier,0,.989,.193),Y(follow),0,.611,2.664,47,rise)
    if(!second&&s.astronaut.boxPrep!=null){
      // The lid is already open. Watch the stereo camera go back
      // under the table, then follow the pilot out with the tube.
      stage(pos(station.table,.596,-.234,-.314),station.table,1.843,.614,-.394,49,now(t,0,.96,2.16,3.36))
    }else if(!second){
      const open=now(t,0,1.074,4.087,5.793)
      stage(pos(station.box,0,.236,-.11),station.table,-.24,.469,-.052+.074*smooth(2.51,4.03,t),52,open,1)
      stage(pos(carrier,.146,.941,.158),station.table,.259,2.151,-.644,56,now(t,2.84,3.815,4.919,5.981),1)
      if(!manual)view.eye.y+=.847*now(t,.102,.471,.65,.989)+.87*now(t,2.948,3.276,3.334,3.809)
    }
    // Start on the cutter. Pull back *before* the first input gate, so
    // the player can see the hammer, its target and the pilot's hands.
    const lower=now(t,5.21,6.76,pullBack,strokesAt)
    const drive=now(t,pullBack,strokesAt,pullAt,pullAt+.95)
    const soil=now(t,pullAt-.034,pullAt+.696,pullAt+2.534,pullAt+3.602)
    const tip=origin(core.tube)
    const bit=pos(core.tube,0,.003,0)
    const depth=-core.drive.travel
    // Follow the mouth of the hole while the cutting bit is buried,
    // then ride the exposed edge through the pull.
    const low=V(tip.x,tip.y+.5*(depth+Math.hypot(depth,.016))+.021,tip.z)
    // Follow the cutter until the arm has room to invert it. Keep
    // sight of it while the lens backs off to take in the rotation.
    const free=smooth(16.826,18.092,t)
    low.lerp(pos(core.tube,0,.094,0),free)
    stage(low,carrier,.503+.467*free,.233+.178*free,.201+.726*free,37+12*free,Math.max(lower,soil))
    const high=smooth(strokesAt+1.19,strokesAt+5.641,t)
    const framing=pos(core.tube,-.126-.095*high,tubeTop+.009+.304*high,0)
    stage(framing,carrier,1.848+.152*high,.612+.484*high,.454+.099*high,47+6*high,drive)
    // Look at the cutter as the tube comes round, and be on the way out
    // before the pilot turns about: that swings it past the lens.
    const tube=now(t,17.1,18.1,letGo,19.5)
    if(tube){
      const stopTurn=angle(heading-pilotRoute(second,t).heading)*smooth(17.54,18.63,t)
      stage(bit,Y(stopTurn).multiply(core.tube),-.208,-.227,.147,39,tube,1)
      if(!manual){
        // A logarithmic zoom shortens the distance faster than a
        // linear pan closes the framing error on this 0.82 m lever.
        // Going out it must not cling to the bit, which is on the move.
        const recenter=bit.clone().sub(view.at).multiplyScalar(t<letGo?1-(1-tube)**3:tube)
        view.at.add(recenter);view.eye.add(recenter)
      }
    }
    const cap=now(t,24.314,26.447,30.81,31.888)
    stage(pos(core.tube,0,.042,0),station.table,-.121,.279,.108,46,cap)
    const leave=32.013
    const packed=smooth(29.93,31.42,t)*(1-sweep(t,leave,duration,.217))
    stage(pos(station.box,0,.164,.03),station.table,-.084,.46,-.12,53,packed,1)
    if(!manual&&t>leave){
      const clear=pos(station.table,-.476,.438,.051).sub(origin(station.table))
      view.eye.addScaledVector(clear,4*packed*(1-packed))
      roundPost(packed)
    }
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(24,4.62,focus)
    f.shadowWidth=mix(f.shadowWidth,.716,Math.max(soil,lower,tube,cap))
    f.shadowDepth=mix(42,9.17,Math.max(soil,lower,tube,cap))
    // Meter for bright soil during the traverse, with extra exposure
    // in Eagle’s shadow, then adjust again for the equipment table.
    const reach=now(t,1.69,5.78,20.12,24.23)
    const across=Math.abs((tip.z-s.descent.z)-(tip.x-s.descent.x)*f.sun.z/f.sun.x)
    if(!second)watchWire()
    const shade=(1-smooth(2.47,3.19,across))*(1-smooth(16.754,17.813,t))
    const exposure=mix(2.48,mix(1.07,1.89,shade),reach)
    f.exposure=mix(f.exposure,exposure,focus)+mix(.45,8.78,shade)*Math.max(soil**1.5,lower)+2.26*cap
    f.macroFocus=.74*Math.max(soil,lower,tube,cap)
  }else if(id===job.station){
    const bench=station.table
    const bay=now(t,4.92,6.623,18.28,20.487)
    const peel=now(t,0,1.17,6.62,7.88)
    const frame=field.wind.pole
    const clock=t-stationDelay
    const close=Math.max(1,.88/aspect)**.44
    // Follow the blanket to the roll and tilt down to the bag behind
    // it. Hold this side of the ladder until both crew reach the bench.
    const thermal=pos(bench,.222,.188+.545*smooth(.923,3.166,t),-.327)
    const uncover=smooth(3.171,5.882,t)
    if(field.bulk)thermal.lerp(pos(field.bulk.rim,0,-.041,-.047),uncover)
    // While he is away at the plaque the close-up of the bay lets go, so
    // that he never walks out through the camera.
    // It starts to let go in the last second and a half of the pilot's
    // descent, before the commander moves off.
    const a0=s.astronaut,held=id===job.station&&!a0.staging&&Math.abs(t-4.21)<1e-9&&plaqueTime(a0)<plaque.back[1]
    const leaving=a0.joined&&t<=4.21?smooth(2.71,4.21,t):held?smooth(-1.5,0,s.age-a0.pilotAt-ladderTime):0
    const away=leaving*(1-smooth(plaque.back[1]-1.5,plaque.back[1],plaqueTime(a0)))
    stage(thermal,bench,.611-.318*uncover,.127+.071*uncover,-.312-.033*uncover,42+7*uncover,peel*(1-away),close)
    if(unveiling(s.astronaut)){
      // Over the commander's right shoulder and above it, looking down
      // past his helmet at the plaque: its face and the cover his right
      // glove swings open, with the pilot and the flag carrier on the
      // other side. Swung round on this side, never through either man.
      const u=plaqueTime(s.astronaut),d=s.descent
      const board=plaqueFrame(ladderLeg(surfaceFrame(d.x,d.floor,d.z)))
      const plate=origin(board),normal=V(0,0,1).transformDirection(board).setY(0).normalize()
      const side=V(normal.z,0,-normal.x)
      if(buddy&&side.dot(origin(buddy.frame).sub(plate))>0)side.negate()
      const aim=plate.clone().lerp(origin(actor.frame).add(V(0,1.4,0)),.15)
      const offset=normal.multiplyScalar(1.15).addScaledVector(side,.55).multiplyScalar(close).add(V(0,.95,0))
      const q=now(u,plaque.walk[1]-1.4,plaque.up[1]-.2,plaque.read[1],plaque.back[0]+1.5)
      composeView(view,aim,offset,46,q)
    }
    let stake:Vector3|undefined
    if(buddy&&t>=4.21){
      const progress=now(t,6.632,8.14,29.11+stationDelay,32.01+stationDelay)
      const walk=pos(buddy.frame,0,1.036,.109)
      const sun=now(clock,10.371,15.418,20.961,25.687)
      const away=smooth(21.85,26.014,clock)
      const aim=walk.lerp(pos(frame,0,1.041,0),.617*sun)
      // Back away from the hook on the same side as the reel.
      // The pilot turns toward the ladder while closing the gap.
      const az=mix(1.716-.508*away,.093,sun)-1.364*now(t,28.481,30.542,31.998,34.505)
      const offset=V(2.95*Math.sin(az),.645,2.95*Math.cos(az))
      const low=now(clock,26.174,27.846,29.318,30.953)
      composeView(view,aim,offset.multiplyScalar(widen),46,progress)
      if(takingWind(a0)&&field.bulk){
        // From the tripod look along the row of equipment, clear of the
        // pilot’s right shoulder. He pulls both tapes before he picks up
        // the weigh bag. Its clock can stop while he changes position.
        const u=a0.windAt!,b=bagTime(a0,t)
        const tape=tableTape(bench,stationFrame(s),-.5085,t).grip
        const lift=smooth(8.6,10.92,t)
        const aim=pos(bench,-.51,.052+.37*lift,-.348)
        aim.lerp(tape,.49*now(t,8.32,8.66,11.03,11.87))
        const load=smooth(atTable+3.75,atRack+.42,u)
        const straps=smooth(bagOut-.38,backAtTable+.54,u)
        const out=smooth(15.29,16.44,t)
        const rim=pos(field.bulk.rim,0,-.034,-.066)
        rim.y-=.119*smooth(11.36,12.411,b)
        aim.lerp(rim,load)
        aim.lerp(pos(bench,-.414,.451+.104*smooth(13.977,14.614,t),-.215),straps)
        aim.lerp(pos(frame,0,.312-.106*smooth(17.31,18.49,t),0),out)
        const wide=Math.max(1,.81/aspect)**.51
        const offset=V(-.148,.798,-.039)
        offset.lerp(V(-.406,.404,-.238),load)
        offset.lerp(V(-.408,.327,-.251),straps)
        // As the staff turns across his chest, cross above his forearm.
        offset.lerp(V(-.151,.939,.03),smooth(16.01,17.975,t))
        stage(aim,bench,offset.x,offset.y,offset.z,52-8*straps+4*out,1-smooth(18.72,20.38,t),wide)
      }else{
        // Keep the lens in the gap between the two suits. Track the
        // folded bag, the two table eyes and the red retaining straps.
        const loading=1-smooth(8.49,10.952,t)
        const overhead=now(t,7.983,8.897,9.598,10.517)
        const collector=smooth(12.271,13.353,t)
        const out=smooth(16.77,18.42,t)
        const plate=now(t,10.287,10.941,11.443,12.276)
        const centre=pos(bench,-.516,.097-.034*plate,-.273)
        const throat=field.bulk?pos(field.bulk.rim,0,-.045,-.065):pos(station.box,0,.195,0)
        centre.lerp(throat,loading+.747*plate*(1-loading))
        centre.lerp(pos(bench,-.439,.454+.106*smooth(13.977,14.614,t),-.178),collector)
        centre.lerp(pos(frame,0,.206,0),out)
        stage(centre,bench,-.145-.349*collector-.051*plate+.30*loading,.608-.477*loading-.02*collector-.206*plate+.152*overhead,
          -.146-.23*collector-.039*out+.162*plate-.068*loading+.134*overhead,48+8*loading-4*collector+5*plate,bay,Math.max(1,.73/aspect)**.37)
      }
      // Show the witness bands advancing through each glove. Move
      // to the reel only after the last section has been checked.
      const staff=now(t,18.451,20.239,24.496,25.67)
      const grip=now(t,24.183,25.607,29.005,29.441)
      // Let the pilot turn inside the frame while stepping away
      // from the rack. Follow his forearm once he faces the traverse.
      const face=Math.atan2(buddy.frame.elements[8],buddy.frame.elements[10])
      const lateral=1.25+angle(face-1.25)*smooth(19.68,21.285,t)
      stage(pos(buddy.frame,-.071,1.209,.491),Y(lateral),.349,.337,1.305,43,staff,close)
      const spool=origin(field.wind.head).lerp(origin(field.wind.reel),.587)
      stage(spool,buddy.frame,.383,.257,.831,42,grip,close)
      const hook=takingWind(a0)?now(t,26.526,28.982,29.313,29.981):now(t,26.526,28.982,29.571,32.361)
      const foot=origin(field.wind.foot)
      stage(foot,Y(windStance.heading),-.836,.258,.301,41,hook,close)
      if(takingWind(a0)&&!manual){
        // Once the foil is hooked, pull back along the line of the
        // photographs, keeping the staff and both suits in the frame.
        const picture=now(a0.windAt!,markWind-7.75,markWind+.51,stowTV-.43,stowTV+5.23)
        if(picture){
          // Stay on one side of the line between them as the commander
          // turns away. Passing behind his pack would hide the pilot.
          const surveyor=pos(actor.frame,0,1.18,0),foil=pos(buddy.frame,0,1.14,.194)
          const line=surveyor.clone().sub(foil).setY(0).normalize()
          const shoulder=V(-line.z,0,line.x)
          const pair=foil.lerp(surveyor,.43)
          const offset=surveyor.sub(pair).addScaledVector(line,2.97)
          offset.addScaledVector(shoulder,1.82*clamp(aspect/.831,.78,1))
          offset.y+=.535
          composeView(view,pair,offset.multiplyScalar(widen),35,picture)
        }
      }
      const hand=origin(field.early.grip),base=origin(field.early.stake)
      const center=base.clone().lerp(hand,.486)
      center.y+=.126;stake=center
      composeView(view,center,V(1.086,.588,-.514).multiplyScalar(widen),44,low)
      f.macroFocus=.36*low+.19*bay+.28*grip+.247*hook
    }
    const outside=now(clock,9.831,13.44,27.533,31.344)
    const kit=field.flag.carrier
    const k=kit.elapsed
    const active=now(k,-2.155,-.397,20.816,22.649)
    // Travel along the open ladder rail from the lower pin to the second
    // pull ring, then drift back far enough for the whole cover to clear.
    const pin=pos(kit.pin,0,0,.049).lerp(pos(kit.second,0,0,.052),smooth(.838,2.276,k))
    const mid=pos(kit.bed,0,.696,.118)
    const shroud=pos(kit.wrapper,0,.698,.063)
    const clearing=mid.clone().lerp(shroud,.374*(1-smooth(5.68,7.229,k)))
    const release=smooth(2.657,4.62,k)
    const tab=now(k,6.324,7.688,9.718,11.239)
    const tear=smooth(7.814,10.739,k)
    const aim=pin.lerp(clearing,release).lerp(pos(kit.bed,-.047-.173*tear,1.115-.512*tear,.133+.093*tear),tab)
    const reach=smooth(10.796,12.385,k)
    const move=V(-.392,-.148,.062).lerp(V(-.669,-.237,.09),release)
      .lerp(V(-.649,.256,.242),tab)
      .lerp(V(-.572,-.057,.098),reach)
    // The rigid cover falls to the outside. Keep the lens behind its path.
    const behind=now(k,3.684,5.168,6.984,8.142)
    move.z=mix(move.z,-.098,behind)
    move.y=mix(move.y,.129,behind)
    move.x=mix(move.x,-.636,behind)
    move.y-=.228*now(k,8.815,10.642,10.957,12.243)
    const lower=pos(field.flag.lower,0,.47+.181*smooth(16.772,19.241,k),0)
    const upper=pos(field.flag.upper,0,.372,0)
    const pair=lower.lerp(upper,.789-.72*smooth(13.331,14.449,k)+.049*smooth(17.414,18.454,k))
    aim.lerp(pair,smooth(10.546,12.19,k))
    // Stay on the front of the bracket during the hand change.
    // Orbit under the gloves through the narrow gap between the leg
    // and the rail. A straight line here crosses the insulating wadding.
    const swing=sweep(k,13.24,16.91),turn=smooth(15.39,17.449,k)
    const handling=4*swing*(1-swing)
    const together=now(k,17.429,18.499,20.852,22.346)
    if(k>=13.24){
      const initial=move.length()
      const az=mix(Math.atan2(move.x,move.z),Math.atan2(1.177,-1.39),swing)
      const el=mix(Math.asin(move.y/initial),.225,swing)-.891*handling
      const inward=smooth(13.24,14.656,k)
      const retreat=sweep(k,15.421,17.452)
      const radius=Math.exp(mix(mix(Math.log(initial),Math.log(.313),inward),Math.log(1.866),retreat))
      move.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
        .multiplyScalar(radius*(1-.312*together))
      move.x-=.183*together
    }
    const lens=43+13*release-7*tab-4*reach+9*handling-9*turn
    composeView(view,aim,move.multiplyScalar(close),lens,active)
    // Sweep around the ladder on a continuous bearing. Passing through
    // the chord between these two offsets would take the camera through
    // its own focus, then spin it back towards the pull ring.
    if(stake&&!manual&&k>-3.48&&k<.18){
      const round=now(k,-3.48,-3.347,.074,.18)
      const q=sweep(k,-3.104,.081)
      const ring=pos(kit.pin,0,0,.049)
      const az=mix(Math.atan2(1.086,-.514),Math.atan2(-.392,.062),q)
      const el=mix(.455,-.357,smooth(-1.832,.074,k))
      const radius=Math.exp(mix(Math.log(1.337*widen),Math.log(.424*close),q))
      const offset=V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
      const pass=now(k,-2.478,-1.741,-.568,.058)
      const shift=smooth(-2.695,-.884,k)
      const point=stake.lerp(ring,shift)
      point.z+=pass*(ring.z+.137-point.z-radius*offset.z)
      point.y+=.226*pass
      composeView(view,point,offset.multiplyScalar(radius),44-q,round)
    }
    if(deployingTv(s.astronaut))tvShots(s,view,actor,widen)
    f.macroFocus+=.32*active*(1-release)+.224*(together+tab)
    const shade=takingWind(a0)?now(a0.windAt!,atTable-1.39,atTable+.11,backAtTable+4.73,backAtTable+9.16):0
    f.exposure=mix(f.exposure,mix(2.41+.85*shade,1.08,outside),focus)+5.761*now(clock,26.471,27.943,29.28,30.788)+active*1.932
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(24,5.61,focus)
    f.shadowDepth=mix(340,22,focus)

  }else if(id===job.flag){
    const {upper,arm,lower,slide}=field.flag
    const facing=Y(s.astronaut.flagYaw)
    const pair=origin(actor.frame).lerp(origin(buddy?.frame??actor.frame),.5)
    const pull=now(t,3.371,5.614,10.472,12.18)
    const high=now(t,.311,1.991,3.177,5.614)
    const insert=now(t,12.746,14.311,16.157,17.66)
    const plant=now(t,16.168,17.856,19.749,21.693)
    const salute=smooth(19.277,22.027,t)
    const middle=pair.clone().add(V(0,1.092+.112*salute,0))
    const scale=Math.max(1,.92/aspect)**.522
    // After the second photograph go straight to the walking camera.
    // Returning through the flag view turns the shot back on itself.
    const early=!!s.astronaut.mobility
    const leave=early?pictureEnd:calledAt
    const leaving=early&&buddy&&t>=leave
    if(!leaving)stage(middle,facing,.99+.675*salute,.291-.536*salute,3.121+.695*salute,44,focus,scale)
    stage(pos(arm,.049,-.071,0),facing,.492,.175,1.021,44,high)
    const span=origin(arm).lerp(origin(slide),.54).add(V(0,-.191,0))
    stage(span,facing,1.276,.523,1.877,42,pull,scale)
    stage(origin(upper).lerp(pos(lower,0,staff.lower-.004,0),.48),facing,.364,.061,.527,36,insert)
    stage(pos(lower,0,.244,0),facing,.431,.339,.968,39,plant)
    if(buddy&&t>planted){
      // The salute as the commander photographs it: over his shoulder,
      // towards the pilot and the flag (AS11-40-5874). Then the call,
      // from the side of the television camera, with both men and the flag.
      const pilot=origin(buddy.frame),lead=origin(actor.frame),flag=origin(upper)
      const subject=pilot.clone().lerp(flag,.35).add(V(0,1.15,0))
      const back=lead.clone().sub(subject).setY(0),reach=back.length()
      const across=V(back.z,0,-back.x).normalize()
      const photo=back.normalize().multiplyScalar(reach+1.6).addScaledVector(across,.9).add(V(0,.75,0))
      const mark=leaving?leadSpot(s.astronaut,pictureEnd):undefined
      const via=mark?Math.atan2(mark.x-s.astronaut.flagX,mark.z-s.astronaut.flagZ):undefined
      composeView(view,subject,photo,40,now(t,planted+2,planted+8.5,leave,early?duration:calledAt+3.5),via)
      const both=pilot.clone().add(lead).add(flag).multiplyScalar(1/3).add(V(0,1.05,0))
      const tv=place(s.descent,tvSite)
      const toward=tv.sub(both).setY(0).normalize()
      if(!early)composeView(view,both,toward.multiplyScalar(7.4*scale).add(V(0,1.1,0)),44,now(t,calledAt+2,calledAt+6.5,duration-1.6,duration))
    }
    f.exposure=mix(f.exposure,1.827,focus)
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(24,5.69,focus)
    f.shadowDepth=mix(240,13.1,focus)
    f.macroFocus=.38*Math.max(high,insert,plant)
  }else if(id===job.fetch&&field.science&&buddy){
    const {bay,tape,strip,seism,freight,pallet}=field.science
    const u=unloadClock(t)
    const open=sweep(u,0,1.873,.274)*(1-smooth(3.466,4.914,u))
    const unfold=now(u,2.93,4.574,5.861,7.297)
    const close=now(u,21.472,22.877,24.67,25.904)
    const lift=now(u,24.361,26.297,28.414,unloadClock(duration))
    const crouch=pos(buddy.frame,0,.976,.313)
    const start=pos(bay,.136,1.678,3.27)
    // Once the first package is down, rise over the pilot and look
    // through the free channel. The front jamb otherwise occludes the
    // second restraint and handle as the helmet approaches the opening.
    const sideChange=smooth(16.313,18.672,t)
    const liftOver=Math.sin(sideChange*Math.PI)
    // Enter on the release strip before orbiting to see the pallets.
    // Interpolating both shots from the same initial frame whips the
    // camera past the LM tangent twice during the first half-second.
    stage(start.clone().lerp(crouch,.47),bay,2.153*Math.cos(sideChange*Math.PI),.74+2.37*liftOver,1.563+.635*liftOver,45,focus*smooth(1.923,2.864,t))
    // Stay beside the pilot. Looking straight into the compartment
    // from outside puts both pip pins behind the pressurised suit.
    const pull=smooth(2.742,3.266,t)
    stage(origin(strip).lerp(origin(tape),pull),bay,.656-.235*pull,-.121-.28*pull,.318+.231*pull,39,open)
    stage(pos(bay,0,1.814,3.064),bay,2.27,.392,1.771,45,unfold)
    let macro=.65*open
    for(const [assembly,stowed] of [[seism,true],[freight,false]] as const){
      const {pin,thumb,motion}=assembly,{ring,pull}=assembly.work
      const {age,shift}=motion
      const handle=pos(bay,stowed?-.378:.378,1.486,2.871+shift)
      const detail=now(age,-2.179,-.217,stowed?2.589:4.011,stowed?4.121:5.481)
      const work=smooth(-2.179,-.217,age)*(1-smooth(10.068,11.396,motion.u))
      const unhook=smooth(-.442,.783,age),release=smooth(1.083,1.872,age)
      const press=stowed?0:smooth(2.357,3.283,age)
      const latch=ring.clone().lerp(origin(pin).lerp(pull,.378),release)
      latch.lerp(origin(thumb),press)
      const withdraw=stowed?smooth(2.355,4.463,age):smooth(3.702,5.588,age)
      const unload=now(motion.u,8.93,10.058,13.211,14.473)
      const end=stowed?pos(bay,-.576,.671,4.131):pos(pallet,0,.164,.115)
      const rock=smooth(10.432,12.93,motion.u)
      const spot=handle.clone().lerp(latch,stowed?.24+.68*unhook:.41+.51*smooth(-.894,.243,age))
      // As soon as the pin clears, the empty suspension rises into
      // the overhead rack. Stay with the hand on the pallet bar.
      // Move along the open face of the bay before pulling out.
      const leave=stowed?smooth(3.466,5.763,age):smooth(3.837,4.819,age)
      spot.lerp(handle,leave)
      if(stowed)stage(spot,bay,.521+.523*withdraw,.174+.173*withdraw,.326+.103*withdraw,39+5*withdraw,work)
      // Out of the bay the bar is just ahead of the pilot's visor. From
      // beside him the sight line grazed the helmet by millimetres, so
      // his stride decided whether it was hidden. Stand a little ahead.
      if(stowed&&!manual)view.eye.addScaledVector(V(0,0,1).transformDirection(buddy.frame),barLead*withdraw*work)
      else {
        const across=smooth(3.528,4.763,age)
        // The left forearm supports the load continuously. Look
        // steeply over it until the other glove has lifted the hook.
        const top=1-smooth(1.317,2.176,age)
        const side=-.442+.217*top-.284*across-.355*withdraw
        const lift=.242+.214*top+.163*across-.11*withdraw
        // Moving back along the optical axis at portrait aspect would
        // put the lens inside the helmet. Open the lens in place.
        const angle=2*Math.atan(Math.tan(23*DEG)*widen)/DEG
        stage(spot,bay,side,lift,.18-.077*top+.195*withdraw,angle,work,1)
      }
      const aim=handle.lerp(end,rock*.823)
      if(!stowed)aim.lerp(pos(pallet,-.053,.146,.415),.817*smooth(9.181,10.238,motion.u))
      stage(aim,bay,stowed?1.387:-1.387,.41,.373,43,unload)
      macro=Math.max(macro,detail)
    }
    stage(origin(tape).lerp(start,.183+.266*smooth(23.44,24.31,u)),bay,-1.525,.211,1.438,45,close)
    // Swing above the pilot's left side and look out from the bay.
    // A view along inbound travel would put the life-support pack
    // between the lens and both the loaded handle grips.
    const settle=smooth(24.712,26.43,u),rise=smooth(26.62,27.99,u)
    const handles=pos(bay,0,.804+.303*rise,4.25)
    // On portrait devices widen the lens rather than backing the
    // camera into the SEQ compartment behind it.
    const liftLens=2*Math.atan(Math.tan(Math.PI*25/180)*widen**2.37)*180/Math.PI
    stage(handles,bay,-1.795+1.132*settle,1.007+.572*settle,.211-1.45*settle,liftLens,lift,1)
    f.macroFocus=macro*.525
    f.shadowAt.lerp(view.at,focus)
    f.shadowWidth=mix(25,6.43-4.724*macro,focus)
    f.shadowDepth=mix(280,23,focus)
    f.exposure=mix(f.exposure,1.386+1.532*macro,focus)
  }else if(id===job.reflector&&field.science&&buddy){
    const {pallet,panel,grip,cover,crank}=field.science
    const fromPilot=2.197
    const transfer=now(t,.031,1.342,fromPilot,3.883)
    const detach=now(t,2.115,4.375,5.01,6.438)
    const uncover=now(t,5.821,7.761,8.831,10.776)
    const stop=now(t,9.647,10.721,12.872,14.167)
    // The commander goes round to the Earth side and pulls the pallet down
    // towards himself (science.ts reflectorWalk, reflectorTip).
    const lower=now(t,12.98,14.637,17.6,18.19)
    const check=now(t,17.1,18.18,19.581,20.638)
    const across=smooth(20.523,22.947,t)
    const bead=now(t,21.934,23.266,23.491,24.711)
    const wide=smooth(24.228,26.523,t)
    const array=now(t,26.672,28.296,28.777,30.698)
    const home=sweep(t,30.753,34.374,.297)
    const target=place(s.descent,seismicSite)
    const detail=origin(pallet).lerp(origin(grip),.422)
    // The deployment is turned onto the Sun compass, and its views with it.
    const facing=Y(Math.PI/2+deployTurn),seismic=Y(deployTurn),up=V(0,1,0)
    // The first look at the pilot lies on the way to the pallet. Go round by it, or
    // the lens sets off the other way and turns back past Eagle.
    const first=V(-1.852,.512,1.384).transformDirection(facing),by=t<fromPilot?Math.atan2(first.x,first.z):undefined
    stage(detail.clone().add(V(0,.068,0)),facing,-1.644,.682,.323,44,focus*(1-across),widen,by)
    stage(detail.clone().lerp(pos(buddy.frame,0,1.063,0),.411),facing,-1.852,.512,1.384,44,transfer)
    stage(pos(pallet,0,.19,.368),facing,-.612,.513,.252,39,detach)
    stage(origin(cover).lerp(origin(panel),.491),facing,-.837,.712,.623,43,uncover)
    stage(origin(crank).lerp(origin(panel),.35),facing,-.865,.447,.358,42,stop)
    stage(origin(panel).lerp(origin(grip),.25),facing,-2.05,1.12,.62,46,lower)
    // Sight down onto both the illuminated gnomon and the actual level,
    // with both above the instruction card.
    if(check&&!manual){
      const look=frameTogether(pos(pallet,-.305,.184,-.104),pos(pallet,-.305,.197,.073),
        V(-.156,.443,.065).transformDirection(facing),37,aspect,.03)
      composeView(view,look.aim,look.offset,37,check)
    }
    const close=target.clone().add(V(0,.541,0))
    const walk=origin(actor.frame).add(V(0,.901,0))
    const aim=close.clone().lerp(walk,.391*home)
    const offset=V(-2.316+.189*wide,.83+.296*wide,-.815+.134*smooth(20.83,23.216,t)-.63*wide).applyAxisAngle(up,deployTurn)
    composeView(view,aim,offset.multiplyScalar(widen*(1+.143*wide)),45,across*(1-home),home>0?0:undefined)
    if(!manual)view.eye.y+=1.14*4*across*(1-across)
    stage(close.clone().add(V(0,-.042,-.014).applyAxisAngle(up,deployTurn)),seismic,-.086,.221,-.116,33,bead)
    stage(close.clone().add(V(-.205,-.113,.163).applyAxisAngle(up,deployTurn)),seismic,-.814,.68,-.687,39,array)
    f.shadowAt.lerp(view.at,focus)
    const detailLevel=Math.max(check,stop*.643,detach*.723,array*.45,bead)
    f.shadowWidth=mix(25,mix(6.61,1.185-.74*bead,detailLevel),focus)
    f.shadowDepth=mix(293,mix(19,4.34,detailLevel),focus)
    f.exposure=mix(f.exposure,1.38+1.146*(1-across)+1.042*detach+.763*uncover+.346*check-.19*bead,focus)
    f.macroFocus=detailLevel*.884
  }else if(id===job.tools||id===job.seal){
    const frame=station.table
    if(id===job.tools){
      // Look out along the rack, keeping the lifting elbow on the far
      // side of both the tongs handle and the weigh bag hoop.
      const handoff=sweep(t,1.57,3.476,.22)
      const aim=pos(sample.holder,0,.581,0).lerp(pos(sample.rim,.11,.023,0),handoff)
      const camera=pos(frame,.198+.037*handoff,.634+.01*handoff,-.13-.019*handoff)
      if(!manual){
        // The rising bag can pass opposite the walking shot. Keep the
        // turn on one side of the rack as its bearing crosses 180°.
        const rackBearing=2.5 // radians from +Z, over the rack
        composeView(view,aim,camera.sub(aim),48*widen,focus,rackBearing)
        // Going, it stays low until it is past the bar under the blanket.
        const clear=pos(frame,-1.114,handoff?.35:.765,.081).sub(origin(frame))
        view.eye.addScaledVector(clear,4*focus*(1-focus))
        roundPost(focus)
      }
    }else if(id===job.seal){
      if(t<1.895){
        // Come round the open end of the bench as the tongs slide
        // home, then cross to the bag while the left hand lifts it.
        const press=pos(sample.holder,0,.621,0)
        stage(press,frame,-.647,.287,.054,54,smooth(0,1.073,t))
        // The pilot turns toward the ladder at the same time. Cross
        // above the life support pack before dropping to hand height.
        if(!manual)view.eye.y+=.751*now(t,.062,.529,.653,1.011)
      }else table(focus)
      const q=now(t,2.707,3.034,8.418,10.241)
      const latches=now(t,4.936,6.887,7.973,9.417)
      const aim=pos(station.box,0,.168,-.036-.134*latches)
      // Approach the case from the same side as the hoop. Crossing
      // straight above the aim point would spin the camera about its
      // optical axis just as the operator lowers the bag.
      stage(aim,frame,-.096+.021*latches,.491-.013*latches,-.023-.013*latches,54,q,1)
      // Track the moving hoop through the space below the blanket
      // rail. A radial swing between these two views crosses the
      // pull bar, so slide the eye along the front of the open bay.
      const handover=now(t,.895,1.836,3.054,4.191)
      if(!manual&&handover){
        const over=smooth(1.843,2.643,t)
        const eye=pos(frame,-.121-.061*over,.714+.031*over,-.112-.09*over)
        view.eye.lerp(eye,handover)
        view.at.lerp(pos(sample.rim,0,.031-.082*over,0),handover)
        view.fov=mix(view.fov,53+15*smooth(.95,.41,aspect),handover)
      }
      if(station.film){
        const prepare=now(t,7.985,9.724,12.77,13.51)
        stage(origin(station.film.back),frame,-.184,.606,-.089,57,prepare,1)
        const lift=now(t,11.883,12.731,13.276,duration)
        stage(pos(station.bulkBox,0,.226,0),frame,-.595,.711,-.047,59,lift,1)
        if(!manual&&t>13.276){
          const clear=pos(frame,-.888,.284,.07).sub(origin(frame))
          view.eye.addScaledVector(clear,4*lift*(1-lift))
        }
      }
    }
    f.exposure=mix(f.exposure,id===job.tools?2.48:3.12-.707*now(t,1.743,2.515,3.874,4.488),focus)
    f.shadowWidth=mix(24,3.673,focus)
    f.shadowAt.lerp(view.at,focus)
    f.shadowDepth=mix(370,13,focus)
  }
  if(buddy&&!manual&&exchangingFilm(s.astronaut)){
    const u=s.astronaut.filmAt!,pilot=buddy.frame
    // Approach the free end of the table, low enough to see the
    // handle clear its lip. Return to the lid only after the handoff.
    const follow=now(u,.12,3.72,52.2,filmEnd)
    const low=now(u,6.19,9.04,11.18,14.14)
    const pull=now(u,19.55,22.67,29.05,31.89)
    const pocket=now(u,32.27,35.36,46.67,49.51)
    const leave=sweep(u,14.17,19.32),join=sweep(u,30.35,34.12),back=sweep(u,47.11,52.8)
    const center=origin(pilot).lerp(origin(actor.frame),.38*join+.62*back)
    center.y+=.859
    const yaw=mix(mix(mix(-.397,1.32,leave),2.31,join),1.45,back)
    const distance=(3.14+.446*join+.535*back)*widen
    composeView(view,center,V(Math.sin(yaw)*distance,.91+.52*back,Math.cos(yaw)*distance),46,follow)
    roundPost(1-follow)
    stage(pos(station.table,.731,-.269,-.383),station.table,1.429,.121,.218,49,low)
    stage(pos(pilot,-.053,1.118,.403),Y(0),-.462,.662,-.59,44,pull)
    // Look along the opening from outside the pilot’s left leg. The
    // reverse angle hides the entering cassette behind the open flap.
    // Move above the pilot’s cuff to see the two hands meet.
    const handoff=actor.control?.bench.get<Transfer>('film handoff')
    const received=handoff?.receivedAt??(handoff?.catch?u:0)
    const leaveGrip=clamp(received+.38,39.21,40.23)
    const take=now(u,36.56,38.16,leaveGrip,leaveGrip+1.68)
    const lip=buddy.pose.utilityFrame?.mouth
    const focus=lip?pos(lip,0,0,.048):pos(pilot,.086,.765,.236)
    const cassette=instance(f,'goldCassette')
    if(cassette)focus.addScaledVector(origin(cassette).sub(focus).clampLength(0,.71),.987*take)
    // Arc around the approaching forearm. By the return move the
    // pilot has withdrawn his glove to support the mouth of the pouch.
    const arc=u<leaveGrip?8*take*take*(1-take):0
    if(arc)focus.add(pos(pilot,0,.08*arc,.12*arc).sub(origin(pilot)))
    stage(focus,pilot,mix(.813,.356,take),mix(-.124,.318,take)-.02*arc,mix(.113,.207,take)-.02*arc,37,pocket)
    const details=Math.max(pull,pocket,low)
    f.exposure=mix(f.exposure,mix(1.23+.63*low,2.06+.314*details,leave*(1-back)),follow)
    f.shadowAt.copy(view.at)
    f.shadowWidth=mix(f.shadowWidth,6.95-5.21*details,follow)
    f.shadowDepth=mix(f.shadowDepth,13.91-7.34*details,follow)
  }
  if(!manual&&buddy&&surveyActive(s.astronaut))documentScience(s,f,view,actor,buddy,aspect,lens.pair)
  else lens.pair.reset()
  if(!manual&&returningForCamera(s.astronaut)){
    // The commander returns to the boulder after the last photographs
    // of the reflector. Approach over the open side of his left glove.
    const u=s.astronaut.gold!.lift
    const pick=now(u,15.1,18.78,20.92,getCamera)
    const mark=origin(actor.frame).add(V(-.316,.593,-.216))
    composeView(view,mark,V(-1.702,.673,-1.216).multiplyScalar(widen),47,pick)
    f.shadowAt.lerp(mark,pick)
    f.shadowWidth=mix(f.shadowWidth,4.6,pick)
  }
}

// See the photographer and his subject between the pilot's close-ups.
// The intervals with a pin, ring, handle or alignment in play retain
// their own lens, including the hold at each release.
/** From the lens under the shelf, in the frame of the table, m; and the greatest
 * value of q^4(1-q), at four fifths of the close-up. */
const pastPost=[-.16,-.42,-.4] as const,mostPast=.8**4*.2
const man=(actor:Actor)=>({at:origin(actor.frame),facing:facing(actor)})
/** On a picture wider than it is high the readouts take the left side: move the
 * men this share of half the width to the right, fully from this aspect on. */
const readoutShare=.18,readoutsFrom=1.3
function documentScience(s:State,f:Frame,view:Tracking,actor:Actor,buddy:Actor,aspect:number,side:PairSide){
  const a=s.astronaut,u=surveyTime(a)
  const commander=pos(actor.frame,0,1,0),pilot=pos(buddy.frame,0,.98,0)
  const gap=commander.distanceTo(pilot),scale=clamp(1.17/aspect,1,2.65)
  const aim=commander.clone().lerp(pilot,.5)
  let weight=0
  const look=(target:Vector3,eye:Vector3,q:number,via?:number)=>{
    if(q<=0)return
    // A distant pair can span the whole width of the picture. Leave
    // space for the instruments at the left of the desktop display.
    composeView(view,target,eye.multiplyScalar(scale),49,q,via)
    weight=Math.max(weight,q)
  }
  // One man in the foreground and the other beyond him.
  const both=(q:number)=>{
    if(q<=0)return
    const {at,eye,fov}=side.shot(actor,buddy,aspect,s.descent,f.clock)
    const back=eye.clone().sub(at),range=back.length()
    // Stand a little farther back and look to the left, so that both men
    // stand clear of the readouts.
    const left=readoutShare*smooth(1,readoutsFrom,aspect)
    eye.addScaledVector(back,left)
    at.addScaledVector(V(-back.z,0,back.x).normalize(),left*range*Math.tan(fov*DEG/2)*aspect)
    composeView(view,at,eye.sub(at),fov,q)
    weight=Math.max(weight,q)
  }
  if(a.work===job.fetch){
    // 5927–29, Pan 4, then the loaded carry (5942). Sight across
    // the photographer's shoulder for the panorama to retain Eagle.
    const first=now(u,8,11.46,13.84,17),loaded=now(a.carryTime,0,3.33,10.2,14)
    both(first)
    const pan=now(u,27.55,30.35,31.19,33.71)
    look(commander.clone().lerp(pilot,.096),V(-5.24,1.56,-3.39),pan)
    both(loaded)
    if(!first&&!loaded)side.reset()
  }else{
    // Near the boulder, back to the level, then follow the record
    // around the two solar panels, reflector and final level picture.
    // Stand on the side of the working glove. Over the other shoulder
    // the suit and the radio captions hide the camera touching the stone.
    const close=1-smooth(5.31,8.5,u)
    const hood=pos(actor.frame,.246,.713,.338)
    const offset=V(-.39,.57,-1).multiplyScalar(gap*.83+2.77).lerp(V(.43,1.15,-3.05),close)
    look(aim.clone().lerp(hood,close),offset,now(u,0,3.23,8.52,12.1),1.43)
    const level=now(u,39.14,42.84,46.56,50.25)
    both(level)
    if(!level)side.reset()
    const move=now(u,68.22,72.2,98.95,102.47)
    if(move){
      const laser=now(u,81.19,87,93.3,98.55)
      const target=place(s.descent,seismicSite).lerp(place(s.descent,reflectorSite),laser)
      target.y+=.69
      const span=target.distanceTo(commander)
      const q=commander.clone().lerp(target,.442)
      const along=commander.clone().sub(target).setY(0).normalize()
      const side=V(along.z,0,-along.x)
      const offset=side.multiplyScalar(span*.98+2.37).addScaledVector(along,span*.33).add(V(0,2.32,0))
      look(q,offset,move)
    }
  }
  if(weight){
    f.macroFocus*=1-weight
    f.exposure=mix(f.exposure,1.66,weight)
    f.shadowAt.lerp(view.at,weight)
    f.shadowWidth=mix(f.shadowWidth,Math.max(12,2.2*gap),weight)
    f.shadowDepth=mix(f.shadowDepth,113,weight)
  }
}

// The commander takes the television camera out (flight/tvDeploy.ts). At
// the bay, from outside it, over the tripod and the camera's bin; on the
// way out, from beside him and down-Sun, with the cable back to Eagle; at
// the tripod, from behind it, looking where it looks: at Eagle; then after
// him on his way back. Each blends into the next; the job's own shots let
// go as it begins and take over again as it ends.
function tvShots(s:State,view:Tracking,actor:Actor,widen:number){
  const u=tvTime(s.astronaut),rig=lastRig(s)
  if(!rig)return
  const q=smooth(0,1.5,u)*(1-(s.astronaut.windAt?smooth(0,atTable+.07,s.astronaut.windAt):smooth(tvSeconds-1.5,tvSeconds,u)))
  const me=origin(actor.frame).add(V(0,1.15,0)),cam=origin(rig.camera)
  const out=(heading:number,r:number,h:number)=>V(Math.sin(heading)*r,h,Math.cos(heading)*r)
  const way=(d:number)=>{const a=along(d-1.5),b=along(d+1.5);return Math.atan2(b.x-a.x,b.z-a.z)}
  const atBay=1-smooth(tv.pickUp[0],tv.carry[0]+3,u)
  const walking=smooth(tv.around[0],tv.down[1],u)
  const going=smooth(tv.back[0],tv.back[0]+4,u)
  // Outside the bay, a little north of it, looking in.
  const bay={aim:me.clone().lerp(cam,.5),off:out(Math.PI/4+.45,3.3,1.05),fov:46}
  // Ahead of him and east of his line, the Sun behind the lens: his front,
  // the camera on the mast before him, Eagle and the cable beyond.
  const side={aim:me.clone().lerp(cam,.5),off:out(way(carried(u))-.9,4.2,.9),fov:46}
  // Behind the tripod and to its right, low, looking along the lens to Eagle.
  const stand={aim:cam.clone().lerp(me,.3).add(V(0,.25,0)),off:out(aimHeading+Math.PI-.55,2.9,.45),fov:44}
  // After him, from behind and to his left.
  const back={aim:me.clone(),off:out(s.astronaut.heading+Math.PI-.6,3.6,1.2),fov:46}
  const mixShot=(a:typeof bay,b:typeof bay,w:number)=>({aim:a.aim.clone().lerp(b.aim,w),off:a.off.clone().lerp(b.off,w),fov:mix(a.fov,b.fov,w)})
  const shot=mixShot(mixShot(mixShot(side,bay,atBay),stand,walking),back,going)
  composeView(view,shot.aim,shot.off.multiplyScalar(widen),shot.fov,q)
}

// The gait trial runs while the scoop is still on the equipment table.
// Start and finish on the ordinary walking view. The bearing stays fixed
// through the pilot's changes of direction so the ground does not spin.
function trialCamera(s:State,f:Frame,view:Tracking,actor:Actor,buddy:Actor,aspect:number,m:Mobility,front:FrontSide){
  const a=s.astronaut
  const scale=clamp(.99/aspect,1,2)
  const lead=pos(actor.frame,0,1.04,0),pilot=pos(buddy.frame,0,.98,0)
  const kick=m.stage==='scuff'
  const transfer=m.stage==='trial'?smooth(2.97,7.62,m.time):1
  const call=m.stage==='call'?smooth(0,m.route!.walk,m.time):kick?1-smooth(0,4.81,m.time):0
  const home=kick&&a.errand?.leg===lastScuff?smooth(4.83,7.39,a.errand.t):0
  const travel=m.stage==='trial'?smooth(0,1.97,m.time):1-home
  const focus=pilot.clone()
  // Follow the body between hops. Keep the terrain as a visual reference
  // for their height and leave the landing in the lower half of the shot.
  focus.y-=a.partnerJump?.h??0
  const target=lead.clone().lerp(focus,transfer)
  const close=V(1.72,.93,-1.37),run=V(4.25,1.85,3.52)
  const offset=close.lerp(run,transfer)
  offset.y+=4*transfer*(1-transfer)*4.5
  if(m.stage==='trial'||m.stage==='call'&&call<1){
    // See the pilot come as well as go. The commander may be far away.
    // The walk to the television camera's side takes over from where this is.
    const own=Math.atan2(offset.x,offset.z),range=Math.hypot(offset.x,offset.z)
    const u=transfer*front.turn('trial',own,target,range*scale,[man(buddy)],s.descent,f.clock)
    offset.set(Math.sin(own+u)*range,offset.y,Math.cos(own+u)*range)
  }
  if(call){
    const pair=lead.clone().lerp(pilot,.5)
    const tv=place(s.descent,tvSite).sub(pair).setY(0).normalize()
    target.lerp(pair,call)
    offset.lerp(tv.multiplyScalar(7.91).add(V(0,1.06,0)),call)
  }
  if(kick){
    // Look across the path of the dust, from the sunlit side for
    // the longer northward series. Keep the leading edge and landing.
    const side=smooth(0,4.81,m.time)
    const north=smooth(11.7,19.45,m.time)
    const west=smooth(7.29,9.68,m.time)*(1-north)
    const walking=smooth(12.47,14.73,m.time)*(1-smooth(17.23,20.15,m.time))
      +smooth(31,33.82,m.time)*(1-smooth(36.51,39.11,m.time))
    const turn=mix(1.65,4.39,north)+1.18*west
    const range=2.56+1.79*walking
    const arc=V(range*Math.sin(turn),.52+.64*walking,range*Math.cos(turn))
    const bed=pilot.clone().add(V(.2+.32*west-.35*north,-.803+.542*walking,-.64+.74*west+1.39*north))
    target.lerp(bed,side)
    offset.lerp(arc,side)
  }
  composeView(view,target,offset.multiplyScalar(scale),48,travel,1.03)
  f.shadowAt.lerp(view.at,travel)
  f.shadowWidth=mix(f.shadowWidth,16,travel)
  f.exposure=mix(f.exposure,1.64,travel)
}
