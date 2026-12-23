import type {Vector3} from 'three'
import {DEG,mix,smooth} from '../flight/math.ts'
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
 * it may reach, in half heights. The lens tilts up for the rest, but only so
 * far that what the shot is about stays in it. */
const crown=.19,highest=.88,softTilt=.1
// A helmet farther out than this belongs to a shot that closes in on his hands,
// unless the shot is wide enough to be of the man.
const cutOff=.3,outside=.9 // half heights beyond the edge
const handsTall=1.8,bodyTall=2.3 // m of the scene
const helmetTall=2.4 // m of the scene from which the whole of the tilt counts
const standing=1.75 // m, the middle of the helmet of a man who stands
const groundTall=5,groundWide=1.4 // m
// Between two quick shots the lens has no time to come down and rise again.
const onset=.5,longestGap=1 // s
/** The rule takes hold gradually and lets go at once: a close shot of a tool
 * must not start from below. */
export class Onset{
  private last=-1
  private q=0
  reset(){this.last=-1}
  follow(q:number,clock:number){
    const dt=clock-this.last,fresh=this.last<0||dt<0||dt>longestGap
    this.last=clock
    this.q=fresh?q:Math.min(q,this.q+(q-this.q)*(1-Math.exp(-dt/onset)))
    return this.q
  }
}
/** A man in the shot: his boots, and the middle of his helmet once it is known. */
export type Man={at:Vector3,helmet?:Vector3}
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
  let near=Infinity,first:Man|undefined
  sight.length=0
  for(const p of men){
    const d=spot.set(p.at.x,p.at.y+middle,p.at.z).distanceTo(at)
    if(d<near){near=d;first=p}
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
  // His whole helmet.
  if(shot<=0||!first)return
  const top=(first.helmet?.y??first.at.y+standing)+crown,x=first.helmet?.x??first.at.x,z=first.helmet?.z??first.at.z
  const over=(Math.atan2(top-eye.y,Math.hypot(x-eye.x,z-eye.z))-Math.atan2(at.y-eye.y,Math.hypot(at.x-eye.x,at.z-eye.z)))/half-highest
  const reach=over<=-softTilt?0:over<softTilt?(over+softTilt)**2/(4*softTilt):over
  // The square, so that it sets out from rest: a shot that widens fast would jerk upwards.
  const tilt=shot**2*smooth(toolTall,helmetTall,tall)*(1-smooth(cutOff,outside,over)*(1-smooth(handsTall,bodyTall,tall)))*reach
  if(tilt>0)at.y+=distance*Math.tan(tilt*half)
}
