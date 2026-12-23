import type {Vector3} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import {Cord,type Surface} from './cord.ts'
import {hardware} from './loose.ts'

/** A slack line of the walk: a cord, webbing or a tape that hangs between two places. */
export type SlackSpec={links:number,radius:number,
  /** Shortest chord over two links, as a share of their length (cord.ts). */
  bend:number,
  /** How fast its swing dies, 1/s. */
  loss:number,
  /** What it rests on instead of Eagle, whose collider has no openings. */
  against?:Surface}
/** Held at this share of its length: in a hand, or at the ring it runs through. */
export type Hold={share:number,where:Vector3}
/** What held it before it was let go, and how long ago that was, s. */
export type Freed={since:number,b?:Vector3,hold?:Hold,before?:Freed}

/** An end that moves further between two steps was moved by a jump in time, m. */
const jump=.5
const settleSteps=8 // of a new cord, before it swings
// Of all the new cords together in one picture. Several come into view at once as the
// walk begins, and settling them all in that picture held it up.
const settlePerPicture=2
const rehearsal=60 // steps
// While time runs fast a picture has up to thirty crew steps. A line nobody holds takes them
// in one go, always in steps of this length: how low it hangs depends a little on the step,
// so one that changed from picture to picture would never let it rest. A part of a step waits
// for the next picture. What more time there is than these steps cover, it does not swing through.
const longest=1/60 // s
const substeps=8
// A cord slower than this for so long, with its ends still, rests until one of them moves.
const restSpeed=.012 // m/s
const restAfter=.7 // s
const stirred=1e-4 // m
const taking=9 // 1/s: how fast a hand that takes a line draws it to its grip
const falling=.6 // s after it is let go, in which no part of a line outruns a fall
const middle=V()

/** The sag of a line of this length over this distance: the arc of a parabola. */
function sagOf(distance:number,length:number){
  if(length<=distance)return 0
  const arc=(sag:number)=>{
    const k=4*sag/Math.max(1e-6,distance),r=Math.hypot(1,k)
    return k<1e-4?distance:distance/2*(r+Math.asinh(k)/k)
  }
  let lo=0,hi=length
  for(let i=0;i<24;i++){
    const mid=(lo+hi)/2
    if(arc(mid)<length)lo=mid;else hi=mid
  }
  return lo
}
function arch(out:Vector3[],a:Vector3,b:Vector3,length:number,n:number,radius:number){
  const sag=sagOf(a.distanceTo(b),length)
  for(let i=1;i<=n;i++){
    const u=i/n,p=a.clone().lerp(b,u)
    p.y-=4*sag*u*(1-u)
    if(i<n)p.y=Math.max(p.y,ground(p.x,p.z)+radius)
    out.push(p)
  }
}
/** How such a line hangs at rest, near enough: where a cord starts, and all of it in a still view. */
export function droop(a:Vector3,b:Vector3|undefined,length:number,spec:SlackSpec,hold?:Hold,freed?:Freed){
  const {links,radius}=spec
  const out=[a.clone()],at=hold?Math.round(hold.share*links):0
  if(hold)arch(out,a,hold.where,length*at/links,at,radius)
  const from=hold?hold.where:a,rest=length*(links-at)/links
  arch(out,from,b??V(from.x,from.y-rest,from.z),rest,links-at,radius)
  if(freed){
    // Each part of it falls to its place from where it was held.
    const fall=MOON_G*Math.max(0,freed.since)**2/2
    droop(a,freed.b,length,spec,freed.hold,freed.before).forEach((p,i)=>{
      const way=p.distanceTo(out[i])
      if(way>fall)out[i].lerpVectors(p,out[i],fall/way)
    })
  }
  return out
}

type Line={cord:Cord,seen:number,still:number,
  /** Steps of settling still to do. */
  settle:number,
  /** Time still to be run: crew steps nobody saw, and less than a step of the solver, s. */
  due:number,
  /** The ends, the hold and the length when it last moved. */
  a:Vector3,b?:Vector3,hold?:Vector3,length:number,
  /** How far it still is from the hand that took it. */
  slip:Vector3,
  /** The speeds of its top, its lower end and its hold, m/s. */
  speeds:[number,number,number],
  /** Where its nodes were before the last step. */
  from:Vector3[],
  /** Since it was let go: the time, the speed of what let go and its length then. */
  loose?:{for:number,speed:number,length:number}}
const away=(p?:Vector3,q?:Vector3)=>p&&q?p.distanceTo(q)>stirred:p!==q
/** The slack lines of one view, by name. They run on the crew's clock, like the loose objects. */
export class Slack{
  private cords=new Map<string,Line>()
  private frame=0
  private dt=0
  private allowance=0
  private unseen=false
  /** Wall-clock milliseconds spent here in the last frame. */
  cost=0
  constructor(private eagle:Surface){}
  /** `unseen`: a crew step between two pictures. */
  begin(dt:number,unseen=false){
    this.unseen=unseen
    for(const [key,c] of this.cords)if(c.seen<this.frame)this.cords.delete(key)
    this.frame++;this.dt=Math.max(0,dt);this.cost=0;this.allowance=settlePerPicture
  }
  clear(){this.cords.clear()}
  /** Works the solver on a cord nobody sees, while the walk loads: its first steps are slow. */
  rehearse(a:Vector3,b:Vector3,length:number,spec:SlackSpec){
    const cord=new Cord(a,b,spec.links,spec.radius,length,spec.bend,spec.loss)
    droop(a,b,length,spec).forEach((p,i)=>cord.p[i].copy(p))
    for(let i=0;i<rehearsal;i++)cord.step(longest,a,b,this.eagle,undefined,undefined,1)
  }
  /** Does this line hang with its lower end free? */
  free(key:string){
    const c=this.cords.get(key)
    return !!c&&!c.b
  }
  hang(key:string,a:Vector3,b:Vector3|undefined,length:number,spec:SlackSpec,hold?:Hold,freed?:Freed){
    const asleep=this.cords.get(key)
    // Nothing to do, and nothing to allocate, for a line at rest: most of them, most of the time.
    if(asleep&&!asleep.settle&&asleep.still>=restAfter&&!away(asleep.a,a)&&!away(asleep.b,b)&&
      !away(asleep.hold,hold?.where)&&Math.abs(asleep.length-length)<=stirred){
      asleep.seen=this.frame
      asleep.speeds.fill(0)
      asleep.due=0
      return asleep.cord.p as readonly Vector3[]
    }
    const t0=performance.now()
    const pin=hold&&{index:Math.round(hold.share*spec.links),where:hold.where}
    const surface=spec.against??this.eagle
    let c=this.cords.get(key)
    if(c&&(c.cord.p[0].distanceTo(a)>jump||b&&c.cord.p[spec.links].distanceTo(b)>jump))c=undefined
    if(!c){
      const cord=new Cord(a,a,spec.links,spec.radius,length,spec.bend,spec.loss)
      droop(a,b,length,spec,hold,freed).forEach((p,i)=>cord.p[i].copy(p))
      this.cords.set(key,c={cord,seen:this.frame,still:0,settle:settleSteps,due:0,a:a.clone(),b:b?.clone(),hold:hold?.where.clone(),length,slip:V(),speeds:[0,0,0],from:cord.p.map(p=>p.clone())})
    }else if(c.seen!==this.frame){
      const alone=!hold&&!c.hold,time=alone?this.dt+c.due:this.dt,whole=Math.floor(time/longest+1e-6)
      if(alone&&!b===!c.b&&(this.unseen||!whole)){
        c.seen=this.frame
        c.due=time
        if(!this.unseen){
          c.cord.p[0].copy(a)
          if(b)c.cord.p[spec.links].copy(b)
        }
        return c.cord.p as readonly Vector3[]
      }
      const steps=alone?Math.min(substeps,Math.max(1,whole)):undefined,dt=steps?steps*longest:time
      c.due=alone?Math.max(0,time-whole*longest):0
      c.seen=this.frame
      if(pin&&!c.hold)c.slip.subVectors(c.cord.p[pin.index],pin.where)
      if(c.b&&!b||c.hold&&!hold){
        const p=c.cord.p
        c.loose={for:0,speed:Math.max(c.b&&!b?c.speeds[1]:0,c.hold&&!hold?c.speeds[2]:0),length:Math.max(c.loose?.length??0,p.reduce((sum,q,i)=>i?sum+q.distanceTo(p[i-1]):0,0))}
      }else if(b&&!c.b||hold&&!c.hold)c.loose=undefined
      const moved=(p?:Vector3,q?:Vector3)=>p&&q?p.distanceTo(q):0
      if(time){
        c.speeds[0]=moved(c.a,a)/time;c.speeds[1]=moved(c.b,b)/time;c.speeds[2]=moved(c.hold,hold?.where)/time
      }
      if(away(c.a,a)||away(c.b,b)||away(c.hold,hold?.where)||Math.abs(c.length-length)>stirred){
        c.a.copy(a);c.b=b?.clone();c.hold=hold?.where.clone();c.length=length;c.still=0
      }
      if(dt&&!c.settle&&c.still<restAfter){
        const {loose}=c
        c.cord.length=Math.max(length,loose?.length??0)
        const free=loose&&loose.for<falling?loose:undefined
        const {from,cord:{p,v}}=c
        for(let i=0;i<p.length;i++)from[i].copy(p[i])
        c.slip.multiplyScalar(Math.exp(-taking*dt))
        c.cord.step(dt,a,b,surface,pin&&{index:pin.index,where:pin.where.clone().add(c.slip)},undefined,steps)
        if(free){
          // The solver would take in at once what his hand had drawn out.
          free.for+=dt
          const most=free.speed+Math.max(...c.speeds)+MOON_G*free.for
          for(let i=1;i<p.length;i++){
            p[i].sub(from[i]).clampLength(0,most*dt).add(from[i])
            v[i].clampLength(0,most)
          }
        }
        // By the way it went: a velocity still has the pull of the last substep in it.
        c.still=p.some((q,i)=>q.distanceToSquared(from[i])>(restSpeed*dt)**2)?0:c.still+dt
      }
    }
    if(c.settle&&this.allowance&&!this.unseen){
      while(c.settle&&this.allowance){
        c.cord.step(longest,a,b,surface,pin,undefined,1)
        c.settle--;this.allowance--
      }
      for(const v of c.cord.v)v.setScalar(0)
    }
    this.cost+=performance.now()-t0
    return c.cord.p as readonly Vector3[]
  }
}
/** The nodes of a slack line now. A still view, with no physics, shows it at rest. */
export function hang(key:string,a:Vector3,b:Vector3|undefined,length:number,spec:SlackSpec,hold?:Hold,freed?:Freed):readonly Vector3[]{
  return hardware()?.slack.hang(key,a,b,length,spec,hold,freed)??droop(a,b,length,spec,hold,freed)
}
/** Does this line hang now with its lower end free? */
export const hangsFree=(key:string)=>!!hardware()?.slack.free(key)
/** Where the line is at a share of its length. */
export function along(line:readonly Vector3[],share:number){
  const at=share*(line.length-1),i=Math.min(line.length-2,Math.floor(at))
  return line[i].clone().lerp(line[i+1],at-i)
}
/** Draws webbing along it. The width turns only as far as each bend asks, so that a
 * strip that hangs straight down does not spin. */
export function ribbon(f:Frame,id:string,line:readonly Vector3[],across:Vector3,scale=V(1,1,1),centred=false){
  const width=across.clone(),y=V(),normal=V()
  for(let i=1;i<line.length;i++){
    const a=line[i-1],length=y.subVectors(line[i],a).length()
    if(length<1e-4)continue
    y.divideScalar(length)
    normal.crossVectors(width,y)
    if(normal.lengthSq()<1e-8)normal.set(-y.z,y.x,y.y).cross(y)
    normal.normalize()
    width.crossVectors(y,normal)
    f.draw(id,M().makeBasis(width,y,normal).setPosition(centred?middle.copy(a).addScaledVector(y,length/2):a)
      .scale(V(scale.x,length*scale.y,scale.z)))
  }
}
