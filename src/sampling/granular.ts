import {Matrix4,Vector3,Quaternion} from 'three'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'

type Vec=Vector3
const v=()=>new Vector3()
/** A sphere represents the excluded volume of an angular clod or a parcel of fines.
 * The tangential impulse includes effective rolling resistance from interlock.
 * Flight and collisions use SI units throughout. */
export class Clod {
  p=v()
  v=v()
  spin=v()
  rotation=new Quaternion()
  active=true
  touches=0
  impulse=0
  constructor(readonly r:number,public mass:number){}
}
const dp=v(),dv=v(),next=v(),tangent=v(),ga=v(),gb=v(),torque=v(),spin=v(),turn=new Quaternion()
const interlock=.39
// Rigidly supported in the horizontal plane, mobile along the local
// vertical. Positive drop and speed are downward, unlike particle y.
export type Support={mass:number,speed:number,drop:number}
/**
 * Coulomb impulses. j has units of velocity, the physical normal
 * impulse divided by reduced mass. Contact radii are normal to the
 * contact plane. Tangential inverse mass is (1+5/2)(1/m₁+1/m₂) for
 * two uniform spheres. Angular momentum also changes under a rolling
 * and torsional resistance couple, bounded by the normal impulse.
 */
function impulse(p:Clod,q:Clod|null,n:Vec,mu:number,e:number,support?:Support){
  const vn=dv.dot(n)
  if(vn>=0)return
  const ratio=support?p.mass/support.mass:0
  const j=-vn*(vn<-.041?1+e:1)/(1+ratio*n.y*n.y)
  const a=q?q.mass/(q.mass+p.mass):1,b=1-a
  tangent.copy(dv).addScaledVector(n,-vn)
  ga.crossVectors(n,p.spin)
  tangent.addScaledVector(ga,p.r)
  if(q){
    gb.crossVectors(n,q.spin)
    tangent.addScaledVector(gb,q.r)
  }
  if(ratio){
    // The Y recoil from the normal impulse can change the slip velocity
    // along a tilted face. Invert 3.5 I + ratio (P Y)(P Y)ᵀ in the
    // contact plane P, then limit this impulse with the Coulomb cone.
    const recoil=j*n.y*ratio
    tangent.y+=recoil
    tangent.addScaledVector(n,-recoil*n.y)
    const offset=ratio*tangent.y/(3.5+ratio*(1-n.y*n.y))
    tangent.y-=offset
    tangent.addScaledVector(n,offset*n.y)
  }
  tangent.multiplyScalar(-Math.min(1/3.5,mu*j/(tangent.length()+1e-16)))
  next.copy(n).multiplyScalar(j).add(tangent)
  torque.crossVectors(tangent,n)
  p.v.addScaledVector(next,a)
  p.spin.addScaledVector(torque,2.5*a/p.r)
  p.impulse+=p.mass*j*a
  if(support)support.speed+=ratio*next.y
  if(q){
    q.v.addScaledVector(next,-b)
    q.spin.addScaledVector(torque,2.5*b/q.r)
    q.impulse+=q.mass*j*b
  }
  const invP=2.5*a/(p.r*p.r),invQ=q?2.5*b/(q.r*q.r):0
  spin.copy(p.spin)
  if(q)spin.sub(q.spin)
  const arm=q?2*p.r*q.r/(p.r+q.r):p.r
  const damp=Math.min(1/(invP+invQ),interlock*arm*j/(spin.length()+1e-16))
  p.spin.addScaledVector(spin,-invP*damp)
  if(q)q.spin.addScaledVector(spin,invQ*damp)
}
export function wall(p:Clod,n:Vec,d:number,velocity:Vec,mu:number,e=.1,support?:Support){
  const overlap=p.r-d
  if(overlap<=0)return
  p.touches++
  p.p.addScaledVector(n,overlap)
  dv.subVectors(p.v,velocity)
  if(support)dv.y+=support.speed
  impulse(p,null,n,mu,e,support)
}
function pair(p:Clod,q:Clod){
  const r=p.r+q.r,d2=dp.subVectors(p.p,q.p).lengthSq()
  if(d2>=r*r||d2<1e-24)return
  p.touches++
  q.touches++
  const d=Math.sqrt(d2)
  dp.multiplyScalar(1/d)
  const a=q.mass/(p.mass+q.mass),b=1-a
  const overlap=.76*(r-d)
  p.p.addScaledVector(dp,overlap*a)
  q.p.addScaledVector(dp,-overlap*b)
  dv.subVectors(p.v,q.v)
  impulse(p,q,dp,.7,.22)
}
export type Bounds=(p:Clod)=>void
export class Bed {
  active:Clod[]=[]
  constructor(public grains:Clod[]){}
  step(dt:number,boundary:Bounds,n=4){
    const active=this.active
    active.length=0
    let maximum=0
    for(const p of this.grains)if(p.active){
      p.touches=0
      p.impulse=0
      maximum=Math.max(maximum,p.r)
      const w=p.spin.length()
      if(w>1e-8)p.rotation.premultiply(turn.setFromAxisAngle(spin.copy(p.spin).multiplyScalar(1/w),w*dt))
      p.p.addScaledVector(p.v,dt)
      p.p.y-=.5*MOON_G*dt*dt
      p.v.y-=MOON_G*dt
      active.push(p)
    }
    // Sweep and prune the longest dimension. Refresh sparse pairs next step.
    active.sort((a,b)=>a.p.y-b.p.y)
    for(let j=0;j<n;j++)for(let i=0;i<active.length;i++){
      const p=active[i]
      for(let k=i+1;k<active.length;k++){
        const q=active[k]
        if(q.p.y-p.p.y>p.r+maximum)break
        pair(p,q)
      }
      boundary(p)
    }
  }
}

const local=v(),closest=v(),normal=v(),current=v(),velocity=v()
export class ToolFrame {
  inverse=new Matrix4()
  transform=new Matrix4()
  prev=new Matrix4()
  rate=0
  set(now:Matrix4,before:Matrix4,dt:number){
    this.rate=1/dt
    this.prev.copy(before)
    this.transform.copy(now)
    this.inverse.copy(now).invert()
  }
  point(p:Clod){return local.copy(p.p).applyMatrix4(this.inverse)}
  // Contact velocity of a material point of the moving solid, including rotation.
  solid(p:Clod,x:number,y:number,z:number,padding=0,mu=this.mu,e=.23){
    closest.set(x,y,z)
    const d2=normal.subVectors(local,closest).lengthSq()
    if(d2>=(p.r+padding)**2||d2<1e-21)return
    const d=Math.sqrt(d2)
    local.addScaledVector(normal,(p.r+padding-d)/d)
    normal.transformDirection(this.transform)
    current.copy(closest).applyMatrix4(this.transform)
    velocity.copy(closest).applyMatrix4(this.prev).sub(current).multiplyScalar(-this.rate)
    wall(p,normal,d-padding,velocity,mu,e)
  }
  mu=.39
  pouch(p:Clod,closed=0){
    const q=this.point(p),d=Math.sqrt(q.x*q.x+q.y*q.y),r=p.r+.004
    if(q.z>r||q.z<-.164-r||d>.052+r)return
    const x=d? q.x/d:0,y=d?q.y/d:1
    if(q.z>-r)this.solid(p,.05*x,.05*y,0,.0035,.47,.13)
    if(q.z<0){
      const z=Math.max(q.z,-.116)
      const reach=Math.sqrt(d*d+(z-q.z)**2)
      if(reach<1e-8)return
      const k=.0478/reach
      this.solid(p,q.x*k,q.y*k,z+(q.z-z)*k,.001,.66,.08)
      if(closed>0&&q.z>-.028) {
        const edge=.046*(1-closed)
        this.solid(p,x*Math.max(d,edge),y*Math.max(d,edge),-.001,.002,.66,.08)
      }
    }
  }
  tray=(p:Clod)=>{
    const v=this.point(p),r=p.r+.0015
    if(Math.abs(v.x)>.0455+r||v.y<.001-r||v.y>.151+r||v.z<-.075-r||v.z>.075+r)return
    const edge=clamp(v.z,-.075,.075)
    const x=clamp(v.x,-.0455,.0455)
    if(v.y<.001+r)this.solid(p,x,.001,edge,.001)
    if(v.z<-.075+r)this.solid(p,x,clamp(v.y,.001,.151),-.075,.001)
    if(v.y>.151-r)this.solid(p,x,.151,Math.min(.029,edge),.001)
    if(Math.abs(v.x)>.0455-r){
      // Side cheek clipped by its sloping leading edge.
      let y=clamp(v.y,.001,.151),z=edge
      const slope=.046/.15
      if(z>.075-slope*(y-.001)){
        y=clamp((v.y+slope*(.075+slope*.001-v.z))/(1+slope*slope),.001,.151)
        z=.075-slope*(y-.001)
      }
      this.solid(p,Math.sign(v.x)*.0455,y,z,.001)
    }
  }
}
const up=v().setY(1),atRest=v()
export function floor(p:Clod,height:number,support?:Support){wall(p,up,p.p.y-height,atRest,.76,.084,support)}
export function bag(p:Clod,base:number,support?:Support){
  if(support)base-=support.drop
  const {x,y,z}=p.p,r=p.r+.004
  if(y>r)return
  const ax=Math.abs(x),az=Math.abs(z)
  if(ax>.11+r||az>.075+r)return
  const closestY=clamp(y,base,0)
  for(let i=0;i<2;i++){
    const side=x<0?-.11:.11,edge=z<0?-.075:.075
    const dx=x-(i?clamp(x,-.11,.11):side),dy=y-closestY,dz=z-(i?edge:clamp(z,-.075,.075))
    const d2=dx*dx+dy*dy+dz*dz
    if(d2<r*r&&d2>1e-16)wall(p,normal.set(dx,dy,dz).normalize(),Math.sqrt(d2)-(y>-.004?.004:.001),atRest,.4,.08)
  }
  if(ax<.11&&az<.075)floor(p,base,support)
}

/** Resting parcels from earlier pours remain obstacles. Sort by
 * elevation so the buried part of the pile is skipped. */
export class PriorLoad {
  bodies:Clod[]=[]
  height=-.42
  // Broad phase for a deep load with many thousands of fines. Each
  // bucket retains height order, padded for radii up to 12 mm.
  private buckets?:number[][]
  private column(p:Clod){
    if(p.r>.012||Math.abs(p.p.x)>=.125||Math.abs(p.p.z)>=.1)return
    if(!this.buckets){
      const cells=this.buckets=Array.from({length:80},():number[]=>[])
      for(let i=0;i<this.bodies.length;i++){
        const q=this.bodies[i],r=q.r+.012001
        const left=Math.max(0,Math.floor(5+40*(q.p.x-r))),right=Math.min(9,Math.floor(5+40*(q.p.x+r)))
        const back=Math.max(0,Math.floor(4+40*(q.p.z-r))),front=Math.min(7,Math.floor(4+40*(q.p.z+r)))
        for(let j=back;j<=front;j++)for(let k=left;k<=right;k++)cells[j*10+k].push(i)
      }
    }
    return this.buckets[Math.floor(4+40*p.p.z)*10+Math.floor(5+40*p.p.x)]
  }
  add(settled:Clod[]){
    this.buckets=undefined
    this.bodies.push(...settled)
    this.bodies.sort((p,q)=>q.p.y+q.r-(p.p.y+p.r))
    this.height=this.bodies.length?this.bodies[0].p.y+this.bodies[0].r:-.42
  }
  collide(p:Clod,support?:Support){
    const shift=support?.drop??0
    if(p.p.y+shift-p.r>=this.height)return
    let list=support&&this.bodies.length>700?this.column(p):undefined
    for(let i=0;i<(list??this.bodies).length;i++){
      const index=list?list[i]:i,q=this.bodies[index]
      const y=p.p.y+shift
      if(q.p.y+q.r<y-p.r)break
      dp.subVectors(p.p,q.p);dp.y=y-q.p.y
      const d2=dp.lengthSq(),r=p.r+q.r
      if(d2<r*r&&d2>1e-16){
        wall(p,dp.normalize(),Math.sqrt(d2)-q.r,atRest,.7,.19,support)
        // Position projection can move p into a different bucket.
        // Resume the master list after this contact to preserve ordering.
        if(list&&list!==this.column(p)){list=undefined;i=index}
      }
    }
  }
}
