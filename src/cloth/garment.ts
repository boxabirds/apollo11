import type {Matrix4} from 'three'
import {Fabric} from './fabric.ts'
import patterns from '../data/garments.json' with {type:'json'}
import {TAU,clamp,smooth,interpolate} from '../flight/math.ts'
import {body} from '../flight/locomotion.ts'
import {MOON_G} from '../flight/dynamics.ts'

export type Part='arm'|'leg'|'coat'
export const pivots={leg:body.thigh,arm:body.humerus,coat:0}
export const spans={leg:body.thigh+body.shin,arm:body.humerus+body.forearm,coat:.476}
const tick=1/60
const signed=(x:number,n:number)=>Math.sign(x)*Math.pow(Math.abs(x),n)
/** The pressure-retaining garment is supported by the joint restraint system.
 * Integrate its loose thermal cover in joint-local coordinates. Each vertex is
 * kept outside the pressure shell by a unilateral normal contact constraint. */
export class Garment extends Fabric{
  private anchor:Float32Array
  private normal:Float32Array
  private guide:Float32Array
  private solved?:Float32Array
  private projected=false
  private prevBend=Infinity
  private lastWaist?:Float32Array
  private sleep=0
  private elapsed=0
  private phase=0
  constructor(readonly part:Part,readonly side:number,readonly light=false){
    const pressureCoat=part==='coat'&&!light
    const thighRows=part==='leg'&&!light?4:0
    super(pressureCoat?40:part==='coat'?26:18,pressureCoat?37:part==='coat'?21:part==='leg'?34+thighRows:28,true)
    if(pressureCoat)this.lastWaist=new Float32Array(16)
    const coat=part==='coat',leg=part==='leg'
    const pattern=light?(leg?patterns.trousers:patterns.shirt):(leg?patterns.leg:patterns.arm)
    const heights=pattern.map(v=>v[0]),radii=pattern.map(v=>v[1])
    const limits=spans[part]
    this.anchor=new Float32Array(this.p.length)
    this.normal=new Float32Array(this.p.length)
    this.guide=new Float32Array(this.p.length)
    for(let j=0;j<this.h;j++){
      // The first four rings turn over each hip bearing, under the
      // torso cover. Without this return the crown of the thigh pressure
      // liner is exposed when the knee folds up against the abdomen.
      const v=Math.max(0,j-thighRows)/(this.h-1-thighRows)
      const cap=thighRows?clamp(1-j/thighRows):0
      const r=interpolate(v*limits,heights,radii)*(1-smooth(.292,1.033,cap))+.007*Math.sin(cap*Math.PI)
      const joint=Math.exp(-(((v-.498)*5)**2))
      const open=Math.min(1,Math.sin(v*Math.PI)*4.8+.639*Math.sin(cap*Math.PI))
      for(let i=0;i<this.w;i++){
        const u=i/this.w,theta=(u-.5)*TAU
        const x=Math.sin(theta),z=Math.cos(theta)
        // The A7L had a continuous outer cover with a protected closure
        // down the back, between the legs and up the front. Extend the same
        // lattice around the hips. Taper the lower edge into the leg covers.
        const edge=pressureCoat?smooth(.687,1,v):0
        const between=Math.exp(-16*x*x)
        // Roll the final rows under both thigh caps. The inner seam is
        // buried in the pressure restraint even with the hips flexed.
        const hem=pressureCoat?clamp((v-.835)/.165):0
        const under=1-Math.cos(hem*1.545)
        const y=pressureCoat?.568-.691*v+edge*(.029*between+.019*Math.max(0,z))-.049*Math.sin(Math.PI*hem)+.056*hem**3:coat?.568-limits*v:.025*smooth(0,.25,cap)+.021*cap-limits*v
        const back=pressureCoat?smooth(-.706,-.966,z):0
        const px=coat?((light?.185:.229)+.011*Math.sin(Math.PI*v)-edge*.019-.093*under)*signed(x,.65+.208*back+.16*edge):r*x
        const pz=coat?(light?.131:.174-edge*(.011+between*.019)-.138*under)*signed(z,.61+.195*edge):r*z
        const ph=side*1.37+x*1.41+v*TAU*(coat?4.61:5.4)+Math.sin(2*theta-v*6)
        const ridge=Math.sin(ph*2.324+.43*Math.sin(3*theta))
        const crease=clamp(.055+.54*Math.cos(ph)+.25*ridge+.13*Math.sin(5*theta-14*v),-.87,.89)
        const loft=light?.0074+joint*.0046:coat?.012:.0117+joint*.0079
        const flap=pressureCoat&&z<0&&Math.abs(x)<.166?.008:0
        const piping=pressureCoat&&z<0&&Math.abs(x)>.1&&Math.abs(x)<.166?.005:0
        const rr=(.003+open*loft*(1+crease*.86)+flap+piping)*(1-under)
        this.point(i,j,px+rr*x,y-.002*ridge*open,pz+rr*z,open<.05?0:1)
      }
    }
    this.build(4.6e-7,3.1e-6,.00042)
    this.pose(0)
    this.p.set(this.anchor)
    this.prev.set(this.p)
  }
  private pose(bend:number,waist?:Matrix4){
    const {w,h,rest:r,normal:n,guide:g,anchor:a,part}=this
    const pivot=pivots[part]
    const ct=Math.cos(bend),st=Math.sin(bend)
    const coat=part==='coat'
    const thighRows=part==='leg'&&!this.light?4:0
    for(let j=0;j<h;j++){
      const v=Math.max(0,j-thighRows)/(h-1-thighRows)
      const t=coat?0:smooth(pivot-.079,pivot+.079,spans[part]*v)
      const ca=Math.cos(bend*t),sa=Math.sin(bend*t)
      const joint=4*t*(1-t)
      for(let i=0;i<w;i++){
        const q=3*(j*w+i)
        const theta=(i/w-.5)*TAU
        const x=r[q],y=r[q+1]+pivot,z=r[q+2]
        const nx=Math.sin(theta),nz=Math.cos(theta)
        n[q]=nx;n[q+1]=-sa*nz;n[q+2]=ca*nz
        const hot=joint*(.015+.012*Math.sin(5*j+2*theta))*Math.abs(bend)
        const width=hot*(this.light?.71:1)*(1-.38*Math.abs(nz))
        const dy=y*(1-t)+(ct*y-st*z)*t
        const dz=z*(1-t)+(ct*z+st*y)*t
        a[q]=x+width*nx
        a[q+1]=dy-pivot-width*sa*nz
        a[q+2]=dz+width*ca*nz
        // Shell contact datum follows the restraint. Keeps folds away from
        // the cylinder inside the elbow and the knee.
        const allowance=coat?.0065:.008
        if(waist&&y<.111){
          // Blend the lower restraint into the pelvis in chest-local
          // coordinates. Its front, back and side seams all use the same
          // transform. The outer cover still has independent inertia.
          const w=smooth(.111,-.064,y),m=waist.elements
          a[q]+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]-x)
          a[q+1]+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]-y)
          a[q+2]+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]-z)
          n[q]+=w*(m[0]*nx+m[8]*nz-nx)
          n[q+1]+=w*(m[1]*nx+m[9]*nz)
          n[q+2]+=w*(m[2]*nx+m[10]*nz-nz)
          const inv=1/Math.max(.001,Math.hypot(n[q],n[q+1],n[q+2]))
          n[q]*=inv;n[q+1]*=inv;n[q+2]*=inv
        }
        g[q]=a[q]-allowance*n[q]
        g[q+1]=a[q+1]-allowance*n[q+1]
        g[q+2]=a[q+2]-allowance*n[q+2]
      }
    }
  }
  private collide(restore=.16){
    const q=this.p,a=this.anchor,g=this.guide,n=this.normal
    for(let i=0;i<this.n;i++){
      const k=i*3
      if(!this.weight[i]){
        q[k]=a[k];q[k+1]=a[k+1];q[k+2]=a[k+2]
        continue
      }
      const dist=(q[k]-g[k])*n[k]+(q[k+1]-g[k+1])*n[k+1]+(q[k+2]-g[k+2])*n[k+2]
      const shift=Math.max(-dist,0)
      q[k]+=(a[k]-q[k])*restore+n[k]*shift
      q[k+1]+=(a[k+1]-q[k+1])*restore+n[k+1]*shift
      q[k+2]+=(a[k+2]-q[k+2])*restore+n[k+2]*shift
    }
  }
  update(bend:number,dt:number,gravity=MOON_G,swing=0,waist?:Matrix4){
    // A fast display may submit a new joint pose between the 60 Hz
    // cloth ticks. Undo only the display projection, keeping both
    // positions used by the velocity integrator on the fixed clock.
    const pending=this.projected
    if(pending){
      this.p.set(this.solved!)
      this.projected=false
    }
    let change=0
    if(waist&&this.lastWaist)for(let i=0;i<16;i++)change=Math.max(change,Math.abs(waist.elements[i]-this.lastWaist[i]))
    const moving=Math.abs(bend-this.prevBend)>.00025||change>.003
    if(moving||pending){
      this.pose(bend,waist)
      if(waist)this.lastWaist?.set(waist.elements)
      if(!Number.isFinite(this.prevBend)||Math.abs(this.prevBend-bend)>.46||change>.46){
        this.p.set(this.anchor)
        this.prev.set(this.anchor)
      }
      this.prevBend=bend
      this.sleep=0
    }else if(this.sleep>.7)return
    this.elapsed+=dt
    let steps=0
    while(this.elapsed+1e-7>=tick&&steps++<4){
      this.sleep+=tick
      this.elapsed-=tick
      this.phase+=tick
      this.integrate(tick,5.7,0,-gravity*Math.cos(swing),gravity*Math.sin(swing))
      for(let j=0;j<3;j++){this.relax(tick,j===1);this.collide()}
    }
    if(!steps&&(moving||pending)){
      // Enforce the new contact plane and pinned cuffs without running
      // a partial integration or pulling loose fabric toward the guide.
      this.solved??=new Float32Array(this.p.length)
      this.solved.set(this.p)
      this.collide(0)
      this.projected=true
    }
    this.elapsed=Math.min(tick,this.elapsed)
  }
}
