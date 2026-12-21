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
import {withBody} from './carried.ts'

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

export function mastHeights(u:number){
  const up=clamp(tripodPlace(u).lift/carryLift)
  const high=mastTop-mix(.082,.117,up),low=mastTop-mix(.23,.318,up)
  if(u>tv.look[0]+.6)return [.908,.73] as const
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
    holdStaff(actor,true,tripod,right,mast,.012)
    holdStaff(actor,false,tripod,left,mast,.012)
    pose.gripRight=pose.gripLeft=.103+.813*smooth(.874,1,mast)
    pose.crouch=(pose.crouch??0)+.12*mast*(1-up)
  }
  // The mast passes just to his right. Turn the chest to keep the
  // projection of the data camera to one side of it and its head.
  const moving=hold(u,19.54,20.377,56.872,57.927)
  const separate=Math.max(hold(u,1.421,2.384,6.976,7.637),
    hold(u,16.834,17.582,56.902,57.627),hold(u,59.359,59.918,80.8,81.7))
  if(separate){
    pose.trunkYaw=.375*separate
    pose.shift=.082*separate
    pose.sharedLoad=moving
    pose.axisWeight=23
    if(moving){
      const turn=hold(u,tv.around[0]-.76,tv.around[0],tv.around[1],tv.around[1]+.32)
      pose.poise={weight:moving,dz:-.03+.015*turn,da:.114-.045*turn}
      pose.crouch=(pose.crouch??0)+.214*moving
    }
  }
  const set=hold(u,2.32,3.75,7.245,8.023)
  const seat=hold(u,16.687,17.409,19.529,20.294)
  if(set||seat){
    const w=Math.max(set,seat)
    pose.shift=(pose.shift??0)-.03*set-.072*seat
    pose.trunkYaw=(pose.trunkYaw??0)-.099*set+.322*seat
    pose.poise={weight:w,dz:set?.016:-.005,da:set?.127*(1-smooth(6.05,6.706,u)):-.188}
    pose.crouch=(pose.crouch??0)+.127*set*(1-smooth(5.94,6.89,u))+.036*seat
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
    pose.facesRight=pose.facesLeft=tvParts.map(p=>locate(p,camera))
    pose.axisWeight=39
  }
  // A look at the camera's temperature label, and at the small crater.
  pose.neckPitch=(pose.neckPitch??0)+.25*hold(u,tv.temperature[0],tv.temperature[0]+.3,tv.temperature[1],tv.temperature[1]+.4)+.35*hold(u,tv.crater[0],tv.crater[0]+.5,tv.crater[1]-.4,tv.crater[1])
  pose.reach=(pose.reach??0)+.12*Math.max(body,pins)*(1-hold(u,14.362,15.414,16.96,17.392))
  // He crouches a little to stand it on the soil and to pick it up.
  pose.crouch=(pose.crouch??0)+.18*hold(u,tv.place[1]-1.2,tv.place[1]-.6,tv.place[1]-.3,tv.place[1]+.3)
  // Keep the load clear of the control unit through both changes
  // of height, and turn from the waist when looking down the lens.
  const lift=hold(u,19.571,20.415,21.199,21.712)
  const land=hold(u,56.234,56.736,57.296,57.94)
  const pan=hold(u,58.927,59.519,80.914,81.752)
  if(lift||land||pan){
    const q=Math.max(lift,land,pan)
    const move=pose.poise??{da:0,dz:0,weight:0}
    pose.shift=mix(pose.shift??0,lift?.07:land?.01:.017,q)
    pose.trunkYaw=mix(pose.trunkYaw??0,lift?.359:land?.345:-.585,q)
    pose.crouch=mix(pose.crouch??0,lift?.338:land?.475:.475,q)
    pose.sharedLoad=Math.max(pose.sharedLoad??0,q)
    // Follow the actual head down the slope. Take up the height
    // difference at the knees while keeping the shoulder line level.
    const drop=.397*land+.367*pan
    pose.crouch+=drop
    pose.poise={weight:Math.max(move.weight,q),da:mix(move.da,lift?-.027:land?-.173:-.184,q)-.262*drop,dz:mix(move.dz,lift?-.041:land?.035:.083,q)+.055*drop}
  }
  // Turn and draw the left elbow around the trigger of the chest camera.
  const clear=(w:number,x:number,yaw:number,dz:number,da:number,bend:number)=>{
    if(!w)return
    pose.trunkYaw=(pose.trunkYaw??0)+w*yaw
    pose.shift=(pose.shift??0)+w*x
    const p=pose.poise
    pose.poise={weight:Math.max(w,p?.weight??0),da:(p?.da??0)+w*da,dz:(p?.dz??0)+w*dz}
    pose.crouch=(pose.crouch??0)+w*bend
  }
  clear(hold(u,1.16,1.676,2.361,2.998),0,.087,.084,-.138,-.041)
  clear(hold(u,2.361,2.998,5.385,5.967),.015,.006,.022,.105,.049)
  clear(hold(u,5.385,5.967,7.266,7.914),.036,.115,-.004,.058,.077)
  clear(hold(u,16.439,16.963,19.337,19.743),.043,.043,.044,.038,-.055)
  clear(hold(u,5.77,6.02,7.11,7.4),-.002,-.013,.016,-.029,-.013)
  clear(hold(u,16.13,16.48,17.23,17.79),.003,.003,-.006,-.019,.024)
  clear(hold(u,20.96,21.219,21.418,21.85),.038,-.111,-.006,-.047,-.022)
  clear(hold(u,21.13,21.52,51.25,52.55),-.015,.036,.008,-.056,-.008)
  clear(hold(u,21.331,21.564,21.714,21.978),.013,.007,-.015,0,-.011)
  clear(hold(u,22.25,22.85,50.93,52.4),-.003,.013,.007,-.004,-.003)
  clear(hold(u,36.041,37.856,39.81,40.649),-.014,.008,-.004,.02,.013)
  clear(hold(u,52.241,52.957,55.74,56.233),-.005,.01,.005,-.024,-.027)
  clear(hold(u,56.921,57.092,57.284,57.73),-.004,.058,.006,.051,.039)
  clear(hold(u,56.824,57.056,57.251,57.65),.008,-.007,.026,.006,-.019)
  clear(hold(u,64.155,65.778,67.442,69.814),-.032,.035,-.039,.104,.177)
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
