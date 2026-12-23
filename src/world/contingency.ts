import {scuffStop} from '../flight/errands.ts'
import {scuffPose,atWork} from '../flight/mobility.ts'
import {type Matrix4} from 'three'
import {M,V,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {kickAt} from '../flight/operations.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {job,scoopTime,samplerLength,samplerPath,samplerTime,sweepCenters,bites,hoopRadius} from '../flight/fieldwork.ts'
import {ground} from '../flight/terrain.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {earlySoil} from './soilSamples.ts'
import {tubeBetween,block} from './contactGeometry.ts'
import {RigidDrop} from './rigidDrop.ts'
import {loose,type LooseSpec} from './loose.ts'
import type {State} from '../flight/state.ts'
import {between,grasp,origin,phase,place,poseAt,pos,type Actor} from './fieldKit.ts'
import {solvePose,solveTrunk} from './body.ts'
import {withBody} from './carried.ts'
import {thighPocket,fittedThigh,liftSampler,stowBag,holdTab,pocketGuards,pullWeight,releaseHeight} from './thighPocket.ts'
import {pocketDimensions} from '../data/pocket.ts'
import {neck,type Pouch} from '../cloth/pouch.ts'

/** The left glove opens and the folded parts are free, on the clock of this job. */
export const letGo=5.88
// How much further out he holds the bundle to clear the camera on his chest, m. An estimate.
const cameraRoom=.035
// Then he shakes the handle to and fro, so that joints that hang a little bent come straight:
// from when to when on the same clock, how often, and how far, rad. Estimates.
const shake={from:6.7,to:8,turns:1.5,far:.3}
const sweepX=-.223
const sweepZ=.652
const reachFor=(t:number,x:number,y:number,z:number,w:number)=>
  smooth(x,y,t)*(1-smooth(z,w,t))
export const shaftTip=samplerLength-.076
const groundFrame=(s:State,t:number)=>{
  const site=samplerPath(t)
  return poseAt(place(s.descent,site)).multiply(Y(site.heading))
}

function contact(s:State,at:number){
  const p=pos(groundFrame(s,at),sweepX,0,sweepZ)
  p.y=ground(p.x,p.z)
  return p
}
// From the T down, three folding sections and a quick-release collar.
/** `open` is how far each joint has opened, from the grip down: 0 folded, 1 straight. */
export function stick(f:Frame|undefined,grip:Matrix4,open:readonly number[]){
  let pivot=child(grip,0,-.193,0)
  f?.draw('fieldGrip',pivot)
  for(let i=0;i<4;i++){
    const k=i%2?-1:1,h=k*pocketDimensions.foldRadius
    const hinge=child(pivot,0,0,h)
    f?.draw('clevis',hinge)
    // Both segments share a pin. Opposite hinge offsets leave a full
    // tube diameter between each pair of nested sections.
    pivot=hinge.multiply(X(-k*Math.PI*(1-open[i]))).multiply(M(0,i===3?-.076:-.208,-h))
    if(i!==3)f?.draw('fieldStem',pivot)
  }
  return pivot
}
// The journal places the cast-off hoop under the descent stage. The
// film constrains the gesture but cannot give a precise release speed.
// Match the outgoing velocity of a waist-height flick to a free flight.
// Slightly downward: a flatter line with any lift in it met the front
// leg's secondary strut, 1.0 m above the pad's ground, on the way in.
export const flick=[-1.44,-.1,2.52] as const // m/s in the thrower's frame: to his right, up, ahead
let hoop:RigidDrop|undefined
// Keep the central opening and the raised collar for the hand, a
// passing boot, a rock edge or a strut. Mass is an estimate in kg.
const segments=16
const ringPoint=(n:number)=>V(.05*Math.cos(n*2*Math.PI/segments),.05*Math.sin(n*2*Math.PI/segments),0)
export const hoopParts=Array.from({length:segments},(_,i)=>tubeBetween(ringPoint(i),ringPoint(i+1),.0035))
hoopParts.push(block(.0115,.0095,.008,M(0,.058)),tubeBetween(V(0,.066),V(0,.072),.009))
export const ringSpec:LooseSpec={mass:.03,parts:hoopParts,friction:.6,restitution:.1,ccd:true}
export function toss(home:Matrix4,from:Matrix4,release:Matrix4,t:number){
  const pull=child(home,-.344,.93,.297,-1.017,.266,-.232)
  const wind=21.162,end=21.47,span=end-wind
  if(t<wind){
    const q=smooth(20.767,wind,t)
    const ring=between(from,pull,q,.018)
    return ring.setPosition(origin(ring).addScaledVector(V(0,0,1).transformDirection(home),.12*4*q*(1-q)))
  }
  // Journal 109:36:07: a flick of the right hand from waist height, from
  // the north side toward and under the spacecraft. The ring came to rest
  // on the south side, a little nearer the centreline than the secondary
  // struts, "roughly 5.5 meters or, perhaps, a bit less" away. The speed
  // is fitted to that distance, on a line that passes inside the footpad
  // and under the ladder strut and both secondary struts. He stands further out here than the film
  // suggests, so it stops about a metre nearer the centreline than it did.
  const velocity=V(...flick).applyMatrix4(home.clone().setPosition(0,0,0))
  if(t<=end){
    // The last part of the flick is a straight follow-through. It
    // carries the hoop in its intended direction even when finger
    // release falls between two samples of the glove.
    const drive=span-.145
    const u=clamp((t-wind)/drive)
    const turn=between(pull,release,smooth(0,.655,u))
    const reach=origin(release).addScaledVector(velocity,t-end)
    if(u>=1)return turn.setPosition(reach)
    const to=origin(release).addScaledVector(velocity,drive-span)
    const curve=origin(pull).lerp(to,u*u*(3-2*u)).addScaledVector(velocity,drive*u*u*(u-1))
    return turn.setPosition(curve.addScaledVector(V(0,0,1).transformDirection(home),.078*Math.sin(Math.PI*u)**2))
  }
  if(!hoop?.matches(release))hoop=droppedRing(release,velocity,V())
  const flight=hoop
  return loose({key:'samplerRing',spec:ringSpec,age:t-end,frame:u=>flight.at(u)})
}
export function droppedRing(release:Matrix4,velocity:ReturnType<typeof V>,angular:ReturnType<typeof V>){
    const radius=.05,r=.0035
    const hull=[V(0,.08,.009),V(0,.08,-.009)]
    for(let i=0;i<24;i++){
      const a=2*Math.PI*i/24
      for(const z of [-r,r])hull.push(V(radius*Math.cos(a),radius*Math.sin(a),z))
    }
    // Principal moments per mass for the circular hoop. The small
    // attachment collar participates in contact, but its mass is omitted.
    const d=radius*radius*.5+.625*r*r
    return new RigidDrop(release,{center:V(),dimensions:V(),hull,velocity,
      inertia:V(d,d,radius*radius+.75*r*r),angular})
}
// The 16 mm camera loses the shaft just after the pilot kicks it.
// Approximate a pivot in soft soil, then a short frictional slide.
// The planted depth (6–8 inches) comes from the 109:35:43 call.
export const buried=.171
// The fallen handle: a T, and a tube along -y from it, 9 mm in radius
// (fieldStem). Its mass is the game's guess. The script plants and
// slides it first; only then is it loose (loose.ts).
const handleRadius=.012
export const handleSpec:LooseSpec={mass:.4,friction:.7,restitution:.05,ccd:true,
  // The T keeps it from rolling on like a pipe.
  parts:[tubeBetween(V(-.054),V(.054),.009),tubeBetween(V(),V(0,-shaftTip),handleRadius)]}
const omega=Math.sqrt(1.5*MOON_G/(shaftTip-buried)),start=1.58
const impact=Math.asinh(.5*Math.PI*omega/start)/omega,slide=.93
/** The boot has the handle out of the soil after this long, s. Then it flies, rolls and slides by
 * itself (samplerWork.ts). The rest of `loosen` is for a jump to a time after that. */
export const freed=.16
// The boot goes with it for as long. From the middle of the sole to the toe and the shaft, m.
const follow=freed,toe=.175
/** Seconds after the kick at which the handle has stopped. */
export const fallen=impact+slide
export function loosen(stake:Matrix4,age:number){
  const out=2.53
  const dt=Math.min(age,impact)
  const swing=start*Math.sinh(dt*omega)/omega
  const release=smooth(0,impact,age)
  const slip=clamp(age-impact,0,slide)
  const drift=.394*release+.92*slip*(1-.5*slip/slide)
  const along=V(Math.sin(out),0,Math.cos(out))
  const p=origin(stake).addScaledVector(along,drift)
  const tip=p.clone().addScaledVector(along,shaftTip)
  const low=ground(p.x,p.z),high=ground(tip.x,tip.z)
  const slope=Math.atan2(high-low,shaftTip)
  p.y=low+.012*release-buried*(1-smooth(0,freed,age))
  const yaw=samplerPath(samplerTime).heading-out
  const axis=poseAt(p).multiply(Y(out)).multiply(X(swing-slope*release)).multiply(Y(yaw*(1-release)))
  return child(axis,0,shaftTip,0)
}
export function kick(s:State,pilot:Actor){
  const a=s.astronaut
  if(atWork(a)?.stage==='scuff'&&a.errand&&scuffStop(a.errand.leg)){
    const e=a.errand,span=scuffStop(e.leg).stay
    pilot.pose.watchGround=smooth(0,1.08,e.t)*(1-smooth(span-.91,span,e.t))
  }
  const scuff=scuffPose(a)
  if(scuff){
    const {foot,lift,load,reach}=scuff
    const {pose}=pilot
    const soles=pose.treads?.slice()??solvePose(pilot.frame,pose,s.age).limbs.map(q=>q.sole)
    // Transfer weight to the other boot and brush through the soil.
    // The spray is released at the bottom of this swing (mobility.ts).
    const side=Number(foot>0)
    soles[side]=child(soles[side],foot*.011*load,lift,reach,-.74*lift)
    pose.treads=soles
    pose.shift=-foot*.103*load
    pose.trunkYaw=foot*.102*load
    return
  }
  if(a.work!==job.station||a.staging)return
  const dt=a.workAt-kickAt
  if(dt<-.47||dt>.664)return
  // The right boot stands nearest to the shaft. Its toe is at the shaft when the clock says so,
  // and goes on with it.
  const wind=smooth(-.465,-.218,dt)
  const swing=smooth(-.218,follow,dt),struck=smooth(-.218,follow,0)
  const back=smooth(.163,.655,dt),load=wind*(1-back)
  const planted=solvePose(pilot.frame,pilot.pose,0).limbs,[left,{sole:from}]=planted
  const shaft=pos(stakePlace(groundFrame(s,samplerTime)),0,buried,0).applyMatrix4(from.clone().invert())
  const lift=.157*load,drawn=-.059
  const reach=(shaft.z-toe-drawn*(1-struck))/struck
  const move=(drawn*wind*(1-swing)+reach*swing)*(1-back)
  const sole=child(from,shaft.x*load,lift,move,-.16*load,0,.052*load)
  pilot.pose.treads=[left.sole,sole]
  pilot.pose.shift=-.106*load
  pilot.pose.neckPitch=.384*load
}
/** Where he pushes the shaft into the soil: the place of its lower end. */
function stakePlace(frame:Matrix4){
  const stake=child(frame,-.401,0,.583)
  stake.elements[13]=ground(stake.elements[12],stake.elements[14])-buried
  return stake
}
export function survey(s:State,t:number,frame=groundFrame(s,t),grip=child(frame,-.318,1.083,.403,-.284,.025,.008)){
  const rocks=sweepCenters.map((at,i)=>{
    const rest=contact(s,at)
    const u=smooth(at-.387,at+.478,t)
    const active=reachFor(t,at-1.033,at-.367,at+.326,at+.99)
    if(active){
      const tip=pos(groundFrame(s,at),sweepX,0,sweepZ+mix(-.213,.208,u))
      tip.y=ground(tip.x,tip.z)
      const region=poseAt(tip).multiply(Y(samplerPath(at).heading))
      const goal=V(-.318,.81,.546).applyMatrix4(frame).applyMatrix4(region.clone().invert())
      const hand=goal.clone().setY(0).multiplyScalar(.789/(samplerLength-.079))
      const head=region.multiply(Z(-Math.asin(clamp(hand.x,-.38,.38)))).multiply(X(Math.asin(clamp(hand.z,-.48,.48))))
      head.elements[13]+=(hoopRadius-bites[i]*Math.sin(u*Math.PI))*Math.hypot(head.elements[1],head.elements[5])
      grip=between(grip,child(head,0,samplerLength,0),active)
    }
    return {index:i,at,rest}
  })
  // Grip the ring with the left glove before depressing the release catch
  // on the stem. Rotate about the right hand, never stretch the shaft.
  const present=child(frame,.368,.912,.531,-.047,.04,1.143)
  const stake=stakePlace(frame)
  grip=between(grip,child(present,0,samplerLength,0),smooth(16.378,17.83,t))
  const separated=child(present,0,samplerLength+.02,0)
  grip=between(grip,separated,smooth(17.863,18.354,t))
  const park=child(stake,0,shaftTip,0)
  grip=between(grip,park,smooth(18.361,19.801,t),.06)
  return {rocks,stake,present,grip,frame}
}
export function receivingPouch(frame:Matrix4,t:number,handle:Matrix4,present:Matrix4){
  let ring=between(handle,present,smooth(17.805,17.855,t))
  ring=between(ring,child(present,0,-.047,0),smooth(17.863,18.354,t))
  const ready=child(frame,.251,1.033,.638,-1.51)
  ring=between(ring,ready,smooth(18.28,19.462,t))
  ring=between(ring,child(frame,.163,1.194,.57,-1.547),smooth(19.98,20.767,t))
  const bag=between(ring,child(frame,.221,1.148,.569,-1.571),smooth(20.77,21.321,t))
  return {ring,bag}
}
export function contingency(s:State,f:Frame,actor?:Actor,pouch?:Pouch,live=false){
  const a=s.astronaut
  const elapsed=phase(s,job.contingency),t=scoopTime(elapsed)
  const active=!!actor&&elapsed>0&&elapsed<samplerTime
  const home=groundFrame(s,samplerTime)
  const frame=active?actor.frame:home
  const unfold=smooth(3.319,4.033,t)
  // The left thumb starts the grip off the stack, and the right glove swings it out. Then
  // the left lets go. After that this is only a rehearsal of the fall (samplerWork.ts).
  const first=.095*smooth(4.4,4.9,elapsed)+.5*smooth(5.29,5.86,elapsed)+.405*smooth(letGo,6.9,elapsed)
  // Hand-off. The left glove supports the folded clevis. Open only
  // the first hinge to expose enough shaft for the right glove.
  const approach=smooth(4.35,4.95,elapsed)
  const handed=smooth(5.17,5.28,elapsed)
  const sweep=sweepCenters.reduce((largest,c)=>Math.max(largest,reachFor(t,c-1.03,c-.377,c+.329,c+.997)),0)
  const carry=reachFor(t,3.7,4.14,16.26,17.581)
  const lay=reachFor(t,18.405,19.762,20.114,20.584)
  const stow=smooth(26.72,30.8,t)
  if(active){
    const {pose}=actor
    pose.reach=.539*sweep+.112*carry+.95*lay-.226*reachFor(t,17.17,17.517,18.405,18.951)+.22*reachFor(t,0,.24,1.31,1.924)+.17*reachFor(t,22.7,23.68,34.23,35.33)
    pose.pocket=t<4.14||t>=23.37
    pose.neckPitch=.376*carry+.169*(1-carry)
    pose.look=-.181*carry+.246*(1-handed)+.268*stow
    const rim=reachFor(t,20.131,20.529,20.822,21.136)
    pose.trunkYaw=.09*sweep-.137*lay+.128*rim
    const clear=reachFor(elapsed,4.092,4.957,5.824,6.911)
    pose.deckLean=-.232*clear-.203*rim
    pose.crouch=(pose.crouch??0)+.32*sweep+.758*lay
  }
  // The pocket is strapped to the thigh rather than the pelvis. Follow
  // the upper leg on the ladder, during a hop, and on the ascent back in.
  let stance=actor&&solveTrunk(actor.frame,actor.pose,actor.clock??f.clock)
  if(actor?.pose.pocket&&stance){
    // A low tab can straighten the elbow before the fastening strip
    // meets the pocket. Bring the shoulder over it within the lateral
    // trunk stop and refit the leg before giving the glove its target.
    const d=thighPocket(f,stance.legs[1].leg.upper,t,false)
    const span=origin(d.tab).distanceTo(pos(stance.chest,.214,.51,.043))
    const roll=pullWeight(t)*smooth(.545,.635,span)
    if(roll>0){
      actor.pose.trunkRoll=-.083*roll
      stance=solveTrunk(actor.frame,actor.pose,actor.clock??f.clock)
    }
  }
  const limb=stance?fittedThigh(stance.legs[1].leg.upper,stance.chest):home
  const bay=thighPocket(f,limb,t,!!actor&&!live),{pocket}=bay
  if(actor)actor.pose.pocketFrame=pocket
  if(actor)pocketGuards(actor,bay)
  // Between scoops the sampler is simply carried in the right hand.
  const operating=active?withBody(actor,child(frame,-.318,1.083,.403,-.284,.025,.008),-1):child(frame,-.318,1.083,.403,-.284,.025,.008)
  const folded=liftSampler(bay,frame,elapsed)
  // He holds the bundle out while the grip swings up, so that the T passes clear of the
  // camera on his chest.
  const out=cameraRoom*reachFor(elapsed,4.6,5.4,5.9,6.9)
  if(out>0)folded.setPosition(origin(folded).addScaledVector(V(0,0,1).transformDirection(frame),out))
  const h=pocketDimensions.foldRadius
  let grip=child(folded,0,-.193,h,-Math.PI*Math.min(first,.595)).multiply(M(0,.193,-h))
  grip=between(grip,child(frame,-.295,1.13,.51,-.04,.026,.017),smooth(2.956,3.593,t))
  grip=between(grip,operating,smooth(3.59,4.012,t))
  const wave=clamp((elapsed-shake.from)/(shake.to-shake.from))
  grip=child(grip,0,0,0,shake.far*Math.sin(2*Math.PI*shake.turns*wave)*Math.sin(Math.PI*wave)**2)
  const motion=survey(s,t,frame,grip)
  const {rocks,stake,present}=motion
  grip=motion.grip
  if(a.knockedAt>=0&&!live){
    const elapsed=a.done>=job.board?2:s.age-a.knockedAt
    if(elapsed>=0)grip=loose({key:'samplerHandle',spec:handleSpec,age:elapsed,frame:u=>loosen(stake,u),from:fallen})
  }
  const handle=actor||t>0?stick(live?undefined:f,grip,[first,unfold,unfold,unfold]):grip
  let {ring,bag}=receivingPouch(frame,t,handle,present)
  const pouchFrame=stowBag(bay,frame,bag,t)
  const closing=smooth(21.418,22.788,t)
  const release=child(home,-.335,1.058,.624,-1.33,-.62,-.45)
  if(t>20.767)ring=live&&t>21.47?release:toss(home,ring,release,t)
  if(!live&&(actor||t>0))f.draw('fieldRing',ring)
  if(active){
    const right=approach*(1-smooth(20.095,20.598,t))
    const left=reachFor(t,1.015,1.039,2.946,3.202)
    holdTab(actor,bay,t,grip)
    // This pull stays beside the thigh. A long forward sweep would
    // straighten the elbow just before the fingers close on the lip.
    if(t<.132)actor.pose.handArc={x:.032,y:.069,z:.026}
    if(t>3.934&&t<4.13)actor.pose.handArc={x:0,z:0}
    grasp(actor,false,folded,[0,.068-.011*smooth(2.19,2.69,elapsed),.032+.011*(1-smooth(2.224,2.64,elapsed))],V(1,0,0),left,.009)
    if(elapsed>1.88&&elapsed<5.98){
      const hook=reachFor(elapsed,2.026,2.145,letGo-.08,letGo)
      if(elapsed>1.965&&elapsed<=2.55){
        actor.pose.signedLeft=true
        actor.pose.axisWeightLeft=41
        actor.pose.palmLeft=V(-1,.04,-.08).transformDirection(frame)
      }
      if(elapsed>2.55){
        const a=smooth(2.56,3.19,elapsed)
        const to=V(0,-.07,1).transformDirection(frame)
        actor.pose.leftAxis!.lerp(to,a).normalize()
        actor.pose.signedLeft=true
        actor.pose.palmLeft=V(-1,.04,-.08).transformDirection(frame)
      }
      actor.pose.lift={inverse:folded.clone().invert(),first,hook}
    }
    if(right){
      actor.pose.shaftRight={a:pos(grip,0,-.193,0),b:pos(grip,0,-.006,0),r:.0086,contactRange:.106,section:y=>y>.022&&y<.072?.009:.0086}
      actor.pose.signedRight=true
      actor.pose.axisWeight=21
      actor.pose.palmRight=V(1,0,-.18).transformDirection(grip)
      const open=1-reachFor(elapsed,5.17,5.28,23.79,23.986)
      // Open before withdrawing. Clear the transverse T before lifting
      // the open palm towards the ring. The opposed thumb comes off last.
      const clearT=smooth(24.09,24.27,elapsed)
      const gap=.118*(1-reachFor(elapsed,4.95,5.17,23.813,24.081))+.181*clearT
      const retreat=(t<16?.18:.005)*gap+.052*smooth(24.017,24.202,elapsed)
      actor.pose.gripRight=1-open*.88
      grasp(actor,true,grip,[-gap,-.079+.143*clearT,retreat],V(0,-1,0),right,.008)
    }
    const held=reachFor(t,16.694,17.823,23.081,23.72)
    if(t>16.49&&t<17.83)actor.pose.handArc={x:.167,y:.148,z:.144}
    const under=reachFor(t,19.077,20.162,21.68,22.354)
    grasp(actor,false,pouchFrame,[.058,.012,-.012-.085*under],V(1,0,0),held,.016+.018*under)
    if(t>19.843&&t<=22.76)actor.pose.palmLeft=V(-1,-.025,-.014).transformDirection(frame)
    if(t>=22.76&&t<24){
      const u=smooth(23.081,23.72,t)
      actor.pose.left?.addScaledVector(V(.181,.086,.15).applyMatrix4(frame.clone().setPosition(0,0,0)),4*u*(1-u))
      // The loop is directional. Move the thumb from the pouch
      // seam to the outside of the flap, using the still-open palm.
      // Choosing the nearer end of a symmetric shaft here would turn
      // toward the pocket and then reverse as the elbow straightens.
      if(t<23.72){
        const loop=V(0,0,1).transformDirection(bay.pocket)
        actor.pose.leftAxis=V(1).transformDirection(pouchFrame).lerp(loop,u).normalize()
        if(u>0)actor.pose.signedLeft=true
      }
      actor.pose.palmLeft=V(-1,0,0).transformDirection(frame)
      actor.pose.gripLeft=.152+.756*(1-reachFor(t,22.969,23.136,23.578,23.796))
    }
    const throwWeight=reachFor(t,20.095,20.598,21.47,21.89)
    const hand=t>21.47?child(release,-.052*smooth(21.47,21.72,t),0,.053*smooth(21.47,21.83,t)):ring
    if(t>=20.534&&t<=21.907)actor.pose.gripRight=.098+.902*reachFor(t,20.521,20.658,21.426,21.504)
    grasp(actor,true,hand,[-.049-.038*smooth(21.479,21.611,t),-.02,.006],V(0,1,0),throwWeight,.006)
    if(t>20.423&&t<=21.57){
      actor.pose.axisWeightRight=42
      if(t<=21.47)actor.pose.shaftRight={a:pos(ring,-.044,-.028,0),b:pos(ring,-.044,.023,0),r:.005}
      actor.pose.palmRight=V(1,0,0).transformDirection(frame)
      actor.pose.signedRight=false
    }
    // Right palm cradles the loaded end while the left glove reopens
    // the thigh flap. Transfer the gathered neck back to the left hand.
    const cradle=reachFor(t,21.891,23.081,27.391,27.84)
    grasp(actor,true,pouchFrame,[-.049,0,-.134],V(0,1,0),cradle,.037)
    if(cradle){
      actor.pose.palmRight=V(0,1)
      actor.pose.signedRight=true
    }
    if(t>27.236&&t<27.84)actor.pose.gripRight=1-.897*smooth(27.265,27.398,t)
    const press=reachFor(t,26.681,27.288,31.291,31.501)
    if(t>=31.17&&t<31.841){
      actor.pose.gripLeft=1-.892*reachFor(t,31.17,31.287,31.623,31.841)
    }
    // Keep the cuff and the back of the flexed fingers above the
    // binding. The neck fits through it, the closed glove does not.
    // Open the glove while it is still, then withdraw along the seam.
    const at=neck(t).applyMatrix4(pouchFrame)
    const local=at.clone().applyMatrix4(pocket.clone().invert())
    if(t>29.49&&press&&local.y<releaseHeight){
      local.y=releaseHeight
      at.copy(local).applyMatrix4(pocket)
    }
    grasp(actor,false,pouchFrame.clone().setPosition(at),[0,0,0],V(0,1,0),press,.011)
  }
  const {fill,support}=live?{fill:0,support:undefined}:earlySoil(s,f,rocks,elapsed,pouchFrame,!!actor)
  if(actor&&!live)pouch?.advance(pouchFrame,s.age,unfold,closing,fill/5,t<1.8||t>28.42?bay:undefined,support,neck(t))
  if(!live)ringCuts(f,s,rocks,t)
  return {elapsed,t,folded,first,home,release,unfold,closing,frame,rocks,bay,pocket,tab:bay.tab,flapAngle:bay.angle,pouch:pouchFrame,grip,ring,handle,stake,sweep,fill}
}

export function ringCuts(f:Frame,s:State,rocks:ReturnType<typeof survey>['rocks'],t:number,cuts?:Set<number>){
  const a=s.astronaut
  for(const {rest,at,index:i} of rocks)if(t>at-.387&&f.tracks&&(!cuts||cuts.has(i))){
    const cut={x:rest.x,z:rest.z,yaw:samplerPath(at).heading,progress:-smooth(at-.387,at+.478,t),
      meanDepth:-bites[i],time:a.soil?.scars?.ring?.[i]}
    ;(f.tracks.cuts??=[]).push(cut)
  }
}
