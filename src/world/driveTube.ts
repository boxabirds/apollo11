import {Clearance,longTool,Overpass} from './clearance.ts'
import type {Corer} from './coreWork.ts'
import {drum,locate} from './contactGeometry.ts'
import {rodPanel} from './gloveContact.ts'
import {onHandle} from '../flight/cableSnags.ts'
import {flick} from '../flight/cableTools.ts'
import {preparingTube,tubeTime,settingUp,takeAt,readyAt} from '../flight/coreSetup.ts'
import {type Matrix4} from 'three'
import {toolGrip} from './toolGrip.ts'
import {job,coreSites,pullAt,isCore} from '../flight/fieldwork.ts'
import {bulkSeconds} from '../flight/bulk.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import {coreTools,tubeDrive,handDepth,coreYield} from '../flight/coring.ts'
import {mix,smooth,clamp} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {V,M,Y,child,type Frame} from '../gpu/geometry.ts'
import {between,grasp,origin,phase,place,poseAt,pos,stationFrame,type Actor} from './fieldKit.ts'

export const tubeTop=.976
const extensionBase=tubeTop-.61
const holding=.078
const unloaded=coreTools.tube+coreTools.extension
const tubeMoment=coreTools.tube*extensionBase/2+coreTools.extension*(extensionBase+.305)
const gripY=.451,returnY=extensionBase+gripY
const down=V(0,-1,0)
const Yaxis=()=>V(0,1,0)

function pilotHammer(pilot:Actor,tube:Matrix4,drive:ReturnType<typeof tubeDrive>){
  // At impact the centre of the hammer face and anvil coincide in all
  // three axes. A positive rotation brings the head up behind the hand.
  // Sweep diagonally across the body, outside the chest-mounted remote
  // control unit. Bring the hand a little farther out for the large
  // backswing. The head still lands squarely on the anvil at zero tilt.
  const yaw=-.692+.089*drive.hand/.741
  const aim=V(Math.cos(yaw),0,Math.sin(yaw)).transformDirection(pilot.frame)
  const c=Math.cos(drive.angle),s=Math.sin(drive.angle)
  const normal=down.clone().multiplyScalar(c).addScaledVector(aim,s)
  const shaft=aim.clone().multiplyScalar(c).addScaledVector(down,-s)
  const hand=pos(tube,0,tubeTop+.071,0)
    .addScaledVector(aim,-(.391-holding)-.204*s)
  hand.y+=drive.hand
  const orientation=M().makeBasis(normal,shaft,normal.clone().cross(shaft))
  return orientation.setPosition(hand).multiply(M(0,-holding,0))
}

const slot=(table:Matrix4,id:number)=>child(table,id?-.721:-.79,-.506,-.206)
// The four nests follow the folding table. Two retain the removed
// cutters, two carry the open-side-down caps (JSC-23454, fig. 12).
const cutterSlot=(table:Matrix4,id:number)=>child(table,.515+.049*id,.024,-.338)
const capSlot=(table:Matrix4,id:number)=>child(table,.743-.082*id,.059,-.338+.005*id,0,0,Math.PI)
const rack=(table:Matrix4)=>child(table,-.936,.221,-.174)
const horizontal=(table:Matrix4,x:number,y:number,z:number)=>child(table,x,y,z,0,0,Math.PI/2)

// Initial state for a preview or direct entry with no prior measurements.
// The report identifies a missing adapter but gives no trajectory.
const dropTime=26.78
const aboveTube=.374
function atRest(table:Matrix4){
  const rest=child(table,-.216,0,-.594,.723,0,Math.PI*.5)
  const center=origin(rest)
  rest.elements[13]=ground(center.x,center.z)+.0145
  return rest.multiply(M(0,-aboveTube,0))
}
function releaseAdapter(start:Matrix4,table:Matrix4,t:number){
  const end=atRest(table)
  const a=child(start,0,aboveTube,0),b=child(end,0,aboveTube,0)
  const h0=origin(a).y,h1=origin(b).y
  const flight=Math.sqrt(2*Math.max(.001,h0-h1)/MOON_G)
  const q=clamp((t-dropTime)/flight)
  const spin=between(a,b,q)
  spin.elements[13]=h0-.5*MOON_G*(q*flight)**2
  return child(spin,0,0,0,0,2*Math.PI*q).multiply(M(0,-aboveTube,0))
}

function transfer(actor:Actor,t:number,carrier:Matrix4,table:Matrix4,box:Matrix4,id:number){
  // Pilot presents the inverted tube horizontally to the commander.
  // The gloves trade the load before the handle comes off the adapter.
  const c=actor.control
  const height=c&&t>23&&t<31.5?c.bench.keep('pass'+id,()=>new Overpass(.64))
    .height(c,table,-.42,.56,-.26,0.086):.64
  const onTable=horizontal(table,.429,height,-.26)
  const present=smooth(24.141,25.46,t),release=smooth(25.86,26.86,t)
  // Keep the palm on the same part of the shaft through inversion.
  const passing=between(child(carrier,0,returnY,0),child(onTable,0,returnY,0),present,.076)
    .multiply(M(0,-returnY,0))
  const undock=child(onTable,0,extensionBase+.018,0)
  const free=between(child(passing,0,extensionBase,0),undock,release)
  const pick=child(slot(table,1),0,extensionBase,0)
  const nextId=id===0?pick:child(slot(table,0),0,extensionBase,0)
  // Rotate about the pilot's palm so the lower end swings under the T.
  const grip=child(free,0,gripY,0)
  const seat=29.715,clear=seat-.39
  const stowed=child(nextId,0,gripY+0.047*(1-smooth(clear,seat,t)),0)
  const handle=between(grip,stowed,smooth(26.859,clear,t),.092).multiply(M(0,-gripY,0))
  handle.setPosition(pos(handle,0,0,0).addScaledVector(V(0,0,-1).transformDirection(table),.111*smooth(26.793,27.523,t)*(1-smooth(clear-.761,clear,t))))
  const stage=horizontal(table,.565,height,-.26)
  // The two hands pull in opposite directions along the sleeve until
  // the ferrule clears. Only then may the free extension start turning.
  const draw=(time:number)=>between(child(passing,0,-.094*smooth(25.86,26.626,time),0),stage,smooth(26.626,27.511,time))
  const pulled=draw(t)
  // The fitted York-mesh lanes are loaded back to front. Place the
  // horizontal tube over the opening, lower it until the fingers clear,
  // then let lunar gravity settle it the last 201 mm into the padding.
  const dropHeight=.24
  const contact=32.338,fallTime=Math.sqrt(2*(dropHeight-.039)/MOON_G)
  const letGo=contact-fallTime,guideAt=31.284
  const dock=smooth(30.11,letGo,t)
  const lane=.099-id*.036
  const releaseZ=-.018
  const velocity=(lane-releaseZ)/(fallTime+.5*(letGo-guideAt))
  const u=clamp((t-guideAt)/(letGo-guideAt))
  const travel=releaseZ+.5*velocity*(letGo-guideAt)*u*u
  const tau=clamp(t-letGo,0,fallTime)
  const ready=horizontal(box,.197,.314,releaseZ)
  const over=between(pulled,ready,smooth(30.11,guideAt,t),.113)
  const gripPoint=between(over,horizontal(box,.197,dropHeight,releaseZ),smooth(0,1,u))
  gripPoint.setPosition(origin(gripPoint).addScaledVector(V(0,0,1).transformDirection(box),travel-releaseZ))
  // Draw the tube away from the unthreaded cutter. Lift both hands
  // together when seating the cap so the wrist clears the frame.
  const raise=smooth(29.11,29.8,t)*(1-smooth(30.478,31.12,t))
  const tuck=smooth(27.774,28.362,t)*(1-smooth(28.888,29.617,t))
  const across=V(1,0,0).transformDirection(table)
  gripPoint.setPosition(origin(gripPoint).add(V(0,.015*raise,0)).addScaledVector(across,-.043*tuck))
  // Restore the derivative as well as the position when a direct
  // time link begins in flight. Never feed this to a live release.
  const launch=tau>0&&tau<fallTime
    ?V(0,0,1).transformDirection(box).multiplyScalar(velocity).add(V(0,-MOON_G*tau))
    :undefined
  const tube=tau?horizontal(box,.197,dropHeight-.5*MOON_G*tau*tau,travel+velocity*tau):gripPoint
  // Two short opposing wrist movements with an open regrip. Only
  // pull the freed cutter clear after the last partial turn.
  const rotation=smooth(26.689,27.002,t)+smooth(27.341,27.731,t)
  const back=smooth(27.008,27.331,t)
  const withdraw=.004*rotation+.065*smooth(27.728,28.067,t)
  // Let the cutter fall into the padded recess. The hand remains
  // above the carrier as the fingers open, then reaches for the cap.
  const releaseBit=28.732,air=0.002
  const handOff=smooth(28.067,releaseBit,t)
  const leave=child(cutterSlot(table,id),0,air,0)
  const carry=between(child(tube,0,-withdraw,0,0,rotation*.95993),leave,handOff,.049)
  carry.setPosition(origin(carry).addScaledVector(across,.037*4*handOff*(1-handOff)))
  const bit=child(carry,0,-Math.min(air,.5*MOON_G*Math.max(t-releaseBit,0)**2),0)
  const plug=between(capSlot(table,id),child(tube,0,-.073*(1-smooth(29.725,30.083,t)),0),
    smooth(29.211,29.726,t),.068)
  // One screw-in butt adapter came off during removal. The report does
  // not identify the moment of loss. Leave it on the soil by the table.
  const loose=id?smooth(26.11,dropTime,t):0
  const coupling=child(tube,0,.091*loose,0,0,loose*5.7)
  if(id&&t>=dropTime){
    const releasePos=draw(dropTime)
    coupling.copy(releaseAdapter(child(releasePos,0,.091,0,0,5.7),table,t))
  }
  if(t<=24.394)return {tube,bit,coupling,plug,handle,rotation,launch}
  // Clear the lips of both boxes before lowering the empty hand.
  const lift=smooth(letGo,32.25,t)
  const away=smooth(letGo+.113,32.448,t)
  gripPoint.setPosition(origin(gripPoint).add(V(0,.145*lift,0)).addScaledVector(V(0,0,1).transformDirection(box),-.229*away))
  const receive=smooth(24.394,25.47,t)*(1-smooth(32.258,33.137,t))
  actor.pose.reach=(.15+0.18*dock+.371*smooth(27.64,28.57,t)*(1-smooth(29.07,29.923,t)))*receive
  actor.pose.trunkYaw=-.118*receive
  const w=smooth(30.01,30.68,t)*(1-smooth(32.13,33.05,t))
  if(w)actor.pose.poise={weight:w,da:-0.29,dz:-0.075}
  // Sweep above the ferrule before reaching in. The other hand
  // comes up only after the load has passed to the right glove.
  if(t<25.478)actor.pose.handArc={
    x:.106+.188*(1-smooth(24.824,25.21,t)),y:.303,
    z:.098-.146*smooth(24.516,24.859,t)*(1-smooth(25.009,25.211,t))
  }
  else if(t<27.1)actor.pose.handArc={x:.124,y:.159,z:.07}
  else if(t<31.13)actor.pose.handArc={x:.127,y:-.023,z:.134}
  else actor.pose.handArc={x:.017,y:.104,z:-.074}
  actor.pose.gripRight=.123+.877*smooth(25.277,25.629,t)*(1-smooth(letGo-.102,letGo+.087,t))
  actor.pose.shaftRight={a:pos(tube,0,.022,0),b:pos(tube,0,.349,0),r:.01336}
  actor.pose.axisWeight=36
  actor.pose.signedRight=true
  grasp(actor,true,gripPoint,[0,.211,0],Yaxis(),receive,.01336)
  // Cutter and cap are neighbours on the tray. Move the open glove
  // between them in one short arc. Support the inserted cap before
  // releasing and turn the grasp axis through the shorter rotation.
  const hold=smooth(25.514,26.681,t)*(1-smooth(30.154,30.844,t))
  actor.pose.sharedLoad=hold
  const change=smooth(28.8,29.196,t)
  const open=smooth(28.669,28.824,t)*(1-smooth(29.068,29.209,t))
  const rotary=child(carry,0,.014,0,0,-back*.95993)
  const socket=child(plug,0,.024,0,0,0,Math.PI)
  const guide=between(rotary,socket,change,.043)
  const arch=4*change*(1-change)
  guide.elements[13]+=0.085*smooth(28.76,28.90,t)*(1-change)
  guide.setPosition(origin(guide).addScaledVector(across,.025*arch)
    .addScaledVector(V(0,0,1).transformDirection(table),.044*arch))
  const off=smooth(30.041,30.197,t)*(1-smooth(30.526,30.801,t))
  actor.pose.gripLeft=(.11+.89*hold*(1-.93*smooth(26.998,27.053,t)*(1-smooth(.61,1,back)))*(1-.974*open))
    *smooth(26.421,26.684,t)*(1-.91*off)
  if(t<29.259){
    const apply=smooth(26.04,26.54,t)*(1-smooth(27.744,28.142,t))
    const roll=rotation-back
    actor.pose.twistGrip=2.73+apply*91
    actor.pose.axisWeightLeft=61
    actor.pose.signedLeft=true
    actor.pose.palmLeft=V(0,0,1).transformDirection(child(tube,0,0,0,0,-1.33+0.93*roll)).lerp(V(0,0,-1).transformDirection(guide),1-apply).normalize()
    if(apply)actor.pose.palmRight=V(0,0,1).transformDirection(child(tube,0,0,0,0,-.68-0.73*roll))
  }
  // The digits overlap the short cylinder ends. Include a pad's
  // width on either side, transitioning onto the shaft when seated.
  actor.pose.shaftLeft=change<.5?{a:pos(carry,0,-.045,0),b:pos(carry,0,.069,0),r:.014}:
    {a:pos(plug,0,-.031,0),b:pos(plug,0,.073+.244*smooth(29.704,30.08,t),0),
      r:.0151,section:y=>y<=.067?.0155:.01336}
  grasp(actor,false,guide,[0,0,0],Yaxis(),hold,mix(.014,.0151,change))
  return {tube,bit,coupling,plug,handle,rotation,launch}
}
// ALSJ after 111:11:31. Identify the caps tucked beside the case,
// then lower and lock the extension in the first tube. Grip, approach
// side and twist are reconstructions. The 33 mm socket is in sampling.mjs.
function fitExtension(pilot:Actor,table:Matrix4,t:number,handle:Matrix4){
  const pose=pilot.pose
  const check=smooth(5.59,7.1,t)*(1-smooth(10.35,11.83,t))
  if(check){
    const cap=between(capSlot(table,1),capSlot(table,0),smooth(7.59,9.51,t),.024)
    pose.neckPitch=.38*check
    pose.reach=.136*check
    grasp(pilot,false,cap,[0,-.112,-.03],V(1,0,0),check,.013)
  }
  const turn=smooth(17.98,19.11,t)
  const grip=smooth(14.85,16.05,t)*(1-smooth(19.65,20.97,t))
  if(!grip)return
  pose.neckPitch=.341*grip
  pose.reach=.14*grip
  pose.trunkYaw=.048*grip
  pose.shaftLeft={a:pos(handle,0,.058,0),b:pos(handle,0,.549,0),r:.01143}
  pose.signedLeft=true
  pose.palmLeft=V(0,0,-1).transformDirection(handle)
  pose.gripLeft=.225+.775*grip
  pose.handArc={x:-.044,y:.121,z:.056}
  grasp(pilot,false,handle,[0,.395,0],Yaxis(),grip,.0144)
  // Press down while turning. The socket must be fully home first.
  pose.axisWeight=44+16*turn
}
export function cores(s:State,f:Frame,table:Matrix4,box:Matrix4,actor?:Actor,pilot?:Actor){
  const a=s.astronaut
  const active=(isCore(a.work)&&!a.staging||preparingTube(a))&&!!pilot&&!!actor
  const which=Number(a.work===job.coreB)
  const t=active?tubeTime(a):0
  const drive=tubeDrive(t,which)
  const corer=active?actor?.control?.bench.get<Corer>('corer'):undefined
  const hole=corer?.hole.id===which?corer.hole:undefined
  if(hole){
    // The history supplies the timing of the swing. Brace, strike and
    // draw at the actual depth and lateral position of the last stroke.
    drive.depth=hole.depth
    drive.force=hole.force
    drive.impacts=hole.strikes
    const push=handDepth(t)
    drive.travel=mix(-Math.max(push,hole.depth),.238,drive.lift)
  }
  let handle=child(slot(table,+ (a.done>=job.coreA&&a.done<job.coreB)),0,extensionBase,0)
  if(a.core)handle=child(slot(table,0),0,extensionBase,0)
  const prep=a.boxPrep??0
  if(a.done<job.coreA){
    const seat=smooth(16.18,17.85,prep),turn=smooth(17.98,19.11,prep)
    handle=child(handle,0,.089*(1-seat),0,0,-.824*(1-turn))
    if(pilot&&settingUp(a))fitExtension(pilot,table,prep,handle)
  }
  let hammer=rack(table)
  const tray=phase(s,job.station)<11.03?child(stationFrame(s),0,.054,-.101):table
  let detail:ReturnType<typeof transfer>|undefined
  let slip=0
  const columns:({index:number,local:Matrix4}|undefined)[]=[]
  let soil:typeof columns[number]
  let current:Matrix4|undefined,head:Matrix4|undefined
  for(let id=0;id<2;id++){
    const key=id?job.coreB:job.coreA
    const at=phase(s,key)
    const history=actor?.control?.bench.get<Corer>('corer')?.samples[id]
    const measured=id===which&&active?hole:history
    const site=measured?.mark??place(s.descent,coreSites[id])
    const driven=active&&id===which?drive:tubeDrive(at,id)
    const stored=a.done>=key
    if(stored&&measured)driven.depth=measured.depth
    if(f.tracks&&(active&&id===which||driven.depth>0)){
      const cut={x:site.x,z:site.z,yaw:0,progress:smooth(0,.019,driven.depth),time:a.soil?.scars?.core?.[id]}
      if(driven.depth>0)(f.tracks.cuts??=[]).push(cut)
      if(active&&id===which)f.tracks.detail={x:site.x,z:site.z,cut}
    }
    let tube=stored?child(box,.197,.039,.099-id*.036,0,0,Math.PI/2):slot(table,id)
    let bit=stored?cutterSlot(tray,id):tube
    let coupling=stored&&id?atRest(table):tube
    let plug=stored?tube:capSlot(tray,id)
    if(which===id&&active&&pilot&&actor){
      const {frame,pose}=pilot
      const take=smooth(1.409,2.314,t)
      const arm=smooth(.92,2.089,t)*(1-smooth(24.141,25.423,t))
      const press=smooth(6.319,7.516,t)
      const flip=smooth(pullAt+1.69,18.79,t)
      const point=frame.clone().setPosition(site)
      // Keep the tube close until the T clears the case lid, then
      // carry it a little forward to clear both knees on the lope.
      const balance=smooth(2.31,3.298,t)
      const walk=smooth(2.32,3.346,t)*(1-smooth(5.78,6.84,t))
      const bring=smooth(17.91,18.88,t)*(1-smooth(22.087,23.389,t))
      pose.carrying=walk+smooth(17.91,18.88,t)*(1-smooth(22.2,24.1,t))
      // Keep the grip fixed on the shaft. Give the low end room to
      // swing outside the knee, then tuck in as the site is reached.
      // Once both tools are clear, he may wait a long time for the
      // commander. Alternate his weight between boots, adjusting the
      // two loads with the shoulders. Ease out on the job clock so
      // a player can start the walk at any point in the motion.
      const waiting=id?0:smooth(takeAt+2.69,readyAt,prep)*
        (1-smooth(.024,1.56,a.workAt))
      const shift=waiting*Math.sin(1.663*s.age)
      const test=waiting*(.5+.5*Math.sin(2.08*s.age))
      const depart=child(frame,.286+.103*balance+.046*shift,1.134-.047*walk+.079*test,
        .269+.136*balance-.035*test,-.138+.445*walk-.093*test,.054-.532*walk)
      const carry=toolGrip(pilot,depart,1,{mass:unloaded,length:tubeTop,offset:tubeMoment/unloaded-returnY},walk)
        .multiply(M(0,-returnY,0))
      // Slide the lower end clear of the other tube before lifting.
      const out=smooth(1.092,1.504,t)
      const awayFromRack=child(tube,0,.032*out,-.179*out)
      const takeUp=between(awayFromRack,carry,take,.078)
      const driveFrame=child(point,0,drive.travel,0)
      const upright=between(takeUp,driveFrame,press*(1-flip),.042)
      const away=4*press*(1-press)+(1-flip)*smooth(.002,.105,drive.travel)
      upright.setPosition(origin(upright).addScaledVector(V(.81,0,.59).transformDirection(frame),.122*away))
      // Hold the exposed T above the bulk container and its raised handle
      // until the free end reaches the clear area outside the cradle.
      const step=smooth(22.093,23.356,t)
      const dirt=coreYield(id,drive.depth)
      const loaded=unloaded+dirt.mass
      const centre=(tubeMoment+dirt.mass*dirt.length/2)/loaded
      const hand=child(frame,.449-.082*step,.987+.353*step,.389+.162*step,-.079*step,.141-.155*step,1.998+.653*step)
      const turn=toolGrip(pilot,hand,1,{mass:loaded,length:tubeTop,offset:returnY-centre},bring)
      const tip=between(child(upright,0,returnY,0),turn,flip,.086)
      const hitched=onHandle(a)?flick(s):undefined
      const crouch=hitched?.bend??0,slide=hitched?.slide??0
      slip=slide
      const gripAt=returnY-.522*slide
      const lowered=hitched?between(tip,child(hitched.frame,0,gripAt-tubeTop,0),crouch,.018):tip
      const carrier=lowered.multiply(M(0,-gripAt,0))
      const control=actor.control
      if(control&&t<24.4&&(t<4||t>18)){
        const aim=control.bench.keep('long tool',()=>longTool(tubeTop,.019))
        const shells=control.space.obstacles(n=>n.startsWith('commander ')||n.startsWith('blanket ')||n.startsWith('table '))
        aim.steer(control,carrier,shells)
      }
      const stage=detail=transfer(actor,t,carrier,table,box,id)
      tube=stage.tube;bit=stage.bit;coupling=stage.coupling;plug=stage.plug;handle=stage.handle
      if(!id&&a.boxPrep==null&&t<1.404){
        // A player who skipped the excursion or loaded an earlier
        // game still takes the handle from its own clip on the rack.
        handle=child(handle,0,.089*(1-smooth(.61,1.088,t)),0,0,-.824*(1-smooth(1.088,1.404,t)))
      }
      current=tube
      // Keep the hammer in the pilot's right hand for the walk back.
      const holdingFrame=child(frame,-.375+.054*shift,.968+.058*shift-.292*crouch,.344+.039*test+.105*crouch,.527-.108*shift,.483)
      const hang=toolGrip(pilot,holdingFrame,-1,{mass:coreTools.hammer,length:.391,offset:0},walk+bring)
        .multiply(M(0,-holding,0))
      const swing=pilotHammer(pilot,driveFrame,drive)
      hammer=between(hammer,hang,arm,.113)
      const hit=smooth(6.499,8.143,t)*(1-smooth(pullAt+.183,pullAt+.821,t))
      hammer=between(hammer,swing,hit,t>pullAt?.042:.131)
      const wide=V(-.78,0,.63).transformDirection(frame)
      hammer.setPosition(origin(hammer).addScaledVector(wide,.19*4*hit*(1-hit)))
      if(control&&hit>0){
        const arc=control.bench.keep('backswing',()=>new Clearance([V(-.087,.399),V(-.038,.391),
          V(0,.391),V(.038,.391),V(.071,.391),V(0,.345),V(0,.30)],0.04))
        arc.steer(control,hammer,control.space.obstacles(n=>n.startsWith('pilot helmet ')||n.startsWith('pilot suit ')))
      }
      head=child(hammer,.071,.391,0)
      // Close the last centimetres with the knees when the pilot is
      // standing uphill of the tube. The T never descends past a glove.
      const slope=Math.max(0,origin(frame).y-site.y)
      pose.reach=press*(.48+1.39*drive.depth+4.55*slope*(1-smooth(pullAt,pullAt+.59,t)))*(1-drive.lift)*(1-.41*drive.hand)
      pose.reach-=.228*smooth(6.294,7.353,t)*(1-smooth(15.793,16.831,t))
      pose.reach+=.069*smooth(.27,.72,drive.hand)
      pose.reach+=.193*press*(1-drive.lift)
      pose.crouch=.188*press*(1-drive.lift)+.158*smooth(.127,.204,drive.depth)*(1-smooth(0,.52,drive.hand))*hit
      pose.trunkYaw=-.127*hit
      pose.trunkRoll=-.083*hit
      pose.reach+=.081*hit
      const rackReach=smooth(.065,.94,t)*(1-smooth(1.434,2.331,t))
        +smooth(28.373,29.612,t)*(1-smooth(29.752,30.722,t))
      pose.shift=-.012*hit-.03*rackReach-.093*smooth(23.91,24.616,t)*(1-smooth(25.101,25.867,t))
      const guards=pose.guards??=[]
      guards.push({a:pos(hammer,0,.032,0),b:pos(hammer,0,.39,0),r:.016},
        {a:pos(handle,0,.015,0),b:pos(handle,0,.571,0),r:.012},
        {a:pos(hammer,-.073,.391,0),b:pos(hammer,.061,.391,0),r:.023,solid:true})
      const give=smooth(25.004,25.88,t)*(1-smooth(27.56,28.876,t))
      pose.trunkYaw+=.018*give+.05*hit
      pose.shift+=.008*give+.022*hit
      pose.reach+=.073*give-.021*hit
      pose.axisWeight=66+97*hit+146*give
      pose.neckPitch=.29*hit*(1-drive.hand)-.238*flip*(1-smooth(24,25,t))
      pose.look=.17*hit+.09*shift
      pose.neckPitch+=.139*test
      pose.trunkYaw+=.126*shift
      pose.shift+=.052*shift
      pose.crouch+=.062*test
      // Brace the shaft below the T. A half-bar offers only 62 mm
      // beside the central boss, too little for a pressure glove.
      // The extension settles the last 12 mm against the thumb as
      // the bit bites. Leave the anvil unobstructed for the blow.
      const deep=hole?0:hit*smooth(.11,.196,drive.depth)
      // Lower the right hand away from the extension while settling
      // forward over the shaft for extraction.
      pose.reach+=.111*smooth(pullAt-.087,pullAt+.287,t)*(1-smooth(pullAt+.594,pullAt+1.074,t))
      pose.reach+=.68*crouch
      pose.crouch+=.35*crouch
      pose.trunkYaw-=.117*crouch
      pose.shift-=.072*crouch
      pose.neckPitch+=.59*crouch
      if(crouch)pose.leanForward=.814*crouch
      const left=[0,gripAt-extensionBase+.012*deep,0]
      pose.signedLeft=true
      pose.signedRight=true
      if(t<1.075)pose.handArc={x:-.057,y:.15,z:.028}
      if(t>29.536){
        // Stow at 29.715. Open before withdrawing, with space for
        // the thumb under the crossbar while the holder takes over.
        const stops=pose.panels??=[]
        stops.push(rodPanel(child(handle,0,.51,0),.0159,.047),
          rodPanel(child(handle,0,.305,0),.01143,.277),
          rodPanel(child(handle,0,.567,0,0,0,Math.PI*.5),.0106,.0775))
        const faces=[locate(drum(.0159,.047,child(handle,0,.51,0))),locate(drum(.01143,.277,child(handle,0,.305,0))),
          locate(drum(.0106,.0775,child(handle,0,.567,0,0,0,Math.PI*.5)))]
        pose.facesLeft=faces
        pose.handArc={x:.08,z:-.084,y:.045}
        pose.gripLeft=1-.908*smooth(29.665,29.816,t)+.501*smooth(30.128,30.69,t)
      }
      pose.shaftLeft={a:pos(handle,0,.049-.293*slide,0),b:pos(handle,0,.554,0),r:.01143,
        collar:true,section:d=>d>=.414?.0159:.01143}
      pose.shaftRight={a:pos(hammer,0,0,0),b:pos(hammer,0,.376,0),r:.015}
      grasp(pilot,false,handle,left,Yaxis(),smooth(.07,1.075,t)*(1-smooth(29.789,30.69,t)),.0152)
      grasp(pilot,true,hammer,[0,holding,0],Yaxis().negate(),smooth(.065,.903,t)*(1-smooth(25.677,26.494,t)),.0152)
    }
    f.draw('coreTube',tube)
    f.draw('coreBit',bit)
    f.draw('coreCoupling',coupling)
    f.draw('corePlug',plug)
    if(driven.depth>0){
      const column=coreYield(id,driven.depth).length
      const start=mix(.001,.023,smooth(26.785,27.3,at))
      const local=M(0,start,0).scale(V(1,column*10,1))
      columns[id]={index:f.count,local}
      if(active&&id===which)soil=columns[id]
      f.draw('coreSoil',tube.clone().multiply(local),.83)
    }
  }
  if(phase(s,job.bulk)===0||phase(s,job.bulk)>=bulkSeconds)f.draw('extension',handle)
  f.draw('hammer',hammer)
  return {tube:current,soil,columns,handle,hammer,head,drive,detail,active,id:which,t,prep,slide:slip}
}
export type Coring=ReturnType<typeof cores>
