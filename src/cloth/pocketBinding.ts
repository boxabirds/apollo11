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
// The utility pocket on the front of the other suit shares the
// gusset solver. Its rear wall faces the leg along -Z. Sew all four
// edges to the actual rows of the pressure cover, including the top
// seam that extends as the two gloves pull the opening forward.
const front:typeof path=[]
function stitch(i:number,j:number){
  const u=(i-2)/6,v=(j-5)/9
  front.push({id:thigh[j][i],u,v,x:mix(-.085,.085,u),y:mix(-.007,-.208,v),z:-.003})
}
for(let i=2;i<8;i++)stitch(i,5)
for(let j=5;j<14;j++)stitch(8,j)
for(let i=8;i>2;i--)stitch(i,14)
for(let j=14;j>5;j--)stitch(2,j)
const h=1/60
const rear=-pocketDimensions.x-.007

// The rigid guide already constrains the sampler. Apply the other
// side of that guide to the soft thigh so the leg can't enter the
// cavity. Roll off the pressure outside the sewn perimeter.
function wall(shell:Float32Array,local:Matrix4,utility:boolean){
  const a=local.elements,n=utility?2:0,t=2-n
  const back=utility?-.006:rear
  for(let row=0;row<=19;row++)for(const id of thigh[row]){
    const m=3*id,x=shell[m],y=shell[m+1],z=shell[m+2]
    const u=a[n]*x+a[n+4]*y+a[n+8]*z+a[n+12]
    if(u<back-.004)continue
    const v=a[1]*x+a[5]*y+a[9]*z+a[13]+(utility?.108:0)
    const w=a[t]*x+a[t+4]*y+a[t+8]*z+a[t+12]
    const d=u-back,soft=Math.max(0,.004-Math.abs(d))
    const push=(Math.max(0,d)+soft*soft/.016)*smooth(.153,.13,Math.abs(v))*smooth(.119,.099,Math.abs(w))
    shell[m]-=a[n]*push;shell[m+1]-=a[n+4]*push;shell[m+2]-=a[n+8]*push
  }
}

export class PocketBinding extends Fabric{
  readonly path:typeof path
  private readonly guide:Float32Array
  private elapsed=0
  private fresh=true
  constructor(readonly utility=false){
    super(utility?front.length:path.length,9,true)
    this.path=utility?front:path
    this.guide=new Float32Array(this.p.length)
    for(let j=0;j<this.h;j++)for(let i=0;i<this.w;i++){
      const {x,y,z,u,v}=this.path[i],t=j/(this.h-1)
      // More reserve at the top where the strap crosses the curved
      // thigh. The tape takes tension, the gusset can fold up under it.
      const reserve=(1-t)*(.054+.081*(1-v)+.034*(1-u))
      this.point(i,j,utility?x:x-reserve,y,utility?z-reserve:z,j&&j<this.h-1?1:0)
    }
    this.build(.000086,.00043,.0022)
  }
  update(shell:Float32Array,chest:Matrix4,pocket:Matrix4,dt:number,gravity:number){
    const local=pocket.clone().invert().multiply(chest)
    wall(shell,local,this.utility)
    const q=new Vector3()
    const {guide,p,prev}=this
    const clear=this.fresh||dt<0||dt>.2
    for(let i=0;i<this.w;i++){
      const {x,y,z,id}=this.path[i]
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
        p[i]=guide[i]+d*x
        p[i+1]=guide[i+1]+d*y
        p[i+2]=guide[i+2]+d*z
        if(this.utility)p[i+2]=Math.min(-.005,p[i+2])
        else p[i]=Math.min(rear,p[i])
      }
      this.elapsed-=h
    }
  }
}
