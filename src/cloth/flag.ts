import {Matrix4,Quaternion,Vector3} from 'three'
import {alignPoles,staffForward,staffAcross,barTravel,flagDepth,inclination,liftToMouth,penetrometer,poleClearance,seatGap,shoulderAngle,slideTogether} from '../flight/flagProgram.ts'
import {GeometryVideo} from './geometryVideo.ts'
import patterns from '../data/garments.json' with {type:'json'}
import {carrier,staff} from '../data/flagKit.ts'
import {Fabric} from './fabric.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'

// Fig. 4-8 gives the 36 × 61 in stock. The deployed hoist measured
// in AS11-40-5875 was shorter after hemming and fastening to the pole.
export const FLAG_WIDTH=patterns.flag.w,FLAG_HEIGHT=patterns.flag.hoist,BAR=staff.reach+staff.play
export const flagStep=1/90,flagStart=2.4,flagDuration=24
export const staffPush=penetrometer
export function staffAngle(t:number){
  const p=staffPush(t)
  return .136*(Math.sin(p*2.89*Math.PI)-p*Math.sin(2.89*Math.PI))
}
const spanAt=(t:number)=>mix(staff.reach,BAR,barTravel(t))

// The bar pivot follows the shaft. Express the gravity vector and the
// inertia of each free texel in this accelerating frame. This also includes
// the translational motion when the staff goes into the socket and soil.
export function flagPivot(t:number){
  const u=alignPoles(t),height=staff.lower+seatGap(t)-staff.seat*slideTogether(t)
  const m=new Matrix4().makeRotationY(staffAngle(t)).multiply(new Matrix4().makeRotationZ(inclination(t)))
  m.setPosition(staffForward(t)*(1-u),poleClearance(t)*u,staffAcross(t)*(1-u))
  return m.multiply(new Matrix4().makeTranslation(carrier.bar,
    mix(liftToMouth(t),height,u)+staff.height-flagDepth*staffPush(t),0))
}

function transform(p:Float32Array,m:Matrix4){
  const e=m.elements
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    p[i]=x*e[0]+y*e[4]+z*e[8]+e[12]
    p[i+1]=x*e[1]+y*e[5]+z*e[9]+e[13]
    p[i+2]=x*e[2]+y*e[6]+z*e[10]+e[14]
  }
}

// The sleeve is gathered on the bar. Alternate cloth on each side of
// its centreline to preserve cut length as the crew pull on the rod.
export function bindFlag(dst:Float32Array,w:number,h:number,angle:number,span:number){
  const length=span/(w-1)
  const pleat=.5*Math.sqrt(Math.max(0,(FLAG_WIDTH/(w-1))**2-length*length))
  const dx=length*Math.cos(angle),dy=length*Math.sin(angle)
  for(let i=0;i<w;i++){
    dst[3*i]=i*dx
    dst[3*i+1]=i*dy
    dst[3*i+2]=i%2?pleat:-pleat
  }
  for(let j=1;j<h;j++){
    const k=3*j*w,v=j/(h-1)
    // Curve the hoist around the folded crossbar to meet the white
    // loop on the mast. The tie remains there as the arm swings out.
    dst[k]=-staff.tieOffset*Math.sin(.5*Math.PI*v)
    dst[k+1]=-v*FLAG_HEIGHT
    dst[k+2]=-pleat*Math.cos(.5*Math.PI*v)
  }
}

export function flagBoundary(seconds:number,p:Float32Array){
  const t=flagStart+seconds
  bindFlag(p,49,31,shoulderAngle(t),spanAt(t))
}

let motion:GeometryVideo|undefined
export function loadFlagVideo(data:ArrayBuffer){
  const video=new GeometryVideo(data,49,31)
  if(video.rate!==1/flagStep||video.count!==flagDuration/flagStep+1)throw Error('Outdated flag motion')
  motion=video
}

export type SweptFlag={p:Float32Array,prev:Float32Array}
type Support={pivot:number[],hinge:number,span:number}
export type FlagSweep=SweptFlag&{from:Support,to:Support,h:number,n:number,previous:number}
type Run=(step:FlagSweep)=>Promise<SweptFlag|undefined>|undefined

/** Nylon with a gathered sleeve. The hoist and the sleeve are constrained. Other
 * points start pressed in the carrier, then unfold under tension as the
 * hinge opens. In vacuum there is no wind or aerodynamic damping. */
export class LunarFlag extends Fabric{
  private readonly packed:Float32Array
  private unfolding=-1
  private readonly weft=new Float32Array(this.n)
  private readonly warp=new Float32Array(this.n)
  private readonly bend=new Float32Array(this.n*3)
  constructor(w=49,h=31){
    super(w,h)
    const du=FLAG_WIDTH/(w-1),dv=FLAG_HEIGHT/(h-1)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      this.point(i,j,du*i,-dv*j,0,j===0||i===0?0:1)
    }
    this.build(2e-9,.00055,.0369,true)
    // Memory of creases set in the folded packet. Broader folds run
    // down from the gathered sleeve. Less pronounced diagonal ridges
    // cross them where the packet was doubled back on itself.
    for(let j=1;j<h;j++)for(let i=1;i<w-1;i++){
      const a=2*Math.PI*i/(w-1),v=j/(h-1)
      const diagonal=.89*a-2.7*v+.35*Math.sin(2*a+v*4)
      const fold=(1-Math.exp(-v*10))*du
      this.warp[i+j*w]=fold*(-.264*Math.sin(3*a+v*.78)-.16*Math.sin(5*a-v*1.25)
        +.096*Math.sin(8*a+v*6.4)+.12*Math.sin(diagonal*6))
      this.weft[i+j*w]=dv*(.273*Math.cos(7*Math.PI*v+.53*Math.sin(3.54*a))+.167*Math.sin(6*diagonal))
    }
    // Fold the effective rectangle about the diagonal at the top of
    // the staff, then wind it about the folded sleeve. Project the
    // yarn lengths again after imposing this approximate coil.
    const dx=staff.reach/(w-1),r=.5*Math.sqrt(du*du-dx*dx)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const s=i*dx,v=j*dv,k=3*(j*w+i),d=Math.min(s,v)
      const radial=.0151+.0025*d/FLAG_HEIGHT
      const turn=78*d+(i%2?1:-1)*Math.asin(r/radial)*smooth(-.034,.034,s-v)
      this.p[k]=Math.cos(turn)*radial
      this.p[k+1]=-Math.max(s,v)
      this.p[k+2]=Math.sin(turn)*radial
    }
    bindFlag(this.p,w,h,-Math.PI/2,staff.reach)
    for(let j=0;j<49;j++){
      this.relax(flagStep,!!(j%2))
      this.support(-Math.PI/2,staff.reach,0)
    }
    this.lengths(119,-Math.PI/2,staff.reach,0)
    this.packed=this.p.slice()
    this.prev.set(this.p)
  }
  private support(angle:number,span:number,open:number){
    const {p,w,h}=this,si=Math.sin(angle),co=Math.cos(angle)
    const slack=.016+.017*open
    for(let j=1;j<h;j++)for(let i=1;i<w;i++){
      const k=(j*w+i)*3
      // Constrain the nylon to the open side of the bar and outside
      // the pole, including the narrow gap when latched for transport.
      const x=Math.max(-.016,p[k])
      const y=p[k+1],a=x*co+y*si
      const e=a>0&&a<span?Math.max(0,-slack-x*si+y*co):0
      p[k]=Math.max(-.016,x+si*e)
      p[k+1]=y-co*e
      // The exposed nylon cannot pass through the aluminium or the
      // gathered sleeve. Resolve against the short radial direction
      // so it can peel away on either side while the hinge opens.
      if(a>0&&a<span){
        const n=p[k+1]*co-p[k]*si,z=p[k+2],d2=n*n+z*z
        const radius=staff.sleeve+.00034
        if(d2<radius*radius){
          const scale=radius/Math.sqrt(d2+1e-18)
          const push=n*(scale-1)
          p[k]=Math.max(-.016,p[k]-si*push)
          p[k+1]+=co*push
          p[k+2]=z*scale
        }
      }
      if(open<1){
        const width=.01765+co*span+.65*open
        const d2=p[k]*p[k]+p[k+2]*p[k+2]
        if(d2>width*width){
          const scale=width/Math.sqrt(d2)
          p[k]*=scale;p[k+2]*=scale
        }
      }
    }
  }
  // Local change of direction across a fold, resolved on the panel
  // normal. Apply the equal and opposite impulses to its neighbours.
  private creases(strength:number){
    const {w,h,bend,warp,p}=this
    const row=w*3
    bend.fill(0)
    for(let j=1;j<h;j++)for(let i=1;i<w-1;i++){
      const k=3*(j*w+i),a=k-3,b=k+3,c=k-row,d=j+1<h?k+row:k
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const u=p[c]-p[d],v=p[c+1]-p[d+1],r=p[c+2]-p[d+2]
      let nx=y*r-z*v,ny=z*u-x*r,nz=x*v-y*u
      const inv=1/Math.sqrt(1e-10+nx*nx+ny*ny+nz*nz)
      nx*=inv;ny*=inv;nz*=inv
      const ca=(p[a]+p[b]-2*p[k])*nx+(p[a+1]+p[b+1]-2*p[k+1])*ny+(p[a+2]+p[b+2]-2*p[k+2])*nz
      const m=strength*(ca-warp[j*w+i])
      const fx=nx*m,fy=ny*m,fz=nz*m
      bend[a]-=fx;bend[a+1]-=fy;bend[a+2]-=fz
      bend[k]+=2*fx;bend[k+1]+=2*fy;bend[k+2]+=2*fz
      bend[b]-=fx;bend[b+1]-=fy;bend[b+2]-=fz
      if(d!==k){
        const cb=(p[c]+p[d]-2*p[k])*nx+(p[c+1]+p[d+1]-2*p[k+1])*ny+(p[c+2]+p[d+2]-2*p[k+2])*nz
        const f=.6*strength*(cb-this.weft[j*w+i])
        bend[c]-=f*nx;bend[c+1]-=f*ny;bend[c+2]-=f*nz
        bend[k]+=2*f*nx;bend[k+1]+=2*f*ny;bend[k+2]+=2*f*nz
        bend[d]-=f*nx;bend[d+1]-=f*ny;bend[d+2]-=f*nz
      }
    }
    for(let i=row;i<p.length;i++)p[i]+=bend[i]
  }
  // Finish on in-plane yarn lengths. Otherwise the final shear and bend
  // constraints can stretch the fabric beside a pinned sleeve.
  private lengths(loops:number,angle:number,span:number,open:number){
    const {p,w,h,weight}=this
    const du=FLAG_WIDTH/(w-1),dv=FLAG_HEIGHT/(h-1)
    const gain=open<.97?1.465:1.52
    for(let pass=0;pass<loops;pass++){
      for(let j=1;j<h;j++)for(let i=1;i<w;i++){
        const k=3*(j*w+i)
        for(let n=0;n<2;n++){
          const a=k-(n?3:3*w)
          const x=p[k]-p[a],y=p[k+1]-p[a+1],z=p[k+2]-p[a+2]
          const r=Math.sqrt(x*x+y*y+z*z)
          if(r<1e-8)continue
          const s=gain*(1-(n?du:dv)/r)/(1+weight[a/3])
          p[k]-=s*x;p[k+1]-=s*y;p[k+2]-=s*z
          if(weight[a/3]){
            p[a]+=s*x;p[a+1]+=s*y;p[a+2]+=s*z
          }
        }
      }
      if(pass%2===1||pass===loops-1)this.support(angle,span,open)
    }
  }
  private moving?:{pivot:Matrix4,t:number,clock:number,hinge:number,span:number}
  /** Integrate in a frame moving with the joint. The two Verlet samples
   * have to change basis together. Removing the old pivot from only one
   * invents an impulse every time the astronaut lifts or rotates the pole.
   * The saved solution supplies an initial condition on a seek. */
  carried(time:number,pivot:Matrix4,hinge:number,span:number,crewTime:number,run?:Run){
    const last=this.moving
    const dt=crewTime-(last?.t??crewTime)
    if(!last||dt<0||dt>.28||time<last.clock||time<=flagStart){
      this.deploy(time,hinge,span,0)
      this.prev.set(this.p)
      this.moving={pivot:pivot.clone(),t:crewTime,clock:time,hinge,span}
      return
    }
    if(!dt)return
    if(time>flagStart+flagDuration&&last.clock>flagStart+flagDuration){
      last.t=crewTime
      return
    }
    const n=Math.max(1,Math.ceil(dt/flagStep-1e-7)),h=dt/n
    const step:FlagSweep={p:this.p,prev:this.prev,n,h,previous:this.stepLength,
      from:{pivot:last.pivot.toArray(),hinge:last.hinge,span:last.span},
      to:{pivot:pivot.toArray(),hinge,span}}
    this.moving={pivot:pivot.clone(),t:crewTime,clock:time,hinge,span}
    this.stepLength=h
    this.unfolding=time
    const pending=run?.(step)
    if(!pending){this.sweep(step);return}
    return pending.then(result=>{
      if(!result){this.sweep(step);return}
      this.p.set(result.p)
      this.prev.set(result.prev)
      for(let i=0;i<n;i++)this.clock+=h
    })
  }
  sweep({p,prev,n,h,previous,from:last,to}:FlagSweep):SweptFlag{
    if(p!==this.p){this.p.set(p);this.prev.set(prev)}
    const from=new Matrix4().fromArray(last.pivot)
    const pivot=new Matrix4().fromArray(to.pivot),{hinge,span}=to
    // Convert the displacement to this substep length. Scaling both
    // samples as positions would instead introduce a spurious impulse.
    if(previous!==h){
      const ratio=h/previous
      for(let i=0;i<this.p.length;i++)this.prev[i]=this.p[i]+ratio*(this.prev[i]-this.p[i])
    }
    const q0=new Quaternion().setFromRotationMatrix(from),q1=new Quaternion().setFromRotationMatrix(pivot)
    const start=new Vector3().setFromMatrixPosition(from),end=new Vector3().setFromMatrixPosition(pivot)
    let before=from
    for(let i=1;i<=n;i++){
      const u=i/n
      const after=new Matrix4().makeRotationFromQuaternion(q0.clone().slerp(q1,u)).setPosition(start.clone().lerp(end,u))
      const move=after.clone().invert().multiply(before)
      const g=new Vector3(0,-1,0).transformDirection(before.clone().invert()).multiplyScalar(MOON_G)
      const angle=mix(last.hinge,hinge,u),length=mix(last.span,span,u)
      const open=clamp(1+angle*2/Math.PI)
      this.integrate(h,1.52+13*(1-smooth(0,.25,open)),g.x,g.y,g.z)
      transform(this.p,move)
      transform(this.prev,move)
      this.solve(h,angle,length,open,true)
      before=after
    }
    return {p:this.p,prev:this.prev}
  }
  private stepLength=flagStep
  deploy(time:number,hinge:number,span:number,_extension:number){
    this.moving=undefined
    this.stepLength=flagStep
    if(time===this.unfolding&&time<=flagStart+this.clock+flagStep)return
    const age=clamp(time-flagStart,0,flagDuration)
    if(age<=0){
      if(this.clock>0){this.p.set(this.packed);this.prev.set(this.packed);this.clock=0}
    }else if(motion&&motion.w===this.w&&motion.h===this.h){
      if(age!==this.clock){
        motion.sample(age,this.p,this.packed,flagBoundary)
        // Interpolation and quantisation can put a free vertex back in
        // the sleeve. Project only this display frame, never the history.
        this.support(hinge,span,smooth(2.531,4.983,time))
      }
      this.clock=age
    }else{
      if(time<this.unfolding){
        this.p.set(this.packed);this.prev.set(this.packed)
        this.clock=0
      }
      this.advance(age)
    }
    bindFlag(this.p,this.w,this.h,hinge,span)
    this.unfolding=time
  }
  tick(){
    const t=flagStart+this.clock,dt=flagStep
    const moving=t>=9.97-dt&&t<=20.178+dt
    const cur=moving?flagPivot(t):null
    if(cur)transform(this.prev,cur.clone().invert().multiply(flagPivot(t-dt)))
    const ax=Math.sin(inclination(t)),ay=Math.cos(inclination(t)),az=0
    this.integrate(dt,1.52+13*(1-smooth(2.54,3.34,t)),-ax*MOON_G,-ay*MOON_G,-az*MOON_G)
    if(cur)transform(this.p,flagPivot(t+dt).invert().multiply(cur))
    const age=t+dt,angle=shoulderAngle(age),span=spanAt(age)
    this.solve(dt,angle,span,smooth(2.531,4.983,age))
  }
  private solve(dt:number,angle:number,span:number,open:number,live=false){
    bindFlag(this.p,this.w,this.h,angle,span)
    for(let j=0;j<6;j++){
      this.relax(dt,!!(j%2))
      if(j%3===0)this.support(angle,span,open)
    }
    if(open>.001)this.creases(.051*open)
    bindFlag(this.p,this.w,this.h,angle,span)
    // Increase iterations while the cloth is confined to the shroud gap.
    this.lengths(live?(open<.97?42:15):open<.97?100:30,angle,span,open)
  }
  advance(age:number){
    const stop=clamp(age,0,flagDuration)
    let steps=0
    while(this.clock+flagStep<=stop+1e-7&&steps<8){this.tick();steps++}
    return steps>0
  }
}
