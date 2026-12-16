import {Fabric} from './fabric.ts'
import {clamp,mix,smooth,TAU} from '../flight/math.ts'
import {bagState,type RecoveryState} from '../flight/flotation.ts'

// Canonical geodesic patches. Twenty hexagons and twelve pentagons
// meet on the bisectors of the scaled dodecahedral and icosahedral
// face normals. The angular metric is evaluated again for the stitching
// in surface.wgsl to retain narrow seams when the camera closes in.
function patchNormals(){
  const out:number[][]=[]
  const phi=(1+Math.sqrt(5))/2
  for(const k of [-1,1])for(const s of [-1,1]){
    for(const j of [-1,1])out.push([k/Math.sqrt(3),s/Math.sqrt(3),j/Math.sqrt(3)])
    for(let a=0;a<3;a++){
      for(const p of [[0,k*phi/Math.sqrt(3),s/(phi*Math.sqrt(3))],[0,k*.512143,s*phi*.512143]]){
        out.push([p[a],p[(a+1)%3],p[(a+2)%3]])
      }
    }
  }
  return out
}
const faces=patchNormals()
export function seam(x:number,y:number,z:number){
  let best=-2,next=-2
  for(const [a,b,c] of faces){
    const d=a*x+b*y+c*z
    next=Math.max(next,Math.min(d,best))
    best=Math.max(d,best)
  }
  return (best-next)*1.44
}

// Signed sum of the tetrahedra made by the actual triangles and the
// origin, with the wrapped column sharing a single set of positions.
export function volume(mesh:Fabric){
  const p=mesh.p,w=mesh.w
  let sum=0
  for(let j=0;j<mesh.h-1;j++)for(let i=0;i<w;i++){
    const a=3*(j*w+i),b=i===w-1?3*j*w:a+3,c=a+3*w,d=b+3*w
    const x=p[c+1]*p[b+2]-p[c+2]*p[b+1]
    const y=p[c+2]*p[b]-p[c]*p[b+2]
    const z=p[c]*p[b+1]-p[c+1]*p[b]
    sum+=(p[a]-p[d])*x+(p[a+1]-p[d+1])*y+(p[a+2]-p[d+2])*z
  }
  return Math.abs(sum)/6
}

/** A reduced, pressure-constrained membrane. The two shape modes are
 * a flattened lobe bearing against the fittings and a pressure gradient
 * along the immersed surface. The gas balance sets the enclosed volume.
 * The unresolved fabric slack gathers into folds between reinforced seams. */
export class FloatBag extends Fabric{
  private readonly panels=new Float32Array(this.n)
  private readonly gathers=new Float32Array(this.n)
  private readonly fan=new Float32Array(this.n)
  constructor(readonly id:number){
    super(80,41,true)
    for(let j=0;j<this.h;j++){
      const v=j/(this.h-1)*Math.PI
      const r=Math.sin(v),y=Math.cos(v)
      for(let i=0;i<this.w;i++){
        const u=i/this.w*TAU,k=i+j*this.w
        const x=r*Math.sin(u),z=r*Math.cos(u)
        this.point(i,j,x,y,z)
        const d=id===2?Math.abs(Math.sin(8*u))*.125*r:seam(x,y,z)
        this.panels[k]=1-smooth(0,.071,d)
        this.gathers[k]=r*(.084*Math.sin(u*11+v*2.7)*Math.cos(u*3+v)+.048*Math.sin(u*22-v*3.31))
        this.fan[k]=smooth(.666,.991,-.746*y-.661*z)
      }
    }
    this.p.set(this.rest)
  }
  paint=(i:number,j:number)=>{
    const k=3*this.index(i,j),a=this.rest
    const byte=(v:number)=>Math.round((v+1)*127.5)
    return byte(a[k])*65536+byte(a[k+1])*256+byte(a[k+2])
  }
  frame(b:RecoveryState){
    const {r,fraction,head,volume:target}=bagState(b,this.id)
    if(r<=0){this.p.fill(0);return}
    const slack=(1-fraction)**1.41
    const tension=clamp(b.pressure/22000)
    const sy=Math.cos(b.pitch)*Math.cos(b.roll)
    const sx=Math.sin(b.pitch)*Math.sin([Math.PI*.5,-Math.PI*.5,-Math.PI][this.id])-Math.sin(b.roll)
    const sz=this.id===2?-Math.sin(b.pitch):0
    const p=this.p
    this.prev.set(p)
    const axial=mix(.49,1,smooth(0,.31,fraction))
    for(let i=0,k=0;i<this.n;i++,k+=3){
      const x=this.rest[k],y=this.rest[k+1],z=this.rest[k+2]
      const dh=Math.max(0,head-r*(sx*x+sy*y+sz*z))-Math.max(0,head)
      const pressure=clamp(.099*dh,-.066,.066)*(1-.67*tension)
      const groove=this.panels[i]*(.013+.031*slack)
      const tied=this.fan[i]*(.04+.128*slack)
      const wrinkle=this.gathers[i]*(.052+slack*1.42)
      const scale=r*(1+wrinkle-pressure-tied-groove)
      p[k]=scale*x;p[k+1]=scale*y*axial;p[k+2]=scale*z
    }
    const scale=Math.cbrt(target/Math.max(1e-18,volume(this)))
    for(let k=0;k<p.length;k++)p[k]*=scale
    this.clock=b.elapsed
  }
}
