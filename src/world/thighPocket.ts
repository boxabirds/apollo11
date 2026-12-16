import type {Matrix4,Vector3} from 'three'
import {child,M,V,Y,type Frame} from '../gpu/geometry.ts'
import {pocketDimensions as p} from '../data/pocket.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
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
const openAngle=1.777
const openLip=1.57
const windowed=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
// Between closing the flap on the empty pocket and opening it for the bag.
const empty=(t:number)=>windowed(t,4.2,5.6,22.4,23.6)
const flatDepth=.09,flapFold=1.2,flapReach=.45
// The sampler fills the pocket to its mouth, the bag only two thirds
// of it. Change the cloth over while it is pressed flat and empty.
const baggedAt=13
// The glove eases off the tab from 34.23 s and the task ends at 35.44 s.
const settleAt=34.3,settleTime=1.1,flapDrape=.56,drapeReach=.86,apronLay=.72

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

// The short lip peels free before lifting the cover. The return motion
// seats the cover first and presses the fastening tape down last.
export function flapState(t:number){
  const first=windowed(t,.132,.405,3.65,3.914)
  const second=windowed(t,23.775,24.382,33.548,34.208)
  const lifted=windowed(t,.358,.764,3.238,3.676)+windowed(t,24.303,25.423,32.445,33.71)
  // The first attempt to stick the flap at the hip fails. At GET
  // 109:36:35 the pilot asks for a second push towards the suit.
  const retry=windowed(t,25.246,25.647,25.718,26.333)
  return {angle:openAngle*lifted-.178*retry,lip:openLip*(first+second)-.071*retry}
}

export function thighPocket(f:Frame,leg:Matrix4,t:number,draw:boolean){
  const pocket=child(leg,.212,-.176,.073,.341,-.142,-.301)
  const {angle,lip}=flapState(t)
  const cover=child(pocket,p.hingeX,p.hingeY,0,0,0,angle)
  const apron=child(cover,p.cover,0,0,0,0,lip)
  const tab=child(apron,p.pullX,p.pullY,0)
  if(draw){
    // Thin cloth. With the sampler out and the bag not yet in, the outer
    // panel falls back against the thigh and the flap folds down over it.
    // Drawn only: hands and cargo keep working in the full pocket.
    const flat=empty(t),depth=mix(1,flatDepth,flat)
    const slack=child(pocket,-p.x,0,0).scale(V(depth,1,1)).multiply(M(p.x,0,0))
    // As the glove lets go, the flap settles over the slack cloth
    // above the bag instead of standing out like a lid.
    const settled=smooth(settleAt,settleAt+settleTime,t)
    const fold=flapFold*flat+flapDrape*settled,reach=mix(1,flapReach,flat)*mix(1,drapeReach,settled)
    const folded=child(pocket,p.hingeX,p.hingeY,0,0,0,angle-fold)
    f.draw(t<baggedAt?'pocket':'pocketSag',slack)
    f.draw('flap',folded.clone().scale(V(reach,1,1)))
    // The apron lies down the slope of the cloth where the bag fills it out.
    f.draw('pocketLip',child(folded,p.cover*reach,0,0,0,0,lip+fold+apronLay*settled))
  }
  return {pocket,tab,cover,apron,angle,lip}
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
  const support=child(frame,.048,1.126,.545,upright)
  const out=child(frame,.398,1.134,.462,upright)
  let move=between(initial,support,smooth(22.728,23.649,t),.038)
  move=between(move,out,smooth(27.336,28.463,t),.03)
  // Present the full length over the opening, then lower vertically.
  // First push leaves fabric proud, the second seats it on the bottom.
  const press=smooth(30.523,31.251,t)
  const insertion=.176*smooth(29.495,30.031,t)+.047*press
  const drop=Math.max(0,t-31.251)
  const q=guide(V(.007,.362-insertion-.5*MOON_G*drop*drop,.004),sample,bay.angle,t>=30.031)
  const sleeve=child(bay.pocket,q.x,q.y,q.z,upright)
  return between(move,sleeve,smooth(28.463,29.495,t),.042)
}
// The arm solver tests the wrist, sleeve, palm and fingers against
// capsules in the current thigh and lid frames. Leave the slot hollow.
export function pocketGuards(actor:Actor,bay:Pocket){
  const guards=actor.pose.guards??=[]
  const {pocket,cover,apron}=bay
  if(actor.pose.pocket){
    const h=(p.mouth-p.floor)*.5,y=p.floor+h
    actor.pose.panels=[panel(child(cover,p.cover*.5,0,0),p.cover*.5,.0045,.0995),
      panel(child(apron,0,-p.apron*.5,0),.004,p.apron*.5,.099)]
    for(const k of [-1,1])actor.pose.panels.push(
      panel(child(pocket,k*(p.x+.5*p.wall),y,0),.5*p.wall,h,p.z+p.wall),
      panel(child(pocket,0,y,k*(p.z+.5*p.wall)),p.edge,h,.5*p.wall))
  }
  for(const side of [-1,1]){
    const x=(p.x-.017)*side
    guards.push({a:pos(pocket,x,p.floor+.02,0),b:pos(pocket,x,p.mouth-.018,0),r:.032,solid:true})
    for(const z of [-.059,.059]){
      guards.push({a:pos(pocket,x,p.floor+.014,z),b:pos(pocket,x,p.mouth-.009,z),r:.026,solid:true})
    }
  }
  for(const x of [.009,.07,.128])guards.push({a:pos(cover,x,0,-.085),b:pos(cover,x,0,.085),r:.017,solid:true})
  for(const y of [-.019,-.073])guards.push({a:pos(apron,0,y,-.075),b:pos(apron,0,y,.075),r:.008,solid:true})
}
export function holdTab(actor:Actor,bay:Pocket,t:number,grip:Matrix4){
  // Take the loop from outside and roll the gloved fingers around the
  // free edge as the pile meets the hip. The wrist stays on the exposed
  // side throughout the change from pulling to pressing.
  const weight=windowed(t,0,.132,1.04,1.065)
    +windowed(t,2.949,3.227,3.934,4.13)
    +windowed(t,23.081,23.72,26.681,27.288)
    +windowed(t,31.213,31.251,34.226,35.231)
  if(weight>0){
    const roll=smooth(.053,1.373,bay.angle)
    const yaw=bay.lip+bay.angle-Math.PI*roll
    const normal=V(Math.cos(yaw),Math.sin(yaw),0).transformDirection(bay.pocket)
    const point=pos(bay.apron,0,-.062-.033*Math.sin(Math.PI*roll),.006*roll)
    point.addScaledVector(normal,.083-.004*roll)
    if(t<1.06){
      const u=smooth(.772,1.024,t)
      point.lerp(pos(grip,0,.068,.032),u)
      point.addScaledVector(V(1,0,0).transformDirection(bay.pocket),.036*Math.sin(Math.PI*u))
    }
    if(t>2.94&&t<3.235){
      const u=smooth(2.954,3.219,t)
      point.lerp(pos(actor.frame,.367,1.195,.461),1-u)
    }
    if(t>26.341&&t<27.29){
      // Clear the mouth and front of the suit before crossing over
      // the chest for the hand-off from the other glove.
      point.lerp(pos(actor.frame,.394,1.215,.396),smooth(26.341,26.784,t))
    }
    if(t>=31.21&&t<32.44){
      // After losing contact the loaded bag falls independently, and
      // the fingers follow the reverse path out of the gussets.
      const h=.178+.114*smooth(31.251,31.901,t)
      const high=pos(bay.pocket,.022+.020*smooth(31.251,31.71,t),h,-.003)
      point.lerp(high,1-smooth(31.87,32.419,t))
    }
    const lead=bay.pocket.clone().setPosition(point)
    grasp(actor,false,lead,[0,0,0],V(0,0,1),weight,.012)
    // Keep the fingers curled while crossing the binding. Open them
    // only clear of it. Insertion ends with a push on the gathered neck.
    const closing=windowed(t,.792,.964,1.083,1.1)+windowed(t,31.153,31.213,31.58,32.25)+smooth(26.94,27.288,t)*(1-smooth(27.31,31,t))
    actor.pose.gripLeft=Math.max((.896-.126*smooth(.708,1.41,bay.angle))*weight,closing)
  }
}

