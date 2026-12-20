import {Quaternion,type Matrix4,type Vector3} from 'three'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {along,atCable,carried,carryLift,deployingTv,offBay,onHead,pilotTv,pulling,tripodPlace,tripodStart,tv,tvSeconds,tvStage,tvTime} from '../flight/tvDeploy.ts'
import {M,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {between,grasp,origin,pos,type Actor} from './fieldKit.ts'
import {holdStaff} from './flagCarrier.ts'
import {withBody} from './carried.ts'

// The television camera, its tripod and its cable while the commander sets
// them up (flight/tvDeploy.ts has the record), and his and the pilot's
// gloves on them. The tripod is a mast with three short legs near its foot
// (AS11-40-5907; training photograph S69-33922); the legs fold up along
// the mast for stowage (S69-31569). Dimensions are estimates (models/
// equipment.mjs). The camera's lens points to the right of the man who
// holds the tripod, as in S69-33922.
export const mastTop=1,legHinge=.22,legLength=.4,legOpen=2.158,legRadius=.03
const tvDepth=.086,caseEnd=.1345
/** The camera's centre above the tripod's feet. */
export const cameraHeight=mastTop+tvDepth/2
// On the bay's front face, along the table, below the camera's bin (ours).
const stowed={x:-.42,y:.15,z:-.32}
// Held in front of him at about chest height while he turns it over.
const heldCamera={y:1.18,z:.4}
const pinPull=.05 // m
const followShoulders=.5
// The cable: its radius, how far its loops wander from the line it lies
// along, and their length along it (AS11-40-5872 shows loops; sizes ours).
const cableRadius=.005,loopSide=.06,loopLength=1.3,laid=.25
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))

export type TvRig={camera:Matrix4,tripod:Matrix4,legs:number[],cable:Vector3[],at:number}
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
  const stage=tvStage(s.astronaut)
  if(stage.tripod!=='hand'||!actor)return base
  // Held, it goes with his shoulders, and the top-heavy mast rocks a
  // little with each stride: the swinging picture Houston saw.
  const g=s.astronaut.feet,stride=smooth(.05,.4,g?.speed??0),phase=g?.phase??0
  const rocked=base.multiply(X(.03*stride*Math.sin(2*phase))).multiply(Z(.035*stride*Math.sin(phase)))
  // Only part of the shoulders' motion: the solved trunk gives a sharp
  // shift at each footfall that the arms take up.
  return withBody(actor,rocked,0,followShoulders*smooth(...tv.out,u))
}
function stowedFrame(bay:Matrix4){
  // Mast along the table, away from the ladder; lens side out of the bay.
  return child(bay,stowed.x,stowed.y,stowed.z).multiply(Z(-Math.PI/2))
}
/** The three legs: folded up along the mast (0) to standing (1). */
function legs(u:number){
  return [0,1,2].map(i=>smooth(tv.legs[0]+.5*i,tv.legs[0]+.5*i+1,u))
}
export function legFrame(tripod:Matrix4,i:number,open:number){
  return child(tripod,0,legHinge,0,0,i*2*Math.PI/3).multiply(M(0,0,legRadius)).multiply(X(legOpen*open))
}

/** Frames of camera and tripod, the cable, and the crew's hands on them.
 * Without actors (as on the ascent) the nominal frames are used. */
export function tvRig(s:State,bay:Matrix4,mesa:Matrix4,exit:Vector3,actor?:Actor,buddy?:Actor):TvRig{
  const a=s.astronaut,u=tvTime(a),stage=tvStage(a),active=deployingTv(a)
  const stand=stage.tripod==='stowed'?undefined:tripodFrame(s,u,active?actor:undefined)
  const store=stowedFrame(bay)
  const tripod=stand&&u<tv.out[1]?between(store,stand,smooth(tv.out[0]+.2,tv.out[1],u)):stand??store
  const legsOpen=legs(u)
  const onTop=child(tripod,0,cameraHeight,0)
  let camera=mesa
  const lead=active?actor:undefined
  if(stage.camera!=='bay'||u>=tv.lift[0]){
    // Held at the two ends, lens to his right: off the support, turned
    // over between the palms about the lens's own axis, so that his
    // gloves keep their set, then onto the tripod head.
    const me=lead?.frame??M(s.descent.x+a.x,ground(s.descent.x+a.x,s.descent.z+a.z),s.descent.z+a.z).multiply(Y(a.heading))
    const turned=Math.PI*(1-smooth(...tv.over,u))
    const held=child(me,0,heldCamera.y,heldCamera.z,0,-Math.PI/2,turned)
    const lifted=between(mesa,held,smooth(tv.lift[0]+.1,tv.lift[1],u),.04)
    camera=u<tv.over[0]?lifted:held
    if(u>=tv.mount[0])camera=between(held,onTop,smooth(tv.mount[0],onHead,u),.06)
    if(stage.camera==='tripod')camera=onTop
  }
  if(active){release(actor,u);release(buddy,u)}
  if(lead)commanderHands(s,u,lead,tripod,camera,mesa)
  const cable=cablePath(s,u,exit,camera,stage.camera,active?buddy:undefined)
  const rig={camera,tripod,legs:legsOpen,cable,at:s.age}
  rigs.set(s,rig)
  return rig
}

function commanderHands(s:State,u:number,actor:Actor,tripod:Matrix4,camera:Matrix4,mesa:Matrix4){
  const {pose}=actor
  // Both gloves on the mast: lifting it out, opening it, setting it down;
  // carrying it out; turning and aiming it.
  const mast=Math.max(hold(u,tv.reach[0],tv.reach[1],tv.place[1]-.5,tv.place[1]),
    hold(u,tv.pickUp[0],tv.pickUp[0]+.6,tv.down[1]-.2,tv.down[1]+.3),
    hold(u,tv.aim[0],tv.aim[0]+.5,tv.back[0]-1.4,tv.back[0]-.6))
  if(mast>0){
    // Held up to carry, the hands are well apart on the mast; standing on
    // the soil, both high on it, under the head, to turn and aim it.
    const up=clamp(tripodPlace(u).lift/carryLift)
    holdStaff(actor,true,tripod,mastTop-mix(.05,.1,up),mast,.018)
    holdStaff(actor,false,tripod,mastTop-mix(.2,.38,up),mast,.018)
    pose.gripRight=pose.gripLeft=.85*mast
    pose.crouch=(pose.crouch??0)+.12*mast*(1-up)
  }
  // He leans in to reach the tripod in the bay.
  pose.reach=(pose.reach??0)+.22*hold(u,tv.reach[0],tv.reach[1],tv.out[0]+.6,tv.out[1])
  // The right glove on the pins at the back of the support, then both
  // gloves on the ends of the camera, until it sits on the head.
  const pins=hold(u,tv.pins[0],tv.pins[0]+.4,tv.pins[1]-.2,tv.pins[1]+.2)
  if(pins>0){
    const pull=pinPull*smooth(tv.pins[0]+.4,tv.pins[1]-.3,u)
    grasp(actor,true,mesa,[0,.02,-caseEnd-.02-pull],V(1,0,0),pins,.008)
    pose.gripRight=.7*pins
  }
  const body=hold(u,tv.pins[1]-.3,tv.lift[0],tv.mount[1]-.4,tv.mount[1])
  if(body>0){
    grasp(actor,true,camera,[0,0,caseEnd+.01],V(0,0,1),body,.04)
    grasp(actor,false,camera,[0,0,-caseEnd-.01],V(0,0,1),body,.04)
    pose.gripRight=pose.gripLeft=.5*body
  }
  // A look at the camera's temperature label, and at the small crater.
  pose.neckPitch=(pose.neckPitch??0)+.25*hold(u,tv.temperature[0],tv.temperature[0]+.3,tv.temperature[1],tv.temperature[1]+.4)+.35*hold(u,tv.crater[0],tv.crater[0]+.5,tv.crater[1]-.4,tv.crater[1])
  pose.reach=(pose.reach??0)+.12*Math.max(body,pins)
  // He crouches a little to stand it on the soil and to pick it up.
  pose.crouch=(pose.crouch??0)+.18*Math.max(hold(u,tv.place[1]-1.2,tv.place[1]-.6,tv.place[1]-.3,tv.place[1]+.3),hold(u,tv.pickUp[0]-.2,tv.pickUp[0]+.3,tv.pickUp[1]-.4,tv.pickUp[1]),hold(u,tv.down[0],tv.down[0]+.5,tv.down[1]-.2,tv.down[1]+.4))
}

/** The pilot's gloves, hand over hand on the cable at the bay: each draws
 * it out of the stowage towards his waist, lets go and reaches back. */
function pilotHands(u:number,buddy:Actor,exit:Vector3){
  const w=pulling(u)
  if(w<=0)return []
  // A pull a little over a second, a slow let-go as the cable settles.
  const cycle=3,half=cycle/2
  const me=origin(buddy.frame)
  const toward=V(me.x-exit.x,0,me.z-exit.z).normalize()
  const hands:{p:Vector3,w:number}[]=[]
  for(const right of [true,false]){
    const t=((u-pilotTv.pull[0]+(right?0:half))%cycle+cycle)%cycle
    const q=t<half?smooth(0,half,t):1-smooth(half,cycle,t)
    const g=w*(t<half?hold(t,0,.2,half-.6,half):0)
    const side=(right?-1:1)*.07
    const p=exit.clone().addScaledVector(toward,mix(.06,.26,q)).add(V(-toward.z*side,mix(.05,.32,q),toward.x*side))
    const line=p.clone().sub(exit).normalize()
    grasp(buddy,right,M().lookAt(V(),line,V(0,1,0)).setPosition(p),[0,0,0],V(0,0,1),w,.012)
    buddy.pose[right?'gripRight':'gripLeft']=.85*g
    hands.push({p,w:g})
  }
  buddy.pose.crouch=(buddy.pose.crouch??0)+.3*w
  buddy.pose.reach=(buddy.pose.reach??0)+.2*w
  buddy.pose.neckPitch=(buddy.pose.neckPitch??0)+.25*w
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
  const d=s.descent
  const lay=(x:number,z:number)=>V(x,ground(x,z)+cableRadius,z)
  // Where the slack lies: on the soil beside him, on the way out.
  const out=V(d.x+tripodStart.x-exit.x,0,d.z+tripodStart.z-exit.z).multiplyScalar(.3)
  const pile=lay(exit.x+out.x,exit.z+out.z)
  const plug=pos(camera,0,0,-caseEnd-.015)
  const nodes:Vector3[]=[]
  const reached=u>=tv.carry[0]?carried(u):0
  const track=[tripodStart]
  for(let q=laid;q<reached;q+=laid)track.push(along(q))
  if(u>=tv.carry[0])track.push(along(reached))
  const local=track.map(p=>lay(d.x+p.x,d.z+p.z))
  // Until the camera is on the tripod it lies from the slack to below it,
  // and comes to the tripod's foot as he sets the camera on the head.
  if(u<onHead){
    const under=lay(plug.x,plug.z).lerp(local[0],smooth(tv.mount[0],onHead,u))
    local.splice(0,local.length,lay(under.x,under.z))
  }else{
    const foot=tripodPlace(u)
    local.push(lay(d.x+foot.x,d.z+foot.z))
  }
  // Slack along the ground in gentle loops, fixed to the cable's length.
  const line=[pile,...local]
  let run=0
  nodes.push(line[0])
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],span=a.distanceTo(b),n=Math.max(1,Math.ceil(span/laid))
    const side=V(b.z-a.z,0,a.x-b.x).normalize()
    for(let k=1;k<=n;k++){
      const p=a.clone().lerp(b,k/n),r=run+span*k/n
      // The end at the camera is lifted off the soil, without loops.
      const free=i===line.length-1&&k===n?0:1
      p.addScaledVector(side,free*loopSide*Math.sin(2*Math.PI*r/loopLength))
      p.y=ground(p.x,p.z)+cableRadius
      nodes.push(p)
    }
    run+=span
  }
  nodes.push(plug)
  const hands=buddy?pilotHands(u,buddy,exit):[]
  const held=hands.filter(h=>h.w>0).sort((a,b)=>a.p.distanceTo(exit)-b.p.distanceTo(exit))
  const path=[exit,...held.map(h=>exit.clone().lerp(pile,clamp(h.p.distanceTo(exit)/exit.distanceTo(pile))).lerp(h.p,h.w)),...nodes]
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
