import {Matrix4,Vector3} from 'three'
import {clamp} from '../flight/math.ts'
import {Aside,fastest} from './aside.ts'

/** The Director's operator walks round the men. The shots are composed about the work, and the way
 * from one to the next led through a backpack or against a helmet. Here the lens is pushed out of
 * the space each man takes up, and slides round him to where the shot wants it. What it has been moved
 * is kept from picture to picture, so it goes round one side of him and does not change over. */
export type Body={chest:Matrix4,helmet:Matrix4,ankles:readonly Vector3[]}
/** A suited man with his pack as two thick lines, m: the middle of the hips to the helmet, and down to the boots. */
const seat=[0,0,-.12] as const,crown=[0,.17,-.05] as const,trunk=.38,legs=.24
/** Room between the lens and his suit, m, and the way over which it begins to give. */
export const bodyClear=.3
const bend=.14 // m
/** Nearer than this, m, he hurries, m/s². */
const least=.16,hurry=9
const home=.75 // share of the way that it still keeps: the slower, the wider it goes round
const upward=.35 // of the way out: over a shoulder is better than between two men
const longestFrame=.1 // s
const passes=4
/** And nobody's back between the lens and the work: at these shares of the way to what the shot is about
 * the line of sight keeps this far from a suit, m. Closer than `hands` to the work are the arms that do it. */
const sight=[.2,.4,.6] as const,sightClear=[.2,.12,.05] as const,hands=.45
/** The most he goes out of the way for a clear view, m. */
const mostAside=1.1
const a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Vector3(),n=new Vector3(),best=new Vector3(),goal=new Vector3(),lens=new Vector3(),look=new Vector3()
/** From a point to the nearest suit, m, with the way out in `best`. */
function gap(p:Vector3,men:readonly Body[]){
  let near=Infinity
  const line=(from:Vector3,to:Vector3,r:number)=>{
    n.subVectors(to,from)
    const t=clamp(q.subVectors(p,from).dot(n)/(n.lengthSq()||1))
    q.copy(from).addScaledVector(n,t)
    const d=p.distanceTo(q)-r
    if(d<near){near=d;best.subVectors(p,q);if(best.lengthSq()<1e-8)best.set(0,1,0);best.normalize();best.y+=upward;best.normalize()}
  }
  for(const m of men){
    a.set(...seat).applyMatrix4(m.chest);b.set(...crown).applyMatrix4(m.helmet)
    if(!Number.isFinite(a.x+b.x))continue
    line(a,b,trunk)
    c.addVectors(m.ankles[0],m.ankles[1]).multiplyScalar(.5)
    line(a,c,legs)
  }
  return near
}
export const bodyGap=(p:Vector3,men:readonly Body[])=>gap(p,men)
/** What is lacking, taken up without a corner. */
const give=(lack:number)=>lack<=-bend?0:lack<bend?(lack+bend)**2/(4*bend):lack
export class BodyRoom{
  private readonly aside=new Aside()
  private clock=NaN
  reset(){this.clock=NaN}
  /** `amount`: less than 1 while a shot goes close on purpose, 0 in a time lapse. */
  clear(eye:Vector3,at:Vector3,men:readonly Body[],clock:number,amount=1){
    const dt=clock-this.clock,fresh=!(dt>=0&&dt<1),step=clamp(dt||0,0,longestFrame)
    this.clock=clock
    const {off,rate}=this.aside
    if(fresh)this.aside.set(goal.set(0,0,0))
    // Where it wants to be: on its way back to the shot, but outside of them.
    goal.copy(off).multiplyScalar(fresh?0:home)
    if(amount>0)for(let i=0;i<passes;i++){
      lens.addVectors(eye,goal)
      const away=lens.distanceTo(at)
      let moved=0
      sight.forEach((u,k)=>{
        if(away*(1-u)<hands)return
        const lack=give(sightClear[k]*amount-gap(look.lerpVectors(lens,at,u),men))/(1-u)
        if(lack>0){goal.addScaledVector(best,lack/sight.length);moved+=lack}
      })
      goal.clampLength(0,mostAside)
      const lack=give(bodyClear*amount-gap(lens.addVectors(eye,goal),men))
      if(!lack&&!moved)break
      goal.addScaledVector(best,lack)
    }
    if(fresh)this.aside.set(goal)
    else this.aside.toward(this.aside.reach(goal),step)
    // Closer than that, he hurries.
    const over=least*amount-gap(lens.addVectors(eye,off),men)
    if(amount>0&&over>0)rate.addScaledVector(best,Math.min(over/least,1)*hurry*step)
    rate.clampLength(0,fastest)
    eye.add(off)
  }
}
