import type {Vector3,Matrix4} from 'three'
import type {Fabric} from '../cloth/fabric.ts'
import {V} from '../gpu/geometry.ts'
import type {Skeleton} from './body.ts'
import {origin,pos} from './fieldKit.ts'

type Capsule={a:Vector3;delta:Vector3;inv:number;r:number;low:Vector3;high:Vector3}

/** Contact correction for decoded cloth as well as live panels. Project
 * free points onto the outside of the *current* suited links. Redistribute
 * the resulting strain through neighbouring fibres with fixed seam points.
 * Never feed contact displacements into DCT history or stored keyframes. */
export class SuitContact{
  readonly wrap=false
  readonly p:Float32Array
  private readonly possible:number[]
  private readonly displace:Float32Array
  private readonly low=V()
  private readonly high=V()
  private readonly inverse=V()
  private readonly hits:Capsule[]=[]
  private last=-1e3
  private readonly stored:Float32Array
  touched=0
  constructor(readonly w:number,readonly h:number){
    this.p=new Float32Array(w*h*3)
    this.displace=this.p.slice()
    this.stored=this.p.slice()
    this.possible=[]
  }
  private suit(frame:Matrix4,rig:Skeleton){
    const insert=(a:Vector3,b:Vector3,r:number)=>{
      a.applyMatrix4(frame)
      b.applyMatrix4(frame)
      // One longitudinal spacing of broad-phase allowance avoids
      // dropping a link as the previous frame starts to recover.
      const low=a.clone().min(b).addScalar(-r-.038)
      const high=a.clone().max(b).addScalar(r+.038)
      if(low.x>this.high.x||low.y>this.high.y||low.z>this.high.z||
         high.x<this.low.x||high.y<this.low.y||high.z<this.low.z)return
      const delta=b.sub(a)
      this.hits.push({a,delta,inv:1/Math.max(1e-8,delta.lengthSq()),r,low,high})
    }
    const chest=rig.chest
    insert(pos(chest,0,.739,.023),pos(chest,0,.827,.023),.185)
    insert(pos(chest,-.126,.361,0),pos(chest,.126,.361,0),.182)
    insert(pos(chest,-.092,.428,.248),pos(chest,.092,.428,.248),.111)
    insert(pos(chest,0,.22,-.289),pos(chest,0,.77,-.289),.222)
    for(const link of rig.limbs){
      const elbow=origin(link.arm.lower)
      insert(link.shoulder.clone(),elbow.clone(),.094)
      insert(elbow,origin(link.wrist),.084)
      const knee=origin(link.leg.lower)
      insert(link.hip.clone(),knee.clone(),.119)
      insert(knee,link.ankle.clone(),.103)
      insert(pos(link.sole,0,.083,-.082),pos(link.sole,0,.083,.151),.092)
    }
  }
  private press(i:number,c:Capsule){
    const p=this.p,k=i*3
    const x=p[k]-c.a.x,y=p[k+1]-c.a.y,z=p[k+2]-c.a.z
    const v=c.delta,u=Math.max(0,Math.min(1,(x*v.x+y*v.y+z*v.z)*c.inv))
    const dx=x-u*v.x,dy=y-u*v.y,dz=z-u*v.z
    const dd=dx*dx+dy*dy+dz*dz
    if(dd>=c.r*c.r)return 0
    const length=Math.sqrt(Math.max(dd,1e-14)),step=c.r/length-1
    p[k]+=dx*step;p[k+1]+=dy*step;p[k+2]+=dz*step
    return c.r-length
  }
  private couple(shape:Fabric,i:number,j:number){
    const a=3*i,b=3*j,{rest,weight}=shape,p=this.p
    const xa=p[b]-p[a],ya=p[b+1]-p[a+1],za=p[b+2]-p[a+2]
    const x=rest[b]-rest[a],y=rest[b+1]-rest[a+1],z=rest[b+2]-rest[a+2]
    const s=.98*(1-Math.sqrt((x*x+y*y+z*z)/Math.max(1e-12,xa*xa+ya*ya+za*za)))/Math.max(1,weight[i]+weight[j])
    if(weight[i]){p[a]+=xa*s;p[a+1]+=ya*s;p[a+2]+=za*s}
    if(weight[j]){p[b]-=xa*s;p[b+1]-=ya*s;p[b+2]-=za*s}
  }
  fit(shape:Fabric,reference:Matrix4,time:number,...rigs:(Skeleton|undefined)[]){
    const {p,w,h,possible:indices,hits,displace}=this,data=shape.p
    const dt=time-this.last
    if(!dt&&this.stored.every((v,i)=>v===data[i]))return this
    const retain=dt>0&&dt<.16?Math.exp(-21*dt):0
    this.last=time;this.touched=0
    this.stored.set(data)
    this.low.setScalar(Infinity);this.high.setScalar(-Infinity)
    for(let i=0;i<p.length;i+=3){
      const residual=shape.weight[i/3]?retain:0
      p[i]=data[i]+displace[i]*residual
      p[i+1]=data[i+1]+displace[i+1]*residual
      p[i+2]=data[i+2]+displace[i+2]*residual
      this.inverse.fromArray(p,i)
      this.low.min(this.inverse);this.high.max(this.inverse)
    }
    hits.length=0;indices.length=0
    const inv=reference.clone().invert()
    for(const rig of rigs)if(rig)this.suit(inv,rig)
    let left=w,right=-1,top=h,bottom=-1
    for(let c=0;c<hits.length;c++){
      const hit=hits[c],{low,high}=hit
      for(let i=0,k=0;i<w*h;i++,k+=3){
        if(!shape.weight[i]||p[k]<low.x||p[k]>high.x||p[k+1]<low.y||p[k+1]>high.y||p[k+2]<low.z||p[k+2]>high.z)continue
        indices.push(i,c)
        if(!this.press(i,hit))continue
        const x=i%w,y=Math.floor(i/w)
        this.touched++
        left=Math.min(left,x);right=Math.max(right,x)
        top=Math.min(top,y);bottom=Math.max(bottom,y)
      }
    }
    if(this.touched){
      left=Math.max(0,left-8);right=Math.min(w-1,right+8)
      top=Math.max(0,top-8);bottom=Math.min(h-1,bottom+8)
      for(let pass=0;pass<12;pass++){
        const rev=!!(pass%2)
        for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
          const x=rev?right+left-u:u,y=rev?bottom+top-v:v
          const k=y*w+x
          if(x)this.couple(shape,k,k-1)
          if(y)this.couple(shape,k,k-w)
        }
        for(let j=0;j<indices.length;j+=2)this.press(indices[j],hits[indices[j+1]])
      }
    }
    for(let i=0;i<p.length;i++)displace[i]=p[i]-data[i]
    return this
  }
}
