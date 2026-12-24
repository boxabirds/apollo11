import {proximity} from './contactGeometry.ts'
import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V,M,Y,Z,child} from '../gpu/geometry.ts'
import {clamp,mix,smooth,DEG} from '../flight/math.ts'
import {body} from '../flight/locomotion.ts'
import shape from '../data/glove.json' with {type:'json'}
import {hoseGap} from './suitContact.ts'
import {Bearing,shoulderLimit,stops} from './handPose.ts'
import {padContacts} from './handLoad.ts'
import {gripSeat} from './glove.ts'
import type {Pose} from './body.ts'

type Point=Vector3
type Leg={hip:Point,ankle:Point,leg:{lower:Matrix4}}
export type PriorArm={
  /** How far a free hand is held off his side, m. */
  aside?:number,
  /** How far it stays clear of the other man, in the chest's axes. */
  apart?:Point,
  /** Where the hand was asked to be, and what it still had to travel after
   * its target jumped. Both in the world. */
  wanted?:Point,lag?:Point,
  /** How fast the elbow was moving past the chest, m/s in the chest's axes. */
  drift?:Point,
  /** How fast the wrist was bending, back and sideways, rad/s. */
  bending?:[number,number],shoulder?:Point,hip?:Point,leg?:{lower:Matrix4},glove:Matrix4,arm:{lower:Matrix4},wrist:Matrix4,
  /** The arm as it would be without its gesture, for the solver to go on from. */
  under?:PriorArm}
type Arm=Omit<PriorArm,'hip'|'leg'|'under'>&{shoulder:Point,arm:{upper:Matrix4,lower:Matrix4,flex:number,end:Point},missed:boolean,leapt:boolean}
export type Prior={guards?:Guard[],chest:Matrix4,limbs:PriorArm[]}
const U=body.humerus,D=body.forearm,L=Math.hypot(...shape.anchor)
const offset=Math.atan2(shape.anchor[2],-shape.anchor[1])
const minArm=Math.sqrt(U*U+D*D+2*U*D*Math.cos(137*DEG))
const maxArm=U+D-.00004
const limit=(x:number)=>clamp(x,-1,1)
const point=(m:Matrix4,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(m)
const Xdir=(m:Matrix4)=>V(1).transformDirection(m)
const Ydir=(m:Matrix4)=>V(0,1).transformDirection(m)
const unit=(p:Point)=>p.multiplyScalar(1/Math.max(1e-12,p.length()))
const turned=(p:Point,m:Matrix4)=>p.clone().transformDirection(m).multiplyScalar(p.length())
const reject=(p:Point,u:Point)=>p.clone().addScaledVector(u,-p.dot(u))
function orthogonal(p:Point,u:Point){
  const n=reject(p,u)
  if(n.lengthSq()>.000001)return unit(n)
  return unit(reject(Math.abs(u.x)<.71?V(1):V(0,1),u))
}
const positive=(x:number)=>Math.max(0,x)
const sq=(x:number)=>x*x
const violation=(gap:number)=>sq(Math.min(0,gap))

function rounded(p:Point,x:number,y:number,z:number,w:number,h:number,d:number,r:number){
  const a=Math.abs(p.x-x)-w+r,b=Math.abs(p.y-y)-h+r,c=Math.abs(p.z-z)-d+r
  const m=Math.max(a,b,c)
  return (m<0?m:Math.sqrt(sq(positive(a))+sq(positive(b))+sq(positive(c))))-r
}
function segment(p:Point,a:Point,b:Point){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
  const t=clamp((dx*x+dy*y+dz*z)/Math.max(1e-10,dx*dx+dy*dy+dz*dz))
  return Math.sqrt(sq(x-dx*t)+sq(y-dy*t)+sq(z-dz*t))
}

type Sample={p:Point,r:number}
/** World-space capsule. A handle admits the palm and gripping fingers.
 * A solid obstacle, for example a closed pocket, excludes all samples.
 * `partner`: a part of the other man's arm. */
export type Guard={a:Point,b:Point,r:number,solid?:boolean,rigid?:boolean,partner?:boolean}
const radii=[.092,.088,.082,.079,.067,.06,.052]
export const armSkin=(s:Point,e:Point,w:Point,g:Matrix4):Sample[]=>[
  s.clone().lerp(e,.65),e,e.clone().lerp(w,.333),e.clone().lerp(w,.667),
  w,point(g,0,-.078,.015),point(g,0,-.15,.063)
].map((p,i)=>({p,r:radii[i]}))
const minX=(k:number,samples:Sample[])=>{
  let x=Infinity
  for(const {p,r} of samples)x=Math.min(x,k*p.x-r)
  return x
}
const moved=(a:Point,b:Point)=>{
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z
  return Math.sqrt(x*x+y*y+z*z)
}
/** How far a point is from the suited trunk alone, without pack or hoses, in chest coordinates. */
export const trunkGap=(p:Point)=>rounded(p,0,.331,-.003,.237,.271,.171,.119)
export function shell(p:Point){
  let d=trunkGap(p)
  if(p.y>.488)d=Math.min(d,rounded(p,0,.784,.023,.154,.179,.179,.114))
  if(p.z>.038&&p.y>.19)d=Math.min(d,rounded(p,0,.423,.246,.151,.103,.086,.018))
  if(p.z>.037&&p.y>.359)d=Math.min(d,rounded(p,0,.5425,.265,.068,.0575,.108,.019))
  if(p.z<.01)d=Math.min(d,rounded(p,0,.503,-.281,.234,.438,.142,.038))
  if(p.y<.407)d=Math.min(d,rounded(p,0,.228,0,.239,.047,.1845,.044))
  if(p.x>-.426&&p.x<.444&&p.z>-.38&&p.z<.43&&p.y<.935&&p.y>-.11){
    d=Math.min(d,hoseGap(p))
  }
  return d
}
// Relative closest approach of two continuously moving spheres, including
// endpoints. Both bodies are expressed in the moving chest frame.
function spheres(a:Point,b:Point,c:Point,d:Point,r:number){
  const x=a.x-c.x,y=a.y-c.y,z=a.z-c.z
  const dx=b.x-d.x-x,dy=b.y-d.y-y,dz=b.z-d.z-z
  const t=clamp(-(x*dx+y*dy+z*dz)/Math.max(1e-12,dx*dx+dy*dy+dz*dz))
  const old=x*x+y*y+z*z
  const depth=Math.sqrt(sq(x+dx*t)+sq(y+dy*t)+sq(z+dz*t))-r
  // A recovery from a previously intersecting sample is allowed to
  // increase its clearance. Keep the endpoint test independent.
  if(old<r*r)return Math.min(Math.sqrt(sq(x+dx)+sq(y+dy)+sq(z+dz))-r,depth+r-Math.sqrt(old))
  return depth
}
type MovingGuard=Guard&{oldA:Point,oldB:Point,motion:number,heldAt:number}
// A signed distance is 1-Lipschitz. Between two trajectory samples,
// if half their motion cannot exhaust the remaining clearance, no
// intermediate sample is needed. Otherwise bisect to 2 mm of travel.
function sweep(a:Point,b:Point,r:number,before:number,after:number,guard?:MovingGuard){
  const motion=moved(a,b)+(guard?.motion??0)
  if(Math.min(before,after)>motion*.5||motion<.002)return after
  const at=V(),start=V(),end=V()
  let value=after
  const check=(u:number,v:number,du:number,dv:number)=>{
    const range=motion*(v-u)
    if(range<=.002||Math.min(du,dv)>=range*.5)return
    const t=(u+v)*.5
    at.copy(a).lerp(b,t)
    const d=guard?segment(at,start.copy(guard.oldA).lerp(guard.a,t),end.copy(guard.oldB).lerp(guard.b,t))-guard.r:shell(at)
    const gap=d-r-Math.min(before,0)*(1-t)
    value=Math.min(value,gap)
    if(range<.006||gap<=Math.min(du,dv)-range*.4)return
    check(u,t,du,gap)
    check(t,v,gap,dv)
  }
  check(0,1,Math.max(0,before),after)
  return value
}

export class SuitSpace{
  readonly inv:Matrix4
  readonly before:Matrix4
  readonly guards:MovingGuard[]=[]
  readonly past:Array<Sample[]|undefined>=[]
  /** Something pushes a closed hand off its hold. The arm gives way in any
   * direction it can, whatever it was doing. */
  yielded=false
  readonly now:Array<Sample[]|undefined>=[]
  /** As `past`, without a gesture. */
  readonly own:Array<Sample[]|undefined>=[]
  constructor(readonly chest:Matrix4,legs:Leg[],readonly prior?:Prior,readonly dt=0,readonly pose?:Pose){
    this.inv=chest.clone().invert()
    this.before=prior?prior.chest.clone().invert():this.inv
    for(let i=0;i<2;i++){
      const {hip,leg}=legs[i],previous=prior?.limbs[i]
      const a=hip.clone().applyMatrix4(this.inv),b=point(leg.lower).applyMatrix4(this.inv)
      const oldA=previous?.hip?.clone().applyMatrix4(this.before)??a
      const oldB=previous?.leg?point(previous.leg.lower).applyMatrix4(this.before):b
      this.guards.push({a,b,oldA,oldB,motion:Math.max(moved(a,oldA),moved(b,oldB)),r:.116,heldAt:0})
      if(previous?.shoulder){
        this.past[i]=this.skin(previous)
        this.own[i]=previous.under?this.skin(previous.under):this.past[i]
      }
    }
    for(const [i,{a,b,r,solid,rigid,partner}] of (pose?.guards??[]).entries()){
      const start=a.clone().applyMatrix4(this.inv),end=b.clone().applyMatrix4(this.inv)
      const last=prior?.guards?.[i]
      const oldA=last?a.clone().copy(last.a).applyMatrix4(this.before):start
      const oldB=last?b.clone().copy(last.b).applyMatrix4(this.before):end
      const motion=Math.max(moved(start,oldA),moved(end,oldB))
      if(motion>.23){oldA.copy(start);oldB.copy(end)}
      this.guards.push({a:start,b:end,r,solid,rigid,partner,oldA,oldB,motion:motion>.23?0:motion,heldAt:1})
    }
  }
  /** To his own body and to things, and with `partners` to the other man's arms. */
  distance(p:Point,partners=false){
    let d=shell(p)
    for(let i=0;i<this.guards.length;i++){
      const {a,b,r,solid,partner}=this.guards[i]
      if(partner&&!partners||(i<2?p.y>.49:!solid))continue
      d=Math.min(d,segment(p,a,b)-r)
    }
    return d
  }
  /** How far, and which way, a hand at `p` has to go to be `room` clear of the other man. */
  fromPartner(p:Point,room:number,out:Point){
    out.set(0,0,0)
    let most=0
    const at=V(),line=V()
    for(const {a,b,r,partner} of this.guards){
      if(!partner)continue
      line.subVectors(b,a)
      at.copy(a).addScaledVector(line,clamp(at.subVectors(p,a).dot(line)/Math.max(1e-10,line.lengthSq())))
      at.subVectors(p,at)
      const far=at.length(),depth=room+r-far
      if(depth>most&&far>1e-6){most=depth;out.copy(at).multiplyScalar(depth/far)}
    }
    const chest=this.pose?.partnerChest
    if(!chest)return out
    const his=chest.clone().invert().multiply(this.chest),q=p.clone().applyMatrix4(his)
    const d=shell(q),depth=room-d
    if(depth<=most)return out
    // Straight out of his suit, by the slope of the distance.
    at.set(shell(line.copy(q).setX(q.x+feel))-d,shell(line.copy(q).setY(q.y+feel))-d,shell(line.copy(q).setZ(q.z+feel))-d)
    if(at.lengthSq()<1e-12)return out
    return out.copy(turned(unit(at),his.invert())).multiplyScalar(depth)
  }
  /** The same for the arm as it was a frame ago: its deepest part, and `armRoom` more. */
  armFromPartner(j:number,out:Point){
    out.set(0,0,0)
    const arm=this.own[j],way=V()
    if(arm)for(const n of armParts){
      this.fromPartner(arm[n].p,arm[n].r+armRoom,way)
      if(way.lengthSq()>out.lengthSq())out.copy(way)
    }
    return out
  }
  /** The arm of the last frame as it was solved, without a gesture laid over it. */
  solved(j:number):PriorArm|undefined{const l=this.prior?.limbs[j];return l?.under??l}
  /** Where an arm really is, for the other one to keep clear of. */
  keep(j:number,{shoulder,arm,glove}:Limb){
    const own=this.inv.clone().multiply(glove)
    this.now[j]=armSkin(shoulder.clone().applyMatrix4(this.inv),point(arm.lower).applyMatrix4(this.inv),point(own),own)
  }
  private skin({shoulder,arm,glove}:PriorArm){
    const own=this.before.clone().multiply(glove)
    return armSkin(shoulder!.clone().applyMatrix4(this.before),point(arm.lower).applyMatrix4(this.before),point(own),own)
  }
  constraints(j:number){
    const k=j?1:-1
    const crawl=this.pose?.crawl
    const aperture=this.pose?.aperture
    const toCabin=(crawl?.cabin??aperture?.cabin)?.clone().invert().multiply(this.chest)
    const toDoor=(crawl?.door??aperture?.door)?.clone().invert().multiply(this.chest)
    const sample=V()
    const partner=this.pose?.partnerChest?.clone().invert().multiply(this.chest)
    const prior=this.own[j]
    const other=this.now[1-j]??this.past[1-j]
    const before=this.past[1-j]??other
    const clearance=prior?.map(({p,r})=>shell(p)-r)
    const right=other?-Math.min(minX(-k,other),minX(-k,before!)):-Infinity
    return (n:number,p:Point)=>{
      const r=radii[n]
      const old=prior?.[n].p??p
      const gap=shell(p)-r
      let d=gap
      if(clearance&&Math.min(gap,clearance[n])>.0001&&Math.min(gap,clearance[n])<.145){
        d=sweep(old,p,r,clearance[n],gap)
      }
      if(partner){
        const otherGap=shell(sample.copy(p).applyMatrix4(partner))-r
        d=Math.min(d,otherGap+2.3*Math.min(0,otherGap-.005))
      }
      if(other&&Math.min(k*old.x,k*p.x)<right+r+.018){
        for(let i=0;i<other.length;i++){
          const q=other[i],last=before![i].p
          d=Math.min(d,spheres(old,p,last,q.p,r+q.r))
        }
      }
      for(let i=0;i<this.guards.length;i++){
        const g=this.guards[i]
        if(!g.heldAt&&Math.min(old.y,p.y)>.479)continue
        if(g.heldAt&&!g.solid&&n>=5)continue
        const sum=r+g.r
        const next=segment(p,g.a,g.b)-sum
        d=Math.min(d,g.rigid?next+2.3*Math.min(0,next-.005):next)
        if(next>0&&next<.156&&prior){
          const oldGap=segment(old,g.oldA,g.oldB)-sum
          if(oldGap>0)d=Math.min(d,sweep(old,p,r,oldGap,next,g))
        }
      }
      if(toCabin){
        sample.copy(p).applyMatrix4(toCabin)
        const edge=Math.min(.4064-Math.abs(sample.x),.4064-Math.abs(sample.y-4.1424))
        const depth=Math.abs(sample.z-2.1345)-.078
        const extra=n>=4?.021:.004
        let margin=Math.max(edge,depth)-r-extra
        if(toDoor){
          sample.copy(p).applyMatrix4(toDoor)
          const door=rounded(sample,0,4.1424,2.0745,.437,.437,.0625,.006)
          if(!crawl?.closing)margin=Math.min(margin,door-r-extra)
          else if(n<5)d=Math.min(d,door-r)
        }
        const reserve=margin+2.85*Math.min(0,margin)
        d=aperture?mix(d,Math.min(d,reserve),aperture.active):Math.min(d,reserve)
      }
      return d
    }
  }
}


// Approximate the sternoclavicular arc and scapular rotation rather
// than adding length to the two measured arm segments. The clavicle
// elevates with the arm and turns forward when reaching across the body.
function girdle(k:number,h:Point,graspLength=L){
  const x=k*h.x-body.shoulder,y=h.y-body.shoulderY,z=h.z-body.shoulderZ
  const length=Math.hypot(x,y,z)
  const u=smooth(-.287,.211,y)
  const high=smooth(.045,.51,y)
  const forward=smooth(.022,.56,z),cross=smooth(.064,-.17,x)
  const far=smooth(.48,.707,length)
  const protract=clamp(.59*forward+.22*cross+.32*far*forward)
  const pitch=.083+.111*u+.122*high-.081*far*(1-u)
  const back=.515-.396*protract+.13*high
  const clavicle=.154
  const reach=clavicle*Math.cos(pitch)
  const blade=.098+.391*u+.215*high
  const shoulder=V(
    k*(.031+reach*Math.cos(back)+.043*Math.cos(blade)-.019*cross),
    .497+clavicle*Math.sin(pitch)+.024*Math.sin(blade)+.007,
    .091-reach*Math.sin(back)-.018+.044*protract
  )
  const delta=h.clone().sub(shoulder)
  const extra=delta.length()-(maxArm+graspLength-.002)
  if(extra>0)shoulder.addScaledVector(unit(delta),Math.min(.057,extra))
  return shoulder
}

/** Shoulder and elbow tucked under the trunk for the 812.8 mm opening.
 * We can work out the sequence of open-palm contact points from the
 * available deck space, full fitted arm lengths and hand bend. */
export function deckSupport(k:number,phase:number){
  const u=Math.sin(phase)*k,v=Math.cos(phase)*k
  const root=V(k*.244,.538+.009*u,.061)
  const elbow=V(k*.28,0,.247+.001*v)
  elbow.y=root.y-Math.sqrt(U*U-sq(root.x-elbow.x)-sq(root.z-elbow.z))
  const wrist=V(k*.265,0,.26+.001*u)
  wrist.y=elbow.y+Math.sqrt(D*D-sq(wrist.x-elbow.x)-sq(wrist.z-elbow.z))
  const fore=elbow.clone().sub(wrist).multiplyScalar(1/D)
  const hinge=V().crossVectors(fore,root.clone().sub(elbow)).normalize()
  const roll=159*DEG
  const axis=hinge.clone().applyAxisAngle(fore,-k*roll)
  const normal=V().crossVectors(axis,fore)
  const bend=DEG*(49+3*v)
  const contact=wrist.clone().addScaledVector(fore,-L*Math.cos(bend-offset)).addScaledVector(normal,-L*Math.sin(bend-offset))
  return {root,elbow,wrist,contact,bend,axis,roll}
}

const sign=(x:number)=>x<0?-1:1
const sin35=Math.sin(35*DEG),sin47=Math.sin(47*DEG)

// Each prospective wrist lies on a sphere around the tool. The
// intersection of two more spheres gives a circle of feasible elbows.
// Search that circle with the chest, helmet, pack and both knees present.
// Treat the pressure glove disconnect separately from the palm.
// The metal ring and the stepped gauntlet turn with the forearm.
// Test three short sections against each face before accepting an
// elbow solution. The skin pass checks the full mesh afterwards.
const rings=[[-.019,.016,.065],[.016,.083,.073],[.083,.132,.079]]
function cuffFit(panels:Pose['panels'],chest:Matrix4){
  const planes=panels?.filter(p=>!p.loop&&!p.round).map(({matrix,half})=>({at:matrix.clone().multiply(chest),half}))
  if(!planes?.length)return
  const p=V(),d=V()
  return (w:Point,fore:Point)=>{
    let worst=0
    for(const {at,half:h} of planes){
      p.copy(w).applyMatrix4(at)
      if(Math.abs(p.x)>h.x+.164||Math.abs(p.y)>h.y+.164||Math.abs(p.z)>h.z+.164)continue
      d.copy(fore).transformDirection(at)
      const a=Math.sqrt(positive(1-d.x*d.x)),b=Math.sqrt(positive(1-d.y*d.y)),c=Math.sqrt(positive(1-d.z*d.z))
      for(const [lo,hi,r] of rings){
        const x=.5*(lo+hi),t=.5*(hi-lo)
        const depth=Math.min(
          h.x+a*r+Math.abs(d.x)*t-Math.abs(p.x+x*d.x),
          h.y+b*r+Math.abs(d.y)*t-Math.abs(p.y+x*d.y),
          h.z+c*r+Math.abs(d.z)*t-Math.abs(p.z+x*d.z))
        worst=Math.max(worst,depth)
      }
    }
    return 16900*sq(worst)
  }
}

// The palm must have room to turn before the finger joints close.
// Test a sparse envelope of the swept leather in the same coordinates
// as the rigid tool. The final finger contacts use the individual links.
function palmRoom(faces:Pose['facesLeft'],chest:Matrix4,grip:Point,k:number,curl:number){
  if(!faces?.length)return
  const centre=grip.clone().applyMatrix4(chest)
  const nearby=faces.filter(f=>centre.distanceToSquared(f.center)<(0.42+f.reach)**2)
  if(!nearby.length)return
  const inv=chest.clone().invert(),turn=new Quaternion().setFromRotationMatrix(inv)
  const solids=nearby.map(b=>({...b,center:b.center.clone().applyMatrix4(inv),rotation:turn.clone().multiply(b.rotation)}))
  const point=V(),n=V()
  return (w:Point,x:Point,y:Point,z:Point,fore:Point)=>{
    let depth=0
    function sample(dx:number,dy:number,dz:number,r:number){
      point.copy(w).addScaledVector(x,-k*dx).addScaledVector(y,dy).addScaledVector(z,dz)
      for(const b of solids){
        if(point.distanceToSquared(b.center)>sq(b.reach+r))continue
        depth=Math.max(depth,r-proximity(point,b,n))
      }
    }
    for(const sign of [-1,1]){
      sample(.033*sign,-.083,.007,.034)
      sample(.039*sign,-.115,.032,.017)
      sample(.035*sign,-.177+.02*curl,.05+.041*curl,.015)
    }
    sample(0,-.036,0,.049)
    sample(0,-.073,.006,.044)
    sample(0,-.107,.006,.044)
    sample(0,-.139,.014,.021)
    sample(.023,-.139,.014,.021)
    sample(-.023,-.139,.014,.021)
    sample(-.049,-.062,.038,.023)
    for(let i=0;i<=5;i++){
      const r=(i<4?0.041:0.052000000000000005)
      point.copy(w).addScaledVector(fore,.02+i*.046)
      for(const b of solids){
        if(point.distanceToSquared(b.center)>sq(b.reach+r))continue
        const d=proximity(point,b,n)
        if(d<r)depth=Math.max(depth,(r-d)*2.3)
      }
    }
    return depth*depth
  }
}

const easyWrist=.38 // rad a loaded wrist bends without strain
const wristFight=28 // cost per rad² beyond it
const asideOut=1.2 // m/s at which a free hand gives way
const asideBack=.3 // m/s back to his side
const handRoom=.11 // m a free hand keeps between its middle and the other man
const meetRoom=.2 // m from him to what he holds out: a hand that is to take it cannot keep clear of him
const armRoom=.02 // m the arm behind it comes back only this clear of him
const armParts=[1,2,3,4] // elbow, forearm and wrist among its samples
const feel=.002 // m, to find the way out of a suit
const onHold=.9 // reach at which the glove counts as on its mark
const slack=.5 // share of a grip below which the hand is open
const leap=6 // m/s: no reach of his is this fast, so the target has jumped
const handSpeed=3 // m/s past the chest: faster than any stroke of a tool
const sparse=.05 // s: frames further apart show no travel
const approaches=6 // halvings of the way to a place out of reach
const elbowSpeed=2.04 // m/s past the chest, before it costs dearly
// An arm that is caught against him goes round to a better posture, and it has to travel
// there at that speed: it cannot be on the other side in the next frame.
const travels=[1,.5,0,1.25,1.5,2,3,4,6] // of that, in order of trial
const rollSpeed=elbowSpeed/U // rad/s of the arm about its length: the same pace at a right angle
const overPace=1.1 // times the limit that still passes
// A hand at work that is held back is late for its hold, or strikes it as it catches up.
// So its arm is only kept from turning over at once: at this many times the limit.
const flap=2.5
const idlePace=.6 // of the rates of turn, for a hand with nothing to do
const waits=.005 // m that a hand stays behind its mark for the arm: a finger's give
const halfway=.5,wristTries=[-1,-.5,0,.5,1] // of the way; of what the wrist may bend beside it
const elbowMass=.5 // in units of cost: cost per (m/s)², twice over
const wristRate=8.6 // rad/s
const wristMass=.02 // the same per (rad/s)² for the glove on the wrist
// Mass settles what is left open between equal poses. A hand that has to go
// somewhere fast must win: past these the cost grows in a line, not a square.
const elbowGive=.006 // m from where it was heading
const wristGive=.06 // rad
const inTheWay=76000 // cost per m² of palm inside what is next to the hold
// A hand that has been pushed off its hold turns clear of the thing beside it.
const turnClear=20 // times that cost
const yielding=(d2:number,scale:number)=>2*scale*scale*(Math.sqrt(1+d2/(scale*scale))-1)
const followThrough=.05 // s for which a swinging elbow keeps its speed
// The fit of the arm's four free turns (rad, and cost per rad²).
const freedoms=4
const fitting=[.02,.006,.002] as const // steps either side, coarse to fine
const stiff=.05 // the least curvature it believes in
const blocked=5 // curvature towards a stop, where only one side is open
const longest=.3
const halvings=4
const settled=1e-7
const mostDamping=1e6,dampingGrowth=8,noTurn=1e12
const factor=new Float64Array(freedoms*freedoms)
const list=()=>new Float64Array(freedoms)
const fit={x:list(),lo:list(),hi:list(),base:list(),plus:list(),minus:list(),slope:list(),step:list(),curve:new Float64Array(freedoms*freedoms)}
/** Newton's step for a small symmetric matrix, damped until it goes down. */
function descend(a:Float64Array,g:Float64Array,x:Float64Array){
  const n=g.length
  for(let damping=0;damping<mostDamping;damping=damping*dampingGrowth||stiff){
    let sound=true
    for(let i=0;i<n&&sound;i++)for(let j=0;j<=i;j++){
      let v=a[i*n+j]
      if(i===j)v=Number.isFinite(v)?v+damping:noTurn
      for(let k=0;k<j;k++)v-=factor[i*n+k]*factor[j*n+k]
      if(i!==j)factor[i*n+j]=v/factor[j*n+j]
      else if(v>1e-9)factor[i*n+i]=Math.sqrt(v)
      else sound=false
    }
    if(!sound)continue
    for(let i=0;i<n;i++){let v=-g[i];for(let k=0;k<i;k++)v-=factor[i*n+k]*x[k];x[i]=v/factor[i*n+i]}
    for(let i=n-1;i>=0;i--){let v=x[i];for(let k=i+1;k<n;k++)v-=factor[k*n+i]*x[k];x[i]=v/factor[i*n+i]}
    return
  }
  x.fill(0)
}
const elbowLow=4000 // cost per square metre of elbow above the shoulder
const overheadShare=.6 // of a hand's height above the shoulder that the elbow may follow
export function suitedArm(space:SuitSpace,pose:Pose,k:number,rest:Point,natural:Matrix4,translation?:Point,nearest=true):Arm{
  const {inv,chest,dt}=space
  const seat=gripSeat(k<0?pose.pinchRight:pose.pinchLeft)
  const L=Math.hypot(seat[1],seat[2]),C=-seat[1]/L,S=seat[2]/L
  const offset=Math.atan2(S,C)
  const j=k<0?0:1
  const aim=k<0?pose.right:pose.left
  const weight=aim?(k<0?pose.reachRight:pose.reachLeft)??1:0
  const axis=k<0?pose.rightAxis:pose.leftAxis
  const contact=rest.clone().applyMatrix4(inv)
  if(aim)contact.lerp(aim.clone().applyMatrix4(inv),weight)
  const mid=4*weight*(1-weight)
  contact.x+=k*(pose.handArc?.x??.114)*mid
  contact.z+=(pose.handArc?.z??.129)*mid
  contact.y+=(pose.handArc?.y??0)*mid
  let aside=0
  const apart=V(),push=V()
  // One man's hand at the other's, as in a handover, keeps to its path.
  const meeting=!!aim&&space.fromPartner(aim.clone().applyMatrix4(inv),meetRoom,push).lengthSq()>0
  if(weight<1){
    // Ease idle and approaching fingers away from the thigh, especially
    // when the knee comes forward during a hop or a kneeling reach.
    const floor=smooth(.391,.154,contact.y)
    const offset=.055+.036*floor
    const free=1-smooth(.61,1,weight)
    contact.x+=k*offset*free
    // The unconstrained end effector lies beyond the wrist. Keep
    // some bend in an unloaded elbow as the arm settles below the
    // hip so the forearm never locks out on a glove release.
    contact.y+=.016*smooth(.115,.012,contact.y)*free
    const open=contact.x
    for(let i=0;i<2;i++){
      const safety=.111+.016*floor
      const gap=safety-space.distance(contact,meeting)
      if(gap<=0)break
      aside+=gap
      contact.x+=k*gap*free
    }
    // The nearest thing to the hand can change in one frame, from the thigh
    // to the open air. He gives way at once, and comes back in his own time.
    // A hand that arrives on a hold has none of this left (free).
    const was=space.solved(j)?.aside
    if(was!==undefined&&dt>0&&dt<sparse)aside=clamp(aside,was-asideBack*dt,was+asideOut*dt)
    contact.x=open+k*aside*free
    // From the other man he gives way as he would from anybody: away from him,
    // not away from his own body, which for the arm between them is into him.
    if(!meeting)space.fromPartner(contact,handRoom,apart)
    const last=space.solved(j)?.apart
    if(last&&dt>0&&dt<sparse){
      // The arm behind the hand is in his way just as well. It takes the hand along.
      push.set(0,0,0)
      if(!meeting)space.armFromPartner(j,push)
      const deep=push.length()
      if(deep>0){
        push.setLength(Math.max(0,deep-armRoom)).add(last)
        if(push.length()>apart.length())apart.copy(push)
      }
      const step=apart.clone().sub(last),most=(apart.length()>last.length()?asideOut:asideBack)*dt
      apart.copy(last).add(step.clampLength(0,most))
    }
    contact.addScaledVector(apart,free)
  }
  const before=space.solved(j)
  const asked=contact.clone()
  let lag:Point|undefined
  if(before?.wanted&&dt>0&&dt<sparse&&!pose.crawl&&!pose.climb&&!pose.rail){
    // A job that ends takes its target away in one frame, and the next puts
    // one elsewhere. The hand still has to travel there: what the target
    // jumped is left over, and runs out. A target that only moves fast is
    // followed at once, and so is anything he already has hold of.
    const old=before.wanted,was=old.clone().applyMatrix4(space.before)
    const step=Math.min(old.distanceTo(asked.clone().applyMatrix4(chest)),was.distanceTo(asked))
    if(before.lag)lag=turned(before.lag,space.before).setLength(Math.max(0,before.lag.length()-handSpeed*dt))
    const shut=!!axis&&weight>=onHold&&((k<0?pose.gripRight:pose.gripLeft)??1)>slack
    if(step>leap*dt&&!shut)lag=point(before.glove,...seat).applyMatrix4(space.before).sub(asked)
    if(lag)contact.add(lag)
  }
  const goal=contact.clone()
  if(translation)contact.add(translation)
  const measure=space.constraints(j)
  const pinch=k<0?pose.pinchRight:pose.pinchLeft
  const room=(pinch||(k<0?pose.obstaclesRight||pose.fitGripRight:pose.obstaclesLeft))&&palmRoom(k<0?pose.facesRight:pose.facesLeft,chest,contact,k,(k<0?pose.gripRight:pose.gripLeft)??0)
  const cuff=cuffFit(k<0?pose.rightPanels:pose.panels,chest)
  const root=girdle(k,contact,L)
  const tuck=pose.crawl?.cabin?(pose.crawl.tuck*smooth(1.1,1.8,point(chest).applyMatrix4(pose.crawl.cabin.clone().invert()).z)):0
  const guide=V(k*(.86-.43*tuck),-.79,-.184+1.49*tuck)
  const carrying=weight*(pose.carrying??0)
  const gravity=carrying?V(0,-1,0).transformDirection(inv):null
  // Nobody lifts or holds a load with the elbow raised. In the Apollo film
  // and photographs a suited arm works with the elbow low and close, below
  // the shoulder, and the legs and trunk bring the hand to the load. The
  // grip's own costs never asked for this, so an awkward handle direction
  // could buy itself an elbow above the shoulder. Above the shoulder the
  // elbow may rise only with a hand that is higher still, and then to a
  // part of that height (an overhead reach).
  const upward=V(0,1,0).transformDirection(inv)
  if(gravity){
    // Let the elbow settle under its own weight. The upper sleeve
    // keeps a small abduction angle to clear the inflated jacket.
    guide.lerp(gravity.clone().add(V(k*.21,0,-.18)),carrying)
  }
  const brace=pose.crawl?.brace??0
  const press=k<0?(pose.crawl?.press??0):0
  const support=brace?deckSupport(k,pose.crawl?.cycle??0):null
  if(support){
    // Protract before the palm takes the weight. A shoulder held
    // back until mid-load pulls the folded sleeve into the ribs.
    root.lerp(support.root,smooth(0,.195,brace))
    guide.lerp(support.elbow.clone().sub(root).normalize(),brace)
  }
  const u=contact.clone().sub(root)
  if(u.lengthSq()<1e-12)u.set(0,0,.001)
  const d=clamp(u.length(),.091,maxArm+L-.000001)
  unit(u)
  contact.copy(root).addScaledVector(u,d)
  const shaft=axis?.clone().transformDirection(inv)
  const ideal=unit(Xdir(natural).transformDirection(inv).lerp(V(-1,0,0),pose.crawl?.brace??0))
  const prior=space.solved(j)
  const last=prior?space.before.clone().multiply(prior.glove):null
  const priorX=last?Xdir(last):null
  const priorE=prior?point(prior.arm.lower).applyMatrix4(space.before):null
  // An arm has mass. Left alone, the elbow carries on where it was going and
  // comes to rest, so it cannot start or stop within a frame.
  const inertia=priorE&&dt>0&&!space.yielded?.5*elbowMass/(dt*dt):0
  const coast=priorE?priorE.clone():V()
  if(priorE&&prior?.drift&&dt>0)coast.addScaledVector(prior.drift,dt*Math.exp(-dt/followThrough))
  const lock=shaft?smooth(.027,.71,weight)*(pose.crawl?smooth(.07,.48,(k<0?pose.gripRight:pose.gripLeft)??1):1):0
  const first=orthogonal(guide,u),side=V().crossVectors(u,first)
  const signed=k<0?pose.signedRight:pose.signedLeft
  const palm=(k<0?pose.palmRight:pose.palmLeft)?.clone().transformDirection(inv)
  const wanted=(shaft??ideal).clone()
  let choosing=false
  if(!signed){
    // An open glove can approach a cylindrical handle from either
    // side. Use the reach from shoulder to grip to estimate the two
    // opposed palm normals before the thumb closes around the bar.
    const curl=(k<0?pose.gripRight:pose.gripLeft)??smooth(.68,.97,weight)
    const free=shaft&&!pose.crawl&&!pose.rail&&!pose.climb&&(!priorX||weight<.63||curl<.7)
    choosing=!!free
    const closing=free&&aim?unit(aim.clone().applyMatrix4(inv).sub(root)):u
    // The handle's sign is arbitrary. Estimate both palm normals
    // from the reach. Near an axial approach prefer a thumb beside
    // an upright handle or fingers over a transverse one. Consider
    // the end of a lift before locking the grip.
    const prefer=(dir:Point)=>-.42*V().crossVectors(closing,dir).dot(upward)
      -1.13*dir.x+.35*k*dir.dot(upward)
    const finish=free&&(k<0?pose.finishRight:pose.finishLeft)?.clone().transformDirection(inv)
    const side=free?prefer(wanted)+(finish?1.32*prefer(finish):0)+.17*wanted.dot(priorX??ideal)
      :wanted.dot(weight>.21&&priorX?priorX:ideal)
    if(side<0)wanted.negate()
  }
  const lift=limit(ideal.dot(wanted))
  const orient=lift>.97||lock===1?wanted:ideal.clone()
  if(orient===wanted)unit(orient.lerp(ideal,1-lock))
  else{
    const normal=V().crossVectors(ideal,wanted)
    if(normal.lengthSq()<1e-9)normal.copy(orthogonal(guide,ideal))
    orient.applyAxisAngle(unit(normal),Math.acos(lift)*lock)
  }
  if(support)unit(orient.lerp(support.axis,brace))
  const axisA=first.dot(orient),axisB=side.dot(orient),axisC=u.dot(orient)
  const axisD=Math.sqrt(axisA*axisA+axisB*axisB)
  const priorY=last?Ydir(last):null
  const priorF=prior?Ydir(prior.wrist).transformDirection(space.before):null
  const priorZ=last?V(0,0,1).transformDirection(last):null
  const oldSwivel=priorE?orthogonal(priorE.clone().sub(root),u):first
  const oldC=first.dot(oldSwivel),oldS=side.dot(oldSwivel)
  const oldFlex=priorF&&priorZ?Math.asin(limit(-priorF.dot(priorZ))):.17
  const oldDev=priorF&&priorX&&priorY?Math.atan2(priorF.dot(priorX),priorF.dot(priorY)):0
  const speed=dt>0?clamp(1/(60*dt),.16,2):0
  const bearing=new Bearing()
  const priorH=prior?Xdir(prior.arm.lower).transformDirection(space.before):null
  const oldRoll=priorH&&priorF&&priorZ?clamp(Math.atan2(-k*priorH.dot(priorZ),V().crossVectors(priorH,priorF).dot(priorZ)),0,165*DEG):1.32
  // A hand on its way to something, or one he crawls on, has work to be in time for.
  const pace=aim||pose.crawl?1:idlePace
  const rate=wristRate*pace*dt
  if(priorH&&brace<.995)bearing.limitRoll(oldRoll,rate)
  let bounded=priorE!==null&&brace<.99
  // The glove has mass as well, and turns about the wrist no more abruptly.
  const wristInertia=priorE&&dt>0&&!space.yielded?.5*wristMass/(dt*dt):0
  const glide=dt*Math.exp(-dt/followThrough)
  const coastFlex=oldFlex+(prior?.bending?.[0]??0)*glide,coastDev=oldDev+(prior?.bending?.[1]??0)*glide
  const p=V(),e=V(),w=V(),gx=V(),gy=V(),gz=V(),q=V(),r=V(),t=V(),fore=V(),armX=V(),armY=V(),armZ=V()
  const best={cost:Infinity,upper:M(),glove:M(),flex:0,angle:0,offset:0,c:1,s:0}
  const comfort=pose.crawl||pose.rail||pose.climb?0:weight
  const gripAxisWeight=(j?pose.axisWeightLeft:pose.axisWeightRight)??pose.axisWeight??7.3
  const take=k<0?pose.takeRight:pose.takeLeft
  // The search drops a candidate as soon as it costs more than the best.
  // The fit in settle() needs the true cost of a neighbour that is worse.
  let probing=false
  const worse=(cost:number)=>!probing&&cost>=best.cost
  function score(cost:number,f:number,b:number,c:number,s:number,z0:Point){
    const rise=e.dot(upward)-root.dot(upward),overhead=positive(contact.dot(upward)-root.dot(upward))
    cost+=elbowLow*sq(positive(rise-overheadShare*overhead))
    cost+=wristInertia*yielding(sq(f-coastFlex)+sq(b-coastDev),wristGive)
    const co=Math.cos(f)
    if(gravity){
      // For fixed shoulder and grip, the moving portion of the arm's
      // gravitational potential is proportional to elbow height.
      // Prefer small wrist deflections under a sustained load.
      const lift=1+limit(armY.dot(gravity))
      cost+=carrying*(.48*lift+.28*f*f+.45*b*b)
      // Past a comfortable bend the pressurised wrist fights back, so a
      // load is not carried on a cocked hand.
      cost+=carrying*wristFight*sq(positive(Math.abs(f)-easyWrist))
    }
    const alignment=limit(gx.dot(orient))
    const fit=1-(!signed&&!choosing&&lock>.95?Math.abs(alignment):alignment)
    cost+=(.23+lock*gripAxisWeight)*fit
    if(palm)cost+=(pose.twistGrip??(room?21:2.73))*(1-carrying)*weight*(pose.crawl?press:1)*(1-limit(gz.dot(palm)))
    if(priorY&&priorX&&priorZ){
      const delta=3-priorX.dot(gx)-priorY.dot(gy)-priorZ.dot(gz)
      cost+=speed*.381*delta+12*sq(positive(Math.sqrt(positive(delta))-10*dt))
      if(lock>.34&&delta>.043)cost+=362*sq(positive(Math.sqrt(delta)-Math.max(.208,14*dt)))
    }
    if(worse(cost))return Infinity
    w.copy(contact).addScaledVector(gy,L*C).addScaledVector(gz,-L*S)
    if(cuff){
      cost+=cuff(w,fore)
      if(worse(cost))return Infinity
    }
    if(support){
      // Align the open palm with the future floor contact before
      // it becomes load bearing, while the wrist can still turn.
      cost+=37*brace**3*(1-limit(gx.dot(support.axis)))
      cost+=4138*brace*(e.distanceToSquared(support.elbow)+w.distanceToSquared(support.wrist))
    }
    const dot=fore.dot(armY)
    if(dot>.999999999)return Infinity
    armZ.copy(armY).multiplyScalar(dot).sub(fore)
    unit(armZ)
    armX.crossVectors(armY,armZ)
    const face=armZ.dot(z0)
    const rotation=-k*armX.dot(gz)/co
    // Roll is measured about the radius and ulna. A reversible grip
    // usually costs less with the palm down or inwards. Do not demand
    // that pose when a support, latch or key needs the other face.
    // Use the forearm's own Z. Upper-arm Z rotates away as the
    // elbow folds and can reverse the apparent sign of the roll.
    const pronation=-p.crossVectors(armX,fore).dot(gz)/co
    const palmUp=positive(gz.dot(upward))
    const strain=sq(f/1.0)+sq(b/.524)
    const under=positive(-pronation)
    const effort=.157*(1-rotation)+.181*under+.413*sq(under)+.062*sq(strain)
      +.466*sq(palmUp)+.112*sq(positive(.23-pronation))
    cost+=.067*(1-face)+.095*(1-rotation)+comfort*effort
    if(priorH){
      const dx=2*(1-limit(priorH.dot(armX)))
      cost+=speed*.31*dx+24*sq(positive(Math.sqrt(dx)-8*dt))
    }
    if(worse(cost))return Infinity
    cost+=3420*(violation(measure(0,p.copy(root).lerp(e,.65))-.002)
      +violation(measure(1,e)-.005)
      +violation(measure(2,p.copy(e).lerp(w,.333))-.004)
      +violation(measure(3,p.copy(e).lerp(w,.667))-.004)
      +violation(measure(4,w)-.005))
    if(worse(cost))return Infinity
    cost+=3340*(violation(measure(5,p.copy(w).addScaledVector(gy,-.078).addScaledVector(gz,.015))-.003)
      +violation(measure(6,p.copy(w).addScaledVector(gy,-.15).addScaledVector(gz,.063))-.004))
    if(worse(cost))return Infinity
    if(room){
      cost+=inTheWay*(space.yielded?turnClear:1)*room(w,gx,gy,gz,fore)
      if(worse(cost))return Infinity
    }
    if(take){
      // Test the two opposing contact patches. A wrist that matches
      // the shaft but leaves the thumb outside the loop cannot lift.
      const glove=M().makeBasis(gx,gy,gz).setPosition(w).premultiply(chest)
      const {handle,current}=take
      const hand={glove,wrist:glove,k,curl:1,radius:handle.radius,pinch:true,faces:k<0?pose.facesRight:pose.facesLeft}
      const pads=padContacts(hand,current,handle)
      const miss=Math.max(pads.padGap,pads.thumbGap)
      if(!pads.opposed)cost+=4
      if(miss>=.0045)cost+=10+105000*miss*miss
      if(worse(cost))return Infinity
    }
    if(cost>=best.cost)return cost
    best.cost=cost
    best.c=c;best.s=s;best.flex=-Math.acos(limit(dot));best.angle=f;best.offset=b
    best.upper.makeBasis(armX,armY,armZ).setPosition(root)
    best.glove.makeBasis(gx,gy,gz).setPosition(w)
    return cost
  }
  const line=V(),n=V(),h=V(),delta=V()
  /** Hang the arm between the shoulder and the glove frame in gx, gy, gz.
   * The elbow goes as near to the reference direction as its stops allow. */
  function hang(reference:Point){
    w.copy(contact).addScaledVector(gy,L*C).addScaledVector(gz,-L*S)
    line.subVectors(w,root)
    const distance=line.length()
    if(distance<=minArm||distance>=U+D-.000001)return Infinity
    line.multiplyScalar(1/distance)
    const along=(U*U+distance*distance-D*D)/(2*distance)
    const span=Math.sqrt(positive(U*U-along*along))
    n.copy(reference).addScaledVector(line,-reference.dot(line))
    if(n.lengthSq()<.000001)n.copy(orthogonal(guide,line))
    unit(n)
    h.crossVectors(line,n)
    if(!bearing.grip(k,line,n,h,along/U,span/U,(along-distance)/D,span/D,
        gx,gy,gz,oldFlex,oldDev,bounded?rate:Math.PI))return Infinity
    e.copy(root).addScaledVector(line,along).addScaledVector(n,span*bearing.c).addScaledVector(h,span*bearing.s)
    armY.subVectors(root,e).multiplyScalar(1/U)
    if(armY.y<.325&&shell(e)<.071)return Infinity
    fore.subVectors(e,w).multiplyScalar(1/D)
    delta.subVectors(e,root)
    const lateral=delta.dot(first),across=delta.dot(side)
    const radial=Math.max(1e-8,Math.sqrt(lateral*lateral+across*across))
    const flex=Math.asin(limit(-fore.dot(gz))),dev=Math.atan2(fore.dot(gx),fore.dot(gy))
    let cost=.091*flex*flex+.126*dev*dev+.89*(radial-lateral)
    if(priorE){
      const de=e.distanceToSquared(priorE)
      cost+=speed*14*de+1420*sq(positive(Math.sqrt(de)-elbowSpeed*dt))+inertia*yielding(e.distanceToSquared(coast),elbowGive)
    }
    if(worse(cost))return Infinity
    const swing=armY.z/(1+armY.y)
    return score(cost,flex,dev,lateral/radial,across/radial,p.set(-armY.x*swing,-armY.z,1-armY.z*swing))
  }
  // With the hand on its target the arm has four turns left: the wrist's
  // two, the forearm's roll and the swing of the elbow about the line from
  // the shoulder. The candidates of the search are samples of that space, up
  // to two degrees apart, and an elbow that takes the nearest sample moves in
  // steps. Follow the cost down to its minimum. Every stop is a plain limit
  // on one of the four, so the fit can slide along a stop.
  const {x:turns,lo,hi,base:start,plus,minus,slope,curve,step:newton}=fit
  function probe(i=-1,v=0,j=-1,w=0){
    for(let n=0;n<freedoms;n++)turns[n]=clamp(start[n]+(n===i?v:n===j?w:0),lo[n],hi[n])
    return ring(turns[0],turns[1],Math.cos(turns[3]),Math.sin(turns[3]),turns[2])
  }
  function range(i:number,centre:number,reach:number,least:number,most:number){
    lo[i]=Math.max(least,Math.min(most,centre-reach));hi[i]=Math.min(most,Math.max(least,centre+reach))
  }
  function settle(){
    const free=bounded&&priorE?rate:Math.PI
    range(0,oldFlex,free,-stops.flexion[1],-stops.flexion[0])
    range(1,oldDev,free,stops.radial[0],stops.radial[1])
    range(2,oldRoll,priorH&&brace<.995?bearing.reach:Math.PI,0,165*DEG)
    lo[3]=-Infinity;hi[3]=Infinity
    probing=true
    for(const size of fitting){
      const m=best.glove.elements,u=best.upper.elements
      // Where the best pose so far stands in these four turns.
      gz.set(m[8],m[9],m[10])
      armX.set(u[0],u[1],u[2]);armY.set(u[4],u[5],u[6]);armZ.set(u[8],u[9],u[10])
      fore.copy(armY).multiplyScalar(Math.cos(best.flex)).addScaledVector(armZ,Math.sin(best.flex))
      start[0]=best.angle;start[1]=best.offset
      start[2]=Math.atan2(-k*armX.dot(gz),p.crossVectors(armX,fore).dot(gz))
      start[3]=Math.atan2(-armY.dot(side),-armY.dot(first))
      const from=probe()
      if(!Number.isFinite(from))break
      for(let i=0;i<freedoms;i++){
        const x=clamp(start[i],lo[i],hi[i])
        const a=Math.min(size,hi[i]-x),b=Math.min(size,x-lo[i])
        start[i]=x
        const up=a>size*.1?plus[i]=probe(i,a):plus[i]=Infinity,down=b>size*.1?probe(i,-b):Infinity
        minus[i]=down
        const right=(up-from)/a,left=(from-down)/b
        const both=Number.isFinite(up)&&Number.isFinite(down)
        // At a stop only one side is open. Go that way or not at all.
        slope[i]=both?(right*b+left*a)/(a+b):Number.isFinite(up)?Math.min(0,right):Number.isFinite(down)?Math.max(0,left):0
        curve[i*freedoms+i]=both?Math.max(stiff,2*(right-left)/(a+b)):slope[i]?blocked:Infinity
        // Pressed against its stop.
        if(both&&(slope[i]>0&&x-lo[i]<=1e-9||slope[i]<0&&hi[i]-x<=1e-9)){slope[i]=0;curve[i*freedoms+i]=Infinity}
      }
      for(let i=1;i<freedoms;i++)for(let j=0;j<i;j++){
        let mixed=0
        const open=Number.isFinite(curve[i*freedoms+i])&&Number.isFinite(curve[j*freedoms+j])
        if(open&&Number.isFinite(plus[i])&&Number.isFinite(plus[j])){
          const a=Math.min(size,hi[i]-start[i]),b=Math.min(size,hi[j]-start[j])
          const both=probe(i,a,j,b)
          if(Number.isFinite(both))mixed=(both-plus[i]-plus[j]+from)/(a*b)
        }
        curve[i*freedoms+j]=curve[j*freedoms+i]=mixed
      }
      descend(curve,slope,newton)
      let share=Math.min(1,longest/Math.max(1e-12,Math.hypot(newton[0],newton[1],newton[2],newton[3])))
      for(let half=0;half<halvings;half++,share/=2){
        for(let n=0;n<freedoms;n++)turns[n]=clamp(start[n]+share*newton[n],lo[n],hi[n])
        if(ring(turns[0],turns[1],Math.cos(turns[3]),Math.sin(turns[3]),turns[2])<from)break
      }
      if(from-best.cost<settled)break
    }
    probing=false
  }
  /** Bring the elbow no further than it can go in this frame towards the best posture.
   * True if every posture that still has the hand on its mark is further away than that. */
  function travel(from:Point){
    // Straightened, the arm can turn over with its elbow in place. That takes time as well.
    const hurry=()=>{
      const m=best.glove.elements,same=priorX!.dot(Xdir(best.glove))+priorY!.dot(Ydir(best.glove))+priorZ!.dot(p.set(m[8],m[9],m[10]))
      return Math.max(point(best.upper,0,-U,0).distanceTo(from)/elbowSpeed,priorH!.angleTo(Xdir(best.upper))/(rollSpeed*pace),
        Math.acos(limit((same-1)/2))/((rollSpeed+wristRate)*pace))/dt
    }
    const copy=()=>({...best,upper:best.upper.clone(),glove:best.glove.clone()})
    const wanted=hurry()
    if(wanted<=(aim?flap:overPace))return false
    const goal=copy()
    let calm=goal,least=wanted
    const out=point(best.upper,0,-U,0).sub(root),there=Math.atan2(out.dot(side),out.dot(first))
    const old=Math.atan2(oldS,oldC),turn=Math.atan2(Math.sin(there-old),Math.cos(there-old))
    const wasBounded=bounded
    bounded=false
    // The least costly wrist for an elbow part of the way round.
    const part=(share:number,turn:number,anyWrist=false)=>{
      best.cost=Infinity
      const a=old+share*turn,f=mix(oldFlex,goal.angle,share),b=mix(oldDev,goal.offset,share)
      const c=Math.cos(a),s=Math.sin(a)
      if(!anyWrist)for(const i of wristTries)for(const j of wristTries)ring(f+i*rate,b+j*rate,c,s)
      // Folded close to the shoulder the arm may need another wrist altogether.
      else for(const i of wristTries)for(const j of wristTries)
        ring(i<0?i*stops.flexion[1]:-i*stops.flexion[0],j<0?-j*stops.radial[0]:j*stops.radial[1],c,s)
      return best.cost
    }
    // Round the front or round the back, whichever is less in the way.
    const other=turn-Math.sign(turn)*2*Math.PI
    const round=Math.abs(turn)>Math.PI/2&&part(halfway,other)<part(halfway,turn)?other:turn
    // As far as he can, or less, or not at all: the wrist gives way first.
    // Where he can be at none of those, the nearest place beyond.
    for(const anyWrist of [false,true]){
      if(anyWrist)bearing.limitRoll()
      for(const share of travels){
        const reach=share/wanted
        if(reach>=1||!Number.isFinite(part(reach*Math.abs(turn/round),round,anyWrist)))continue
        // Where the arm really went. The wrist and the roll follow their own stops.
        const now=hurry()
        if(now<least){least=now;calm=copy()}
        if(now<wanted&&now<=Math.max(1,share)*overPace){bounded=wasBounded;return false}
      }
    }
    Object.assign(best,calm)
    bounded=wasBounded
    return least>flap
  }
  /** He was somewhere he could be, so his hand goes from there as far as the arm can
   * follow, and stays at that limit. */
  function approach():Arm|undefined{
    if(!nearest||!before||dt<=0||pose.crawl)return
    const was=point(before.glove,...seat).applyMatrix4(space.before)
    let found:{pose:Arm,skin:SuitSpace['now'][number]}|undefined
    for(let i=0,lo=0,hi=1;i<approaches;i++){
      const share=i===approaches-1&&!found?0:.5*(lo+hi)
      const back=was.clone().sub(goal).multiplyScalar(1-share)
      const tried:Arm=suitedArm(space,pose,k,rest,natural,translation?back.addScaledVector(translation,share):back,false)
      if(tried.missed||tried.leapt)hi=share
      else{found={pose:tried,skin:space.now[j]};lo=share}
    }
    if(!found)return
    space.now[j]=found.skin
    return found.pose
  }
  function onShaft(direction:Point){
    // Aim X along the handle. Rotating the palm around X sweeps the
    // wrist on a circle of radius L and leaves the grip centre fixed.
    const sweepCap=dt>0?Math.min(9*dt,Math.PI):Math.PI
    const sweep=priorX?Math.acos(limit(direction.dot(priorX))):0
    if(priorX&&sweep>sweepCap){
      gx.copy(priorX).applyAxisAngle(orthogonal(direction,priorX).cross(priorX),-sweepCap*.92)
    }else gx.copy(direction)
    const start=orthogonal(priorY??root.clone().sub(contact),gx)
    const up=V().crossVectors(gx,start)
    const reference=priorE?priorE.clone().sub(root):guide
    const steps=priorE?[-1,-.48,0,.48,1]:[0,1,-1,2,-2,3,-3,4,-4,5,-5,6]
    for(const step of steps){
      const alpha=priorE?step*sweepCap:offset+step*Math.PI/6
      const c=Math.cos(alpha),s=Math.sin(alpha)
      gy.copy(start).multiplyScalar(c).addScaledVector(up,s)
      gz.copy(up).multiplyScalar(c).addScaledVector(start,-s)
      hang(reference)
    }
  }
  // A wrist position, complete glove rotation and both link endpoints
  // follow from three joint coordinates and one twist bearing. Choose a
  // permissible flexion and deviation in the local glove frame, then
  // use the remaining hinge freedom to route the sleeve past the body.
  //
  // E = P + D * F - L * h, where h = (0,-C,S) is the measured grip
  // offset, F is the forearm's +Y direction and P is the handle point.
  // The intersection of the sphere around P with the sphere around
  // the shoulder leaves one circle of elbows. Each point on the circle
  // has the correct wrist angles, grip position and limb lengths.
  function ring(flex:number,dev:number,c0?:number,s0=0,roll?:number){
    const projection=bounded?clamp(flex,oldFlex-rate,oldFlex+rate):flex
    const deviation=bounded?clamp(dev,oldDev-rate,oldDev+rate):dev
    const f=clamp(projection,-stops.flexion[1],-stops.flexion[0]),b=clamp(deviation,...stops.radial)
    const co=Math.cos(f)
    const fx=co*Math.sin(b),fy=co*Math.cos(b),fz=-Math.sin(f)
    const x=fx*D,y=fy*D+L*C,z=fz*D-L*S
    const yz=Math.sqrt(y*y+z*z),len2=x*x+y*y+z*z
    const along=(U*U+d*d-len2)/(2*d)
    const area=U*U-along*along
    if(area<0)return Infinity
    const span=Math.sqrt(area),off=along-d
    let a=0,h=0,n=0
    const cost0=.091*f*f+.126*b*b
    // Direction about the shoulder–grip line. The shaft may be caught
    // with either end of the transverse hand axis. Keep the same branch
    // after finger closure so the thumb never teleports to the other side.
    function sample(c:number,s:number){
      let cost=cost0+.89*span*(1-c)
      e.copy(root).addScaledVector(u,along).addScaledVector(first,c*span).addScaledVector(side,s*span)
      if(priorE){
        const de=e.distanceToSquared(priorE)
        cost+=speed*14*de+1420*sq(positive(Math.sqrt(de)-elbowSpeed*dt))+inertia*yielding(e.distanceToSquared(coast),elbowGive)
      }
      if(worse(cost))return Infinity
      armY.subVectors(root,e).multiplyScalar(1/U)
      if(armY.z>sin47||armY.x*k>sin35||armY.y<shoulderLimit(-armY.z))return Infinity
      if(armY.y<.325&&shell(e)<.071)return Infinity
      q.subVectors(e,contact)
      // q·X = x, so project the marker onto this cone and close
      // an orthogonal basis. The wrist centre follows from P − Lh.
      if(roll!==undefined){
        gx.copy(u).multiplyScalar(a).addScaledVector(first,n*c-h*s).addScaledVector(side,n*s+h*c)
      }else{
        const lateral=gx.copy(orient).addScaledVector(q,-q.dot(orient)/len2)
        if(lateral.lengthSq()<1e-7)lateral.copy(first).addScaledVector(q,-q.dot(first)/len2)
        if(priorX&&brace<1){
          const old=t.copy(priorX).addScaledVector(q,-q.dot(priorX)/len2)
          const gain=Math.sqrt(old.lengthSq()*lateral.lengthSq())
          if(gain>1e-7&&old.dot(lateral)<gain*Math.cos(Math.min(Math.PI,8.5*dt))){
            const cross=r.crossVectors(old,lateral)
            const step=sign(q.dot(cross))*Math.min(Math.PI,8.5*dt)
            lateral.copy(old).multiplyScalar(Math.cos(step)).addScaledVector(cross.crossVectors(q,old),Math.sin(step)/Math.sqrt(len2))
          }
        }
        unit(gx).multiplyScalar(yz/Math.sqrt(len2)).addScaledVector(q,x/len2)
      }
      r.copy(q).addScaledVector(gx,-x).multiplyScalar(1/yz)
      t.crossVectors(gx,r)
      gy.copy(r).multiplyScalar(y/yz).addScaledVector(t,-z/yz)
      gz.copy(r).multiplyScalar(z/yz).addScaledVector(t,y/yz)
      fore.copy(gx).multiplyScalar(fx).addScaledVector(gy,fy).addScaledVector(gz,fz)
      const swing=armY.z/(1+armY.y)
      const z0=p.set(-armY.x*swing,-armY.z,1-armY.z*swing)
      if(!bearing.project(k,q,armY,z0,fore,gx,gy,gz,fz))return Infinity
      return score(cost,f,b,c,s,z0)
    }
    if(roll!==undefined){
      // Prescribe rotation about the radius and ulna, then derive the
      // elbow angle and grip frame. This branch can retain a last known
      // roll while the shaft passes close to the forearm axis.
      const ct=Math.cos(roll),st=-k*Math.sin(roll),cb=Math.cos(b),sb=Math.sin(b)
      const ux=C*sb,uz=C*cb*fz+S*co
      const hx=L*(ct*ux+st*uz),hz=L*(ct*uz-st*ux)
      const hy=-D-L*(C*cb*co-S*fz)
      const ey=U-d*along/U,ez2=hy*hy+hz*hz-ey*ey
      if(ez2<=0)return Infinity
      const ez=Math.sqrt(ez2)
      const angle=Math.atan2(ez,-ey)-Math.atan2(hz,-hy)
      if(angle<=0||angle>stops.elbow[1])return Infinity
      const da=Math.sin(angle),ca=Math.cos(angle)
      const r=1/Math.sqrt(hx*hx+ez*ez),C0=ez*r,S0=hx*r
      const xx=ct*cb-st*fz*sb,zz=-st*cb-ct*fz*sb
      const yy=fx*ca+zz*da,zy=-fx*da+zz*ca
      const forward=xx*S0+zy*C0
      h=xx*C0-zy*S0
      n=-(forward*along+yy*span)/U
      a=(forward*span-yy*along)/U
      if(probing)return bearing.swivel(k,u,first,side,along/U,span/U,C0,S0,c0,s0)?sample(bearing.c,bearing.s):Infinity
      if(priorE&&brace<1&&bearing.swivel(k,u,first,side,along/U,span/U,C0,S0,oldC,oldS))sample(bearing.c,bearing.s)
      if(!bearing.swivel(k,u,first,side,along/U,span/U,C0,S0))return Infinity
      return sample(bearing.c,bearing.s)
    }
    if(flex===offset&&dev===0&&bearing.swivel(k,u,first,side,along/U,span/U)){
      sample(bearing.c,bearing.s)
      if(c0!==undefined)return best.cost
    }
    if(c0!==undefined)return sample(c0,s0)
    if(priorE)sample(oldC,oldS)
    sample(1,0)
    if(lock>.1&&axisD>.0001&&span>.0001){
      // Solve analytically for the two exact shaft bearings.
      const projection=limit((x-off*axisC)/(span*axisD))
      const radius=Math.sqrt(positive(1-projection*projection))
      const a=axisA/axisD,b=axisB/axisD
      sample(a*projection-b*radius,b*projection+a*radius)
      if(radius>.01)sample(a*projection+b*radius,b*projection-a*radius)
    }
    if(!priorE||best.cost>.42){
      sample(.755,-Math.sqrt(1-.755**2))
      sample(.755,Math.sqrt(1-.755**2))
      sample(.168,-Math.sqrt(1-.168**2))
      sample(.168,Math.sqrt(1-.168**2))
    }
    return best.cost
  }
  // An isolated evaluation on a rail has no remembered twist or
  // swivel. Seed it on the continuous forearm-to-palm branch. Once
  // moving, the previous placement supplies both directions.
  const seed=!priorE&&(pose.rail||pose.climb||pose.crawl)
  if(seed||support||pose.rail||pose.crawl||pose.climb){
    const high=smooth(.33,.744,contact.y)*smooth(.253,.352,k*contact.x)
    const far=smooth(.55,.651,d)
    const shift=high*(1-far)
    const flex=mix(offset-1.417*shift,support?.bend??offset,brace)
    const roll=mix(.93-.87*shift,support?.roll??.93,brace)
    ring(mix(flex,.929,press),mix(.364*k*shift*(1-brace),-.461,press),1,0,mix(roll,2.746,press))
    if(!Number.isFinite(best.cost))ring(offset,0,1)
  }
  const solve=brace<1&&(!seed||!Number.isFinite(best.cost))
  if(solve){
    if(shaft&&lock>.1){
      onShaft(orient)
      if(!signed&&!priorE)onShaft(orient.clone().negate())
    }
    if(priorE){
      ring(oldFlex,oldDev,1,0,oldRoll)
      ring(oldFlex,oldDev,1,0,clamp(oldRoll-.871*rate,0,165*DEG))
      ring(oldFlex,oldDev,1,0,clamp(oldRoll+.871*rate,0,165*DEG))
    }
    ring(oldFlex,oldDev)
    ring(offset,0)
  }
  if(solve&&(weight>0||best.cost>.23)){
    for(const f of [-.72,-.22,.202,.532,.871]){
      ring(f,0)
      ring(f,.368)
      ring(f,-.368)
    }
  }
  if((best.cost>.52||weight>0)&&priorE&&brace<1){
    for(const a of [-rate,rate]){
      const roll=clamp(oldRoll+a,0,165*DEG)
      for(const f of [oldFlex-rate,oldFlex,oldFlex+rate]){
        ring(f,oldDev-rate,1,0,roll)
        ring(f,oldDev+rate,1,0,roll)
      }
    }
  }
  if(!Number.isFinite(best.cost)&&priorE){
    bounded=false
    bearing.limitRoll(oldRoll,Math.max(rate*1.64,.183))
    ring(oldFlex,oldDev)
    ring(offset,0)
  }
  if(!Number.isFinite(best.cost)){
    bearing.limitRoll()
    for(let i=0;i<18;i++){
      const a=i*Math.PI/9
      for(const f of [-.969,-.72,-.34,0,.35,.617,.95]){
        for(const b of [-.52,0,.52])ring(f,b,Math.cos(a),Math.sin(a))
      }
    }
  }
  if(solve)for(const step of [.179,.082,.036]){
    const f=best.angle,b=best.offset,c=best.c,s=best.s
    const co=Math.cos(step),si=Math.sin(step)
    ring(f,b,c*co-s*si,s*co+c*si)
    ring(f,b,c*co+s*si,s*co-c*si)
    ring(f-step,b,best.c,best.s)
    ring(f+step,b,best.c,best.s)
    ring(best.angle,b-step,best.c,best.s)
    ring(best.angle,b+step,best.c,best.s)
  }
  if(priorX&&lock>.12&&brace<.99){
    const m=best.glove.elements
    const d=3-priorX.dot(Xdir(best.glove))-priorY!.dot(Ydir(best.glove))
      -priorZ!.dot(p.set(m[8],m[9],m[10]))
    if(d>Math.max(.045,sq(13*dt))){
      // An exact handle aim can run out of elbow travel at a boundary.
      // Before conceding the roll, search the closest admissible hold
      // starting from last frame's axes. Keep both anatomical limits.
      bounded=false
      bearing.limitRoll(oldRoll,Math.max(rate*2.37,.207))
      onShaft(priorX)
      onShaft(orient)
      for(const turn of [oldRoll-rate,oldRoll,oldRoll+rate]){
        const roll=clamp(turn,0,165*DEG)
        for(const df of [-2*rate,-rate,0,rate,2*rate]){
          for(const db of [-rate,0,rate])ring(oldFlex+df,oldDev+db,1,0,roll)
        }
      }
    }
  }
  // On a rail without a past the seeded branch stands: the fit would leave it.
  if(solve&&!space.yielded&&Number.isFinite(best.cost))settle()
  const missed=!Number.isFinite(best.cost)
  if(missed){
    // Out of reach at any angle.
    const near=approach()
    if(near)return near
  }
  const fast=priorX&&lock>.2&&(3-priorX.dot(Xdir(best.glove))-priorY!.dot(Ydir(best.glove))
    -priorZ!.dot(p.set(0,0,1).transformDirection(best.glove)))>Math.max(.075,sq(14*dt))
  if(missed||fast){
    // A target very near the shoulder can only be reached with a
    // folded hand. Solve the complete coplanar chain (ulna at its
    // elbow stop if necessary). For an impossible direction, find
    // the first admissible shoulder on an arc towards neutral.
    const stop=stops.elbow[1]
    const bend=Math.min(stop,Math.acos(limit((d*d-U*U-sq(D+L))/(2*U*(D+L)))))
    const turn=Math.atan2(D*Math.sin(stop),U+D*Math.cos(stop))
    const curl=bend<stop?0:clamp(Math.acos(limit((d*d-minArm*minArm-L*L)/(2*minArm*L)))-stop+turn,0,offset+stops.flexion[1])
    const ca=U+D*Math.cos(bend)+L*Math.cos(bend+curl)
    const sa=D*Math.sin(bend)+L*Math.sin(bend+curl)
    const norm=Math.hypot(ca,sa),a=ca/norm,b=sa/norm
    const axis=V(k*.39,-.48,.75).normalize()
    const turnAxis=orthogonal(axis,u).cross(u).normalize()
    const arc=u.angleTo(axis)
    const end=u.clone()
    const accepts=(fraction:number)=>{
      end.copy(u).applyAxisAngle(turnAxis,-arc*fraction)
      t.copy(orthogonal(guide,end))
      q.crossVectors(end,t)
      // The straight-wrist fallback still has the full circle of
      // elbow positions. Keep the side of the circle already loaded
      // by the hand when two allowable solutions exchange order.
      if(priorE&&lock>.2){
        const last=orthogonal(priorE.clone().sub(root),end)
        return bearing.swivel(k,end,t,q,a,b,1,0,last.dot(t),last.dot(q))
      }
      return bearing.swivel(k,end,t,q,a,b)
    }
    for(let i=0;i<=24;i++){
      if(!accepts(i/24))continue
      if(i&&shaft&&weight>.8){
        // A whole angular search step can displace a fist by 4 cm,
        // transmitting a false impulse to a tool at full reach.
        let lo=(i-1)/24,hi=i/24
        for(let step=0;step<10;step++){
          const mid=(lo+hi)/2
          if(accepts(mid))hi=mid
          else lo=mid
        }
        accepts(hi)
      }
      p.copy(t).multiplyScalar(bearing.c).addScaledVector(q,bearing.s)
      armY.copy(end).multiplyScalar(-a).addScaledVector(p,-b)
      armZ.copy(end).multiplyScalar(b).addScaledVector(p,-a)
      break
    }
    armX.crossVectors(armY,armZ)
    fore.copy(armY).multiplyScalar(Math.cos(bend)).addScaledVector(armZ,-Math.sin(bend))
    t.copy(armY).multiplyScalar(Math.sin(bend)).addScaledVector(armZ,Math.cos(bend))
    gx.crossVectors(fore,t)
    const f=offset-curl
    gy.copy(fore).multiplyScalar(Math.cos(f)).addScaledVector(t,Math.sin(f))
    gz.copy(t).multiplyScalar(Math.cos(f)).addScaledVector(fore,-Math.sin(f))
    w.copy(root).addScaledVector(armY,-U).addScaledVector(fore,-D)
    if(missed){
      contact.copy(w).addScaledVector(gy,-L*C).addScaledVector(gz,L*S)
      best.upper.makeBasis(armX,armY,armZ).setPosition(root)
      best.glove.makeBasis(gx,gy,gz).setPosition(w)
      best.flex=-bend
    }
    if(curl<1e-8&&bend>.0001&&lock>.2&&(missed||end.dot(u)>.999999)){
      // With the grip centre on the forearm axis a roll about that
      // axis leaves both contact and elbow fixed. Test the admissible
      // bearing here too. Resetting the forearm to full supination can
      // reverse the glove as the elbow passes its nearest limit.
      e.copy(root).addScaledVector(armY,-U)
      const axis=gx.clone(),normal=t.clone(),swing=armY.z/(1+armY.y)
      const z0=V(-armY.x*swing,-armY.z,1-armY.z*swing)
      const tryRoll=(angle:number)=>{
        const roll=clamp(angle,0,165*DEG)
        const c=Math.cos(roll),s=k*Math.sin(roll)
        gx.copy(axis).multiplyScalar(c).addScaledVector(normal,s)
        const n=q.copy(normal).multiplyScalar(c).addScaledVector(axis,-s)
        gy.copy(fore).multiplyScalar(C).addScaledVector(n,S)
        gz.copy(n).multiplyScalar(C).addScaledVector(fore,-S)
        score(0,f,0,1,0,z0)
      }
      if(priorX){
        for(const move of [0,rate,-rate,.5*rate,-.5*rate])tryRoll(oldRoll+move)
      }else for(let i=0;i<=11;i++)tryRoll(i*15*DEG)
    }
  }
  const leapt=!!solve&&!missed&&!!priorE&&dt>0&&dt<sparse&&travel(priorE)
  if(leapt){
    // With the arm straight, the posture he has can be the only one near, and a hair's
    // breadth further on there is none. The hand waits for the arm. It does not leap.
    // Further behind than that it would never catch up.
    const mine=space.now[j],near=approach()
    if(near&&point(near.glove,...seat).applyMatrix4(inv).distanceTo(goal)<waits)return near
    space.now[j]=mine
  }
  const {upper,glove,flex}=best
  const drift=priorE&&dt>0?point(upper,0,-U,0).sub(priorE).divideScalar(dt).clampLength(0,elbowSpeed):undefined
  const bending:[number,number]|undefined=priorE&&dt>0?[0,0]:undefined
  if(bending){
    const m=glove.elements,l=fore.copy(point(glove)).sub(point(upper,0,-U,0)).divideScalar(-D)
    const flexed=Math.asin(limit(-(l.x*m[8]+l.y*m[9]+l.z*m[10])))
    const bent=Math.atan2(l.x*m[0]+l.y*m[1]+l.z*m[2],l.x*m[4]+l.y*m[5]+l.z*m[6])
    bending[0]=clamp((flexed-oldFlex)/dt,-wristRate,wristRate)
    bending[1]=clamp((bent-oldDev)/dt,-wristRate,wristRate)
  }
  space.now[j]=armSkin(root,point(upper,0,-U,0),point(glove),glove)
  upper.premultiply(chest)
  const lower=child(upper,0,-U,0,flex)
  const wrist=child(lower,0,-D,0)
  const arm={upper,lower,flex,end:contact.applyMatrix4(chest)}
  glove.premultiply(chest)
  return {shoulder:point(upper),arm,wrist,glove,drift,bending,missed,leapt,aside,apart,wanted:asked.applyMatrix4(chest),lag:lag&&lag.lengthSq()>0?turned(lag,chest):undefined}
}

/** A hand that rises to his own head: the glove in the chest's frame, and the way the elbow points. */
export type Gesture={weight:number,glove:Matrix4,toward:Vector3,
  /** Curl of the fingers there. They open first and close last. */
  grip:number}
type Limb={shoulder:Point,arm:{upper:Matrix4,lower:Matrix4,flex:number,end:Point},wrist:Matrix4,glove:Matrix4}
/** The arm for it. Near the face a low, an outward and a raised elbow all reach alike, and
 * suitedArm, which chooses anew for every frame, swings the forearm from one to another. Here
 * one glove has one elbow, so the arm moves as evenly as the hand. */
export function gestureArm(k:number,{glove,toward}:Gesture){
  const w=point(glove),root=girdle(k,point(glove,...shape.anchor as [number,number,number]))
  const u=w.clone().sub(root),d=clamp(u.length(),minArm,maxArm)
  unit(u)
  const along=(U*U+d*d-D*D)/(2*d)
  const e=root.clone().addScaledVector(u,along).addScaledVector(orthogonal(toward,u),Math.sqrt(positive(U*U-along*along)))
  const armY=unit(root.clone().sub(e)),fore=unit(e.clone().sub(w)),bend=armY.dot(fore)
  const armZ=unit(armY.clone().multiplyScalar(bend).sub(fore))
  return {upper:M().makeBasis(V().crossVectors(armY,armZ),armY,armZ).setPosition(root),flex:-Math.acos(limit(bend))}
}
/** From the arm as it would be without the gesture to the gesture, joint by joint. */
export function gesturing(chest:Matrix4,k:number,from:Limb,gesture:Gesture):Limb{
  const w=gesture.weight,inv=chest.clone().invert(),to=gestureArm(k,gesture)
  const turn=(a:Matrix4,b:Matrix4)=>M().makeRotationFromQuaternion(new Quaternion().setFromRotationMatrix(a).slerp(new Quaternion().setFromRotationMatrix(b),w))
  const own=inv.clone().multiply(from.arm.upper)
  const upper=turn(own,to.upper).setPosition(point(own).lerp(point(to.upper),w)).premultiply(chest)
  const bent=(m:Matrix4,flex:number)=>child(child(m,0,-U,0,flex),0,-D,0)
  const flex=mix(from.arm.flex,to.flex,w),lower=child(upper,0,-U,0,flex),wrist=child(lower,0,-D,0)
  const glove=wrist.clone().multiply(turn(from.wrist.clone().invert().multiply(from.glove),bent(to.upper,to.flex).invert().multiply(gesture.glove)))
  return {shoulder:point(upper),arm:{upper,lower,flex,end:point(glove,...shape.anchor as [number,number,number])},wrist,glove}
}

// Shift the hips over the support polygon and pitch about the lumbar
// joint *before* solving either leg or either arm. A pair of converging
// markers shares this solve. A marker on a thigh is tied to that thigh,
// so the pocket sequence takes its balance from the task itself.
/** How far he has moved his hips, sideways and forward (m), and bent at the
 * waist (rad) to bring his hands to the work. */
export type Leaning={x:number,z:number,bend:number}
const hipRate=.35 // m/s: how fast a suited man shifts his hips over his feet
const bendRate=1.2 // rad/s at the waist
/** `was` and `dt` are the balance he had and for how long. The hands' demands
 * come and go within a frame, and he can only follow them at his own rate. */
export function workBalance(base:Matrix4,pelvis:Matrix4,pose:Pose,height:number,lean:number,yaw:number,roll:number,was?:Leaning,dt=0):Leaning{
  const set=pose.poise
  if(!pose.eva||pose.crawl||pose.climb)return {x:0,z:0,bend:0}
  const idle=pose.pocket||!pose.left&&!pose.right&&!set
  const inverse=base.clone().invert()
  const pivot=point(pelvis,0,body.lumbarY,body.lumbarZ).applyMatrix4(inverse)
  pivot.y+=height
  const hand=(p:Point|undefined,k:number,w=1)=>{
    if(idle||!p||w<=0)return []
    const q=p.clone().applyMatrix4(inverse).sub(pivot)
    return [{q,k,w:smooth(.125,.937,w)}]
  }
  const hands=[...hand(pose.right,-1,pose.reachRight),...hand(pose.left,1,pose.reachLeft)]
  const p=V()
  let dx=0,dz=0,da=0
  const basis=Z(-roll).multiply(Y(-yaw))
  for(let i=0;i<6;i++){
    const turn=lean+da,c=Math.cos(turn),s=Math.sin(turn)
    let x=0,z=0,a=0
    for(const {q,k,w} of hands){
      const px=q.x-dx,pz=q.z-dz
      p.set(px,c*q.y+s*pz,c*pz-s*q.y).applyMatrix4(basis)
      p.y+=body.lumbarY
      p.z+=body.lumbarZ
      const across=k*p.x
      const centre=smooth(.347,.161,across)
      const face=smooth(.163,.329,p.y)*(1-smooth(.562,.721,p.y))
      const depth=.152+centre*(.173+face*.186)
      const room=positive(.315-p.z)*smooth(.485,.262,across)*smooth(.203,.398,p.y)*(1-smooth(.659,.831,p.y))
      const forward=Math.max(room,positive(depth-p.z)*centre)
      const cross=positive(.034-across)*smooth(.188,.442,p.y)
      const force=.653*w
      const ux=p.x-k*.214,uy=p.y-.529,uz=p.z-.058
      const norm=Math.sqrt(ux*ux+uy*uy+uz*uz)
      const stretch=positive(norm-.593)/Math.max(.1,norm)
      x+=force*(-.577*k*cross+.93*stretch*ux)
      z+=force*(-.846*forward*c+stretch*(uz*c+uy*s))
      a+=force*(-1.27*forward*clamp(p.y-.159,0,.56)+.872*stretch*(uz*.368-uy*.094))
    }
    dx=clamp(dx*.951+x,-.116,.116)
    dz=clamp(dz*.951+z,-.128,.085)
    da=clamp(da*.951+a,Math.max(-.384,-5*DEG-lean),.117)
  }
  // A load carried against the chest keeps the stance its task gives it.
  // Left to react, the trunk would dodge the load on every stride.
  if(set&&!idle){dx*=1-set.weight;dz=mix(dz,set.dz,set.weight);da=mix(da,set.da,set.weight)}
  if(was){
    const far=Math.hypot(dx-was.x,dz-was.z),share=far>hipRate*dt?hipRate*dt/far:1
    dx=mix(was.x,dx,share)
    dz=mix(was.z,dz,share)
    da=was.bend+clamp(da-was.bend,-bendRate*dt,bendRate*dt)
  }
  pelvis.setPosition(point(pelvis).addScaledVector(Xdir(base),dx).addScaledVector(V(0,0,1).transformDirection(base),dz))
  return {x:dx,z:dz,bend:da}
}
