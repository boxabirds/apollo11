import {Matrix4,Vector3} from 'three'
import {clamp,mix,smooth} from '../flight/math.ts'
import {pocketDimensions} from '../data/pocket.ts'
import {Fabric} from './fabric.ts'
import {thermalPattern} from './suitPattern.ts'

// The upper and lower webs on the back of the contingency pocket
// straddle a gusset. Its inside edge uses actual left trouser vertices.
// The outside edge tucks into the two straps and the two side tapes.
const thigh=thermalPattern().limb[1].leg
const path:{id:number,u:number,v:number,x:number,y:number,z:number}[]=[]
function edge(i:number,j:number){
  const u=(i-6)/5,v=(j-4)/7
  const x=j===4||j===11?-.072:-(pocketDimensions.x+.0031)
  path.push({id:thigh[j][i],u,v,x,y:mix(.089,-.089,v),z:mix(.073,-.079,u)})
}
for(let i=6;i<11;i++)edge(i,4)
for(let j=4;j<11;j++)edge(11,j)
for(let i=11;i>6;i--)edge(i,11)
for(let j=11;j>4;j--)edge(6,j)
const h=1/60
const rear=-pocketDimensions.x-.007

// The rigid guide already constrains the sampler. Apply the other
// side of that guide to the soft thigh so the leg can't enter the
// cavity. Roll off the pressure outside the sewn perimeter.
function wall(shell:Float32Array,local:Matrix4){
  const a=local.elements
  for(let row=0;row<=19;row++)for(const id of thigh[row]){
    const m=3*id,x=shell[m],y=shell[m+1],z=shell[m+2]
    const u=a[0]*x+a[4]*y+a[8]*z+a[12]
    if(u<rear-.004)continue
    const v=a[1]*x+a[5]*y+a[9]*z+a[13]
    const w=a[2]*x+a[6]*y+a[10]*z+a[14]
    const d=u-rear,soft=Math.max(0,.004-Math.abs(d))
    const push=(Math.max(0,d)+soft*soft/.016)*smooth(.153,.13,Math.abs(v))*smooth(.119,.099,Math.abs(w))
    shell[m]-=a[0]*push;shell[m+1]-=a[4]*push;shell[m+2]-=a[8]*push
  }
}

export class PocketBinding extends Fabric{
  readonly path=path
  private readonly guide:Float32Array
  private elapsed=0
  private fresh=true
  constructor(){
    super(path.length,9,true)
    this.guide=new Float32Array(this.p.length)
    for(let j=0;j<this.h;j++)for(let i=0;i<this.w;i++){
      const {x,y,z,u,v}=path[i],t=j/(this.h-1)
      // More reserve at the top where the strap crosses the curved
      // thigh. The tape takes tension, the gusset can fold up under it.
      this.point(i,j,x-(1-t)*(.054+.081*(1-v)+.034*(1-u)),y,z,j&&j<this.h-1?1:0)
    }
    this.build(.000086,.00043,.0022)
  }
  update(shell:Float32Array,chest:Matrix4,pocket:Matrix4,dt:number,gravity:number){
    const local=pocket.clone().invert().multiply(chest)
    wall(shell,local)
    const q=new Vector3()
    const {guide,p,prev}=this
    const clear=this.fresh||dt<0||dt>.2
    for(let i=0;i<this.w;i++){
      const {x,y,z,id}=path[i]
      q.fromArray(shell,id*3).applyMatrix4(local)
      for(let j=0;j<this.h;j++){
        const a=3*(j*this.w+i),t=j/(this.h-1)
        const track=(n:number,position:number)=>{
          if(clear||!j||j===this.h-1)p[n]=prev[n]=position
          else{
            const step=position-guide[n]
            p[n]+=step;prev[n]+=step
          }
          guide[n]=position
        }
        track(a,mix(q.x,x,t));track(a+1,mix(q.y,y,t));track(a+2,mix(q.z,z,t))
      }
    }
    if(clear){this.elapsed=0;this.fresh=false}
    this.elapsed+=clamp(dt,0,.067)
    while(this.elapsed>=h-1e-7){
      const a=pocket.elements
      this.integrate(h,13,-gravity*a[1],-gravity*a[5],-gravity*a[9])
      this.relax(h);this.relax(h,true)
      for(let i=this.w*3;i<p.length-this.w*3;i+=3){
        const x=p[i]-guide[i],y=p[i+1]-guide[i+1],z=p[i+2]-guide[i+2]
        const d=.846/Math.sqrt(1+(x*x+y*y+z*z)/.000675)
        p[i]=Math.min(rear,guide[i]+d*x)
        p[i+1]=guide[i+1]+d*y
        p[i+2]=guide[i+2]+d*z
      }
      this.elapsed-=h
    }
  }
}
