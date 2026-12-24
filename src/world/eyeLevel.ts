import type {Vector3} from 'three'
import {clamp,DEG,mix,smooth} from '../flight/math.ts'
import {printDuration} from '../flight/firstStep.ts'
import type {State} from '../flight/state.ts'
import {V} from '../gpu/geometry.ts'
import type {ClearView,Solids} from './clearView.ts'
import type {Tracking} from './firstCamera.ts'

// A shot of a man stands on the ground with him: at about the height of his
// head, with the horizon and the side of his helmet in the picture. A shot of
// a tool or of the soil may look down on it. What the picture is wide enough
// to hold, and whether a man stands in the middle of it, tells them apart.
const toolTall=1.2,manTall=1.7 // m of the scene, from the bottom of the picture to the top
const within=.75,beyond=1.1 // of that height, from the middle of the picture to the nearest man
const middle=.95 // m, the middle of a man above his boots
/** Where the horizon stands above the middle of the picture, in half heights. */
const horizon=.55
/** Level with a man the lens keeps this far from the middle of him, m along the
 * ground. Nearer than the first it stays above him, where the shot had it. */
const besideMan=.6,clearOfMan=1.1
/** Seconds to ease into the rule after the shot of the first footprint. */
const settle=3
/** The first footprint is looked down on. The lens comes down to eye level
 * once, after that shot, and not also for the step or two before it. */
export function afterFirstPrint(s:State){
  const a=s.astronaut
  if(a.done||!a.firstPrint)return 1
  return a.printAt<0?0:smooth(printDuration,printDuration+settle,s.age-a.printAt)
}
/** The bare share of a turn in a shot that hardly looks down, rad. */
const lookingDown=.15
/** The top of a helmet above the middle of it, m, and how far up the picture
 * it may reach, in half heights. The lens tilts up for the rest, and what the shot
 * is about may sink as far as the second. Beyond that the lens stands back. */
const crown=.19,highest=.88,lowest=.7,soft=.1
// A shot is of a man or of his hands, and never of a man without his head. So the
// limits are narrow, and what lies between the two is a matter of time (Lift).
const handsTall=.8,bodyTall=1.3 // m of the scene where he stands
const detailTall=.85,sceneTall=.95 // m of the scene at what the shot is about
/** With the helmet so far out, in half heights, it is of his boots or of the ground. */
const onGround=3.2,groundOnly=3.35
const steepest=1.2 // rad
/** 0 up to 0, then as x, with a round corner. */
const past=(x:number)=>x<=-soft?0:x<soft?(x+soft)**2/(4*soft):x
const standing=1.75 // m, the middle of the helmet of a man who stands
const groundTall=5,groundWide=1.4 // m
// Between two quick shots the lens has no time to come down and rise again.
const onset=.5,longestGap=1 // s
const lifting=.3 // s
/** Follows a decision without a jerk, both ways: from rest to rest. */
class Lift{
  private last=-1
  private q=0
  private rate=0
  reset(){this.last=-1}
  follow(q:number,clock:number){
    const dt=clock-this.last,fresh=this.last<0||dt<0||dt>longestGap
    this.last=clock
    if(fresh){this.q=q;this.rate=0;return q}
    const off=this.q-q,pull=(this.rate+off/lifting)*dt,left=Math.exp(-dt/lifting)
    this.q=q+(off+pull)*left
    this.rate=(this.rate-pull/lifting)*left
    return this.q
  }
}
/** The rule takes hold gradually and lets go at once: a close shot of a tool
 * must not start from below. */
export class Onset{
  private last=-1
  private q=0
  /** The share of each man's whole helmet. From one man to the other it passes gradually. */
  readonly helmets=[new Lift(),new Lift()]
  reset(){this.last=-1;for(const h of this.helmets)h.reset()}
  follow(q:number,clock:number){
    const dt=clock-this.last,fresh=this.last<0||dt<0||dt>longestGap
    this.last=clock
    this.q=fresh?q:Math.min(q,this.q+(q-this.q)*(1-Math.exp(-dt/onset)))
    return this.q
  }
}
/** A man in the shot: his boots, and the middle of his helmet once it is known. */
export type Man={at:Vector3,helmet?:Vector3}
/** How far a point is from him, anywhere between his boots and the middle of his helmet, m. */
function besideHim({at,helmet}:Man,p:Vector3){
  const x=(helmet?.x??at.x)-at.x,y=(helmet?.y??at.y+standing)-at.y,z=(helmet?.z??at.z)-at.z
  const along=clamp(((p.x-at.x)*x+(p.y-at.y)*y+(p.z-at.z)*z)/(x*x+y*y+z*z),0,1)
  return Math.hypot(p.x-at.x-along*x,p.y-at.y-along*y,p.z-at.z-along*z)
}
const shares=[0,0],crest=V()
const topOf=({at,helmet}:Man)=>crest.set(helmet?.x??at.x,(helmet?.y??at.y+standing)+crown,helmet?.z??at.z)
/** How far a point stands above the middle of the picture, rad. */
const heightOf=(p:Vector3,{at,eye}:Tracking)=>Math.atan2(p.y-eye.y,Math.hypot(p.x-eye.x,p.z-eye.z))-Math.atan2(at.y-eye.y,Math.hypot(at.x-eye.x,at.z-eye.z))
const mostSeen=6 // three points on each of the two men
const spot=V(),targets=Array.from({length:mostSeen+3},V),sight:Vector3[]=[]
/** Bring the lens down on its own bearing and at its own distance, as far as
 * the men stay in clear sight. `amount` is less than 1 while a shot that
 * means to look down has a share of the view. */
export function eyeLevel(view:Tracking,men:readonly Man[],amount=1,clear?:ClearView,solids?:()=>Solids,clock=0,ease?:Onset){
  const {at,eye}=view,dx=eye.x-at.x,dy=eye.y-at.y,dz=eye.z-at.z
  const distance=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dz),half=view.fov*DEG/2
  if(flat<1e-3){ease?.reset();return}
  const down=Math.atan2(dy,flat),level=Math.min(down,Math.atan(horizon*Math.tan(half))),bearing=Math.atan2(dx,dz)
  const tall=2*distance*Math.tan(half)
  let near=Infinity
  sight.length=0
  for(const p of men){
    const d=spot.set(p.at.x,p.at.y+middle,p.at.z).distanceTo(at)
    near=Math.min(near,d)
    if(d>Math.max(1,within*tall)||sight.length>=mostSeen)continue
    const chest=targets[sight.length].copy(spot),head=targets[sight.length+1],knees=targets[sight.length+2]
    if(p.helmet)head.copy(p.helmet)
    else head.set(p.at.x,p.at.y+standing,p.at.z)
    knees.set(p.at.x,p.at.y+middle/2,p.at.z)
    chest.lerp(head,.4)
    sight.push(chest,head,knees)
  }
  // A shot this wide shows where they work and not only where they are now.
  if(tall>groundTall&&sight.length)for(const side of [-1,0,1]){
    const p=targets[sight.length].set(at.x+side*groundWide*Math.cos(bearing),at.y+middle,at.z-side*groundWide*Math.sin(bearing))
    sight.push(p)
  }
  const asked=amount*smooth(toolTall,manTall,tall)*(1-smooth(within,beyond,near/tall))
  const shot=ease?ease.follow(asked,clock):asked
  const place=(low:number,turn:number,out:{x:number,y:number,z:number})=>{
    const to=mix(down,level,low),r=distance*Math.cos(to)
    out.x=at.x+Math.sin(bearing+turn)*r;out.y=at.y+distance*Math.sin(to);out.z=at.z+Math.cos(bearing+turn)*r
  }
  if(clear&&solids)clear.follow(shot,sight,solids,clock,place)
  let q=shot
  if(q>0&&down>level){
    const turn=clear?clear.turn*smooth(0,lookingDown,down-level):0
    // Where the lens would stand, level with them.
    place(1,turn,spot)
    for(const p of men)q*=smooth(besideMan,clearOfMan,Math.hypot(spot.x-p.at.x,spot.z-p.at.z))
    if(q>0)place(q*(clear?.low??1),q*turn,eye)
  }
  // His whole helmet: first the lens stands back, and then it tilts up for the rest.
  let beside=Infinity,first:Man|undefined
  for(const p of men){
    const d=besideHim(p,at)
    if(d<beside){beside=d;first=p}
  }
  let stand=1
  men.forEach((p,i)=>{
    const top=topOf(p),up=heightOf(top,view)/half
    // How much of him the picture holds.
    const held=2*top.distanceTo(eye)*Math.tan(half)
    const wanted=p===first?amount*smooth(detailTall,sceneTall,tall)*smooth(handsTall,bodyTall,held)*(1-smooth(within,beyond,beside/tall))*(1-smooth(onGround,groundOnly,up)):0
    const lift=ease?.helmets[i],share=lift?lift.follow(wanted,clock):wanted
    shares[i]=share
    stand*=(1+past(up/(highest+lowest)-1))**share
  })
  eye.set(mix(at.x,eye.x,stand),mix(at.y,eye.y,stand),mix(at.z,eye.z,stand))
  let tilt=0
  men.forEach((p,i)=>{if(shares[i]>0)tilt+=shares[i]*past(heightOf(topOf(p),view)/half-highest)*half})
  if(tilt<=0)return
  const across=Math.hypot(at.x-eye.x,at.z-eye.z),pitch=Math.atan2(at.y-eye.y,across)
  at.y=eye.y+across*Math.tan(Math.min(pitch+tilt,Math.max(pitch,steepest)))
}
