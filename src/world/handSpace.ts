import {sleeveParts,palmParts,fingerParts} from './limbContact.ts'
import {shareSpace} from './loose.ts'
import type {Matrix4} from 'three'
import {controller} from '../data/rcu.ts'
import {M,V} from '../gpu/geometry.ts'
import type {Skeleton,Pose} from './body.ts'
import {cameraFrame} from './dataCamera.ts'
import {hoseParts,couplings} from './suitContact.ts'
import {cameraHulls} from './cameraContact.ts'
import {block,tubeBetween,locate,proximity,geometricContact,type ContactQuery,type Solid,type Fixture} from './contactGeometry.ts'
import type {HandLoad} from './handLoad.ts'

type Span={centre:Solid['center'],reach:number,count:number}
export type Barrier={owner:string,name:string,shape:Solid,prior?:Solid,hand?:number,travel:number,inverse:number,span?:Span,detail?:()=>Solid[]}
type Group={hand?:number,name:string,base:Matrix4,parts:Fixture[],mass?:number}
// The pressure glove narrows from the disconnect to the finger webs.
// Section radii from models/gloves.mjs. No rigid bar across the fingers.
const heel=[
  tubeBetween(V(-.008,-.012,0),V(.008,-.012,0),.052),
  tubeBetween(V(-.021,-.051,.008),V(.021,-.051,.008),.039),
  tubeBetween(V(-.029,-.084,.014),V(.029,-.084,.014),.030),
  tubeBetween(V(-.036,-.105,.017),V(.036,-.105,.017),.020)
]
const v=V(),move=V(),angular=V()

/** Kinematic contact surfaces of the two suited bodies, camera and
 * equipment. Interpolate the other surface during every rigid-body
 * substep. A tool brushing the other astronaut must feel the relative
 * speed of that astronaut, even while its own hand is at rest. */
export class HandSpace{
  get fixtures():readonly Barrier[]{return this.surfaces}
  private surfaces:Barrier[]=[]
  private prior=new Map<string,Solid>()
  private last=-1
  private dt=0
  query:ContactQuery=geometricContact
  obstacles(accept:(name:string)=>boolean){
    const shapes:Solid[]=[]
    for(const b of this.surfaces)if(accept(b.name))shapes.push(b.shape)
    return shapes
  }
  impacts=0
  events?:((part:string,obstacle:string,depth:number)=>void)
  begin(time:number,crew:(Skeleton|undefined)[],poses:(Pose|undefined)[],query?:ContactQuery){
    this.dt=time-this.last
    this.last=time
    this.query=query??geometricContact
    this.prior.clear()
    if(this.dt>=0&&this.dt<.35)for(const b of this.surfaces)this.prior.set(b.name,b.shape)
    this.surfaces=[]
    shareSpace(this)
    this.impacts=0
    for(const [id,rig] of crew.entries()){
      if(!rig)continue
      const c=poses[id]?.camera,prefix=id?'pilot ':'commander '
      if(c){
        const at=cameraFrame(c,rig.chest,rig.limbs)
        this.add({name:'camera',base:at,parts:c.magazine?cameraHulls:cameraHulls.filter((_,j)=>j!==1)})
      }
      this.add({name:prefix+'hose',base:rig.chest,parts:hoseParts})
      this.add({name:prefix+'coupling',base:rig.chest,parts:couplings})
      this.add({name:prefix+'suit',base:rig.chest,parts:[
        block(.184,.237,.127,M(0,.316,.015)),
        block(.225,.316,.133,M(0,.344,-.256)),
        block(controller.width/2,controller.height/2,controller.depth/2,M(0,controller.y,controller.z)),
        block(.019,.049,.005,M(-.005,.444,.288)),
        block(.106,.021,.031,M(0,.461,.251))
      ]})
      this.add({name:prefix+'helmet',base:rig.helmet,parts:[tubeBetween(V(0,.102),V(0,.186),.163)]})
      // Effective striking masses in kg, estimated for a suited limb.
      // Keep the skin solid even when the hand yields on impact.
      for(const [i,limb] of rig.limbs.entries()){
        const wrist=V().setFromMatrixPosition(limb.wrist)
        const elbow=V().setFromMatrixPosition(limb.arm.lower)
        const name=prefix+(i?'left ':'right ')
        this.add({name:name+'arm',mass:3.5,base:M(),parts:[
          tubeBetween(limb.shoulder,elbow,.084),
          // Pressure bladder and the metal disconnect inside the soft
          // sleeve. The shader tapers the last 17 cm into the gauntlet.
          ...sleeveParts(elbow,wrist)
        ]})
        this.add({name:name+'palm',mass:1.2,hand:id*2+i,base:limb.glove,parts:palmParts})
        // A loose object can be nudged by an individual finger before
        // a grip forms. Skinning is only needed near a dynamic body.
        this.surfaces[this.surfaces.length-2].detail=()=>[
          ...heel.map(p=>locate(p,limb.glove)),...fingerParts(limb)
        ]
        this.surfaces[this.surfaces.length-1].detail=()=>[]
        this.add({name:name+'leg',mass:11,base:M(),parts:[
          tubeBetween(limb.hip,V().setFromMatrixPosition(limb.leg.lower),.104),
          tubeBetween(V().setFromMatrixPosition(limb.leg.lower),limb.ankle,.091)
        ]})
      }
    }
  }
  replace(group:Group){
    this.surfaces=this.surfaces.filter(b=>!b.name.startsWith(group.name+' '))
    this.add(group)
  }
  add({name,base,parts,hand,mass}:Group){
    const first=this.surfaces.length
    parts.forEach((part,index)=>{
      const key=name+' '+index,prior=this.prior.get(key)
      const shape=locate(part,base),travel=prior?.center.distanceTo(shape.center)??0
      this.surfaces.push({owner:name,name:key,shape,prior,hand,travel,inverse:mass?1/mass:0})
    })
    // Nearby hose chords are consecutive. Enclose short runs, including
    // the previous frame, so a distant cable node or hinge can skip a
    // whole run with one test. Preserve contact order within a run.
    for(let i=first;i+6<=this.surfaces.length;i+=14){
      const count=Math.min(14,this.surfaces.length-i)
      const centre=this.surfaces[i+(count>>1)].shape.center
      let reach=0
      for(let j=i;j<i+count;j++){
        const {shape,travel}=this.surfaces[j]
        reach=Math.max(reach,shape.reach+travel+centre.distanceTo(shape.center))
      }
      this.surfaces[i].span={centre,reach,count}
    }
  }
  private shape({shape,prior}:Barrier,u:number){
    if(u===1||!prior)return shape
    return {...shape,center:prior.center.clone().lerp(shape.center,u),
      rotation:prior.rotation.clone().slerp(shape.rotation,u)}
  }
  /** Point loads such as cable links slide along the same barriers as
   * rigid equipment. A grasp exempts only the glove holding that link. */
  project(point:typeof v,radius:number,hand?:number){
    let depth=0
    for(let i=0;i<this.surfaces.length;i++){
      const b=this.surfaces[i],span=b.span
      if(span&&point.distanceToSquared(span.centre)>(radius+span.reach)**2){
        i+=span.count-1
        continue
      }
      if(hand!==undefined&&b.hand===hand)continue
      const q=b.shape
      if(point.distanceToSquared(q.center)>(q.reach+radius)**2)continue
      const d=radius-proximity(point,q,v)
      if(d<=0)continue
      point.addScaledVector(v,d)
      depth=Math.max(depth,d)
    }
    return depth
  }
  /** Maximum interference for a hinged or sliding part. Only an
   * increase in penetration can block travel away from an obstacle. */
  depth(base:Matrix4,parts:Fixture[],u:number,hands:number[],ignore?:(key:string)=>boolean){
    let worst=0
    for(const part of parts){
      const self=locate(part,base)
      for(let i=0;i<this.surfaces.length;i++){
        const b=this.surfaces[i],span=b.span
        if(span&&self.center.distanceToSquared(span.centre)>(self.reach+span.reach)**2){
          i+=span.count-1
          continue
        }
        if(b.hand!==undefined&&hands.includes(b.hand)||ignore?.(b.name))continue
        const reach=self.reach+b.shape.reach+b.travel
        if(self.center.distanceToSquared(b.shape.center)>reach**2)continue
        const hit=this.query(self,this.shape(b,u))
        if(hit)worst=Math.max(worst,hit.depth)
      }
    }
    return worst
  }
  /** All dimensions in metres. The grip excludes just that palm from
   * its own handle. The camera, sleeves and free hand stay solid. */
  solve(body:HandLoad,parts:Fixture[],u:number,name:string,hands:number[]=[],filter?:(name:string,part:Fixture)=>boolean){
    for(const part of parts){
      let self=locate(part,body.frame())
      for(let i=0;i<this.surfaces.length;i++){
        const barrier=this.surfaces[i],span=barrier.span
        if(span&&self.center.distanceToSquared(span.centre)>(self.reach+span.reach)**2){
          i+=span.count-1
          continue
        }
        if(barrier.hand!==undefined&&hands.includes(barrier.hand))continue
        if(filter&&!filter(barrier.name,part))continue
        const {shape,prior}=barrier
        const reach=self.reach+shape.reach
        if(self.center.distanceToSquared(shape.center)>(reach+barrier.travel)**2)continue
        const other=this.shape(barrier,u)
        // A long rail resting flat can touch at both ends. The first
        // reaction turns it and loads the other end, so solve the
        // remaining contact before allowing the next wrist impulse.
        for(let pass=0;pass<8;pass++){
          const hit=this.query(self,other)
          if(!hit||hit.depth<.000025)break
          const {point,normal,depth}=hit
          if(prior&&this.dt>0){
            const local=v.copy(point).sub(other.center).applyQuaternion(other.rotation.clone().invert())
            move.copy(local).applyQuaternion(shape.rotation).add(shape.center)
            angular.copy(local).applyQuaternion(prior.rotation).add(prior.center)
            move.sub(angular).divideScalar(this.dt).clampLength(0,3.5)
          }else move.setScalar(0)
          // Repeat geometric corrections, without charging the free
          // limb’s incoming momentum more than once.
          const inverse=pass&&barrier.inverse?Infinity:barrier.inverse
          body.impact(point,normal,depth,0,move,inverse)
          this.events?.(name,barrier.name,depth)
          this.impacts++
          self=locate(part,body.frame())
        }
      }
    }
  }
}
