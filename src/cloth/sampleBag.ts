import {Fabric} from './fabric.ts'
import {clamp,mix} from '../flight/math.ts'
import {sampleBounds,skinOffset,type RockMotion} from '../flight/specimen.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {V} from '../gpu/geometry.ts'
import {Quaternion,type Matrix4} from 'three'

const skirt=18
export const depth=.42
export const bagDrop=(fold:number)=>mix(depth,.107,fold)

/** The two rectangular hoops constrain the perimeter of the Teflon film.
 * A pendulum carries the bottom frame. The wall is a closed UV strip with
 * shear, bending and stretch constraints. Rest dimensions 22 × 15 × 42 cm. */
export class SampleBag extends Fabric{
  rim=V()
  speed=V()
  base=V(0,-depth,0)
  // Horizontal hoop displacement at first contact. This is the origin
  // of the cached impact solution when following a swinging bag.
  readonly impactOffset=V()
  private orientation=new Quaternion()
  private swing=V()
  private rate=V()
  private lastFold=0
  time=-1
  constructor(){
    super(28,skirt+5,true)
    for(let j=0;j<this.h;j++){
      const u=Math.min(1,j/skirt)
      const cap=clamp((j-skirt)/4)
      for(let i=0;i<this.w;i++){
        const n=i%14,k=i<14?1:-1
        const x=k*(n<8?-.11+.0275*n:.11)
        const z=k*(n<8?.075:.075-.025*(n-8))
        const crease=Math.sin(Math.PI*u)*(.004*Math.sin(i*4+u*3)+.004*Math.cos(i*6-u*4))
        const q=(1-.999*cap)*(1+crease/.092)
        this.point(i,j,x*q,-u*depth-.006*cap,z*q,j===0||j>=skirt?0:1)
      }
    }
    this.build(8e-7,6.2e-6,.00023)
  }
  advance(frame:Matrix4,time:number,loaded:boolean,fold=0,impactTime=-1,bulk?:{height:number,packed:number,compression?:number},guided=0,stone?:RockMotion){
    const position=V().setFromMatrixPosition(frame)
    const rot=new Quaternion().setFromRotationMatrix(frame)
    const interval=time-this.time
    const reset=this.time<0||interval<0||interval>.19||position.distanceTo(this.rim)>.36
    if(!reset&&interval<.006&&fold===this.lastFold)return
    if(reset){
      this.p.set(this.rest);this.prev.set(this.p);this.speed.set(0,0,0)
      this.swing.set(0,0,0);this.rate.set(0,0,0)
      this.rim.copy(position);this.orientation.copy(rot)
    }
    const elapsed=reset?.016:Math.max(.002,interval)
    if(reset||!loaded)this.impactOffset.set(0,0,0)
    const strike=stone&&loaded&&!reset&&impactTime<elapsed
    const before=strike?this.swing.clone():null
    const bounds=stone&&!fold?sampleBounds(stone.pose):undefined
    const velocity=position.clone().sub(this.rim).divideScalar(elapsed)
    const acc=this.speed.clone().sub(velocity).divideScalar(elapsed).clampLength(0,5.4)
    acc.y-=MOON_G
    this.rim.copy(position);this.speed.copy(velocity);this.time=time
    const count=Math.ceil(elapsed*94),dt=elapsed/count
    // Keep the direction of gravity and inertia fixed in site coordinates
    // when the commander pivots, including the first frame after a resume.
    const inv=rot.clone().invert()
    const turn=inv.clone().multiply(this.orientation)
    this.orientation.copy(rot)
    this.swing.applyQuaternion(turn);this.rate.applyQuaternion(turn);acc.applyQuaternion(inv)
    for(let i=0;i<count;i++){
      const damping=Math.exp(-dt*(loaded?1.98:2.54))
      const stiffness=MOON_G/depth+(loaded?6.4:11)
      this.rate.addScaledVector(acc,dt*.58).addScaledVector(this.swing,-stiffness*dt).multiplyScalar(damping)
      this.rate.y=0
      this.swing.addScaledVector(this.rate,dt).clampLength(0,.123)
      const bias=stone?.compression??bulk?.compression??0
      const length=bagDrop(fold)+bias
      // A second hand steadying the top hoop and then the two
      // case walls limit swing as the frame enters the narrow slot.
      // Remove only the blocked component of its relative velocity.
      if(guided>0){
        const x=mix(.123,.046,guided),z=mix(.123,.001,guided)
        if(Math.abs(this.swing.x)>x){
          this.swing.x=clamp(this.swing.x,-x,x)
          if(this.rate.x*this.swing.x>0)this.rate.x=0
        }
        if(Math.abs(this.swing.z)>z){
          this.swing.z=clamp(this.swing.z,-z,z)
          if(this.rate.z*this.swing.z>0)this.rate.z=0
        }
      }
      this.base.copy(this.swing).multiplyScalar((1-fold)*(1-(bulk?.packed??0)))
      this.base.y=-Math.sqrt(Math.max(0,length*length-this.base.lengthSq()))
      if(before)this.impactOffset.copy(before).lerp(this.swing,clamp(1-impactTime/elapsed))
      if(fold>0||this.lastFold>0||reset||bulk?.packed){
        // Fold slack film between the two frames under the lid. Pin the
        // folded pleats when packed, so the rigid frames stay in the box.
        for(let j=1;j<skirt;j++){
          const u=j/skirt
          const pleat=1-fold*(.12+.056*Math.cos(j*2.42))*Math.sin(Math.PI*u)
          for(let p=j*this.w*3;p<(j+1)*this.w*3;p+=3){
            this.p[p]=this.rest[p]*pleat+u*this.base.x
            this.p[p+1]=u*this.base.y
            this.p[p+2]=this.rest[p+2]*pleat+u*this.base.z
          }
        }
        this.prev.set(this.p)
      }
      for(let j=skirt;j<this.h;j++){
        const u=(j-skirt)/4
        for(let p=j*this.w*3;p<(j+1)*this.w*3;p+=3){
          this.p[p]=this.rest[p]+this.base.x
          // The film slopes down from the wire, then forms the compliant
          // support plane used by the contact solve inside the first ring.
          this.p[p+1]=this.base.y-(bulk?u*.0007:skinOffset*Math.min(1,4*u))
          this.p[p+2]=this.rest[p+2]+this.base.z
        }
      }
      if(fold<=0&&!bulk?.packed){
        this.integrate(dt,3.13,acc.x,acc.y,acc.z)
        for(let n=0;n<4;n++){
          this.relax(dt,n%2===0)
          if(!loaded&&!bounds)continue
          if(bulk){
            // A growing column of loose regolith supports the film from
            // within. Keep the perimeter outside the settled fill. This
            // contact follows the lower hoop as the bag swings.
            const surface=depth-bulk.height
            for(let j=1;j<skirt;j++){
              const u=j/skirt
              if(u*depth<surface)continue
              for(let p=j*this.w*3;p<(j+1)*this.w*3;p+=3){
                const x=this.rest[p],z=this.rest[p+2]
                if(Math.abs(x)>.097)this.p[p]=this.base.x*u+Math.sign(x)*Math.max(.108,Math.sign(x)*(this.p[p]-this.base.x*u))
                if(Math.abs(z)>.067)this.p[p+2]=this.base.z*u+Math.sign(z)*Math.max(.073,Math.sign(z)*(this.p[p+2]-this.base.z*u))
              }
            }
            continue
          }
          if(bounds){
            // Keep the four walls on their own side of the moving support
            // hull. A one-node overlap also protects the sloping triangles
            // between rows. Test along the full descent through the mouth.
            const dx=loaded?this.base.x-this.impactOffset.x:0
            const dz=loaded?this.base.z-this.impactOffset.z:0
            const dy=(loaded?this.base.y+bias:-depth)-skinOffset
            const {min,max}=bounds
            const margin=depth/skirt
            for(let p=this.w*3;p<this.w*skirt*3;p+=3){
              const y=this.p[p+1]-dy
              if(y<min.y-margin||y>max.y+margin)continue
              if(this.rest[p]>.093)this.p[p]=Math.max(this.p[p],dx+max.x+.002)
              if(this.rest[p]<-.093)this.p[p]=Math.min(this.p[p],dx+min.x-.002)
              if(this.rest[p+2]>.062)this.p[p+2]=Math.max(this.p[p+2],dz+max.z+.002)
              if(this.rest[p+2]<-.062)this.p[p+2]=Math.min(this.p[p+2],dz+min.z-.002)
            }
          }
        }
      }
    }
    this.lastFold=fold
  }
}
