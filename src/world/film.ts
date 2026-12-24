import {presentCamera} from './railMotor.ts'
import {steerMagazine,attached,droppedBack,walkToMagazine,impactDust} from './magazine.ts'
import {cameraHand,braceCamera,cameraParts} from './cameraContact.ts'
import {surfaceFrame} from './lander.ts'
import access from '../data/egress.json' with {type:'json'}
import type {Matrix4} from 'three'
import {M,V,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {cameraUp,posing} from '../flight/crater.ts'
import {leadPhoto} from '../flight/ceremony.ts'
import {dataCamera,handOver} from '../flight/dataCamera.ts'
import {drawMagazine,cameraOnTable,railPath,chestMount,magazineBehind} from './dataCamera.ts'
import {handoverFrame,passing,inspectionPhoto,pilotCamera} from './pilotCamera.ts'
import {cameraOnLine} from './tether.ts'
import {chestOf} from './carried.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import {job,pilotInside} from '../flight/fieldwork.ts'
import {faceLM,firstStand,magazineOff,recoverFilm,lockFilm} from '../flight/closeout.ts'
import type {State} from '../flight/state.ts'
import {between,grasp,phase,place,origin,pos,poseAt,type Actor} from './fieldKit.ts'
import {transferBox} from './boarding.ts'

// Magazine S rode up beside the bulk sample. The technical debrief
// records an unlocked hook and a drop from midway up the LEC. The exact
// clip, fall rate, bounce and recovery location are estimates.
const at=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
export function filmFall(s:State,time:number){
  const stance=poseAt(place(s.descent,firstStand)).multiply(Y(faceLM))
  const held=child(stance,-.011,1.148,.514)
  const start=attached(transferBox(s,magazineOff-pilotInside,held,true))
  const p=origin(start)
  const height=ground(p.x,p.z)+.039
  const h0=Math.max(0,p.y-height)
  const duration=Math.sqrt(2*h0/MOON_G)
  const t=clamp(time,0,duration)
  const u=t/duration
  const hit=time-duration
  const bounce=clamp(hit,0,.382)
  // A brief low rebound. Keep the magazine visible where it stopped.
  p.y=Math.max(height,p.y-.5*MOON_G*t*t)+.5*MOON_G*bounce*(.382-bounce)
  const end=poseAt(p).multiply(Y(-.871)).multiply(X(Math.PI*.5))
  const turn=between(start,end,u).setPosition(p)
    .multiply(Z(2*Math.PI*u)).multiply(Y(.19*Math.sin(Math.PI*bounce/.382)))
  return {turn,hit,duration}
}
const commanderLeft=1,pilotRight=2 // the numbers of the hands that meet, among the four
/** Where the pilot holds the camera out. The commander reaches for the
 * camera itself, however it lies in the pilot's glove, and carries on from
 * there once the pilot has let go. Each handover has a memory of its own. */
function offered(s:State,actor:Actor){
  const planned=handoverFrame(s),bench=actor.control?.bench,camera=bench?.items.get('camera')
  if(!bench||!camera)return planned
  const at=bench.keep('offered camera '+passing(s),()=>planned.clone())
  if(camera.joints[pilotRight].holding)at.copy(camera.frame)
  return at
}
/** Whether the commander has had hold of the camera the pilot offers: from then on it is his. */
export function taken(s:State,actor:Actor|undefined,q:number){
  const bench=actor?.control?.bench,camera=bench?.items.get('camera')
  if(!bench||!camera)return q>handOver.commander[0]
  const seen=bench.keep('camera taken '+passing(s),()=>({yes:false}))
  if(q>0&&camera.joints[commanderLeft].holding)seen.yes=true
  return seen.yes
}
const carried=.4,seating=[.32,.42] as const // shares of his turn from then on: to his chest, and onto the bracket
const byClock={alone:.32,mounted:.78} // shares of his turn, if nothing holds him up
/** When he has the camera to himself, and when it is on his bracket. He goes on only then. */
function progress(s:State,actor:Actor,q:number){
  const bench=actor.control?.bench,camera=bench?.items.get('camera')
  if(!bench||!camera)return byClock
  const seen=bench.keep('camera taken over '+passing(s),()=>({alone:Infinity,mounted:Infinity}))
  if(taken(s,actor,q)&&!camera.joints[pilotRight].holding)seen.alone=Math.min(seen.alone,q)
  if(camera.stand?.key==='chest0')seen.mounted=Math.min(seen.mounted,q)
  return {alone:Math.min(seen.alone,1),mounted:Math.min(seen.mounted,.99)}
}
// How far he holds the camera out on its way to his bracket, m: at the most .148 of this.
const pastController=.3
/** With the camera on his chest he draws his hand back, out and not ahead: there the pilot stands. m, half way. */
const drawBack={x:.114,z:-.1}
// The camera rides on the chest bracket and is drawn with the suit. One
// glove carries it between the bracket and wherever else it rests, and
// both come up to it for each picture, as it was used on the bracket.
function wearCamera(s:State,table:Matrix4,actor?:Actor){
  const plan=dataCamera(s)
  if(plan.to==='table'&&plan.u>=1){
    const item=actor?.control?.bench.items.get('camera')
    if(!item||item.stand||!item.joints[0].holding)return false
  }
  if(!actor||plan.to==='pilot'||plan.to==='cabin'||plan.to==='line')return true
  const {x,z,floor}=s.descent
  // From the pilot he takes it with his left glove on its other side.
  const given=plan.from==='pilot'
  const other=plan.from==='line'?cameraOnLine(s,surfaceFrame(x,floor,z),actor):plan.from===plan.to?undefined:given?offered(s,actor):table
  const q=plan.to==='chest'?plan.u:1-plan.u
  const {pose}=actor
  if(plan.to==='table'){
    const packing=s.astronaut.work===job.seal
    const item=actor.control?.bench.items.get('camera')
    if(packing&&q<.26&&item?.stand?.key==='rail')return false
    const moving=!!(packing&&item?.joints[0].holding&&!item.stand)
    const reach=at(q,0,.2,packing?.8:.84,1)
    const turn=clamp((q-(packing?.2:.21))/(packing?.59:.55))
    // Follow the trigger handle down with the trunk. While the camera
    // is still mounted, brace against the load instead of leaning away
    // from the approaching glove. Step back from the two closed boxes.
    pose.reach=Math.max(pose.reach??0,(packing?.34:.24)*reach*(1-turn))
    if(packing)pose.shift=(pose.shift??0)-.048*reach*(1-turn)
    pose.poise=packing?{weight:smooth(7.622,7.947,s.astronaut.workAt)*smooth(.52,.816,turn),da:-0.132,dz:-0.159}
      :{weight:reach*smooth(.5,.83,turn),da:0,dz:0}
    if(packing){
      // Continue the wrist arc from the lever until the hand closes.
      // After set-down withdraw between the case and the extension.
      pose.handArc=turn>.5?{x:.098,y:.024,z:-.02}:{x:.034,y:-.062,z:-.082}
    }
    const carry=reach*(1-smooth(.165,.756,turn))
    pose.reach+=(packing?.103:.409)*carry
    pose.shift=(pose.shift??0)+(packing?-.052:.021)*carry
    pose.trunkYaw=(pose.trunkYaw??0)+(packing?-.208:.206)*carry
    const route=railPath(table,chestMount(chestOf(actor)),turn,packing)
    const path=moving?presentCamera(actor.control!.bench,route,table,turn):route
    // Keep a measured grip until the shoe is in the rail. The hand
    // can lag its path, particularly on entry part-way through a lift.
    const grip=item?.joints[0].holding
    const seating=packing&&q<.26&&grip
    cameraHand(actor,path,seating?1:reach)
    if(moving)pose.fitGripRight=true
    if(seating)pose.gripRight=1
    else if(packing&&q>.02&&q<.26)pose.gripRight=.09+.91*smooth(.183,.233,q)
    if(packing&&q>.78&&q<.918)pose.gripRight=.071+.929*(1-smooth(.78,.845,q))
    if(carry>0)pose.palmRight=V(1,0,.203-(packing?.586:.706)*carry).normalize().transformDirection(actor.frame)
    pose.camera={mount:packing?smooth(.79,.8,q):smooth(.76,.8,q),held:packing?smooth(.185,.2,q):smooth(.2,.21,q),turn:0,hand:-1,other:path,magazine:true}
    return true
  }
  if(other){
    const {alone,mounted}=given?progress(s,actor,q):byClock
    const reach=at(q,0,.2,given?mounted:.84,1),turn=given?smooth(alone,alone+carried,q):smooth(.26,.74,q)
    braceCamera(actor,reach*turn)
    const worn=chestMount(chestOf(actor))
    const path=between(other,worn,turn)
    if(given){
      // Bring the clip past the controller, then settle onto the slide. Not before it is near his own
      // chest: further out the pilot's hoses are in the way, and they pulled the camera out of his glove.
      path.setPosition(origin(path).addScaledVector(V(0,0,1).transformDirection(worn),pastController*turn*turn*(1-turn)))
      if(turn===1)pose.handArc=drawBack
    }
    cameraHand(actor,path,reach,!given)
    // Until his glove is on it, the camera is the pilot's to draw.
    if(given&&!taken(s,actor,q))return true
    const held=given?1:smooth(...handOver.commander,q)
    pose.camera={mount:given?smooth(alone+seating[0],alone+seating[1],q):smooth(.68,.84,q),held,turn:given?0:turn,hand:given?1:-1,other:given?path:other,magazine:true}
    return true
  }
  pose.camera={mount:1,held:0,turn:1,hand:-1,magazine:true}
  const a=s.astronaut
  inspectionPhoto(s,actor,false)
  const up=posing(s)?cameraUp(a.tripAt):a.work===job.flag&&!a.staging?leadPhoto(a.workAt):0
  if(up>0){
    braceCamera(actor,up)
    const body=chestMount(chestOf(actor))
    pose.right=pose.left=undefined;pose.reachRight=pose.reachLeft=0
    cameraHand(actor,body,up)
    cameraHand(actor,body,up,false)
  }
  return true
}
const earliestCatch=9 // s: the camera is over its rail
export function filmTransfer(s:State,f:Frame,table:Matrix4,bulk:Matrix4,documented:Matrix4,actor?:Actor,buddy?:Actor){
  if(s.astronaut.legacyTransfer)return
  const travel=phase(s,job.board),prep=phase(s,job.seal)
  const holder=cameraOnTable(table)
  const away=wearCamera(s,holder,actor)
  const magazine=child(holder,0,0,-magazineBehind)
  // One camera: on the table, or with whichever of them has it.
  const pilotHas=pilotCamera(s,holder,buddy)
  if(!away&&!pilotHas)f.draw('filmBody',holder)
  const existing=actor?.control?.bench.items.get('magazine')
  // A direct link needs one initial condition. The live workpiece
  // thereafter supplies both the draw and the Director's target.
  const restore=!existing&&actor?.control&&travel>=magazineOff&&travel<recoverFilm+1.369
  const drop=restore?droppedBack(s,travel-magazineOff,dt=>{
    const held=child(poseAt(place(s.descent,firstStand)).multiply(Y(faceLM)),-.011,1.148,.514)
    return transferBox(s,magazineOff+dt-pilotInside,held,true)
  }):undefined
  const back=existing?.frame??drop?.frame??initialBack(s,magazine,table,bulk,documented,prep,travel,actor)
  if(actor&&travel>0)walkToMagazine(s,actor,travel,drop?.frame)
  const ready=at(prep,9.893,10.577,11.628,12.106)
  let withdrawing=false
  const hand=actor?.control?.hands[0]?.limbs[0]
  // The shoe can catch early. The hand still has to back out of the trigger
  // handle there, or it would drop to his side, behind the table's edge.
  if(!away&&actor?.control&&!existing&&prep>=earliestCatch&&hand&&'shaft' in hand&&hand.shaft&&hand.curl>0.09){
    withdrawing=true
    // Open the trigger hand along its measured withdrawal line.
    const u=actor.control.bench.dt
    cameraHand(actor,holder,1)
    actor.pose.gripRight=Math.max(.09,hand.curl-7.1*u)
    actor.pose.fitGripRight=true
    const a=origin(hand.glove).sub(actor.pose.right!).normalize()
    actor.pose.right!.addScaledVector(a,0.054*(1-hand.curl))
  }
  const seated=!actor?.pose.camera?.held
  if(actor&&!actor.control&&seated&&prep>=9.535&&prep<10.577){
    // Static previews have no preceding hand state.
    const pose=actor.pose
    const clear=smooth(9.575,9.98,prep)
    const seat=smooth(9.98,10.577,prep)
    const path=pos(holder,-0.096*clear*(1-seat),-.174-0.047*clear+(.181-(-0.047))*seat,
      .017-0.217*clear+(-.145-(-0.217))*seat)
    const parts=cameraParts(holder)
    ;(pose.rightPanels??=[]).push(parts.box,parts.shoe,parts.back,parts.trigger)
    pose.right=path
    pose.reachRight=1
    pose.rightAxis=V(-Math.sin(seat*Math.PI/2),-Math.cos(seat*Math.PI/2),0).transformDirection(holder)
    pose.signedRight=true
    pose.radiusRight=.022+.02*seat
    pose.gripRight=.071+.929*(1-smooth(9.535,9.63,prep)+smooth(10.445,10.577,prep))
    pose.reach=.443+.04*seat
    pose.shift=-.10+.002*seat
    pose.trunkYaw=-.208*(1-seat)
    pose.neckPitch=.216*seat
  }else if(actor&&ready>0){
    const cross=at(prep,10.551,10.979,11.625,12.006)
    actor.pose.handArc={x:-.015,y:.107,z:-.125}
    actor.pose.axisWeight=7.3+248.7*cross
    actor.pose.trunkYaw=-.156*cross
    actor.pose.reach=.483*ready-.173*cross
    actor.pose.neckPitch=.216*ready
    actor.pose.shift=-.098*ready+.192*cross
    if(!actor.control)grasp(actor,true,back,[0,.007,-.043],V(1,0,0),ready,.042)
  }
  // The shoe can catch earlier or later on different approaches.
  // Bound the change of posture at release, including the free arm.
  if(actor?.control&&prep>=8.45&&prep<13.8){
    const {bench}=actor.control,{pose}=actor
    const upright=bench.keep('bench posture',()=>({
      reach:pose.reach??0,shift:pose.shift??0,trunkYaw:pose.trunkYaw??0,neckPitch:pose.neckPitch??0
    }))
    for(const key of ['reach','shift','trunkYaw','neckPitch'] as const){
      const target=pose[key]??0
      if(!away){
        const limit=bench.dt*(key==='shift'?0.4:1.43)
        const delta=target-upright[key]
        upright[key]+=clamp(delta,-limit,limit)
        pose[key]=upright[key]
      }else upright[key]=target
    }
  }
  let hit=-1
  if(travel>=magazineOff){
    if(!actor?.control){
      hit=filmFall(s,travel-magazineOff).hit
      impactDust(f,origin(back),hit)
    }
    const u=travel-recoverFilm,v=travel-lockFilm
    if(actor?.control&&u>=0&&v<1.3)actor.pose.rail=false
    const kneel=at(u,.02,1.291,1.813,3.235)
    const grip=at(travel,recoverFilm+.178,recoverFilm+1.318,lockFilm+.671,lockFilm+1.134)
    const fasten=smooth(-.594,.642,v)
    if(actor&&(grip>0||kneel>0)){
      const {pose}=actor
      pose.reach=2.093*kneel+.383*fasten*grip
      pose.shift=.035*kneel
      pose.crouch=.97*kneel
      pose.neckPitch=.473*kneel+.158*grip
      pose.trunkYaw=-.164*kneel
      pose.look=-.286*kneel
      if(!actor.control){
        grasp(actor,true,back,[0,.016,-.045],V(1,0,0),grip,.043)
        pose.gripRight=.198+.802*smooth(1.26,1.459,u)
      }
      if(kneel>0){
        const {x,z,floor}=s.descent
        const brace=child(surfaceFrame(x,floor,z),-access.railHalfWidth,.891,access.railBaseZ-(.891-access.railBase)*access.railSlope)
        const axis=V(0,1,-access.railSlope)
        const tip=(y:number)=>pos(brace,0,y,-y*access.railSlope)
        pose.axisWeightLeft=85
        pose.shaftLeft={a:tip(access.railBase-.891),b:tip(access.porchY-access.railEndGap-.891),r:.022}
        grasp(actor,false,brace,[0,0,0],axis,kneel,.022)
        pose.gripLeft=.14+.8*smooth(.79,1,kneel)
      }
    }
  }
  if(away||pilotHas)return {back,holder,hit}
  if(actor?.control&&!withdrawing&&prep>=9.535){
    if(!existing&&travel>=magazineOff)hit=drop?.hit??filmFall(s,travel-magazineOff).hit
    const film={back,holder,hit}
    const seed=!existing?{
      frame:back,
      stand:prep<=10.611?{key:'back',at:magazine}:prep>=11.617&&travel<magazineOff?{key:'first',at:attached(bulk)}
        :travel>=lockFilm+.642?{key:'second',at:attached(documented)}:undefined,
      spin:drop?.spin,velocity:drop?.velocity??(travel>=magazineOff&&hit<0?V(0,-MOON_G*(travel-magazineOff),0):undefined)
    }:undefined
    steerMagazine(actor,film,prep,travel,bulk,documented,seed)
    return film
  }
  // The hook is captive to the film back (ALSJ 111:27:05). Its ring
  // remains on the case when the unlocked gate opens during the haul.
  const unseat=at(prep,11.006,11.426,11.641,12.012)
  const slip=at(travel,magazineOff-.196,magazineOff,magazineOff+.243,magazineOff+.499)
  const fasten=at(travel,lockFilm-.128,lockFilm+.235,lockFilm+.587,lockFilm+.722)
  const lock=smooth(lockFilm+.726,lockFilm+.94,travel)
  drawMagazine(f,back,unseat+slip+fasten,lock,travel>magazineOff+.9?.723:1)
  return {back,holder,hit}
}

// For still previews and direct entry with no previous physics state.
// A live lift or fall never samples this interpolation.
// So far in front of its seat on the case the hand carries the magazine up to it, m, as measured
// in a run without a break.
const wallRoom=.06
function initialBack(s:State,magazine:Matrix4,table:Matrix4,bulk:Matrix4,documented:Matrix4,prep:number,travel:number,actor?:Actor){
  if(travel>=magazineOff){
    const fall=filmFall(s,travel-magazineOff)
    const u=travel-recoverFilm,v=travel-lockFilm
    const lift=smooth(1.369,3.279,u)
    const fasten=smooth(-.594,.642,v)
    if(v>.65)return attached(documented)
    if(!actor||!lift)return fall.turn
    const frame=actor.frame
    let back=fall.turn
    const hand=child(frame,-.348,1.036,.357,.11,-.116,-.078)
    back=between(back,hand,lift,.06)
    // Lead the magazine outboard as the torso straightens. Keeping
    // it tight against the suit would force the elbow past its stop.
    back.setPosition(origin(back).addScaledVector(V(-.073,-.067,.096).applyMatrix4(frame).sub(origin(frame)),4*lift*(1-lift)))
    const seat=origin(attached(documented))
    back=between(back,attached(documented),fasten,.081)
    // He walks up to the case with it. Until it is over the rim, keep it in front of the wall.
    const way=origin(back).sub(seat),out=V(0,0,-1).transformDirection(documented)
    const inside=wallRoom*(1-fasten)-way.dot(out),here=1-smooth(.3,.45,way.length())
    if(inside>0)back.setPosition(origin(back).addScaledVector(out,inside*here))
    return back
  }
  const transfer=smooth(10.611,11.617,prep)
  let back=between(magazine,attached(bulk),transfer,.184)
  // The exposed back must first clear the catch and front rim.
  const pull=.118*4*transfer*(1-transfer)
  back.setPosition(origin(back).addScaledVector(V(0,0,-1).transformDirection(table),pull))
  return back
}
