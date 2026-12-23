import {cableRadius,trackOnSoil} from '../flight/tvLine.ts'
import {Quaternion,type Matrix4,type Vector3} from 'three'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {atCable,carryLift,deployingTv,offBay,onHead,pilotTv,pulling,tripodPlace,tv,tvSeconds,tvStage,tvTime} from '../flight/tvDeploy.ts'
import {M,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {between,grasp,origin,pos,type Actor} from './fieldKit.ts'
import {holdStaff} from './flagCarrier.ts'
import {block,drum,locate} from './contactGeometry.ts'
import {withBody,chestOf} from './carried.ts'

// The television camera, its tripod and its cable while the commander sets
// them up (flight/tvDeploy.ts has the record), and his and the pilot's
// gloves on them. The tripod is a mast with three short legs near its foot
// (AS11-40-5907; training photograph S69-33922); the legs fold up along
// the mast for stowage (S69-31569). Dimensions are estimates (models/
// equipment.mjs). The camera's lens points to the right of the man who
// holds the tripod, as in S69-33922.
export const mastTop=1,legHinge=.22,legLength=.4,legOpen=2.158,legRadius=.03
const tvDepth=.086
export const caseEnd=.1345,frontGrip=caseEnd+.022,plugGrip=-caseEnd-.013
export const tvParts=[
  block(.0825,.043,caseEnd),drum(.034,.027,M(0,-.004,caseEnd+.027).multiply(X(Math.PI/2))),
  drum(.013,.011,M(0,-.01,-caseEnd-.01).multiply(X(Math.PI/2)))
]
/** The camera's centre above the tripod's feet. */
export const cameraHeight=mastTop+tvDepth/2
// On the bay's front face, along the table, below the camera's bin (ours).
const stowed={x:-.42,y:.15,z:-.32}
// Held in front of him at about chest height while he turns it over.
const heldCamera={y:1.029,z:.568}
const pinPull=.05 // m
const followShoulders=.5
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))

export type TvRig={camera:Matrix4,mesa:Matrix4,tripod:Matrix4,legs:number[],cable:Vector3[],at:number}
const rigs=new WeakMap<State,TvRig>()
/** This frame's rig, once equipment() has posed the crew with it. */
export const lastRig=(s:State)=>{
  const r=rigs.get(s)
  return r&&r.at===s.age?r:undefined
}

/** The tripod's frame: feet at y=0, mast up +y, lens along +z. */
function tripodFrame(s:State,u:number,actor?:Actor){
  const d=s.descent,p=tripodPlace(u)
  const x=d.x+p.x,z=d.z+p.z
  const base=M(x,ground(x,z)+p.lift,z).multiply(Y(p.yaw))
  // Stand level on uneven ground. Start with the downhill strut
  // extended to the stop. The uphill struts stop on the ground.
  if(u>=tv.legs[1]&&p.lift<carryLift){
    const down=1-smooth(.005,carryLift,p.lift)
    const height=Math.min(...[0,1,2].map(i=>{
      const foot=pos(legFrame(base,i,1),0,legLength-.006,0)
      return ground(foot.x,foot.z)+soleDepth(1)+p.lift-foot.y
    }))
    base.elements[13]+=height*down
  }
  const stage=tvStage(s.astronaut)
  if(stage.tripod!=='hand'||!actor)return base
  // Held, it goes with his shoulders, and the top-heavy mast rocks a
  // little with each stride: the swinging picture Houston saw.
  const g=s.astronaut.feet,stride=smooth(.05,.4,g?.speed??0),phase=g?.phase??0
  const rocked=base.multiply(X(.03*stride*Math.sin(2*phase))).multiply(Z(.035*stride*Math.sin(phase)))
  // Only part of the shoulders' motion: the solved trunk gives a sharp
  // shift at each footfall that the arms take up.
  return withBody(actor,rocked,0,followShoulders*smooth(...tv.out,u)*
    Math.min(1-smooth(tv.place[0]+.4,tv.place[1]-.4,u)+smooth(tv.pickUp[0]+.6,tv.pickUp[1],u),1-smooth(...tv.down,u)))
}
function stowedFrame(bay:Matrix4){
  // Mast along the table, away from the ladder; lens side out of the bay.
  return child(bay,stowed.x,stowed.y,stowed.z).multiply(Z(-Math.PI/2))
}
/** The three legs: folded up along the mast (0) to standing (1). */
function legs(u:number){
  return [0,1,2].map(i=>smooth(tv.legs[0]+.5*i,tv.legs[0]+.5*i+1,u))
}
export function soleDepth(open:number){
  // Support of the 32 mm footpad in the downward direction.
  const angle=legOpen*open
  return .016*Math.abs(Math.sin(angle))+.006*Math.abs(Math.cos(angle))
}
export function legFrame(tripod:Matrix4,i:number,open:number){
  return child(tripod,0,legHinge,0,0,Math.PI/2+i*2*Math.PI/3).multiply(M(0,0,legRadius)).multiply(X(legOpen*open))
}

/** Frames of camera and tripod, the cable, and the crew's hands on them.
 * Without actors (as on the ascent) the nominal frames are used. */
export function tvRig(s:State,bay:Matrix4,mesa:Matrix4,exit:Vector3,actor?:Actor,buddy?:Actor):TvRig{
  const a=s.astronaut,u=tvTime(a),stage=tvStage(a),active=deployingTv(a)
  const stand=stage.tripod==='stowed'?undefined:tripodFrame(s,u,active?actor:undefined)
  const store=stowedFrame(bay)
  let tripod=stand??store
  if(stand&&u<tv.out[1]){
    // Turn about the two palms. Rotating about the feet would throw
    // the mast through the case even on a perfectly straight pull.
    const q=smooth(tv.out[0]+.2,tv.out[1],u)
    const mid=.781
    tripod=between(child(store,0,mid,0),child(stand,0,mid,0),q,-.119)
      .multiply(M(0,-mid))
  }
  const legsOpen=legs(u)
  if(u>=tv.legs[1])for(let i=0;i<3;i++){
    const gap=(v:number)=>{
      const foot=pos(legFrame(tripod,i,v),0,legLength-.006,0)
      return foot.y-ground(foot.x,foot.z)-soleDepth(v)
    }
    if(gap(1)>=-.0001)continue
    let lo=.5,hi=1
    for(let j=0;j<12;j++){
      const mid=.5*(lo+hi)
      if(gap(mid)<0)hi=mid
      else lo=mid
    }
    legsOpen[i]=lo
  }
  const onTop=child(tripod,0,cameraHeight,0)
  let camera=mesa
  const lead=active?actor:undefined
  if(stage.camera!=='bay'||u>=tv.lift[0]){
    // Held at the two ends, lens to his right: off the support, turned
    // over between the palms about the lens's own axis, so that his
    // gloves keep their set, then onto the tripod head.
    const me=lead?.frame??M(s.descent.x+a.x,ground(s.descent.x+a.x,s.descent.z+a.z),s.descent.z+a.z).multiply(Y(a.heading))
    const turned=Math.PI*(1-smooth(...tv.over,u))
    const held=child(me,0,heldCamera.y-.075*hold(u,15.92,16.354,17.103,17.59)+.144*smooth(17.21,17.971,u),heldCamera.z-.089*smooth(17.055,17.549,u),0,-Math.PI/2,turned)
    const lift=smooth(offBay,tv.lift[1],u)
    const lifted=between(mesa,held,lift,.04)
    // Lower it beyond the end of the chest lens before drawing it in.
    const clear=V(0,0,1).transformDirection(me).multiplyScalar(.112*4*lift*(1-lift))
    lifted.setPosition(origin(lifted).add(clear))
    camera=u<tv.over[0]?lifted:held
    if(u>=tv.mount[0])camera=between(held,onTop,smooth(tv.mount[0],onHead,u),.014)
    if(stage.camera==='tripod')camera=onTop
  }
  if(active&&!a.windAt){release(actor,u);release(buddy,u)}
  if(lead)commanderHands(s,u,lead,tripod,camera,mesa)
  const cable=cablePath(s,u,exit,camera,stage.camera,active?buddy:undefined)
  const rig={camera,mesa,tripod,legs:legsOpen,cable,at:s.age}
  rigs.set(s,rig)
  return rig
}

/** Where the feet of the folded legs lie against the mast. */
export const foldedFeet=legHinge+legLength
/** His lower glove goes round the folded feet and the mast together and holds the legs shut. It is
 * where they come free that he slides it up the mast. An estimate: the record has only the words
 * for taking the tripod out. */
const round=.02,undo=[tv.legs[0]-.1,tv.legs[0]+.6] as const
/** 1 while it holds the legs. */
export const legsHeld=(u:number)=>1-smooth(undo[0],undo[1],u)
/** What each glove is round: a bare mast, or the mast and three feet, m. */
export const mastRadius=(u:number)=>[mix(.012,.044,legsHeld(u)),.012] as const
export function mastHeights(u:number){
  const up=clamp(tripodPlace(u).lift/carryLift)
  const high=mastTop-mix(.082,.117,up),bare=mastTop-mix(.211,.275,up)
  const low=mix(bare,foldedFeet-round,legsHeld(u))
  if(u>tv.look[0]+.6)return [.918,.776] as const
  return u<tv.toCamera[0]?[low,high] as const:[high,low] as const
}

function commanderHands(s:State,u:number,actor:Actor,tripod:Matrix4,camera:Matrix4,mesa:Matrix4){
  const {pose}=actor
  // Both gloves on the mast: lifting it out, opening it, setting it down;
  // carrying it out; turning and aiming it.
  const mast=Math.max(hold(u,tv.reach[0],tv.reach[1],tv.place[1]-.331,tv.place[1]+.09),
    hold(u,tv.pickUp[0]-.452,tv.pickUp[0]+.121,tv.down[1]+.025,tv.down[1]+.48),
    hold(u,tv.aim[0]-.452,tv.aim[0]+.004,tv.back[0]-1.4,tv.back[0]-.6))
  if(mast>0){
    // Held up to carry, the hands are well apart on the mast; standing on
    // the soil, both high on it, under the head, to turn and aim it.
    const up=clamp(tripodPlace(u).lift/carryLift)
    const [right,left]=mastHeights(u)
    const [bundle,bare]=mastRadius(u)
    holdStaff(actor,true,tripod,right,mast,bundle)
    holdStaff(actor,false,tripod,left,mast,bare)
    pose.gripRight=pose.gripLeft=.103+.813*smooth(.874,1,mast)
    pose.crouch=(pose.crouch??0)+.12*mast*(1-up)
  }
  // He leans in to reach the tripod in the bay.
  pose.reach=(pose.reach??0)+.22*hold(u,tv.reach[0],tv.reach[1],tv.out[0]+.6,tv.out[1])
  // The left glove on the pins at the back of the support, then both
  // gloves on the ends of the camera, until it sits on the head.
  const pins=hold(u,tv.pins[0]-.41,tv.pins[0]+.088,tv.pins[0]+.553,tv.pins[0]+.926)
  if(pins>0){
    const pull=pinPull*smooth(tv.pins[0]+.17,tv.pins[0]+.518,u)
    pose.axisWeight=41
    grasp(actor,false,mesa,[0,.02,-caseEnd-.02-pull],V(1,0,0),pins,.008)
    pose.gripLeft=.94*pins
  }
  const body=hold(u,tv.pins[1]-.538,tv.lift[0]+.033,onHead+.115,onHead+.613)
  if(body>0){
    grasp(actor,true,camera,[0,-.004,frontGrip],V(0,0,1),body,.034)
    grasp(actor,false,camera,[0,-.01,plugGrip],V(0,0,1),body,.015)
    pose.gripRight=pose.gripLeft=.099+.828*smooth(.89,.999,body)
  }
  // A look at the camera's temperature label, and at the small crater.
  pose.neckPitch=(pose.neckPitch??0)+.25*hold(u,tv.temperature[0],tv.temperature[0]+.3,tv.temperature[1],tv.temperature[1]+.4)+.35*hold(u,tv.crater[0],tv.crater[0]+.5,tv.crater[1]-.4,tv.crater[1])
  pose.reach=(pose.reach??0)+.12*Math.max(body,pins)*(1-hold(u,14.362,15.414,16.96,17.392))
  // A standing tripod still occupies space as he lets go, walks
  // round it and takes hold again. Keep the same clearance solve
  // between grips, weighted by distance from the control unit.
  const target=origin(camera).applyMatrix4(actor.frame.clone().invert())
  const room=u<onHead?0:smooth(.495,.208,Math.hypot(target.x,target.z-.362))
  if(mast||body||room){
    const head=(!!mast||!!room)&&u>=onHead
    const [right,left]=mastHeights(u)
    const r=pose.right??pos(tripod,0,right,0)
    const l=pose.left??pos(tripod,0,left,0)
    if(head||body){
      const guards=pose.guards??=[]
      guards.push({a:pos(camera,0,0,-caseEnd),b:pos(camera,0,0,caseEnd),r:head?.064:.057,solid:head,rigid:true})
      const barriers=tvParts.map(p=>locate(p,camera))
      pose.facesRight=pose.facesLeft=barriers
    }
    const w=Math.max(mast,body*smooth(offBay,tv.lift[1],u),room)
    const near=Math.min(r.y,l.y)-actor.frame.elements[13]
    const low=smooth(1.009,.688,near)
    const free=smooth(.21,.98,w)
    pose.crouch=(pose.crouch??0)+(.298+.674*low)*free
    pose.sharedLoad=w
    pose.axisWeight=body?39:23
    // Move the hips and bend the knees before solving either arm.
    // Keep the hands within reach of the protracted shoulders and
    // below the data camera. The upper grip needs room for its cuff
    // and the TV head itself must clear the front of the lens. Recheck
    // after the foot constraints have limited each change of stance.
    const poise=pose.poise={weight:free,dz:0,da:-.344*free-.008*low}
    for(let i=0;i<6;i++){
      const inv=chestOf(actor).invert()
      const a=r.clone().applyMatrix4(inv),b=l.clone().applyMatrix4(inv)
      const hi=Math.max(a.y,b.y)
      const centre=(a.x+b.x)*.5
      pose.shift=clamp((pose.shift??0)+free*.78*(centre-clamp((a.y-b.y)*.117,-.022,.022)),-.097,.097)
      const stretch=Math.max(Math.hypot(a.x+.215,a.y-.529,a.z-.058),Math.hypot(b.x-.215,b.y-.529,b.z-.058))
      const z=.573+.055*smooth(.28,.46,hi)-.028*low
      const top=origin(camera).applyMatrix4(inv)
      const keep=head?.596+.051*smooth(.394,.505,top.y)-top.z:-1
      const correction=Math.min(Math.max(keep,z-.5*(a.z+b.z)),1.15*(.724-stretch)+.27*(1-mast)*room)
      const rise=(mast+.73*(1-mast)*room)*clamp((.18-Math.min(a.y,b.y))*1.26,-.045,.101)
      const next=poise.dz-correction*.87-.31*rise
      poise.dz=clamp(next,-.174,.084)
      poise.da=clamp(poise.da+rise+1.73*(next-poise.dz),-.56,.014)
    }
  }
}

/** The pilot's gloves, hand over hand on the cable at the bay: each draws
 * it out of the stowage towards his waist, lets go and reaches back. */
export const outlet=V(.68,-.218,.738).normalize()
export const fairlead=.083

function pilotHands(u:number,buddy:Actor,exit:Vector3){
  const w=pulling(u)
  if(w<=0)return []
  const hands:{p:Vector3,w:number}[]=[]
  for(const right of [true,false]){
    const t=(u-pilotTv.pull[0]+(right?0:1.5)+3)%3
    const back=smooth(1.54,2.892,t)
    const stroke=smooth(.538,1.443,t)*(1-back)
    const g=hold(t,.032,.283,1.143,1.49)*w
    // Both hands close on the same part of the line as it emerges.
    // Return outside the other forearm. Pull only after finger closure.
    const side=(right?-1:1)*(.074*stroke+.193*Math.sin(Math.PI*back))
    const p=exit.clone().addScaledVector(outlet,.083+.173*stroke)
      .add(V(-outlet.z*side,.357*stroke,outlet.x*side))
    const line=p.clone().sub(exit).normalize()
    grasp(buddy,right,M().setPosition(p),[0,0,0],line,w,.007)
    buddy.pose[right?'gripRight':'gripLeft']=.082+.89*g
    hands.push({p,w:g})
  }
  const p=buddy.pose
  p.axisWeight=46
  p.crouch=(p.crouch??0)+.462*w
  p.reach=(p.reach??0)+.214*w
  p.neckPitch=(p.neckPitch??0)+.25*w
  return hands
}
/** What the job's own frozen pose had in the hands lets go as the scene
 * begins and takes hold again as it ends. */
function release(actor:Actor|undefined,u:number){
  if(!actor)return
  const keep=1-smooth(0,.6,u)*(1-smooth(tvSeconds-.8,tvSeconds,u))
  const p=actor.pose
  if(keep<=0){
    for(const k of ['right','left','rightAxis','leftAxis','reachRight','reachLeft','radiusRight','radiusLeft','gripRight','gripLeft',
      'shaftRight','shaftLeft','shaft','palmRight','palmLeft','signedRight','signedLeft','handArc'] as const)delete p[k]
    return
  }
  if(p.reachRight)p.reachRight*=keep
  if(p.reachLeft)p.reachLeft*=keep
}

/** The cable from its stowage on the bay to the camera: the pilot's hands,
 * the slack on the soil, the track of the carry and up to the camera. */
function cablePath(s:State,u:number,exit:Vector3,camera:Matrix4,where:string,buddy?:Actor):Vector3[]{
  const plug=pos(camera,0,0,-caseEnd-.015)
  const nodes=trackOnSoil(s,u,exit,plug)
  const pile=nodes[0]
  nodes.push(plug)
  const hands=buddy?pilotHands(u,buddy,exit):[]
  const held=hands.filter(h=>h.w>0).sort((a,b)=>a.p.distanceTo(exit)-b.p.distanceTo(exit))
  const path=[exit,...held.map(h=>exit.clone().lerp(pile,clamp(h.p.distanceTo(exit)/exit.distanceTo(pile))).lerp(h.p,h.w)),...nodes]
  const line=s.astronaut.wire?.line
  if(line){
    const moving=[]
    for(let j=3;j<line.p.length;j+=3)moving.push(V().fromArray(line.p,j))
    return [exit,...moving,...path.slice(line.join+1)]
  }
  void atCable
  // It comes out of its stowage as the pilot first pulls on it.
  const grow=smooth(pilotTv.pull[0],pilotTv.pull[0]+1.2,u)
  void where
  return grow<1?path.map(p=>exit.clone().lerp(p,grow)):path
}

/** Draw camera, tripod and cable from the rig. */
export function drawTv(f:{draw:(id:never,m:Matrix4)=>void},s:State,rig:TvRig){
  const draw=(id:string,m:Matrix4)=>f.draw(id as never,m)
  const u=tvTime(s.astronaut)
  draw('tvCamera',rig.camera)
  draw('tvTripod',rig.tripod)
  for(let i=0;i<3;i++)draw('tvTripodLeg',legFrame(rig.tripod,i,rig.legs[i]))
  if(u>=pilotTv.pull[0])for(let i=1;i<rig.cable.length;i++)span(draw,rig.cable[i-1],rig.cable[i])
}
function span(draw:(id:string,m:Matrix4)=>void,a:Vector3,b:Vector3){
  const offset=b.clone().sub(a),length=offset.length()
  if(length<.0001)return
  const turn=new Quaternion().setFromUnitVectors(V(0,1,0),offset.normalize())
  draw('cable',M().makeRotationFromQuaternion(turn).setPosition(a.clone().lerp(b,.5)).scale(V(cableRadius,length,cableRadius)))
}
export {offBay,onHead,carryLift}
