/**
 * A surface is a row-major (u,v) → (x,y,z) frame. Each texel is a physical
 * point, including a single canonical index at a cylindrical seam. A float32
 * previous frame encodes velocity. This is the unquantized geometry-video
 * representation so a change of pose or a user input can alter the next frame.
 */
export class Fabric{
  readonly n:number
  readonly p:Float32Array<ArrayBuffer>
  readonly prev:Float32Array<ArrayBuffer>
  readonly rest:Float32Array<ArrayBuffer>
  readonly weight:Float32Array<ArrayBuffer>
  private ends=new Uint32Array(0)
  private length=new Float32Array(0)
  private compliance=new Float32Array(0)
  private lambda=new Float32Array(0)
  clock=0
  constructor(readonly w:number,readonly h:number,readonly wrap=false){
    this.n=w*h
    this.p=new Float32Array(this.n*3)
    this.prev=new Float32Array(this.n*3)
    this.rest=new Float32Array(this.n*3)
    this.weight=new Float32Array(this.n).fill(1)
  }
  index(i:number,j:number){return j*this.w+(i+this.w)%this.w}
  point(i:number,j:number,x:number,y:number,z:number,weight=1){
    const n=this.index(i,j)
    this.weight[n]=weight
    this.rest[3*n]=x;this.rest[3*n+1]=y;this.rest[3*n+2]=z
  }
  /**
   * Constraint graph. Horizontal and vertical edges control warp and weft,
   * both diagonals resist shear, 2- and 3-edge chords resist bending.
   * Compliance values are normalized to the lumped mass per vertex.
   */
  build(stretch:number,shear:number,bending:number,extended=false){
    const ends:number[]=[],length:number[]=[],softness:number[]=[]
    const edge=(a:number,b:number,soft:number)=>{
      if(!this.weight[a]&&!this.weight[b])return
      ends.push(a,b)
      const r=this.rest
      length.push(Math.hypot(r[a*3]-r[b*3],r[a*3+1]-r[b*3+1],r[a*3+2]-r[b*3+2]))
      softness.push(soft)
    }
    for(let j=0;j<this.h;j++)for(let i=0;i<this.w;i++){
      const a=j*this.w+i
      const b=this.index(i+1,j)
      const right=this.wrap||i+1<this.w
      if(right)edge(a,b,stretch)
      if(j+1<this.h){
        edge(a,a+this.w,stretch)
        if(right){
          edge(a,b+this.w,shear)
          edge(b,a+this.w,shear)
        }
      }
      if(this.wrap||i+2<this.w)edge(a,this.index(i+2,j),bending)
      if(j+2<this.h)edge(a,a+this.w*2,bending)
      if(extended){
        if(this.wrap||i+3<this.w)edge(a,this.index(i+3,j),bending*4)
        if(j+3<this.h)edge(a,a+this.w*3,bending*4)
      }
    }
    this.ends=new Uint32Array(ends);this.length=new Float32Array(length)
    this.compliance=new Float32Array(softness);this.lambda=new Float32Array(softness.length)
    this.p.set(this.rest)
    this.prev.set(this.rest)
  }
  integrate(dt:number,damping:number,ax:number,ay:number,az:number){
    const p=this.p,prev=this.prev
    const drag=Math.exp(-dt*damping)
    ax*=dt*dt;ay*=dt*dt;az*=dt*dt
    this.clock+=dt
    this.lambda.fill(0)
    for(let i=0,k=0;i<this.n;i++,k+=3){
      const x=p[k],y=p[k+1],z=p[k+2]
      if(this.weight[i]){
        p[k]=x+(x-prev[k])*drag+ax
        p[k+1]=y+(y-prev[k+1])*drag+ay
        p[k+2]=z+(z-prev[k+2])*drag+az
      }
      prev[k]=x;prev[k+1]=y;prev[k+2]=z
    }
  }
  // XPBD update. Alternating traversal avoids a systematic bias along a row.
  relax(dt:number,reverse=false){
    const q=this.p,weight=this.weight,end=this.ends,length=this.length,k=this.compliance,lambda=this.lambda
    const step=reverse?-1:1
    const max=reverse?-1:length.length,dt2=1/(dt*dt)
    for(let i=reverse?length.length-1:0;i!==max;i+=step){
      const a=end[2*i],b=end[2*i+1],ka=3*a,kb=3*b
      const x=q[ka]-q[kb],y=q[ka+1]-q[kb+1],z=q[ka+2]-q[kb+2]
      const l=Math.sqrt(x*x+y*y+z*z)
      if(l<1e-8)continue
      const alpha=k[i]*dt2
      const dl=(length[i]-l-alpha*lambda[i])/(weight[a]+weight[b]+alpha)
      lambda[i]+=dl
      const u=dl*weight[a]/l,v=dl*weight[b]/l
      q[ka]+=u*x;q[ka+1]+=u*y;q[ka+2]+=u*z
      q[kb]-=v*x;q[kb+1]-=v*y;q[kb+2]-=v*z
    }
  }
  maxMotion(){
    let d=0
    for(let i=0;i<this.p.length;i++)d=Math.max(d,Math.abs(this.p[i]-this.prev[i]))
    return d
  }
  maxStrain(){
    let peak=0,total=0,n=0
    for(let i=0;i<this.length.length;i++){
      const a=this.ends[2*i]*3,b=this.ends[2*i+1]*3,p=this.p
      const len=Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2])
      const strain=Math.abs(len/Math.max(1e-10,this.length[i])-1)
      if(this.compliance[i]<=.000001){peak=Math.max(peak,strain);total+=strain;n++}
    }
    return {peak,average:total/n}
  }
}
