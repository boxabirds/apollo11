import type {Matrix4} from 'three'
import type {State} from '../flight/state.ts'
import {angle,clamp,mix,smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {holdEase,heldFor} from '../flight/holding.ts'
import {receiveY} from './flagCarrier.ts'
import {staff} from '../data/flagKit.ts'
import {V,child} from '../gpu/geometry.ts'
import {grasp,pos,type Actor} from './fieldKit.ts'

// The pilot waiting with something in his hand. He keeps hold of it and
// moves under and around it: his weight from boot to boot, a turn towards
// the commander, a look at what he holds. With the lower flag staff he
// also rests its point on the soil and steadies it with his other glove.
// At the table he leans on his resting glove and looks into the open
// box. Which of these he does when, and every angle, is ours: the record
// says only where he stood. The clock is the mission's (flight/holding.ts).
const slot=4.6 // seconds for one thing
const fadeIn=[.05,.32] as const,fadeOut=[.68,.95] as const
const twistLimit=.22 // rad: the waist of a pressurised A7L turns little
const hash=(k:number,salt:number)=>{
  const x=Math.sin(k*91.7+salt*269.3)*43758.5453
  return x-Math.floor(x)
}
// Odd and even slots draw from separate lists, so nothing comes twice running.
const turns={staff:[[0,2,4],[1,3]],table:[[0,2,4],[1,3]]} as const
const salt={staff:5,table:6}
type Gesture={kind:number,e:number,side:number,u:number}
export function gesture(s:State,what:'staff'|'table'):Gesture{
  const time=s.age+salt[what]*1.3,k=Math.floor(time/slot),u=time/slot-k
  const list=turns[what][k&1]
  // One rest in each six slots (27.6 s), whatever time the pilot
  // arrives. Independent draws could leave the point up for minutes.
  // Keep the other two even slots varied and the odd turns independent.
  const pair=hash(Math.floor(k/6),salt.staff)<.5
  const kind=what==='staff'&&!(k&1)?k%6===0?0:pair===(k%6===2)?2:4:
    list[Math.floor(hash(k,salt[what])*list.length)]
  return {kind,e:smooth(...fadeIn,u)*(1-smooth(...fadeOut,u)),
    side:hash(k,salt[what]+1)<.5?-1:1,u}
}
/** For measurements: the same wait with and without it. */
export const holdingOn={alive:true}
const ease=(s:State)=>holdingOn.alive?smooth(0,holdEase,s.astronaut.holdRest??0):0

// Gesture numbers. Staff: 0 rest its point on the soil, 1 shift the
// weight, 2 steady it with the left glove, 3 turn towards the commander,
// 4 lift it a little and look down its length. Table: 0 lean on the
// glove, 1 shift the weight, 2 look into the open box, 3 turn towards
// the commander, 4 bend the knees.
// m: the most the staff slides through the glove and the hand goes down;
// the point stops this far above the soil
const rest={slide:.3,lower:.15,clear:.004} as const
const slid=new WeakMap<Actor,number>()
/** How far the staff has slid down through the glove this frame. */
export const staffSlide=(actor:Actor)=>slid.get(actor)??0
const lift={y:.08,pitch:.16} as const // m and rad

/** The carrying grip of the lower staff while he waits: called with the
 * grip as the carry places it, before the staff is drawn from it. */
export function staffCarry(s:State,actor:Actor,grip:Matrix4){
  const w=heldFor(s.astronaut)==='staff'?ease(s):0
  slid.set(actor,0)
  if(w<=0)return grip
  const g=gesture(s,'staff'),e=g.e*w
  if(g.kind===0){
    // He eases his grip and lets the staff slide down through the glove
    // until its point is just off the soil. The glove stays where it was.
    const tip=pos(grip,0,-receiveY,0),axis=V(0,1,0).transformDirection(grip).y
    // What the staff cannot slide, the hand makes up by going down a little.
    const need=e*Math.max(0,(tip.y-ground(tip.x,tip.z)-rest.clear)/axis)
    const slide=Math.min(need,rest.slide),lowered=child(grip,0,-slide,0)
    slid.set(actor,slide)
    lowered.elements[13]-=Math.min(need-slide,rest.lower)*axis
    return lowered
  }
  if(g.kind===2)return child(grip,.09*e,0,.04*e)
  if(g.kind===4)return child(grip,0,lift.y*e,0,-lift.pitch*e)
  return grip
}

/** Trunk and hands, after the jobs and standingLife have had their say. */
export function holdingLife(s:State,actor:Actor,lower?:Matrix4){
  const a=s.astronaut,what=heldFor(a),w=what?ease(s):0
  if(!what||w<=0)return
  const {pose}=actor,g=gesture(s,what),e=g.e*w
  const me={x:a.partnerX,z:a.partnerZ,yaw:a.partnerAngle}
  const toward=clamp(angle(Math.atan2(a.x-me.x,a.z-me.z)-me.yaw),-twistLimit,twistLimit)
  const add=(key:'shift'|'trunkRoll'|'trunkYaw'|'reach'|'crouch'|'neckPitch',v:number)=>{pose[key]=(pose[key]??0)+v}
  // Already facing him, he looks past him instead, to one side.
  const turn=mix(g.side*twistLimit*.8,toward,smooth(.08,.16,Math.abs(toward)))
  if(g.kind===1){add('shift',g.side*.09*e);add('trunkRoll',g.side*.05*e);add('crouch',.12*e)}
  if(g.kind===3){add('trunkYaw',turn*e);add('shift',-.04*Math.sign(turn)*e)}
  if(what==='staff'){
    // Down at the point as it comes to the soil, and along the staff.
    if(g.kind===0){add('crouch',.14*e);add('neckPitch',.2*e);add('reach',.22*e)}
    if(g.kind===4){add('neckPitch',.2*e);add('reach',.16*e);add('trunkYaw',-.1*e)}
    if(g.kind===2&&lower&&e>0){
      // The left glove closes on the staff below the right one.
      grasp(actor,false,lower,[0,receiveY-.21,0],V(0,1,0),e,staff.radius)
      pose.shaftLeft={a:pos(lower,0,receiveY-.37,0),b:pos(lower,0,receiveY-.05,0),r:staff.radius}
      pose.signedLeft=true;pose.palmLeft=V(-1,0,.24).normalize().transformDirection(actor.frame)
      pose.gripLeft=mix(pose.gripLeft??.2,.95,smooth(.3,.9,e))
      // The trunk takes the staff as a two-handed load by degrees.
      pose.sharedLoad=e
      add('trunkYaw',-.06*e)
    }
    return
  }
  if(g.kind===0){add('reach',.14*e);add('crouch',.1*e)}
  // Trying the knees of the suit, twice, as standingLife has it.
  if(g.kind===4){add('crouch',.5*e*Math.sin(2*Math.PI*g.u)**2);add('reach',.08*e)}
  // Into the open box, to see what is in it.
  if(g.kind===2){add('reach',.24*e);add('neckPitch',.22*e);add('trunkYaw',.1*g.side*e)}
}
