import {Quaternion} from 'three'
import {V,M} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import {block,type Fixture,proximity,type Solid} from '../world/contactGeometry.ts'
import type {Utility} from '../world/stereoParts.ts'
import {Fabric} from './fabric.ts'

// One piece of Beta cloth. At rest 93 mm wraps the inside seam, then
// 63 mm folds across the face. The two fasteners restrain the ends,
// leaving the middle of the hem available to the gloved fingers.
const across=28,crease=12,rows=21,width=.216
const edge=(i:number)=>(i/across-.5)*width
const hem=(i:number)=>smooth(.037,.018,Math.abs(edge(i)))
const step=1/120
export class FabricFlap extends Fabric{
  private target=new Float32Array(this.p.length)
  private fresh=true
  private carry=0
  constructor(){
    super(across+1,rows+1)
    for(let j=0;j<=rows;j++)for(let i=0;i<=across;i++){
      const run=j<=crease?.093*j/crease:.093+.064*(j-crease)/(rows-crease)
      const extra=j===rows?.012*hem(i):0
      this.point(i,j,edge(i),0,run+extra,j?1:0)
    }
    this.build(.0000006,.000006,.00027)
  }
  /** Fit short overlapping panels to the present grid. The cassette
   * encounters the material after it has yielded to a glove. */
  panels(){
    const panels:Fixture[]=[]
    const point=(i:number,j:number)=>V().fromArray(this.p,this.index(i,j)*3)
    const edges=[0,6,crease,rows]
    for(let j=1;j<edges.length;j++)for(let i=0;i<across;i+=7){
      const a=point(i,edges[j-1]),b=point(i+7,edges[j-1])
      const c=point(i,edges[j]),d=point(i+7,edges[j])
      const top=a.clone().lerp(b,.5),bottom=c.clone().lerp(d,.5)
      const center=top.clone().lerp(bottom,.5)
      const x=b.sub(a).add(d.sub(c)).normalize()
      const y=bottom.sub(top).normalize(),z=V().crossVectors(x,y).normalize()
      y.crossVectors(z,x)
      const frame=M().makeBasis(x,y,z).setPosition(center)
      panels.push(block(width/8+.0005,(j<3?.093/4:.032)+.001,.0025,frame))
    }
    return panels
  }
  /** The grid lives in the opening frame. Simulate the strain relative
   * to the two moving creases, preserving velocity as the suit moves. */
  update(bay:Utility,dt:number,gravity:number,open:number,held:boolean,blocks:Solid[],gloves:Solid[]=[]){
    const {p,prev,target}=this
    const inv=bay.mouth.clone().invert()
    const inner=inv.clone().multiply(bay.flap),outer=inv.clone().multiply(bay.apron)
    const reset=this.fresh||dt<0||dt>.18
    const q=V(),n=V()
    for(let j=0;j<=rows;j++)for(let i=0;i<=across;i++){
      const k=this.index(i,j),m=k*3,x=edge(i)
      const attached=j===0||(!open&&j>=crease+5&&Math.abs(Math.abs(x)-.083)<.013)
      const tab=held&&j===rows&&Math.abs(x)<.02
      if(j<=crease)q.set(x,0,.093*j/crease).applyMatrix4(inner)
      else{
        const a=(j-crease)/(rows-crease)
        q.set(x,-a*(.064+.002*hem(i)),.002+.016*hem(i)*a**8).applyMatrix4(outer)
      }
      const fixed=attached||tab
      this.weight[k]=fixed?0:1
      if(reset||fixed){
        p[m]=prev[m]=q.x;p[m+1]=prev[m+1]=q.y;p[m+2]=prev[m+2]=q.z
      }else{
        const x=q.x-target[m],y=q.y-target[m+1],z=q.z-target[m+2]
        p[m]+=x;prev[m]+=x
        p[m+1]+=y;prev[m+1]+=y
        p[m+2]+=z;prev[m+2]+=z
      }
      target[m]=q.x;target[m+1]=q.y;target[m+2]=q.z
    }
    const rot=new Quaternion().setFromRotationMatrix(inv)
    const centre=V().setFromMatrixPosition(bay.mouth)
    const solids=blocks.concat(gloves).flatMap((b,i)=>{
      if(b.center.distanceToSquared(centre)>(b.reach+.188)**2)return []
      const soft=i>=blocks.length
      return [{...b,soft,center:b.center.clone().applyMatrix4(inv),
        rotation:rot.clone().multiply(b.rotation)}]
    })
    const press=(hard=false)=>{
      for(const b of solids){
        if(hard&&b.soft)continue
        const range=(b.reach+.0026)**2,c=b.center
        for(let k=this.w,m=3*k;k<this.n;k++,m+=3){
          if(!this.weight[k])continue
          const x=p[m]-c.x,y=p[m+1]-c.y,z=p[m+2]-c.z
          if(x*x+y*y+z*z>=range)continue
          q.fromArray(p,m)
          const d=.0026-proximity(q,b,n)
          // The padded glove yields under the cloth. Limit the impulse
          // per solve so the edge cannot tear apart at the fingertips.
          if(d>0)q.addScaledVector(n,b.soft?Math.min(d,.00065):d).toArray(p,m)
        }
      }
    }
    const a=bay.mouth.elements
    if(reset)this.carry=step
    else this.carry+=clamp(dt,0,.08)
    this.fresh=false
    while(this.carry>=step-1e-8){
      this.integrate(step,24,-gravity*a[1],-gravity*a[5],-gravity*a[9])
      // A stitched fold is stiffer than the unsupported span. The tape
      // can bow under a thumb and springs back after the hand leaves.
      for(let k=this.w,m=3*k;k<this.n;k++,m+=3){
        if(!this.weight[k])continue
        const pin=Math.abs(Math.floor(k/this.w)-crease)<2?.12:.036
        for(let j=m;j<m+3;j++)p[j]+=pin*(target[j]-p[j])
      }
      for(let pass=0;pass<4;pass++){
        this.relax(step,!!(pass&1))
        press()
      }
      for(let i=0;i<2;i++)this.relax(step,!(i&1))
      press(true)
      this.carry-=step
    }
  }
}
