import {Fabric} from './fabric.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp,smooth,TAU} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {pocketDimensions as pocket} from '../data/pocket.ts'
import type {Pocket} from '../world/thighPocket.ts'
import {V} from '../gpu/geometry.ts'
import type {Matrix4} from 'three'

// Gather the free edge above the soil. The pressure point moves
// toward the seam centre as the glove presents it to the pocket.
export const neck=(t:number)=>V(.021*(1-smooth(27.34,29.043,t)),.002,.051)

/** 10 cm contingency pouch. The open hoop lies in the local XY plane.
 * Allow the film to drag over soil behind the scoop and hang vertically
 * under the recovered mass. Pack the empty bag against the folded stem. */
export class Pouch extends Fabric{
  age=-1
  private last=V()
  private speed=V()
  private support=new Float32Array(20*14)
  private profile(parcels:Float32Array){
    // Intersections of the clods with the 14 transverse cloth rings.
    // The convex support in each azimuth allows film to wrinkle in
    // empty regions while preserving the volume of the collected load.
    this.support.fill(0)
    for(let p=0;p<parcels.length;p+=4){
      const x=parcels[p],y=parcels[p+1],z=parcels[p+2],r=parcels[p+3]+.0015
      const a=Math.max(1,Math.ceil(-(z+r)*(this.h-1)/.164))
      const b=Math.min(this.h-1,Math.floor(-(z-r)*(this.h-1)/.164))
      for(let j=a;j<=b;j++){
        const cross=Math.sqrt(Math.max(0,r*r-(z+.164*j/(this.h-1))**2))
        for(let i=0;i<this.w;i++){
          const n=j*this.w+i
          this.support[n]=Math.max(this.support[n],cross+(x*this.rest[3*i]+y*this.rest[3*i+1])/.048)
        }
      }
    }
  }
  constructor(){
    super(20,14,true)
    for(let j=0;j<this.h;j++){
      const v=j/(this.h-1),r=.048*(1-.998*smooth(.76,1,v))
      for(let i=0;i<this.w;i++){
        const a=TAU*i/this.w
        this.point(i,j,Math.cos(a)*r,Math.sin(a)*r,-.164*v,j?1:0)
      }
    }
    this.build(7e-7,2.25e-6,.000183)
  }
  advance(m:Matrix4,time:number,unfold:number,closure:number,load:number,bay?:Pocket,parcels?:Float32Array,tab=neck(31)){
    if(parcels)this.profile(parcels)
    const position=V().setFromMatrixPosition(m)
    const elapsed=time-this.age
    const reset=this.age<0||elapsed>.16||elapsed<0
    if(!reset&&elapsed<.005)return
    if(reset){
      this.p.set(this.rest);this.prev.set(this.p)
      this.speed.set(0,0,0);this.last.copy(position)
    }
    this.age=time
    const dt=reset?.035:elapsed
    const v=position.clone().sub(this.last).divideScalar(dt)
    const g=this.speed.clone().sub(v).divideScalar(dt).clampLength(0,7.2)
    g.y-=MOON_G
    const inv=m.clone().invert()
    g.applyMatrix4(inv.clone().setPosition(0,0,0))
    this.speed.copy(v);this.last.copy(position)
    const normal=V(0,1,0).transformDirection(inv)
    const h=ground(position.x,position.z)-position.y
    const cavity=bay?.pocket.clone().invert().multiply(m)
    const back=cavity?.clone().invert(),wall=V()
    const count=Math.ceil(dt*113),step=dt/count
    for(let i=0;i<count;i++){
      for(let p=0;p<3*this.w;p+=3){
        const r=1-.847*closure
        this.p[p]=r*this.rest[p]+closure*tab.x
        this.p[p+1]=r*this.rest[p+1]+closure*tab.y
        this.p[p+2]=closure*tab.z
      }
      this.integrate(step,3.88,g.x,g.y,g.z)
      for(let n=0;n<4;n++){
        this.relax(step,n%2===0)
        for(let j=1;j<this.h;j++){
          const u=j/(this.h-1)
          const pleat=1-.745*closure*(1-smooth(0,.39,u))
          const w=clamp((1-unfold)*.43+.077*closure+.059*load)
          const targetZ=(.03+.97*unfold)*pleat
          const gather=closure*(1-smooth(0,.34,u))
          for(let p=3*j*this.w;p<3*(j+1)*this.w;p+=3){
            this.p[p]+=w*(this.rest[p]*pleat+gather*tab.x-this.p[p])
            this.p[p+1]+=w*(this.rest[p+1]*pleat+gather*tab.y-this.p[p+1])
            this.p[p+2]+=w*(this.rest[p+2]*targetZ+gather*tab.z-this.p[p+2])
            // A folded bag is a thin pleated packet behind the hoop.
            // Its depth is limited by the adjacent hinge and tube.
            if(unfold<1){
              const depth=.005+.187*unfold
              this.p[p+2]=clamp(this.p[p+2],-depth,unfold*.015)
              const r=Math.hypot(this.p[p],this.p[p+1])
              const limit=.047+.019*unfold
              if(r>limit){this.p[p]*=limit/r;this.p[p+1]*=limit/r}
            }
            if(parcels&&this.support[p/3]>0){
              const first=p%(3*this.w),x=this.rest[first]/.048,y=this.rest[first+1]/.048
              const extra=Math.max(0,this.support[p/3]-x*this.p[p]-y*this.p[p+1])
              this.p[p]+=x*extra
              this.p[p+1]+=y*extra
            }
            const dist=this.p[p]*normal.x+this.p[p+1]*normal.y+this.p[p+2]*normal.z
            if(dist<h){
              this.p[p]+=normal.x*(h-dist)
              this.p[p+1]+=normal.y*(h-dist)
              this.p[p+2]+=normal.z*(h-dist)
            }
            // Solve the contact on individual fabric nodes, including
            // the transition from above the rim into the open gussets.
            if(cavity&&back){
              wall.fromArray(this.p,p).applyMatrix4(cavity)
              if(wall.y<pocket.mouth+.001){
                wall.x=clamp(wall.x,-pocket.x+.001,pocket.x-.001)
                wall.z=clamp(wall.z,-pocket.z+.001,pocket.z-.001)
                wall.y=Math.max(wall.y,pocket.floor+.001)
                wall.applyMatrix4(back).toArray(this.p,p)
              }
            }
          }
        }
      }
    }
  }
}
