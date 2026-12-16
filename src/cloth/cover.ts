import {Matrix4} from 'three'
import {body} from '../flight/locomotion.ts'
import {clamp,smooth} from '../flight/math.ts'
import {inside,sleeves,reference,type CoverRig} from './coverShape.ts'
import {thermalPattern,seat,legRows,armRows,type SuitPattern} from './suitPattern.ts'

const h=1/60
const step2=h*h
const damping=Math.exp(-h*8.5)
type Hatch={cabin?:Matrix4,door?:Matrix4,active?:number}
function tailored(){
  // Measure seam lengths once in an unladen pose, using the same
  // OpenSim centre distances as the joint solver. Flexion never
  // overwrites a rest length.
  const upright=new Matrix4()
  const rig:CoverRig={chest:upright,pelvis:upright,
    limbs:[-1,1].map(k=>({
      arm:{upper:new Matrix4().makeRotationZ(.186*k).setPosition(k*.211,.469,-.012),flex:-.54},
      leg:{upper:new Matrix4().makeRotationZ(.084*k).setPosition(k*body.hip,0,0),flex:.12}
    }))}
  const pattern=thermalPattern(),n=pattern.uv.length
  const rest=new Float32Array(n*3)
  reference(rest,rig,true)
  const count=pattern.edge.length/2
  const ends=new Uint16Array(2*count+2*n)
  ends.set(pattern.edge)
  // Every other flexural chord crosses a different family of seams.
  for(let i=0;i<n;i++){
    const j=4*i+(i&1)*2
    ends[2*(count+i)]=pattern.neighbors[j]
    ends[2*(count+i)+1]=pattern.neighbors[j+1]
  }
  const soft=new Float32Array(count+n),length=new Float32Array(count+n)
  const weight=new Float32Array(n).fill(1)
  for(const id of pattern.coat[0])weight[id]=0
  for(const piece of pattern.limb){
    for(const id of piece.arm[armRows])weight[id]=0
    for(const id of piece.arm[armRows-1])weight[id]=.21
    for(const id of piece.leg[legRows])weight[id]=0
    for(const id of piece.leg[legRows-1])weight[id]=.31
    for(const id of piece.arm[0])weight[id]=.69
  }
  for(const id of pattern.coat[seat])weight[id]=.81
  for(let i=0;i<length.length;i++){
    const a=ends[2*i],b=ends[2*i+1]
    const u=pattern.uv[a],v=pattern.uv[b]
    const x=3*a,y=3*b
    const diagonal=u.panel===v.panel&&u.u!==v.u&&u.v!==v.v
    const L=Math.hypot(rest[x]-rest[y],rest[x+1]-rest[y+1],rest[x+2]-rest[y+2])
    length[i]=Math.max(L,.004)
    // The bellows have reserve length. A seam transfers more tension
    // than the woven bias. Values are per lumped mass, in s².
    const bias=diagonal?.00043:.000078
    soft[i]=(i<count?bias:.0019)/step2
  }
  return {weight,soft,length,ends,guide:rest}
}
let cut:ReturnType<typeof tailored>|undefined

// The reduced coordinates are displacements from a moving support.
// The skeleton drives only that support. One XPBD graph integrates
// inertia, bias, warp, weft and bending across all the sewn panels.
export class PressureCover{
  readonly pattern:SuitPattern=thermalPattern()
  readonly w=this.pattern.uv.length
  readonly h=1
  readonly wrap=false
  private readonly rest=cut??=tailored()
  mesh(device:GPUDevice){return this.pattern.mesh(device,this.rest.guide)}
  atlas(){return this.pattern.atlas(this.rest.guide)}
  readonly p=new Float32Array(this.w*3)
  readonly support=new Float32Array(this.p.length)
  private readonly previous=new Float32Array(this.p.length)
  private readonly speed=new Float32Array(this.p.length)
  private readonly velocity=new Float32Array(this.p.length)
  private readonly shift=new Float32Array(this.p.length)
  private readonly multiplier=new Float32Array(this.rest.length.length)
  private clock=0
  private empty=true
  private quiet=0
  private readonly lastPose=new Float64Array(6*12+5)
  // A fixed cabin occupant can sleep once the folds have settled.
  // The held pose is the reference for waking, so even slow changes
  // accumulate. Ignore a common translation in the flight frame.
  private settled(rig:CoverRig,eva:boolean,dt:number,gravity:number,hatch?:Hatch){
    const last=this.lastPose
    let i=0,changed=this.empty||dt<0||dt>.2||eva||!!hatch
    if(changed){this.quiet=0;return false}
    const root=rig.chest.elements
    function record(value:number){
      if(Math.abs(value-last[i])>1e-5){changed=true;last[i]=value}
      i++
    }
    function part({elements:m}:Matrix4){
      for(let j=0;j<3;j++){
        record(m[j]);record(m[4+j]);record(m[8+j]);record(m[12+j]-root[12+j])
      }
    }
    record(gravity)
    part(rig.chest);part(rig.pelvis)
    for(const {arm,leg} of rig.limbs){
      part(arm.upper);part(leg.upper);record(arm.flex);record(leg.flex)
    }
    this.quiet=changed?0:this.quiet+dt
    return this.quiet>.87
  }
  private advance(down:number[],step:number){
    const {support:g,p,shift:d,previous:last,speed,velocity:v,rest}=this
    for(let i=0;i<p.length;i++){
      const delta=(g[i]-last[i])/step
      const acceleration=delta-speed[i]
      speed[i]=delta
      last[i]+=delta
      // Express the inertial forcing in the frame of the restraint.
      // The batting damps relative velocity between the two shells.
      p[i]=last[i]+d[i]+damping*v[i]+down[i%3]-clamp(acceleration,-.031,.031)*.31
    }
    this.multiplier.fill(0)
    this.constrain(false)
    this.constrain(true)
    for(let i=0,j=0;i<this.w;i++,j+=3){
      const x=p[j]-last[j],y=p[j+1]-last[j+1],z=p[j+2]-last[j+2]
      const r=x*x+y*y+z*z
      // A finite loft on the pressure restraint limits displacement.
      // The same support confines particles on either side of a seam.
      const k=rest.weight[i]*.744/Math.sqrt(1+r/.000296)
      for(let a=j;a<j+3;a++){
        const next=(p[a]-last[a])*k
        v[a]=next-d[a]
        d[a]=next
      }
    }
  }
  private constrain(reverse:boolean){
    const {p,rest:{length:L,ends,soft,weight},multiplier}=this
    const end=reverse?-1:L.length
    for(let i=reverse?L.length-1:0;i!==end;i+=reverse?-1:1){
      const a=ends[i*2],b=ends[2*i+1]
      const u=3*a,v=3*b
      const x=p[u]-p[v],y=p[u+1]-p[v+1],z=p[u+2]-p[v+2]
      const r=Math.sqrt(x*x+y*y+z*z)
      if(r<.000001)continue
      const strain=L[i]-r
      const delta=(strain-soft[i]*multiplier[i])/(weight[a]+weight[b]+soft[i])
      multiplier[i]+=delta
      const c=weight[a]*delta/r,d=weight[b]*delta/r
      p[u]+=c*x;p[u+1]+=c*y;p[u+2]+=c*z
      p[v]-=d*x;p[v+1]-=d*y;p[v+2]-=d*z
    }
  }
  update(rig:CoverRig,eva:boolean,dt:number,gravity:number,hatch?:Hatch,cabin?:Matrix4){
    const {p,support,shift,previous}=this
    if(this.settled(rig,eva,dt,gravity,hatch))return
    reference(support,rig,eva)
    if(this.empty||dt<0||dt>.2){
      this.empty=false;this.clock=0
      previous.set(support)
      this.velocity.fill(0);this.speed.fill(0);shift.fill(0)
    }
    this.clock+=clamp(dt,0,.067)
    if(this.clock+1e-7>=h){
      const {elements:m}=rig.chest
      const g=-gravity*step2
      // A standing lunar pilot feels the engines along the vehicle
      // axis, even while the cabin is pitched over during braking.
      const axis=cabin?.elements
      const down=axis?[0,4,8].map(i=>g*(m[i]*axis[4]+m[i+1]*axis[5]+m[i+2]*axis[6])):
        [m[1]*g,m[5]*g,m[9]*g]
      for(let j=Math.floor((this.clock+1e-7)/h);j>=1;j--){
        this.advance(down,j)
        this.clock-=h
      }
    }
    for(let j=0;j<p.length;j++)p[j]=support[j]+shift[j]
    sleeves(p,support)
    inside(p,rig.chest.clone().invert().multiply(rig.pelvis))
    if(hatch?.cabin){
      const force=hatch.active??1
      compress(p,hatch.cabin.clone().invert().multiply(rig.chest),force,false)
      if(hatch.door)compress(p,hatch.door.clone().invert().multiply(rig.chest),force,true)
    }
  }
}

// Unilateral cloth contact against Eagle's 32-inch opening and the
// swung door. The rigid limb solver independently clears the hard parts.
// Widen the edge by the seam thickness to cover the linear triangles.
function compress(p:Float32Array,frame:Matrix4,force:number,door:boolean){
  const m=frame.elements
  const half=door?.441:.401,depth=door?2.0745:2.1345,thick=door?.068:.076
  for(let n=0;n<p.length;n+=3){
    const a=p[n],b=p[n+1],c=p[n+2]
    const z=m[2]*a+m[6]*b+m[10]*c+m[14]-depth
    if(Math.abs(z)>thick+.021)continue
    const x=m[0]*a+m[4]*b+m[8]*c+m[12],y=m[1]*a+m[5]*b+m[9]*c+m[13]-4.1424
    const dx=half-Math.abs(x),dy=half-Math.abs(y),dz=thick-Math.abs(z)
    let ax=0,ay=0,az=0
    if(door){
      if(dx<0||dy<0||dz<0)continue
      if(dz<=dx&&dz<=dy)az=Math.sign(z)*dz
      else if(dx<dy)ax=Math.sign(x)*dx
      else ay=Math.sign(y)*dy
    }else{
      const w=smooth(-.021,0,dz)
      ax=Math.sign(x)*Math.min(0,dx)*w
      ay=Math.sign(y)*Math.min(0,dy)*w
    }
    p[n]+=force*(ax*m[0]+ay*m[1]+az*m[2])
    p[n+1]+=force*(ax*m[4]+ay*m[5]+az*m[6])
    p[n+2]+=force*(ax*m[8]+ay*m[9]+az*m[10])
  }
}
