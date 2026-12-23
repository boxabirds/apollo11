import type {Matrix4} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import type {Skeleton} from './body.ts'
import type {Actor} from './fieldKit.ts'
import {type Pickup,type Work,type Material,Workpiece} from './workpiece.ts'
import {GripJoint} from './gripJoint.ts'
import type {HandSpace} from './handSpace.ts'
import type {State} from '../flight/state.ts'

export type Hands=(Skeleton|undefined)[]
export type Operators=(Actor|undefined)[]
export type Control={bench:Bench,space:import('./handSpace.ts').HandSpace,hands:Hands}

/** Supply the measured pose and contacts from the preceding step. A
 * seek invalidates every grip as well as the previous arm positions. */
export function beginWork(s:State,bench:Bench,space:Control['space'],actor:Actor|undefined,hands:Hands){
  bench.begin(s)
  if(actor)actor.control={bench,space,hands:bench.seeking?[]:hands}
}

/** A group is an assembly. Transform the geometry, its hinges and the
 * origins of dependent cloth together. A grip can never leave a second
 * copy parked on its rack. */
export function displace(f:Frame,from:Matrix4,to:Matrix4,names:readonly string[],start=0,stop=f.count){
  const delta=to.clone().multiply(from.clone().invert()),m=M()
  for(let i=start;i<stop;i++){
    if(!names.includes(f.names[i]))continue
    m.fromArray(f.instances,i*24).premultiply(delta)
    f.instances.set(m.elements,i*24)
  }
  return delta
}
export function setPart(f:Frame,name:string,frame:Matrix4,index=0){
  for(let i=0;i<f.count;i++)if(f.names[i]===name&&index--===0){
    f.instances.set(frame.elements,i*24)
    return
  }
}
export function instance(f:Frame,name:string,from=0){
  for(let i=from;i<f.count;i++)if(f.names[i]===name)return M().fromArray(f.instances,24*i)
}
export function glove(rigs:Hands,id:number){
  return rigs[id>>1]?.limbs[id&1]
}

/** The hand is measured in the same skeleton that will skin this frame.
 * Declare the handle in the *tool's* reference frame, not in the moving
 * palm. A closed hand in the wrong place is a missed pickup. */
export function pickup(rigs:Hands,id:number,point=V(),axis=V(0,1),radius=.012,half=0):Pickup{
  return {id,hand:glove(rigs,id),point,axis,radius,half}
}

export class Bench{
  private state?:State
  private age=-1
  private seen=new Set<string>()
  private mechanisms=new Map<string,unknown>()
  get<T>(name:string){return this.mechanisms.get(name) as T|undefined}
  keep<T>(name:string,make:()=>T):T{
    if(!this.mechanisms.has(name)){
      const fresh=make()
      if(fresh!==undefined)this.mechanisms.set(name,fresh)
      return fresh
    }
    return this.mechanisms.get(name) as T
  }
  readonly items=new Map<string,Workpiece>()
  dt=0
  seeking=true
  get paused(){return !this.seeking&&this.dt===0}
  needsStart(s:State){
    return this.state!==s||s.age<this.age||s.age-this.age>.48
  }
  resume(s:State){this.state=s}
  begin(s:State){
    const dt=s.age-this.age
    const seek=this.needsStart(s)||s.phase!=='eva'
    this.seeking=GripJoint.resuming=seek
    this.state=s
    this.age=s.age
    this.dt=seek?0:dt
    if(seek){this.items.clear();this.mechanisms.clear()}
    for(const key of this.items.keys())if(!this.seen.has(key))this.items.delete(key)
    this.seen.clear()
  }
  run(part:Material,w:Work,space?:HandSpace){
    const key=part.name
    this.seen.add(key)
    let load=this.items.get(key)
    if(!load){
      const seed=w.seed
      load=seed?new Workpiece(part,seed.frame,seed.stand):new Workpiece(part,w.aim,w.support)
      if(seed?.velocity)load.body.velocity.copy(seed.velocity)
      if(seed?.spin)load.body.spin.copy(seed.spin)
      if(w.transfer)load.joints[w.transfer.id]=w.transfer
      this.items.set(key,load)
      load.advance(0,w)
    }
    if(load.body.spec!==part.mass)load.body.mount(part.mass)
    load.material=part
    if(this.dt>0)load.advance(this.dt,w,space)
    return load
  }
}
