import type {Matrix4,Vector3} from 'three'
import {M,V} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {geometricContact,locate,pill,proximity,tubeBetween,type Solid,type ContactQuery} from './contactGeometry.ts'
import type {Handle} from './handLoad.ts'

/** A request describes the material a hand may take and where it should
 * end up. Only an existing contact constraint gives authority to pull. */
export type Reach={
  handle:Handle
  current:Matrix4
  goal?:Matrix4
  held?:boolean
  open?:boolean
  barriers?:readonly Solid[]
  speed?:number
  clearance?:number
  lead?:number
  seat?:number
  /** Advance an existing grip by the measured motion of the carrier. */
  transport?:Vector3
}
const at=(p:Vector3,m:Matrix4)=>p.clone().applyMatrix4(m)
const freeSpeed=1.65,loadedSpeed=.91,acceleration=7.4
const gloveMargin=.037
const padTravel=.021
const slack=.0003
const up=V(0,1,0)
const minor=(d:Vector3)=>Math.abs(d.y)<.91?up:V(1)
const delta=V(),normal=V()

/** Sweep the approach volume. A sample at either end cannot detect a
 * thin panel crossed in a single step. The limb solver checks the larger
 * palm, cuff and elbow around the selected point independently. */
function obstruction(a:Vector3,b:Vector3,r:number,shapes:readonly Solid[],query:ContactQuery){
  const ray=locate(tubeBetween(a,b,r))
  let first:Solid|undefined,nearest=Infinity
  for(const shape of shapes){
    if(ray.center.distanceToSquared(shape.center)>(ray.reach+shape.reach)**2)continue
    const d=a.distanceToSquared(shape.center)
    if(d>=nearest||!query(ray,shape))continue
    first=shape
    nearest=d
  }
  return first
}
function detour(a:Vector3,b:Vector3,r:number,shapes:readonly Solid[],query:ContactQuery,hit:Solid){
  const line=b.clone().sub(a),length=line.length()
  if(length<r)return
  line.divideScalar(length)
  const along=clamp(delta.copy(hit.center).sub(a).dot(line),0,length)
  const foot=a.clone().addScaledVector(line,along)
  const y=minor(line).clone().addScaledVector(line,-minor(line).dot(line)).normalize()
  const x=V().crossVectors(line,y)
  let best:Vector3|undefined,cost=Infinity
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,side=y.clone().multiplyScalar(Math.cos(angle)).addScaledVector(x,Math.sin(angle))
    for(let d=r*1.45;d<.41;d*=1.49){
      const via=foot.clone().addScaledVector(side,d)
      const score=via.distanceTo(a)+via.distanceTo(b)-.041*side.y
      if(score>=cost)break
      if(proximity(via,hit,normal)<r)continue
      if(obstruction(a,via,r,shapes,query)||obstruction(via,b,r,shapes,query))continue
      best=via
      cost=score
      break
    }
  }
  return best
}

export class ReachMotor{
  private velocity=V()
  private via?:Vector3
  private run?:number
  private curl=.09
  private previous?:Matrix4
  private handle?:Handle
  reset(curl=.09){
    this.velocity.set(0,0,0)
    this.run=undefined
    this.previous=undefined
    this.handle=undefined
    this.via=undefined
    this.curl=curl
  }
  step(dt:number,hand:Vector3,request:Reach,query:ContactQuery=geometricContact){
    const {current,goal,held,handle,barriers=[]}=request
    const axis=handle.axis.clone().normalize()
    const base=at(handle.point,current),dir=axis.clone().transformDirection(current)
    const half=handle.half??0,r=request.clearance??gloveMargin
    const near=clamp(delta.copy(hand).sub(base).dot(dir),-half,half)
    // Once the joint supplies the material point as a zero-span
    // handle, applying the approach offset again feeds back as drift.
    if(half===0)this.run=0
    else if(!held||this.run===undefined){
      let best=Infinity
      const span=half?Math.ceil(2*half/.022):0
      for(let i=-1;i<=span;i++){
        const along=i<0?near:span?half*(2*i/span-1):0
        const p=base.clone().addScaledVector(dir,along)
        let cost=hand.distanceTo(p)+.24*Math.abs(along-(this.run??near))
        for(const b of barriers)cost+=32*Math.max(0,r+slack-proximity(p,b,normal))
        if(cost<best){best=cost;this.run=along}
      }
    }
    const local=handle.point.clone().addScaledVector(axis,this.run!)
    const seat=at(local,current),distance=seat.distanceTo(hand)
    let target=seat
    if(held&&goal&&!request.open){
      const push=at(local,goal).sub(seat).clampLength(0,(request.lead??padTravel)+(request.transport?.length()??0))
      target=seat.clone().add(push)
    }
    if(!held&&barriers.length){
      const hit=obstruction(hand,target,r+slack,barriers,query)
      if(!hit)this.via=undefined
      else if(!this.via||this.via.distanceToSquared(hand)<.0003||
        obstruction(hand,this.via,r,barriers,query)){
        this.via=detour(hand,target,r+slack,barriers,query,hit)
      }
      if(this.via)target=this.via
    }else this.via=undefined
    // Feed distance and the previous measured hand position back into
    // the drive. Slow before reaching the handle, even after a detour.
    const point=hand.clone()
    if(held&&request.transport)point.add(request.transport)
    let remaining=Math.min(.18,dt)
    const max=request.speed??(held?loadedSpeed:freeSpeed)
    const tracking=!held&&request.seat&&dt&&this.previous&&(!handle.span||this.handle===handle||half>0)?seat.clone().sub(at(local,this.previous))
      .multiplyScalar(1/dt).clampLength(0,1.56):undefined
    if(request.seat){
      this.previous=current.clone()
      this.handle=handle
    }
    const step=V()
    const tip=barriers.length?locate(pill(r,0,M())):undefined
    let blocked=false
    while(remaining>1e-8){
      const h=Math.min(remaining,1/120)
      remaining-=h
      const d=step.copy(target).sub(point).length()
      const limit=Math.min(max,Math.sqrt(2*acceleration*d))
      if(tracking){
        const gain=Math.min(11,Math.sqrt(1.24*acceleration/Math.max(1e-8,d)))
        step.multiplyScalar(gain).add(tracking).clampLength(0,max)
      }else if(d>1e-9)step.multiplyScalar(limit/d)
      this.velocity.add(step.sub(this.velocity).clampLength(0,acceleration*h))
      if(d<=this.velocity.length()*h+.00001){
        point.copy(target)
        this.velocity.setScalar(0)
      }else point.addScaledVector(this.velocity,h)
      if(tip)for(const b of barriers){
        if(point.distanceToSquared(b.center)>(b.reach+r)**2)continue
        tip.center.copy(point)
        const touch=query(tip,b)
        if(!touch)continue
        const {normal,depth}=touch
        blocked=true
        point.addScaledVector(normal,depth+slack)
        this.velocity.addScaledVector(normal,-Math.min(0,this.velocity.dot(normal)))
      }
    }
    const closing=request.seat&&this.curl>.11&&distance<0.04
    const close=!request.open&&(held||closing||!blocked&&distance<(request.seat??.009))
    this.curl=dt<=0?(close?1:.09):clamp(this.curl+(close?1:-1)*dt*7.1,.09,1)
    return {point,local,axis:axis.transformDirection(held&&goal?goal:current),curl:this.curl,blocked}
  }
}
