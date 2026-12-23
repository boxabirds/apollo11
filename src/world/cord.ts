import type {Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'

export type Pin={index:number,where:Vector3,hand?:number}
const diff=V()
/** What a cord rests against: moves a point of this radius out of it. */
export type Surface={project(point:Vector3,radius:number,hand?:number):unknown,
  /** It stands still, and `project` returns how far the point may go before it could touch, m. */
  fixed?:true}
/** How much of a bend a pass over the cord undoes. */
const unbend=.14

/** A slack span of lead between two supports. Links carry tension only.
 * The velocities are in m/s so changing frame rate, a tug and a release
 * do not inject a step's worth of displacement into the next frame. */
export class Cord{
  readonly p:Vector3[]=[]
  readonly v:Vector3[]=[]
  private old:Vector3[]=[]
  private heights:number[]=[]
  // Where each node last asked a fixed surface, and how far from there it is clear of it.
  private asked:Vector3[]=[]
  private clear:number[]=[]
  private stepLength:number
  private rubbing=new Set<number>()
  /** What draws it down, m/s2: the Moon, or in Columbia the load of the flight. */
  pull=MOON_G
  /** How much of a bend a pass over it undoes. Less is a softer hose, which its weight can bend. */
  spring=unbend
  /** Share of its speed that a point keeps in a step in which it rubs on the surface. Below 1 the
   * surface must say when it touches, and may not be `fixed`. */
  slides=1
  /** `bend`: the shortest chord over two links, as a share of their length. Zero is a cord
   * with no stiffness, whose links may also fold up. `loss`: how fast its swing dies, 1/s. */
  constructor(a:Vector3,b:Vector3,last:number,readonly radius:number,length:number,private bend=0,private loss=.36){
    for(let i=0;i<=last;i++){
      this.p.push(a.clone().lerp(b,i/last))
      this.v.push(V())
      this.old.push(V())
    }
    this.stepLength=length/last
  }
  get last(){return this.p.length-1}
  /** A returning hand takes new material at the outlet. Insert links
   * behind the grip as they leave the coil. Existing links and their
   * velocities are carried forward, including the one in the palm. */
  feed(pin:Pin,fresh:boolean){
    if(fresh)pin.index=0
    const n=Math.ceil(pin.where.distanceTo(this.p[0])/this.stepLength)
    while(pin.index<Math.max(1,n)){
      this.p.splice(1,0,this.p[0].clone())
      this.v.splice(1,0,V())
      this.old.push(V())
      pin.index++
    }
  }
  /** Transfer slack to the pile only as it reaches the ground. */
  deposit(min:number,terrain=ground){
    const j=this.last-1
    const here=this.p[j]
    if(j<min||here.y>terrain(here.x,here.z)+this.radius*1.35)return
    if(here.distanceTo(this.p[j+1])>this.stepLength*1.04)return
    this.p.splice(j,1)
    this.v.splice(j,1)
    this.old.pop()
  }
  get length(){return this.stepLength*this.last}
  set length(length:number){this.stepLength=length/this.last}

  /** Without a `b` its lower end hangs free. `most`: into how many steps to divide the time at most. */
  step(dt:number,a:Vector3,b:Vector3|undefined,space:Surface,pin?:Pin,terrain=ground,most=Infinity){
    const {p,v,last,old,heights,radius,bend,pull,spring,slides}=this,rubs=this.rubbing
    const free=b?last:last+1 // one past the last node that can move
    const n=Math.min(most,Math.ceil(dt*90-1e-8))
    if(n<=0)return
    const h=dt/n
    const here=p[0].clone(),there=p[last].clone()
    const held=pin&&p[pin.index].clone(),index=pin?.index??-1
    const limit=b?Math.max(this.stepLength,a.distanceTo(b)/last):this.stepLength
    const left=pin?Math.max(limit,a.distanceTo(pin.where)/index):limit
    const right=pin&&b&&index<last?Math.max(limit,b.distanceTo(pin.where)/(last-index)):limit
    for(let step=1;step<=n;step++){
      const q=step/n
      p[0].lerpVectors(here,a,q)
      if(b)p[last].lerpVectors(there,b,q)
      for(let i=1;i<free;i++){
        old[i].copy(p[i])
        if(pin&&held&&i===index){
          p[i].lerpVectors(held,pin.where,q)
          continue
        }
        p[i].addScaledVector(v[i],h)
        p[i].y-=pull*h*h/2
        heights[i]=terrain(p[i].x,p[i].z)+radius
      }
      rubs.clear()
      for(let pass=0;pass<14;pass++){
        if(bend&&pass<12&&pass%2===0)for(let i=1;i<last;i++){
          const u=p[i-1],w=p[i+1],least=bend*((i<=index?left:right)+(i<index?left:right))
          const d=diff.subVectors(w,u).lengthSq()
          if(d>=least*least||d<1e-12)continue
          const start=i>1&&i-1!==index,end=i+1<free&&i+1!==index
          if(!start&&!end)continue
          diff.multiplyScalar(spring*(least/Math.sqrt(d)-1)*(start&&end?.5:1))
          if(start)u.sub(diff)
          if(end)w.add(diff)
        }
        for(let j=0;j<last;j++){
          const i=pass%2?last-j-1:j
          const u=p[i],w=p[i+1]
          const slack=i<index?left:right
          const d=diff.subVectors(w,u).lengthSq()
          if(!bend&&d<=slack*slack||d<1e-12)continue
          const start=i>0&&i!==index,end=i+1<free&&i+1!==index
          diff.multiplyScalar((1-slack/Math.sqrt(d))*(start&&end?.5:1))
          if(start)u.add(diff)
          if(end)w.sub(diff)
        }
        for(let i=1;i<free;i++)if(i!==index){
          if((pass===5||pass===13)&&!(space.fixed&&this.clear[i]>0&&p[i].distanceToSquared(this.asked[i])<this.clear[i]**2)){
            const room=space.project(p[i],radius,Math.abs(i-index)<3?pin?.hand:undefined)
            if(slides<1&&room)rubs.add(i)
            if(space.fixed){
              this.clear[i]=typeof room==='number'?room:0
              this.asked[i]?this.asked[i].copy(p[i]):this.asked[i]=p[i].clone()
            }
          }
          p[i].y=Math.max(heights[i],p[i].y)
        }
      }
      for(let i=1;i<free;i++){
        const x=p[i]
        const vel=v[i].subVectors(x,old[i]).divideScalar(h)
        if(i===index)continue
        vel.y-=pull*h/2
        if(x.y<=heights[i]+.0001){
          vel.y=Math.max(0,vel.y)
          const speed=Math.hypot(vel.x,vel.z)
          const f=Math.max(0,1-.69*pull*h/Math.max(1e-8,speed))
          vel.x*=f
          vel.z*=f
        }
        vel.multiplyScalar(Math.exp(-this.loss*h)*(rubs.has(i)?slides:1)).clampLength(0,2.5)
      }
    }
  }
}
