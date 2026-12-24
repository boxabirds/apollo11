import {Matrix4,Vector3} from 'three'
import {armSkin,trunkGap} from '../src/world/armature.ts'
import type {Skeleton} from '../src/world/body.ts'
import {CrewMember} from '../src/world/astronaut.ts'

// No limb inside a body. Rapier moves the loose things only: a pose routine places the men, and nothing
// there stops an elbow in a chest. So this looks at the men as they are drawn.
export type Man={name:string,skeleton:Skeleton,light:boolean}
export type Overlap={what:string,depth:number,at:Vector3}

// How far a sleeve presses into the trunk it lies against, m, from the middle of the upper arm to the
// fingers. A hanging arm in a suit presses in by 9, 5 and 4 cm.
const pressed=[.115,.075,.045,.02,0,0,0]
const parts=['upper arm','elbow','forearm','forearm','wrist','hand','fingers']
// Flight clothing is thinner than a suit: by this much on a sleeve, and on a trunk, m. Estimates.
const thinner={sleeve:.02,trunk:.04}
// Outsides of the limbs in a suit, m, round their bones (astronaut.ts, with the layers over them).
const limb={forearm:.055,'upper arm':.07,shin:.08,thigh:.09}
const legInTrunk={shin:.1,thigh:.12} // m
const headRound=.125,headMiddle=[0,.17,.03] as const // m

const spot=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
const p13=new Vector3(),p43=new Vector3(),p21=new Vector3()
/** The shortest way between two straight pieces, m. */
export function between(a:Vector3,b:Vector3,c:Vector3,d:Vector3){
  p21.subVectors(b,a);p43.subVectors(d,c);p13.subVectors(a,c)
  const A=p21.lengthSq(),E=p43.lengthSq(),F=p43.dot(p13),C=p21.dot(p13),B=p21.dot(p43),D=A*E-B*B
  const unit=(x:number)=>Math.min(1,Math.max(0,x))
  let s=D>1e-12?unit((B*F-C*E)/D):0
  let t=E>1e-12?(B*s+F)/E:0
  if(t<0){t=0;s=A>1e-12?unit(-C/A):0}else if(t>1){t=1;s=A>1e-12?unit((B-C)/A):0}
  return p13.addScaledVector(p21,s).addScaledVector(p43,-t).length()
}
type Bone={name:keyof typeof limb,from:Vector3,to:Vector3,r:number,side:number}
function bones({skeleton,light}:Man):Bone[]{
  const less=light?thinner.sleeve:0
  return skeleton.limbs.flatMap(l=>{
    const elbow=spot(l.arm.lower),knee=spot(l.leg.lower)
    const bone=(name:Bone['name'],from:Vector3,to:Vector3)=>({name,from,to,r:limb[name]-less,side:l.k})
    // The upper halves lie in the shoulder and the hip.
    return [bone('forearm',elbow,spot(l.wrist)),bone('upper arm',l.shoulder.clone().lerp(elbow,.5),elbow),
      bone('shin',knee,l.ankle),bone('thigh',l.hip.clone().lerp(knee,.5),knee)]
  })
}
/** Everything that is inside something else, and how deep, m. */
export function overlaps(men:readonly Man[]):Overlap[]{
  const out:Overlap[]=[],skins=men.map(bones)
  const add=(what:string,depth:number,at:Vector3)=>{if(depth>0)out.push({what,depth,at})}
  men.forEach((man,i)=>{
    const less=man.light?thinner.sleeve:0
    men.forEach((other,j)=>{
      const self=i===j,whose=self?'his own':other.name+'’s',inside=other.skeleton.chest.clone().invert(),slim=other.light?thinner.trunk:0
      const own=(p:Vector3)=>p.clone().applyMatrix4(inside)
      for(const l of man.skeleton.limbs)armSkin(own(l.shoulder),own(spot(l.arm.lower)),own(spot(l.wrist)),inside.clone().multiply(l.glove)).forEach(({p,r},n)=>{
        const depth=r-less-slim-trunkGap(p)-(self?pressed[n]:0)
        if(depth>0)add(`${man.name}’s ${parts[n]} in ${whose} trunk`,depth,p.applyMatrix4(other.skeleton.chest))
      })
      const head=new Vector3(...headMiddle).applyMatrix4(other.skeleton.helmet)
      for(const b of skins[i]){
        // His hand may go to his own face, and his thighs are joined to his own trunk.
        if(!self)add(`${man.name}’s ${b.name} in ${whose} head`,headRound+b.r-between(b.from,b.to,head,head),head)
        if(!self&&(b.name==='shin'||b.name==='thigh'))for(let u=0;u<=1;u+=.2){
          const p=b.from.clone().lerp(b.to,u)
          add(`${man.name}’s ${b.name} in ${whose} trunk`,legInTrunk[b.name]-less-slim-trunkGap(own(p)),p)
        }
        // Each pair of limbs once.
        if(j>i)for(const c of skins[j])add(`${man.name}’s ${b.name} in ${whose} ${c.name}`,b.r+c.r-between(b.from,b.to,c.from,c.to),b.from)
        if(self)for(const c of skins[i])if(b.side<c.side)add(`${man.name}’s ${b.name} in his other ${c.name}`,b.r+c.r-between(b.from,b.to,c.from,c.to),b.from)
      }
    })
  })
  return out
}

// Two sleeves that touch give way, by about 2 cm each: three suited men fill the couches of Columbia.
export const sleevePress=.05 // m
export type Known={what:RegExp,where:RegExp,depth:number,why:string}
const names:Record<string,string>={commander:'Armstrong',lander:'Aldrin',pilot:'Collins'}
/** Notes every man that is drawn, from the one function that draws them, and keeps the worst of each fault. */
export class BodyWatch{
  readonly worst=new Map<string,{depth:number,where:string,seconds:number}>()
  /** In how many pictures there was a man at all. */
  pictures=0
  private men=new Map<CrewMember,Man>()
  private readonly render=CrewMember.prototype.render
  constructor(){
    const men=this.men,render=this.render
    CrewMember.prototype.render=function(this:CrewMember,...given){
      render.apply(this,given)
      men.set(this,{name:names[this.head]??this.head,skeleton:this.skeleton!,light:given[2].clothing==='coveralls'})
    }
  }
  /** After every picture. */
  see(where:string,seconds:number){
    const men=[...this.men.values()]
    this.men.clear()
    if(!men.length)return
    this.pictures++
    for(const {what,depth} of overlaps(men))if(depth>sleevePress){
      const w=this.worst.get(what)??{depth:0,where,seconds:0}
      this.worst.set(what,w);w.seconds+=seconds
      if(depth>w.depth){w.depth=depth;w.where=where}
    }
  }
  /** What is new or worse than the list, and what has gone from it. */
  end(known:readonly Known[]=[]){
    CrewMember.prototype.render=this.render
    const met=new Set<Known>()
    const fresh=[...this.worst].filter(([what,w])=>{
      const k=known.find(k=>k.what.test(what)&&k.where.test(w.where)&&w.depth<k.depth)
      if(k)met.add(k)
      return !k
    }).sort((a,b)=>b[1].depth-a[1].depth)
    return {fresh:fresh.map(([what,w])=>`${what}: ${(100*w.depth).toFixed(1)} cm for ${w.seconds.toFixed(1)} s, worst at ${w.where}`),mended:known.filter(k=>!met.has(k)).map(k=>k.why)}
  }
}

// What is known and left. Each may get no deeper, m, and must go from here when it is mended.
export const shinsCross:Known={what:/^Aldrin’s shin in his other shin$/,where:/^job (2|13) /,depth:.075,
  why:'on his knees in the hatch his shins cross for 0.4 s'}
export const elbowIn:Known={what:/^Aldrin’s (upper arm|elbow|forearm|wrist) in his own trunk$/,where:/^job 13 at 8[6-9]/,depth:.12,
  why:'he draws his left elbow in as the commander comes in beside him; the picture shows their legs only'}
