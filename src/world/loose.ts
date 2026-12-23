import type {Matrix4,Vector3} from 'three'
import type {HandLoad} from './handLoad.ts'
import type {State} from '../flight/state.ts'
import type {Fixture} from './contactGeometry.ts'
import type {HandSpace} from './handSpace.ts'
import type {LooseWorld} from './looseWorld.ts'

/** Collision shape and material of a loose object, in the frame it is
 * drawn in. Masses are the game's estimates unless a comment says
 * otherwise. Damping makes soft things slump instead of bounce. */
export type LooseSpec={
  mass:number
  /** Keep the principal moments of a carried compound when it drops. */
  inertia?:import('./handLoad.ts').Mass
  /** Compound rigid body. Use the same open spaces as the hand solver. */
  parts?:Fixture[]
  /** Movable end fixtures in parts, e.g. the wire gate. The shapes
   * stay constant. Update their offsets while the body is free. */
  links?:Fixture[]
  /** A hull taken from the drawn mesh (scripts/loose-colliders.mjs). */
  mesh?:'jettBag'
  /** Flat x,y,z corners of a convex hull, metres. */
  hull?:readonly number[]
  /** Half length along y and radius of a capsule, then its centre. */
  capsule?:readonly [number,number,number,number,number]
  /** A disk about the local z axis: half thickness, radius, rounding. */
  disk?:readonly [number,number,number]
  /** Rounding added around the hull, metres. */
  round?:number
  friction:number
  restitution:number
  /** Dissipation in a soft load under contact only, in inverse seconds. */
  damping?:number
  spin?:number
  /** Soft: the most speed a blow gives it, m/s (looseWorld.ts). */
  soft?:number
  /** Thin or fast: sweep it between steps so a boot cannot pass through. */
  ccd?:boolean
}
/** One loose object as the script has it. `age` is the script's own clock
 * for its free motion and `frame` gives the drawn frame at any age. It
 * stays the script's, in flight or set down, until a boot or a live
 * object touches it. */
export type Scripted={key:string,spec:LooseSpec,age:number,frame:(age:number)=>Matrix4,
  /** Before this age the script holds it fast (in the soil, in a hand). */
  from?:number
  /** Actual conditions when the fingers open. Linear speed is at
   * center (local metres). Both velocities are in world axes. */
  initial?:{center:Vector3,velocity:Vector3,angular:Vector3}}

/** Owner of the live loose-object world for one view of the mission.
 * Rapier is fetched with a dynamic import only once a moonwalk starts,
 * so the title screen and every other phase never load it. */
export class LooseScene{
  world?:LooseWorld
  space?:HandSpace
  /** The Rapier module, or its pending import. */
  private module?:typeof import('./looseWorld.ts')
  loading?:Promise<unknown>
  private retained=new Set<string>()
  private releases=new Map<string,Scripted["frame"]>()
  private state?:State
  private time=0
  private age=0
  /** Wall-clock cost of the last frame's physics, milliseconds. */
  get contact(){return this.module?.rigidContact}
  get cost(){return this.world?.cost??0}
  constructor(private load=()=>import('./looseWorld.ts')){}
  /** A time link can open during a fall. Load the solver before
   * constructing that first frame, even with an empty browser cache. */
  prepare(){
    return this.loading??=this.load().then(async m=>{await m.ready();this.module=m})
      .catch(e=>console.warn('Loose-object physics unavailable',e))
  }
  /** Before the frame's equipment is drawn. A load or a seek replaces the
   * state object. Either, or the mission clock going back, sets every
   * object down again where its script has it at the new time. The
   * physics runs on the crew's clock, s.age: on the Moon the mission clock
   * also counts the time the reconstruction leaves out.
   * `unseen`: a crew step between two pictures.
   * With the height of its `deck` it is the launch pad, on the Earth. */
  resume(s:State){this.state=s}
  begin(s:State,deck?:number,unseen=false){
    current=this
    this.space=undefined
    const pad=deck!==undefined,site=pad?undefined:s.descent
    if(pad||s.phase==='eva')void this.prepare()
    const jump=s!==this.state||s.time<this.time
    if(jump)this.releases.clear()
    if(jump||s.age<this.age||s.age-this.age>.48)this.retained.clear()
    // Keep the ground and Eagle: rebuilding them costs a frame.
    if(jump&&this.world?.sameSite(site))this.world.reset()
    else if(this.world&&(jump||this.world.pad!==pad)){this.world.free();this.world=undefined}
    // A new phase starts its age at zero: no time has passed for the crew.
    const dt=jump||s.age<this.age?0:s.age-this.age
    this.state=s;this.time=s.time;this.age=s.age
    if(!this.world&&this.module)this.world=new this.module.LooseWorld(site,deck)
    this.world?.begin(dt,unseen)
  }
  /** After the crew are posed: boots are the soles actually drawn. */
  end(soles:readonly (Matrix4|undefined)[],parts=this.space?.fixtures){
    current=undefined
    this.world?.end(soles,parts)
  }
  replay(s:State,fn:(world:LooseWorld)=>void){
    if(!this.module)return false
    // Run only the dropped load. Jumping the main world ahead would
    // also advance every other object on the surface.
    const copy=new this.module.LooseWorld(s.descent)
    try{fn(copy)}finally{copy.free()}
    return true
  }
  retain(key:string){this.retained.add(key)}
  release(item:Scripted){
    this.retained.delete(item.key)
    this.releases.set(item.key,item.frame)
    return this.place(item)
  }
  place(item:Scripted){
    if(this.retained.has(item.key))return item.frame(item.age)
    const frame=this.releases.get(item.key)
    if(frame)item={...item,frame}
    return this.world?this.world.place(item):item.frame(item.age)
  }
}
let current:LooseScene|undefined
export function replayDrop(s:State,fn:(world:LooseWorld)=>void){
  return current?.replay(s,fn)
}
export function hardware(){return current?.world}
export function shareSpace(space:HandSpace){if(current)current.space=space}
/** Movable tools can pass between the global simulation and a glove
 * repeatedly. A boot can move the pickup point even while a hand is
 * reaching for it. Remove the free body only on measured acquisition. */
export function readFree(key:string,b:HandLoad,take=false){
  return current?.world?.readFree(key,b,take)??false
}
export function drift(key:string,b:HandLoad,spec:LooseSpec){
  const world=current?.world
  if(!world)return false
  world.place({key,spec:{...spec,inertia:b.spec},age:0,frame:()=>b.frame(),
    initial:{center:b.spec.com,velocity:b.velocity,angular:b.spin}})
  return true
}
/** Hold a pin, fastener or grip until the physical release. Before
 * that point a rehearsal pose must not create a second falling body. */
export function retain(key:string){current?.retain(key)}
/** Transfer the velocity and attitude at the actual opening of a glove.
 * The same path remains available when a boot subsequently takes over. */
export function release(item:Scripted){
  return current?current.release(item):item.frame(item.age)
}
/** The frame to draw a loose object at. Without a live world, as in
 * tests, scripts, previews and every phase before the moonwalk, it is
 * the script's own frame. */
export function loose(item:Scripted):Matrix4{
  return current?current.place(item):item.frame(item.age)
}
