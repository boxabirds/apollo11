import type {Matrix4,Vector3} from 'three'
import {child,M,V,Y,type Frame} from '../gpu/geometry.ts'
import {pocketDimensions as p} from '../data/pocket.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {hoseStandOff} from './suitContact.ts'
import {panel} from './gloveContact.ts'
import {between,grasp,pos,type Actor} from './fieldKit.ts'

export interface PocketBox {
  // Extrema of the rigid load in the pocket frame relative to its carrier.
  low:number;high:number;inner:number;outer:number;front:number;rear:number
}
export const folded:PocketBox={low:-.203,high:.026,inner:-.097,outer:.011,front:.054,rear:-.054}
export const sample:PocketBox={low:-.164,high:.012,inner:-.05,outer:.05,front:.056,rear:-.056}
export const flapX=p.hingeX
const clearance=.001
const openAngle=2.178
const openLip=1.57
const windowed=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
// Between closing the flap on the empty pocket and opening it for the bag.
const empty=(t:number)=>smooth(4.2,5.6,t)
const flatDepth=.09,flapFold=1.2,flapReach=.45
// The glove eases off the tab from 34.23 s and the task ends at 35.44 s.
const settleAt=34.3,settleTime=1.1,flapDrape=.035,drapeReach=.76,apronLay=.431

/** Inner edge of the slot below the inclined flap. The thickness of the
 * cloth is included along its normal. Above this slope the free end
 * clears the innermost side of the actual cargo. */
export function headroom(angle:number,inner:number){
  const c=Math.cos(angle),s=Math.sin(angle),x=inner-p.hingeX
  if(x>p.cover*c+.005*s)return Infinity
  return p.hingeY+(s*x-.005)/Math.max(1e-6,c)
}
// The opening is a prismatic guide. A load outside the opening stops
// on its rim. A load still inside reacts against the walls and floor.
// These limits also handle a discontinuous seek over an entire lift.
export function guide(want:Vector3,body:PocketBox,angle:number,inside:boolean){
  const q=want.clone()
  const dy=p.mouth+clearance-body.low
  const lo=clearance-p.x-body.inner,hi=p.x-clearance-body.outer
  const back=clearance-p.z-body.rear,front=p.z-clearance-body.front
  if(lo>hi||back>front)throw Error('Load is wider than the pocket opening')
  if(!inside&&(q.x<lo||q.x>hi||q.z<back||q.z>front)){
    q.y=Math.max(q.y,dy)
    return q
  }
  const x=clamp(q.x,lo,hi)
  const top=headroom(angle,x+body.inner)
  if(!inside&&top<Infinity){
    q.y=Math.max(q.y,dy,p.hingeY+Math.sin(angle)*p.cover+.006-body.low)
    return q
  }
  if(q.y<dy||inside&&top<Infinity){
    q.x=x
    q.z=clamp(q.z,back,front)
    q.y=clamp(q.y,p.floor+clearance-body.low,top-clearance-body.high)
  }
  return q
}

// Pull the loop off the tape, then raise the flap with the lip
// straightening as the glove takes the weight.
export function flapStroke(t:number){
  const peel=windowed(t,.132,.406,3.685,3.914)+windowed(t,23.775,24.374,33.671,34.208)
  const lifted=windowed(t,.406,.764,3.238,3.685)+windowed(t,24.374,25.423,32.445,33.671)
  // The first press against the hip slips before the second push.
  const retry=windowed(t,25.246,25.647,25.718,26.333)
  return peel+lifted-.082*retry
}
export function foldAt(q:number){
  const raised=clamp(q-1)
  return {angle:openAngle*raised,lip:openLip*clamp(q)-1.51*raised}
}
export const flapState=(t:number)=>foldAt(flapStroke(t))
export function pocketOpening(t:number,q=flapStroke(t)){
  const flat=t<20?empty(t):t<=27?1-smooth(.024,.999,q):0
  return {flat,settled:smooth(settleAt,settleAt+settleTime,t),...foldAt(q)}
}
export type Opening=ReturnType<typeof pocketOpening>
const attach=(leg:Matrix4)=>child(leg,.225,-.188,.077,.341,-.142,-.627)
// Unlike a rigid belt clip, the sewn gusset can stand away from
// the thigh as the hip bends. Keep the feed lines behind the back
// panel. At a corner, continue the circular support plane at 45°
// so grazing contact cannot make the straps snap outwards.
export function fittedThigh(leg:Matrix4,chest:Matrix4){
  const pocket=attach(leg)
  const toPocket=pocket.invert().multiply(chest)
  const lift=hoseStandOff(toPocket,p.edge+.002,p.floor-.007,p.hingeY+.009,.101)
  if(!lift)return leg
  const outward=V(1).transformDirection(attach(leg))
  return leg.clone().setPosition(V().setFromMatrixPosition(leg).addScaledVector(outward,lift))
}
export function pocketOn(leg:Matrix4,d:Opening){
  const pocket=attach(leg)
  const {angle,lip,flat,settled}=d
  const depth=mix(1,flatDepth,flat)
  const fold=flapFold*flat+flapDrape*settled
  const reach=mix(1,flapReach,flat)*mix(1,drapeReach,settled)
  const body=child(pocket,-p.x,0,0).scale(V(depth,1,1)).multiply(M(p.x,0,0))
  const cover=child(pocket,p.hingeX,p.hingeY,0,0,0,angle-fold)
  const apron=child(cover,p.cover*reach,0,0,0,0,lip+fold+apronLay*settled)
  const tab=child(apron,p.pullX,p.pullY,0)
  const flap=cover.clone().scale(V(reach,1,1))
  return {pocket,tab,body,cover,apron,flap,angle,lip,flat,depth,settled,reach}
}
export function thighPocket(f:Frame,leg:Matrix4,t:number,draw:boolean){
  const bay=pocketOn(leg,pocketOpening(t))
  if(draw)drawPocket(f,bay)
  return bay
}
export function drawPocket(f:Frame,bay:Pocket){
  const {settled}=bay
  if(settled>=1)f.draw('pocketSag',bay.body)
  else f.draw('pocket',bay.body,1,settled?106:0,true,settled)
  f.draw('flap',bay.flap)
  f.draw('pocketLip',bay.apron)
}
export type Pocket=ReturnType<typeof thighPocket>

export function liftSampler(bay:Pocket,frame:Matrix4,t:number){
  // The folded hinge stack and T bar clear the rim before the handle
  // can rotate. Bring it around the hoses, then out towards the other
  // glove. Separate holds at the T and the opposite end of the bundle.
  const lift=smooth(2.145,3.192,t)
  // Freeze the exit constraint once the end of the tool has passed
  // the binding. A later closing flap can no longer tug on a free tool.
  const angle=t<=3.192?bay.angle:flapState(3.192/2).angle
  const q=guide(V(.044,.099+.262*lift,0),folded,angle,true)
  const slide=bay.pocket.clone().multiply(M(q.x,q.y,q.z)).multiply(Y(-Math.PI/2))
  const outside=child(frame,.411,1.203,.321,-.006,-1.079,.156)
  const turn=child(frame,.277,1.112,.453,.726,.048,.015)
  const pass=child(frame,.148,1.01,.495,1.594,1.579,.032)
  const clear=smooth(p.mouth+.002,p.mouth+.026,q.y+folded.low)
  let grip=between(slide,outside,clear*smooth(3.192,3.99,t),.026)
  grip=between(grip,turn,clear*smooth(3.99,4.658,t))
  grip=between(grip,pass,clear*smooth(4.658,5.49,t))
  return grip
}

export function stowBag(bay:Pocket,frame:Matrix4,initial:Matrix4,t:number){
  const upright=-Math.PI*.5
  const support=child(frame,.088,1.166,.513,upright)
  const out=child(frame,.398,1.134,.462,upright)
  let move=between(initial,support,smooth(22.728,23.649,t),.038)
  move=between(move,out,smooth(27.336,28.463,t),.03)
  // Present the full length over the opening, then lower vertically.
  // First push leaves fabric proud, the second seats it on the bottom.
  const press=smooth(30.523,31.251,t)
  const insertion=.176*smooth(29.495,30.031,t)+.047*press
  const drop=Math.max(0,t-31.251)
  const q=guide(V(.001,.362-insertion-.5*MOON_G*drop*drop,.004),sample,bay.angle,t>=30.031)
  const sleeve=child(bay.pocket,q.x,q.y,q.z,upright)
  return between(move,sleeve,smooth(28.463,29.495,t),.042)
}
// The arm solver tests the wrist, sleeve, palm and fingers against
// capsules in the current thigh and lid frames. Leave the slot hollow.
export function pocketGuards(actor:Actor,bay:Pocket){
  const guards=actor.pose.guards??=[]
  const {pocket,cover,apron,depth,reach}=bay
  if(actor.pose.pocket){
    const h=(p.mouth-p.floor)*.5,y=p.floor+h
    actor.pose.panels=[panel(child(cover,p.cover*reach*.5,0,0),p.cover*reach*.5,.0045,.0995),
      panel(child(apron,0,-p.apron*.5,0),.004,p.apron*.5,.099)]
    for(const k of [-1,1])actor.pose.panels.push(
      panel(child(bay.body,k*(p.x+.5*p.wall),y,0),depth*.5*p.wall,h,p.z+p.wall),
      panel(child(bay.body,0,y,k*(p.z+.5*p.wall)),p.edge*depth,h,.5*p.wall))
  }
  for(const side of [-1,1]){
    const x=(-p.x+.015)+(p.x-.015)*(1+side)*depth
    guards.push({a:pos(pocket,x,p.floor+.02,0),b:pos(pocket,x,p.mouth-.018,0),r:.032,solid:true})
    for(const z of [-.059,.059]){
      guards.push({a:pos(pocket,x,p.floor+.014,z),b:pos(pocket,x,p.mouth-.009,z),r:.026,solid:true})
    }
  }
  for(const x of [.009,.07,.128])guards.push({a:pos(cover,x*reach,0,-.085),b:pos(cover,x*reach,0,.085),r:.017,solid:true})
  for(const y of [-.019,-.073])guards.push({a:pos(apron,0,y,-.075),b:pos(apron,0,y,.075),r:.008,solid:true})
}
export const releaseHeight=p.mouth+.122
export function pullWeight(t:number){
  return windowed(t,0,.132,1.04,1.065)
    +windowed(t,2.949,3.227,3.934,4.13)
    +windowed(t,23.081,23.72,26.681,27.288)
    +windowed(t,31.291,31.501,34.226,35.231)
}
export function holdTab(actor:Actor,bay:Pocket,t:number,grip:Matrix4){
  const weight=pullWeight(t)
  if(weight>0){
    const point=pos(bay.apron,p.pullX,-.062,0)
    if(t<1.06){
      const u=smooth(.772,1.029,t)
      point.lerp(pos(grip,0,.068,.043),u)
      point.addScaledVector(V(0,-1,0).transformDirection(bay.apron),.174*Math.sin(Math.PI*u))
    }
    if(t>2.94&&t<3.235){
      const u=smooth(2.954,3.196,t)
      point.lerp(pos(actor.frame,.367,1.195,.461),1-u)
      point.addScaledVector(V(0,-1,0).transformDirection(bay.apron),.182*Math.sin(Math.PI*u))
    }
    if(t>26.341&&t<27.29){
      // Clear the mouth and front of the suit before crossing over
      // the chest for the hand-off from the other glove.
      point.lerp(pos(actor.frame,.394,1.215,.396),smooth(26.341,26.784,t))
    }
    if(t>=31.21&&t<32.44){
      // After losing contact the loaded bag falls independently, and
      // the fingers follow the reverse path out of the gussets.
      const h=releaseHeight+(.292-releaseHeight)*smooth(31.518,31.91,t)
      const high=pos(bay.pocket,.001+.041*smooth(31.273,31.71,t),h,.002)
      const u=smooth(31.71,32.401,t)
      point.lerp(high,1-u)
      point.addScaledVector(V(0,-1,0).transformDirection(bay.apron),.124*Math.sin(Math.PI*u))
    }
    if(t<.8||t>3.095&&t<4.16||t>23.58&&t<26.49||t>32.315){
      actor.pose.shaftLeft={a:pos(bay.tab,0,0,-.016),b:pos(bay.tab,0,0,.016),r:.009}
    }
    if(t<.846||t>2.99&&t<4.1||t>23.62&&t<26.48||t>32.216)actor.pose.axisWeightLeft=51
    if(actor.pose.shaftLeft){
      // Oppose the broad loop against the palm with the wrist on the
      // free side of the stiff hem. The force normal turns with it.
      actor.pose.palmLeft=V(-1,0,0).transformDirection(bay.apron)
    }
    const lead=bay.pocket.clone().setPosition(point)
    grasp(actor,false,lead,[0,0,0],V(0,0,1),weight,.012)
    // Keep the fingers curled while crossing the binding. Open them
    // only clear of it. Insertion ends with a push on the gathered neck.
    const closing=windowed(t,.792,.964,1.083,1.1)+windowed(t,31.153,31.213,31.58,32.25)+smooth(26.94,27.288,t)*(1-smooth(27.31,31,t))
    const open=windowed(t,.752,.856,.897,1.02)+windowed(t,2.936,3.064,3.123,3.223)+windowed(t,31.86,32.1,32.19,32.443)
    actor.pose.gripLeft=Math.max((.938-.025*smooth(.708,1.41,bay.angle))*weight,closing)*(1-.84*open)
  }
}

