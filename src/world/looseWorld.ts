import R from '@dimforge/rapier3d-compat'
import {Matrix4,Quaternion,Vector3} from 'three'
import pieces from '../data/looseColliders.json' with {type:'json'}
import {MOON_G} from '../flight/dynamics.ts'
import {EARTH_G} from '../flight/math.ts'
import {HoseChain,type HoseEnd,type HoseSpec} from './hoseChain.ts'
import {SectionChain,type Folding} from './sectionChain.ts'
import {ground} from '../flight/terrain.ts'
import {lunarSurface} from '../flight/rocks.ts'
import {facets} from '../flight/staticSurface.ts'
import {Frame} from '../gpu/geometry.ts'
import {lowerStage,surfaceFrame} from './lander.ts'
import type {State} from '../flight/state.ts'
import type {LooseSpec,Scripted} from './loose.ts'
import {heel,type Barrier} from './handSpace.ts'
import access from '../data/egress.json' with {type:'json'}
import {Slack,type SlackSpec} from './slack.ts'
import {transportAxis,locate,proximity,type ContactQuery,type Shape,type Solid} from './contactGeometry.ts'

/** How a closed hand resists a load that hangs from it. The hand lets the load
 * swing, but friction in the grip takes the swing out, and the hand turns it to
 * face the way its bearer faces. The wrist tips with the bar as far as `free`, rad,
 * and is stiff beyond. N·m·s and N·m per radian. */
export type Wrist={friction:number,turn:number,free:number,stiff:number}
// The bearer of a hanging load moves less than this in one frame. More is a jump in time, m.
const handJump=.3
const sameShape=(a:Shape,b:Shape)=>a===b||a.kind===b.kind&&(a.kind==='box'||b.kind==='box'?
  a.kind==='box'&&b.kind==='box'&&a.x===b.x&&a.y===b.y&&a.z===b.z:
  Math.abs(a.half-b.half)<.0005&&Math.abs(a.radius-b.radius)<.0005)
const shapes=new WeakMap<Shape,R.Shape>()
function rigid(shape:Shape){
  let hull=shapes.get(shape)
  if(hull)return hull
  hull=shape.kind==='box'?new R.Cuboid(shape.x,shape.y,shape.z):
    shape.kind==='drum'?new R.Cylinder(shape.half,shape.radius):
    shape.half?new R.Capsule(shape.half,shape.radius):new R.Ball(shape.radius)
  shapes.set(shape,hull)
  return hull
}
/** Query the two moving solids directly, so held equipment and the
 * already-running loose body world share the same WASM narrow phase. */
export const rigidContact:ContactQuery=(a,b)=>{
  if(a.center.distanceToSquared(b.center)>(a.reach+b.reach)**2)return
  const hit=rigid(a.shape).contactShape(a.center,a.rotation,rigid(b.shape),b.center,b.rotation,0)
  if(!hit||hit.distance>=0)return
  const {point1:p,normal2:n}=hit
  return {point:new Vector3(p.x,p.y,p.z),normal:new Vector3(n.x,n.y,n.z),depth:-hit.distance}
}

let started:Promise<void>|undefined
/** The WebAssembly is inlined in the compat build. Instantiate it once,
 * then run each kind of contact once in a scratch world: the browser
 * compiles WebAssembly functions on first call, which otherwise costs a
 * few milliseconds the first time a boot meets an object. */
export const ready=()=>started??=R.init().then(warmUp)
function warmUp(){
  const w=new R.World({x:0,y:-MOON_G,z:0}),n=9
  w.timestep=step
  w.createCollider(R.ColliderDesc.heightfield(n-1,n-1,new Float32Array(n*n).map((_,i)=>.01*Math.sin(i)),{x:1,y:1,z:1},R.HeightFieldFlags.FIX_INTERNAL_EDGES))
  w.createCollider(R.ColliderDesc.convexHull(new Float32Array([0,0,0,.1,0,0,0,.1,0,0,0,.1]))!.setTranslation(.3,0,.3))
  const shapes=[R.ColliderDesc.roundCylinder(.002,.05,.003),R.ColliderDesc.capsule(.2,.01),
    R.ColliderDesc.convexHull(new Float32Array([-.1,0,-.1,.1,0,-.1,0,.1,.1,0,0,.1,-.1,.2,0]))!,R.ColliderDesc.roundConvexHull(new Float32Array([0,0,0,.05,0,0,0,.05,0,0,0,.05]),.005)!]
  const bodies=shapes.map((desc,i)=>{
    const b=w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(-.3+.2*i,.05,0).setCcdEnabled(true).setSoftCcdPrediction(prediction))
    w.createCollider(desc,b)
    return b
  })
  const boot=w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(-.6,.02,0))
  w.createCollider(R.ColliderDesc.roundCuboid(...bootHalf,bootRound),boot)
  for(let i=0;i<warmSteps;i++){
    if(i===warmSteps/4)for(const b of bodies)b.setBodyType(R.RigidBodyType.Dynamic,true)
    boot.setNextKinematicTranslation({x:-.6+i*.02,y:.02,z:0})
    w.step()
    for(const b of bodies)if(b.isDynamic())w.contactPairsWith(b.collider(0),()=>{})
  }
  w.free()
}

// Fixed step, independent of the frame rate. A boot moves 2 cm a step at
// a brisk 2.5 m/s, less than a boot is high but more than the ring's
// tube is thick: thin objects predict their contacts (below).
export const step=1/120
// Cover a full 120 ms display tick, including a fractional step.
// Cap work during a high-speed traverse or a long jump in time.
const maxSteps=16
// Ground patches: square heightfields of the game's own terrain function,
// built around each object a few rows a frame while the script still
// carries it. 5 cm spacing follows the finest relief term in ground()
// (10 cm waves of 1 cm) to within a few millimetres.
export const patchSize=3,patchSpacing=.05
const patchSamples=Math.round(patchSize/patchSpacing)+1
const patchMargin=.6 // m: an object nearer the edge than this gets a new patch
const rowsPerFrame=4 // about 0.2 ms of ground() calls a frame
// So many of the solver's steps go into a frame at 60 a second. In a time lapse there are more, and
// what slides gets to the end of its ground in fewer frames.
const usualSteps=2
// Beyond this many, ground that nothing stands on goes. Ground under an object always stays.
const patchLimit=8
// Boot: the drawn mesh spans x ±0.108, y 0 to 0.227, z -0.120 to 0.215
// in the sole's frame. A rounded box over the lower part of it.
const bootRound=.012
const bootHalf=[.108-bootRound,.07-bootRound,.1675-bootRound] as const
const bootCentre=[0,.07,.0475] as const
const bootCount=4
// Regolith on metal and cloth. Estimates: no measured values found.
// Only an equipment body can hit an articulated finger. Other pairs
// (finger vs finger, sleeve or camera) are part of the suit solve.
// Equipment can still collide with any of them, other equipment and soil.
const fieldGroups=0x00010004,gloveGroups=0x00020004,hardwareGroups=0x000c0007
// A new hose hangs still when no point of it goes faster than this, m/s. It is stopped each time it
// has gathered speed, so it does not swing past its place. The steps are long and few, s: all of
// this happens in one picture.
const hoseStill=.02,hoseSteps=45,hoseStep=1/60
// The front of a man, which only a hose meets.
const bodyGroups=0x00100004
// Estimated moving mass per digit segment, pad compliance under load,
// distance it can catch up after a contact and maximum extension.
// At full compression restoring force is about 0.95 N per pad.
const padMass=.0275,padGain=.4,returnSpeed=.56,padTravel=.006
const groundFriction=.9,partFriction=.6
// Finite-difference interval for the script's velocity at a handover.
const sample=1/120
// Where the script will set an object down: its frame this far ahead.
const settleAhead=4 // s
// A soft object rises at most this share of its yield speed, and turns
// no faster than a point this far out would move at that speed (m).
const rise=.4,softRadius=.4
// A centre of mass this far below the soil has gone through it, metres.
const sinkLimit=.02
// A thin object's contacts are predicted this far ahead, metres: more than
// a boot moves in one step at a brisk 2.5 m/s, so a boot cannot pass
// through a thin rim. Only for those objects: it multiplies contacts.
const prediction=.03
// A boot nearer than this to an object, metres, wakes the solver. More
// than a stride plus the largest object's reach.
const nearBoot=1.5
// Steps of the scratch world that exercises every contact once.
const warmSteps=80
// A boot slower than this along the ground nudges rather than kicks, m/s.
const kickSpeed=.2
// A boot this close hands an object over, metres: more than a boot moves
// in a step, so the solver has the object before the boot is inside it.
const touch=.04
// Only boots whose sole is this near an object are tested against it.
const bootReach=.6

// The swing arm and the White Room floor at the pad: x 0 to 30 m, z ±3 m.
const deckHalf=[15,.5,3] as const,deckMiddle=15

type Pose={p:Vector3,q:Quaternion}
type Grasp={hand:number,seat:Vector3,at:Matrix4,pivot?:boolean}
type Anchor={hand:number,from:Pose,to:Pose,body:R.RigidBody,wrist?:Wrist}
type Item={tether?:R.ImpulseJoint,anchor?:Anchor,fall?:number,reach:number,key:string,spec:LooseSpec,body:R.RigidBody,colliders:R.Collider[],live:boolean,seen:boolean,
  before:Pose,after:Pose,target:Pose,start:Pose,forced:boolean,
  /** This frame's script, while it still carries the object. */
  script?:Scripted,
  /** Height of its centre of mass above the soil when it lies flat. */
  lift:number,
  /** A boot touched it in the last step. */
  kicked:boolean}
type Patch={x:number,z:number,heights:Float32Array,filled:number,body?:R.RigidBody,used:number}

const porchThick=.17 // m, models/landingGear.mjs
// The ways in which the parts of Eagle are bounded: the faces, edges and corners of a cube.
const around=[-1,0,1].flatMap(x=>[-1,0,1].flatMap(y=>[-1,0,1].flatMap(z=>x||y||z?[new Vector3(x,y,z).normalize()]:[])))
const rehearsed:SlackSpec={links:20,radius:.006,bend:.88,loss:1}
const surfaceNormal=new Vector3()
const clampShare=(u:number)=>Math.max(0,Math.min(1,u))
const pose=():Pose=>({p:new Vector3(),q:new Quaternion()})
const read=(m:Matrix4,to:Pose)=>{to.p.setFromMatrixPosition(m);to.q.setFromRotationMatrix(m);return to}
const copyPose=(to:Pose,from:Pose)=>{to.p.copy(from.p);to.q.copy(from.q);return to}
const hullDesc=(points:readonly number[],scale:number,round=0)=>{
  const flat=new Float32Array(points.length)
  for(let i=0;i<points.length;i++)flat[i]=points[i]*scale
  return round>0?R.ColliderDesc.roundConvexHull(flat,round):R.ColliderDesc.convexHull(flat)
}
const millimetres=.001
/** Half its thinnest extent: the height of its middle when it lies flat. */
function flatHeight(spec:LooseSpec){
  if(spec.capsule)return spec.capsule[1]
  if(spec.disk)return spec.disk[0]
  if(spec.parts)return Math.min(...spec.parts.map(({shape:q})=>q.kind==='box'?Math.min(q.x,q.y,q.z):q.radius))
  const points=spec.mesh?pieces[spec.mesh].map(v=>v*millimetres):spec.hull??[]
  let least=Infinity
  for(let k=0;k<3;k++){
    let lo=Infinity,hi=-Infinity
    for(let i=k;i<points.length;i+=3){lo=Math.min(lo,points[i]);hi=Math.max(hi,points[i])}
    least=Math.min(least,(hi-lo)/2)
  }
  return least+(spec.round??0)
}

/** Eagle's lower stage, the ground and its rocks near each loose object,
 * the four boots and the loose objects themselves, under lunar gravity.
 * Without a landing site it is the launch pad: the same solver under the
 * Earth's gravity, with a level deck and the loads that men carry there. */
export class LooseWorld{
  readonly world:R.World
  readonly items=new Map<string,Item>()
  readonly patches:Patch[]=[]
  private boots:R.RigidBody[]=[]
  /** Boot collider handle to boot index. */
  private bootColliders=new Map<number,number>()
  private bootShapes:R.Collider[]=[]
  /** Each boot's velocity over this frame, m/s. */
  private bootSpeed=Array.from({length:bootCount},()=>new Vector3())
  private bootFrom:(Pose|undefined)[]=[]
  private bootTo:(Pose|undefined)[]=[]
  private chains=new Map<string,SectionChain>()
  private hoses=new Map<string,HoseChain>()
  /** The slack cords, tapes and straps. */
  readonly slack=new Slack({fixed:true,project:(p,r)=>this.offEagle(p,r)})
  private shells:{collider:R.Collider,middle:Vector3,reach:number,
    /** Planes it lies behind: four numbers each, the way out and how far along it that is. */
    planes:Float64Array}[]=[]
  private porch?:Solid
  private carry=0
  private paused=false
  private observers:((w:LooseWorld)=>void)[]=[]
  afterStep(read:(w:LooseWorld)=>void){
    this.observers.push(read)
  }
  private drawnPose=new WeakMap<Item,Matrix4>()
  private steps=0
  private frame=0
  /** Wall-clock milliseconds spent here in the last frame. */
  cost=0
  /** Parts of the last frame's cost: ground patches and the solver, ms. */
  readonly timing={ground:0,solver:0,steps:0}
  private spent=0
  private site?:{x:number,z:number,floor:number}
  /** Time since the hands were last read, s. */
  private since=0
  /** More time passed than the solver may follow in one frame. */
  private skipped=false
  /** The share of this frame's time that the solver follows. */
  private followed=1
  constructor(d?:State['descent'],deck=0){
    this.world=new R.World({x:0,y:-(d?MOON_G:EARTH_G),z:0})
    if(d)this.site={x:d.x,z:d.z,floor:d.floor}
    this.world.timestep=step
    // The 20 mm default prediction envelope spans a whole clip. A
    // rising handle must clear the open hook without a phantom impulse.
    this.world.integrationParameters.normalizedPredictionDistance=.001
    if(d)this.eagle(d)
    else this.world.createCollider(R.ColliderDesc.cuboid(...deckHalf).setTranslation(deckMiddle,deck-deckHalf[1],0)
      .setFriction(groundFriction).setCollisionGroups(fieldGroups))
    for(let i=0;i<bootCount;i++){
      const body=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setEnabled(false))
      const c=this.world.createCollider(R.ColliderDesc.roundCuboid(...bootHalf,bootRound)
        .setTranslation(...bootCentre).setFriction(groundFriction).setCollisionGroups(fieldGroups),body)
      this.bootColliders.set(c.handle,this.boots.length);this.boots.push(body);this.bootShapes.push(c)
    }
    // The first step builds the solver's structures and costs some 30 ms.
    // Take it now, while the moonwalk loads, not when a boot first nears.
    this.world.step()
  }
  // Record the legs exactly as lowerStage() draws them for the landed
  // stage, then place each convex piece in the frame of its mesh.
  private eagle(d:State['descent']){
    const recorder=new Frame(new Map())
    const drawn:{id:string,m:Matrix4}[]=[]
    recorder.draw=((id:string,m:Matrix4)=>{drawn.push({id,m:m.clone()})}) as Frame['draw']
    recorder.mode=3
    lowerStage(recorder,surfaceFrame(d.x,d.floor,d.z),2,0,true,d.impact)
    const parts:Record<string,(keyof typeof pieces)[]>={descent:['bell','body'],strut:['strut'],piston:['piston'],
      shoe:['shoe'],stair:['stair'],truss:['trussLeft','trussRight'],strutPair:['pairLeft','pairRight']}
    const body=this.world.createRigidBody(R.RigidBodyDesc.fixed())
    for(const {id,m} of drawn)for(const name of parts[id]??[]){
      const p=read(m,pose()),points=pieces[name]
      const desc=hullDesc(points,millimetres)
      if(!desc)continue
      const collider=this.world.createCollider(desc.setTranslation(p.p.x,p.p.y,p.p.z).setRotation(p.q).setFriction(partFriction).setCollisionGroups(fieldGroups),body)
      const middle=new Vector3(),corner=new Vector3()
      for(let i=0;i<points.length;i+=3)middle.add(corner.fromArray(points,i))
      middle.multiplyScalar(3/points.length)
      let reach=0
      for(let i=0;i<points.length;i+=3)reach=Math.max(reach,corner.fromArray(points,i).distanceTo(middle))
      const planes=new Float64Array(4*around.length),out=new Vector3()
      around.forEach((way,k)=>{
        out.copy(way).transformDirection(m)
        let most=-Infinity
        for(let i=0;i<points.length;i+=3)most=Math.max(most,corner.fromArray(points,i).multiplyScalar(millimetres).applyMatrix4(m).dot(out))
        planes.set([out.x,out.y,out.z,most],4*k)
      })
      this.shells.push({collider,middle:middle.multiplyScalar(millimetres).applyMatrix4(m),reach:reach*millimetres,planes})
    }
    const {porchWidth:w,porchDepth:l,porchY:y,porchZ:z}=access
    // Take the engine's first query now, while the moonwalk loads.
    this.offEagle(new Vector3(d.x,d.floor+1,d.z),.01)
    this.porch=locate({shape:{kind:'box',x:w/2,y:porchThick/2,z:l/2},at:new Matrix4().makeTranslation(0,y-porchThick/2,z-l/2)},surfaceFrame(d.x,d.floor,d.z))
    // The slack cords too: one over the porch, down along the ladder.
    const at=(height:number,out:number)=>new Vector3(0,height,z+out).applyMatrix4(surfaceFrame(d.x,d.floor,d.z))
    this.slack.rehearse(at(y+.3,-l),at(1,1),y+l,rehearsed)
  }
  /** Moves a point of a cord out of Eagle's lower stage. The collider has no openings.
   * Returns how far the point is clear of all of it. */
  private offEagle(at:Vector3,radius:number){
    let clear=Infinity
    for(const {collider,middle,reach,planes} of this.shells){
      let off=at.distanceTo(middle)-reach-radius
      // In front of any one of its planes it is at least that far away. The engine is asked
      // only about the part that is really close.
      if(off<=0)for(let i=0;i<planes.length;i+=4)
        off=Math.max(off,planes[i]*at.x+planes[i+1]*at.y+planes[i+2]*at.z-planes[i+3]-radius)
      if(off>0){clear=Math.min(clear,off);continue}
      const hit=collider.projectPoint(at,false)
      if(!hit){clear=0;continue}
      const out=surfaceNormal.set(at.x-hit.point.x,at.y-hit.point.y,at.z-hit.point.z),gap=out.length()
      if(gap<1e-7||!hit.isInside&&gap>=radius){clear=Math.min(clear,gap-radius);continue}
      at.addScaledVector(out,hit.isInside?-(1+radius/gap):(radius-gap)/gap)
      clear=0
    }
    if(this.porch){
      const gap=proximity(at,this.porch,surfaceNormal)
      if(gap<radius)at.addScaledVector(surfaceNormal,radius-gap)
      clear=Math.min(clear,gap-radius)
    }
    return Math.max(0,clear)
  }
  free(){this.world.free()}
  get pad(){return !this.site}
  /** Does this world stand on the same landing site? */
  sameSite(d?:State['descent']){
    if(!d||!this.site)return !d&&!this.site
    return d.x===this.site.x&&d.z===this.site.z&&d.floor===this.site.floor
  }
  /** After a seek or a load: every object goes back to its script. The
   * ground, the rocks and Eagle stay. */
  reset(){
    for(const item of this.items.values())this.remove(item)
    this.items.clear()
    for(const c of this.chains.values())c.free()
    this.chains.clear()
    for(const h of this.hoses.values())h.free()
    this.hoses.clear()
    for(const o of this.barriers.values()){
      this.world.removeRigidBody(o.body)
      if(o.bone)this.world.removeRigidBody(o.bone)
    }
    this.barriers.clear()
    this.slack.clear()
    this.carry=this.since=0
    this.bootFrom.fill(undefined);this.bootTo.fill(undefined)
  }
  begin(dt:number,unseen=false){
    this.observers.length=0
    this.frame++
    this.paused=dt===0
    this.spent=0
    this.skipped=dt>maxSteps*step
    this.followed=this.skipped?maxSteps*step/dt:1
    this.slack.begin(Math.min(dt,maxSteps*step),unseen)
    this.since+=Math.max(0,dt)
    this.carry=Math.min(this.carry+Math.max(0,dt),maxSteps*step)
    for(const item of this.items.values())item.seen=false
    for(const c of this.chains.values())c.seen=false
    for(const h of this.hoses.values())h.seen=false
  }
  private remove(item:Item){
    if(item.anchor)this.world.removeRigidBody(item.anchor.body)
    this.world.removeRigidBody(item.body)
  }
  /** The settled frame of the latest substep, also available to the
   * drawing pass after both hands and the whole assembly have moved. */
  pose(key:string){
    const item=this.items.get(key)
    if(!item)return
    const {p,q}=item.live?item.after:item.target
    return new Matrix4().makeRotationFromQuaternion(q).setPosition(p)
  }
  /** A flexible strap transmits tension but not thrust or torque. Keep
   * the joint when one end changes from a mount to a moving body. */
  tie(a:string,eye:Vector3,b:string,end:Vector3,length:number){
    const parent=this.items.get(a),child=this.items.get(b)
    if(!child||!parent||child.tether?.isValid())return
    const rope=R.JointData.rope(length,eye,end)
    child.tether=this.world.createImpulseJoint(rope,parent.body,child.body,true)
    parent.body.setAdditionalSolverIterations(6)
    child.body.setAdditionalSolverIterations(6)
  }
  /** A measured grip can either key the tool to the wrist or leave
   * a ring free to turn on its bar. Advance only the grip's anchor.
   * Removing the constraint preserves both velocities on release. */
  grip(key:string,g?:Grasp){
    const item=this.items.get(key)
    if(!item?.live)return
    const {body,anchor}=item
    if(anchor&&g?.hand===anchor.hand){
      read(g.at,anchor.to)
      return
    }
    if(anchor){
      this.world.removeRigidBody(anchor.body)
      item.anchor=undefined
    }
    if(!g)return
    const {hand,at,seat}=g
    const to=read(at,pose()),from=copyPose(pose(),to)
    from.p.copy(seat).applyQuaternion(item.after.q).add(item.after.p)
    from.q.copy(item.after.q)
    const palm=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(from.p.x,from.p.y,from.p.z).setRotation(from.q))
    if(g.pivot){
      for(const x of [-0.034,0.034]){
        const finger=new Vector3(x,0,0)
        const spring=R.JointData.spring(0,1600,14,finger,seat.clone().add(finger))
        this.world.createImpulseJoint(spring,palm,body,true)
      }
    }else{
      for(const axis of [new Vector3(0.036,0,0),new Vector3(0,0.036,0),new Vector3(0,0,0.036)]){
        for(const k of [-1,1]){
          const tip=axis.clone().multiplyScalar(k)
          const spring=R.JointData.spring(0,1400,25,tip,seat.clone().add(tip))
          this.world.createImpulseJoint(spring,palm,body,true)
        }
      }
    }
    body.setAdditionalSolverIterations(6)
    item.anchor={hand,from,to,body:palm}
    // Joint forces act in addition to contact. The other side of a
    // ring can still hit the palm, even before this grip opens.
  }
  /** Hang a load from a hand by one ball joint at the middle of its bar. `at` is
   * the bar in the hand, turned the way the load should face. `velocity` is the
   * hand's, for a load that starts or comes back after a jump in time: it then
   * hangs at rest under the hand. Passing the load to another hand only moves
   * `at`, so the load keeps its swing. */
  hang(s:Scripted,at:Matrix4,wrist:Wrist,velocity:Vector3){
    let item=this.items.get(s.key)
    const to=read(at,pose())
    if(item?.anchor&&(this.skipped||item.anchor.to.p.distanceTo(to.p)>handJump)){
      this.remove(item)
      this.items.delete(s.key)
      item=undefined
    }
    if(item?.anchor){
      item.seen=true
      copyPose(item.anchor.to,to)
      return
    }
    this.place({...s,frame:()=>at.clone(),initial:{center:new Vector3(),velocity,angular:new Vector3()}})
    item=this.items.get(s.key)!
    const palm=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(to.p.x,to.p.y,to.p.z).setRotation(to.q))
    const zero=new Vector3()
    this.world.createImpulseJoint(R.JointData.spherical(zero,zero),palm,item.body,true)
    item.body.setAdditionalSolverIterations(6)
    item.anchor={hand:0,from:copyPose(pose(),to),to,body:palm,wrist}
  }
  /** The free parts of a folding handle that hangs from `top`, the lower end of the part in
   * the hand. `start` is how it is when the other hand lets go. Returns how far each joint
   * has opened, or nothing if the hand has jumped, as after a jump in time. */
  dangle(key:string,spec:Folding,top:Matrix4,start:()=>{open:readonly number[],earlier:{top:Matrix4,open:readonly number[],dt:number}}){
    let c=this.chains.get(key)
    if(c&&(this.skipped||!c.follow(top,handJump))){
      c.free();this.chains.delete(key)
      return
    }
    if(!c){
      const {open,earlier}=start()
      this.chains.set(key,c=new SectionChain(this.world,spec,top,open,earlier))
    }
    // A screen faster than the crew's clock draws some of their steps twice. The joints must
    // not run on alone in the second picture, or the parts shake against the hand.
    if(!this.paused||!c.shown)c.shown={open:c.open(clampShare(this.carry/step)),caught:c.rigid}
    return {...c.shown,clear:()=>c!.clear()}
  }
  /** A hose between a man and his load. `shape` is how it hangs if it has just appeared.
   * It takes no part in the swing of the load. Read it with `hosePoints` after `end`. */
  trail(key:string,spec:HoseSpec,from:HoseEnd,load:string,socket:HoseEnd,shape:()=>Vector3[],velocity:Vector3){
    const old=this.hoses.get(key),body=this.items.get(load)?.body
    if(!body)return
    if(old?.load===body&&!this.skipped&&old.follow(from,handJump))return
    old?.free()
    this.hoses.set(key,new HoseChain(this.world,spec,from,body,socket,shape(),velocity))
  }
  hosePoints(key:string,links:number,ends:[Vector3,Vector3]){
    return this.hoses.get(key)?.points(links,clampShare(this.carry/step),ends)
  }
  /** A new hose starts from a calculated curve. Let it hang down before anybody sees it, with
   * everything else held where it is. */
  private settleHoses(){
    const hoses=[...this.hoses.values()],fresh=hoses.filter(h=>h.fresh)
    if(!fresh.length)return
    const moving=[...this.items.values()].map(i=>i.body).filter(b=>b.isDynamic()).map(body=>({body,v:body.linvel(),w:body.angvel()}))
    for(const {body} of moving)body.setBodyType(R.RigidBodyType.Fixed,false)
    let last=0,rising=false
    this.world.timestep=hoseStep
    for(let n=0;n<hoseSteps;n++){
      for(const h of hoses)h.lead(1,hoseStep)
      this.world.step()
      for(const h of hoses)h.read()
      const speed=Math.max(...fresh.map(h=>h.speed))
      if(speed>last){last=speed;rising=true;continue}
      if(rising&&last<hoseStill)break
      for(const h of fresh)h.stop()
      last=0;rising=false
    }
    this.world.timestep=step
    for(const {body,v,w} of moving){
      body.setBodyType(R.RigidBodyType.Dynamic,true)
      body.setLinvel(v,true);body.setAngvel(w,true)
    }
    for(const h of fresh)h.start()
  }
  /** Which way a hanging load is turned now, between the last two steps. */
  turned(key:string){
    const item=this.items.get(key)
    if(item?.live)return item.before.q.clone().slerp(item.after.q,Math.max(0,Math.min(1,this.carry/step)))
  }
  /** The torque of the grip on a hanging load for one step. */
  private resist({body,anchor}:Item){
    const {wrist,to}=anchor!
    body.wakeUp()
    const w=body.angvel(),r=body.rotation(),k=wrist!
    // Turn about the vertical only: gravity rights the load.
    const z=new Vector3(0,0,1).applyQuaternion(new Quaternion(r.x,r.y,r.z,r.w)),z0=new Vector3(0,0,1).applyQuaternion(to.q)
    const off=Math.atan2(z.z*z0.x-z.x*z0.z,z.x*z0.x+z.z*z0.z)
    const tip=Math.asin(clampShare(Math.abs(z.y)))*Math.sign(z.y),flat=Math.hypot(z.x,z.z)||1
    const back=k.stiff*Math.max(0,Math.abs(tip)-k.free)*Math.sign(tip)/flat
    // About the level axis across the bar, so as to bring the bar back towards level.
    body.applyTorqueImpulse({x:(back*z.z-k.friction*w.x)*step,y:(k.turn*off-k.friction*w.y)*step,z:(-back*z.x-k.friction*w.z)*step},true)
  }
  /** Match the pose visible to the fingers. The solver tracks the
   * velocity of the compound COM, which can differ from the reference
   * used by the hand constraint. */
  readFree(key:string,b:import('./handLoad.ts').HandLoad,take=false){
    const item=this.items.get(key)
    if(!item?.live)return false
    const at=this.drawn(item),body=item.body
    b.rotation.setFromRotationMatrix(at).normalize()
    b.center.copy(b.spec.com).applyMatrix4(at)
    const w=body.angvel(),v=body.linvel(),c=body.localCom()
    const offset=b.spec.com.clone().sub(new Vector3(c.x,c.y,c.z)).applyQuaternion(b.rotation)
    b.spin.set(w.x,w.y,w.z)
    b.velocity.set(v.x,v.y,v.z).add(offset.cross(b.spin).negate())
    if(take){
      this.releaseContacts(body)
      this.remove(item)
      this.items.delete(key)
      this.drawnPose.delete(item)
    }
    return true
  }
  /** Where to draw an object this frame. */
  place(s:Scripted):Matrix4{
    const t0=performance.now()
    let item=this.items.get(s.key)
    if(item?.live){
      const links=s.spec.links
      if(links&&item.spec.links!==links){
        for(let j=0;j<links.length;j++){
          const c=item.colliders[item.colliders.length-links.length+j]
          const z=locate(links[j])
          c.setTranslationWrtParent(z.center)
          c.setRotationWrtParent(z.rotation)
        }
        item.spec=s.spec
      }
      item.seen=true
      const frame=this.paused&&this.drawnPose.has(item)?this.drawnPose.get(item)!.clone():this.drawn(item)
      this.drawnPose.set(item,frame.clone())
      this.spent+=performance.now()-t0
      return frame
    }
    const at=s.frame(s.age)
    if(!item)item=this.add(s,at)
    item.seen=true
    item.script=s
    read(at,item.target)
    // Dynamic from release, even before any boot or rock touches it.
    // A time link may instead begin with an object already at rest.
    if(s.initial){
      const {center,velocity,angular}=s.initial
      const c=item.body.localCom()
      const from=new Vector3(c.x,c.y,c.z).sub(center).applyQuaternion(item.target.q)
      this.activate(item,item.target,angular.clone().cross(from).add(velocity),angular)
      this.drawnPose.set(item,at.clone())
    }
    this.spent+=performance.now()-t0
    return at
  }
  private add(s:Scripted,m:Matrix4){
    const p=read(m,pose())
    const desc=R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(p.p.x,p.p.y,p.p.z).setRotation(p.q)
      .setCcdEnabled(!!s.spec.ccd)
      .setSoftCcdPrediction(s.spec.ccd?(s.spec.links ? .001:prediction):0)
    const {spec}=s
    if(spec.inertia){
      const {mass,com,inertia}=spec.inertia
      desc.setAdditionalMassProperties(mass,com,inertia,new Quaternion())
    }
    const body=this.world.createRigidBody(desc)
    const descs=spec.parts?spec.parts.map(part=>{
      const {shape,center,rotation}=locate(part)
      return new R.ColliderDesc(rigid(shape)).setTranslation(center.x,center.y,center.z).setRotation(rotation)
    }):spec.disk?[R.ColliderDesc.roundCylinder(spec.disk[0]-spec.disk[2],spec.disk[1]-spec.disk[2],spec.disk[2])
        .setRotation(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/2))]
      :[spec.capsule?R.ColliderDesc.capsule(spec.capsule[0],spec.capsule[1]).setTranslation(spec.capsule[2],spec.capsule[3],spec.capsule[4])
      :spec.mesh?hullDesc(pieces[spec.mesh],millimetres,spec.round)!:hullDesc(spec.hull??[],1,spec.round)!]
    const colliders=descs.map(desc=>this.world.createCollider(desc.setMass(spec.inertia?0:spec.mass/descs.length).setCollisionGroups(fieldGroups).setFriction(spec.friction)
      .setRestitution(spec.restitution),body))
    const reach=spec.parts?.reduce((r,f)=>{
      const shape=locate(f)
      return Math.max(r,shape.reach+shape.center.distanceTo(spec.inertia?.com??new Vector3()))
    },0)??.47
    const item:Item={reach,key:s.key,spec,body,colliders,live:false,seen:true,before:copyPose(pose(),p),after:copyPose(pose(),p),
      target:copyPose(pose(),p),start:copyPose(pose(),p),forced:false,lift:flatHeight(spec),kicked:false}
    this.items.set(s.key,item)
    // Start the ground under where the script will set it down.
    this.need(new Vector3().setFromMatrixPosition(s.frame(s.age+settleAhead)))
    return item
  }
  /** Hand over to the solver where the kinematic body is now, with the
   * script's own velocity at this moment. */
  private wake(item:Item){
    const s=item.script!,t=item.body.translation(),r=item.body.rotation()
    const p:Pose={p:new Vector3(t.x,t.y,t.z),q:new Quaternion(r.x,r.y,r.z,r.w)}
    const now=read(s.frame(s.age),pose()),back=read(s.frame(s.age-sample),pose())
    const com=item.body.localCom()
    const centre=new Vector3(com.x,com.y,com.z)
    const a=centre.clone().applyQuaternion(now.q).add(now.p),b=centre.clone().applyQuaternion(back.q).add(back.p)
    const velocity=a.sub(b).divideScalar(sample)
    const turn=now.q.clone().multiply(back.q.clone().invert())
    if(turn.w<0)turn.set(-turn.x,-turn.y,-turn.z,-turn.w)
    const angle=2*Math.acos(Math.min(1,turn.w)),k=Math.sqrt(Math.max(0,1-turn.w*turn.w))
    const spin=k>1e-9?new Vector3(turn.x,turn.y,turn.z).multiplyScalar(angle/k/sample):new Vector3()
    if(s.spec.parts){
      // The resting pose at a time link may span a slope. Seat the
      // complete compound shape (including the lower edge of the
      // collar) before transferring ownership to the contact solver.
      const mat=new Matrix4().makeRotationFromQuaternion(p.q).setPosition(p.p)
      const seat=(x:Vector3,r=0)=>ground(x.x,x.z)-x.y+r
      let lift=0
      for(const part of s.spec.parts){
        const {shape,rotation,center}=locate(part,mat)
        if(shape.kind==='box'){
          for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1]){
            const c=new Vector3(i*shape.x,j*shape.y,k*shape.z).applyQuaternion(rotation).add(center)
            lift=Math.max(lift,seat(c))
          }
        }else{
          for(const i of [-1,1]){
            const c=new Vector3(0,i*shape.half,0).applyQuaternion(rotation).add(center)
            lift=Math.max(lift,seat(c,shape.radius))
          }
        }
      }
      // Allow 2 mm for the heightfield triangles spanning fine relief.
      if(lift>0)p.p.y+=lift+.002
    }
    this.activate(item,p,velocity,spin)
  }
  private activate(item:Item,p:Pose,velocity:Vector3,spin:Vector3){
    this.ground(p.p.x,p.p.z,true)
    const {body}=item
    body.setBodyType(R.RigidBodyType.Dynamic,true)
    body.setTranslation(p.p,true);body.setRotation(p.q,true)
    body.setLinvel(velocity,true);body.setAngvel(spin,true)
    copyPose(item.before,p);copyPose(item.after,p)
    // A retained tool already stops the skinned fingers in the rig.
    // At release the same links also carry momentum in the shared world.
    for(const collider of item.colliders)collider.setCollisionGroups(hardwareGroups)
    item.live=true
  }
  private drawn(item:Item){
    // end() already integrated through the previous batch of ticks.
    // A full batch in the accumulator must never extrapolate through a
    // contact or add another display frame of flight at low frame rates.
    const alpha=Math.max(0,Math.min(1,this.carry/step))
    const p=item.before.p.clone().lerp(item.after.p,alpha)
    const q=item.before.q.clone().slerp(item.after.q,alpha)
    return new Matrix4().makeRotationFromQuaternion(q).setPosition(p)
  }
  /** Make sure the ground under this point exists, now if `now`. */
  private need(p:Vector3){
    if(!this.site)return
    for(const patch of this.patches)if(Math.abs(p.x-patch.x)<patchSize/2-patchMargin&&Math.abs(p.z-patch.z)<patchSize/2-patchMargin){
      patch.used=this.frame
      return patch
    }
    if(this.patches.length>=patchLimit){
      const oldest=this.patches.reduce((a,b)=>b.used<a.used?b:a)
      if(oldest.used<this.frame-1){
        if(oldest.body)this.world.removeRigidBody(oldest.body)
        this.patches.splice(this.patches.indexOf(oldest),1)
      }
    }
    const patch:Patch={x:Math.round(p.x),z:Math.round(p.z),heights:new Float32Array(patchSamples*patchSamples),filled:0,used:this.frame}
    this.patches.push(patch)
    return patch
  }
  private ground(x:number,z:number,now:boolean){
    const patch=this.need(new Vector3(x,0,z))
    if(now&&patch)this.fill(patch,patchSamples)
  }
  private fill(patch:Patch,rows:number){
    if(patch.filled>=patchSamples)return
    const n=patchSamples,x0=patch.x-patchSize/2,z0=patch.z-patchSize/2
    // Rapier stores the heights column-major: index = x sample · n + z sample.
    for(const end=Math.min(n,patch.filled+rows);patch.filled<end;patch.filled++){
      const i=patch.filled
      for(let j=0;j<n;j++)patch.heights[i*n+j]=ground(x0+i*patchSpacing,z0+j*patchSpacing)
    }
    if(patch.filled<n)return
    const body=patch.body=this.world.createRigidBody(R.RigidBodyDesc.fixed())
    // Without the internal-edge fix a sliding object catches on the
    // edges between triangles and stops dead.
    this.world.createCollider(R.ColliderDesc.heightfield(n-1,n-1,patch.heights,{x:patchSize,y:1,z:patchSize},R.HeightFieldFlags.FIX_INTERNAL_EDGES)
      .setTranslation(patch.x,0,patch.z).setFriction(groundFriction).setCollisionGroups(fieldGroups),body)
    // The rocks on it, as the convex hulls of their drawn triangles.
    const reach=patchSize/2
    for(const stone of lunarSurface().nearby(patch.x,patch.z,reach*Math.SQRT2)){
      if(Math.abs(stone.x-patch.x)>reach+stone.radius||Math.abs(stone.z-patch.z)>reach+stone.radius)continue
      const flat=facets(stone).vertices.flatMap(v=>[v.x,v.y,v.z])
      const desc=R.ColliderDesc.convexHull(new Float32Array(flat))
      if(desc)this.world.createCollider(desc.setFriction(groundFriction).setCollisionGroups(fieldGroups),body)
    }
  }
  /** The same sleeves, packs, camera and fixtures used for a held
   * object must still be there just after the fingers open. Only put
   * fixtures in the broad phase near dynamic loads. Never collide a
   * loose body with the kinematic copy of its own shape. */
  private barriers=new Map<string,{body:R.RigidBody,from:Solid,to:Solid,frame:number,bone?:R.RigidBody}>()
  private releaseContacts(body:R.RigidBody){
    // A removed or relocated support cannot wake its resting load in
    // a subsequent collision. Wake only the island it is touching.
    for(let i=0;i<body.numColliders();i++)this.world.contactPairsWith(body.collider(i),other=>{
      const load=other.parent()
      if(load?.isDynamic()&&load.isSleeping())load.wakeUp()
    })
  }
  private workspace(parts:readonly Barrier[]){
    const moving:{center:R.Vector,reach:number}[]=[]
    for(const item of this.items.values())if(item.live){
      const {body}=item
      const center=body.worldCom()
      const velocity=body.linvel()
      const reach=item.reach+.083+Math.min(.4,Math.hypot(velocity.x,velocity.y,velocity.z)*this.carry)
      moving.push({center,reach})
    }
    for(const c of this.chains.values())moving.push({center:c.middle,reach:c.reach})
    for(const h of this.hoses.values())moving.push({center:h.middle,reach:h.reach})
    let approach=false
    const include=(b:Barrier,finger=false)=>{
      const pad=finger||!!b.cloth
      const to=b.shape
      const old=this.barriers.get(b.name)
      const radius=to.reach+Math.min(.218,b.travel)+(old?.061:0)
      if(!moving.some(({center,reach})=>to.center.distanceToSquared(center)<(radius+reach)**2))return
      const from=b.prior&&b.travel<.2?b.prior:to
      approach||=b.travel>1e-5||from.rotation.angleTo(to.rotation)>1e-4
      if(old){
        old.frame=this.frame
        old.from=old.to
        if(old.from.center.distanceToSquared(to.center)>.20**2){
          this.releaseContacts(old.body)
          old.from=to
          old.body.setTranslation(to.center,false)
          old.body.setRotation(to.rotation,false)
          old.bone?.setTranslation(to.center,true)
        }
        if(!sameShape(old.to.shape,to.shape))old.body.collider(0).setShape(rigid(to.shape))
        old.to=to
      }else{
        const type=pad?R.RigidBodyDesc.dynamic().setGravityScale(0):R.RigidBodyDesc.kinematicPositionBased()
        const body=this.world.createRigidBody(type
          .setTranslation(from.center.x,from.center.y,from.center.z).setRotation(from.rotation))
        const desc=new R.ColliderDesc(rigid(to.shape)).setFriction(partFriction)
        desc.setCollisionGroups(finger?gloveGroups:b.hoses?bodyGroups:fieldGroups)
        if(pad)desc.setMass(b.cloth?.mass??padMass)
        this.world.createCollider(desc,body)
        let bone:R.RigidBody|undefined
        if(pad){
          body.setAdditionalSolverIterations(7)
          bone=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
            .setTranslation(from.center.x,from.center.y,from.center.z))
          const z=new Vector3()
          this.world.createImpulseJoint(R.JointData.rope(b.cloth?.give??padTravel,z,z),bone,body,true)
        }
        this.barriers.set(b.name,{body,from,to,frame:this.frame,bone})
        approach=true
      }
    }
    if(moving.length)for(const b of parts){
      if(this.items.get(b.owner)?.live)continue
      if(!b.detail){include(b);continue}
      if(!moving.some(({center,reach})=>b.shape.center.distanceToSquared(center)<(reach+.23)**2))continue
      b.detail().forEach((shape,i)=>{
        const name=b.name+' pad '+i
        const prior=this.barriers.get(name)?.to
        include({...b,name,prior,shape:transportAxis(shape,prior),travel:prior?.center.distanceTo(shape.center)??0},i>=heel.length)
      })
    }
    for(const [key,o] of this.barriers)if(o.frame!==this.frame){
      this.releaseContacts(o.body)
      this.world.removeRigidBody(o.body)
      if(o.bone)this.world.removeRigidBody(o.bone)
      this.barriers.delete(key)
    }
    return approach
  }
  /** Step the world with the boots as drawn this frame. */
  end(soles:readonly (Matrix4|undefined)[],parts:readonly Barrier[]=[]){
    this.advance(soles,parts)
    for(const read of this.observers)read(this)
    this.observers.length=0
  }
  private advance(soles:readonly (Matrix4|undefined)[],parts:readonly Barrier[]){
    const t0=performance.now()
    for(const [key,item] of this.items)if(!item.seen){
      this.releaseContacts(item.body)
      this.remove(item)
      this.items.delete(key)
    }
    let building:Patch|undefined
    for(const item of this.items.values())if(item.live){
      const p=item.body.translation(),patch=this.need(new Vector3(p.x,p.y,p.z))
      // First the ground of what moves.
      if(patch&&patch.filled<patchSamples&&!item.body.isSleeping())building??=patch
    }
    for(const [key,c] of this.chains){
      if(!c.seen){c.free();this.chains.delete(key);continue}
      const p=c.end
      this.need(new Vector3(p.x,p.y,p.z))
    }
    const t1=performance.now()
    building??=this.patches.find(p=>p.filled<patchSamples)
    let count=Math.floor(this.carry/step+1e-9)
    if(building)this.fill(building,rowsPerFrame*Math.max(1,Math.ceil(count/usualSteps)))
    this.timing.ground=performance.now()-t1
    for(let i=0;i<bootCount;i++){
      const sole=soles[i],body=this.boots[i]
      this.bootFrom[i]=this.bootTo[i]
      if(!sole){
        if(body.isEnabled())body.setEnabled(false)
        this.bootTo[i]=undefined
        continue
      }
      const to=read(sole,pose())
      this.bootTo[i]=to
      if(!body.isEnabled()||!this.bootFrom[i]){
        body.setEnabled(true)
        body.setTranslation(to.p,true);body.setRotation(to.q,true)
        this.bootFrom[i]=to
      }else if(this.skipped){
        // In a time lapse the solver follows the end of the frame only. Over the whole way in that
        // time the boot would be many times too fast, and throw what it meets metres high.
        const from=copyPose(pose(),to),was=this.bootFrom[i]!
        from.p.lerp(was.p,this.followed);from.q.slerp(was.q,this.followed)
        body.setTranslation(from.p,true);body.setRotation(from.q,true)
        this.bootFrom[i]=from
      }
    }
    for(const [key,h] of this.hoses)if(!h.seen){h.free();this.hoses.delete(key)}
    this.timing.solver=0
    // Nothing to solve: no body awake and no boot near any object. Keep
    // the clock and the poses, skip the solver. This is most frames.
    const moving=this.workspace(parts)
    if(count&&!moving&&!this.chains.size&&!this.busy()){
      for(let i=0;i<bootCount;i++){
        const to=this.bootTo[i]
        if(to){this.boots[i].setTranslation(to.p,false);this.boots[i].setRotation(to.q,false)}
      }
      for(const item of this.items.values())if(!item.live){
        item.body.setTranslation(item.target.p,false);item.body.setRotation(item.target.q,false)
        copyPose(item.start,item.target)
      }
      this.carry-=count*step
      count=0
      this.since=0
    }
    for(let i=0;i<bootCount;i++){
      const from=this.bootFrom[i],to=this.bootTo[i]
      if(from&&to&&count)this.bootSpeed[i].copy(to.p).sub(from.p).divideScalar(count*step)
      else this.bootSpeed[i].set(0,0,0)
    }
    this.settleHoses()
    const p=new Vector3(),q=new Quaternion()
    const previous=new Vector3(),rotation=new Quaternion()
    // On the Moon each frame's motion is spread over its whole steps. A load
    // on a joint feels that: at 60 frames a second a frame has one to three steps,
    // and the hand would jerk. At the pad each step takes the hand's place at its own time.
    const behind=this.carry
    for(let n=0;n<count;n++){
      const u=this.site?(n+1)/count:clampShare(1-(behind-(n+1)*step)/this.since)
      for(const {anchor} of this.items.values())if(anchor){
        const {body,from,to}=anchor
        body.setNextKinematicTranslation(p.copy(from.p).lerp(to.p,u))
        body.setNextKinematicRotation(q.copy(from.q).slerp(to.q,u))
      }
      for(const {body,from,to,bone} of this.barriers.values()){
        p.copy(from.center).lerp(to.center,u)
        q.copy(from.rotation).slerp(to.rotation,u)
        if(bone){
          bone.setNextKinematicTranslation(p)
          // A driven digit has finite inertia. Opposed fingers can yield
          // and flatten around a wire instead of acting as two infinitely
          // heavy wedges. Follow the skinned link's motion, correct residual
          // compression with a damped pad and leave impacts to the solver.
          const k=padGain/step
          const actual=body.translation()
          const delta=previous.copy(from.center).lerp(to.center,n/count)
          delta.set(delta.x-actual.x,delta.y-actual.y,delta.z-actual.z)
          delta.multiplyScalar(k).clampLength(0,returnSpeed)
          p.subVectors(to.center,from.center).divideScalar(count*step).add(delta)
          body.setLinvel(p,true)
          const r=body.rotation()
          q.multiply(rotation.set(-r.x,-r.y,-r.z,r.w)).normalize()
          const angle=2*Math.acos(Math.min(1,Math.abs(q.w)))
          p.set(q.x,q.y,q.z).setLength((q.w<0?-1:1)*Math.min(46,angle/step))
          body.setAngvel(p,true)
        }else{
          body.setNextKinematicTranslation(p)
          body.setNextKinematicRotation(q)
        }
      }
      for(let i=0;i<bootCount;i++){
        const from=this.bootFrom[i],to=this.bootTo[i]
        if(!from||!to)continue
        this.boots[i].setNextKinematicTranslation(p.copy(from.p).lerp(to.p,u))
        this.boots[i].setNextKinematicRotation(q.copy(from.q).slerp(to.q,u))
      }
      for(const item of this.items.values())if(!item.live&&!(item.start.p.equals(item.target.p)&&item.start.q.equals(item.target.q))){
        item.body.setNextKinematicTranslation(p.copy(item.start.p).lerp(item.target.p,u))
        item.body.setNextKinematicRotation(q.copy(item.start.q).slerp(item.target.q,u))
      }
      for(const item of this.items.values())if(item.live){
        copyPose(item.before,item.after)
        if(!item.body.isSleeping())item.fall=item.body.linvel().y
        else item.fall=undefined
      }
      for(const item of this.items.values())if(item.anchor?.wrist)this.resist(item)
      // The hand at its own time, as at the pad: a joint would feel anything else as a jerk.
      for(const c of this.chains.values())c.lead(clampShare(1-(behind-(n+1)*step)/this.since),step)
      for(const h of this.hoses.values())h.lead(u,step)
      const t2=performance.now()
      this.world.step()
      for(const c of this.chains.values())c.read()
      for(const h of this.hoses.values())h.read()
      this.timing.solver+=performance.now()-t2
      this.steps++
      // Hand over within the step a boot or a live object first meets it.
      for(const item of this.items.values()){
        if(!item.live&&!this.unheld(item))continue
        const met=this.touching(item)
        if(!item.live&&(item.forced||met.approach||met.body))this.wake(item)
        if(item.live&&met.boot>=0&&!item.kicked)this.kick(item,this.bootSpeed[met.boot])
        item.kicked=met.boot>=0
      }
      for(const item of this.items.values())if(item.live&&!item.body.isSleeping()){
        if(item.spec.soft)this.yieldTo(item,item.spec.soft)
        this.soilLoss(item)
        this.surface(item)
      }
      for(const item of this.items.values())if(item.live){
        const t=item.body.translation(),r=item.body.rotation()
        // Never let a solver failure carry a broken pose into the scene.
        if(!(Number.isFinite(t.x+t.y+t.z+r.x+r.y+r.z+r.w))){
          item.body.setTranslation(item.before.p,false);item.body.setRotation(item.before.q,false)
          item.body.setLinvel({x:0,y:0,z:0},false);item.body.setAngvel({x:0,y:0,z:0},false)
          continue
        }
        item.after.p.set(t.x,t.y,t.z);item.after.q.set(r.x,r.y,r.z,r.w)
      }
    }
    this.carry-=count*step
    if(count){
      for(const {anchor} of this.items.values())if(anchor)copyPose(anchor.from,anchor.to)
      for(const c of this.chains.values())c.done()
      for(const h of this.hoses.values())h.done()
      this.since=0
    }
    this.timing.steps=count
    for(const item of this.items.values())if(!item.live)copyPose(item.start,item.target)
    this.cost=this.spent+performance.now()-t0
  }
  /** A scripted object hands over when a boot comes within `touch` of it
   * or a live object runs into it. Live ones report the boot for a kick. */
  private touching(item:Item){
    const met={boot:-1,body:false,approach:false}
    // A boot about to touch: the solver must have the object before the
    // boot is inside it. Boots near enough are tested shape against shape.
    const at=item.body.translation()
    for(let i=0;i<bootCount;i++){
      const to=this.bootTo[i]
      if(!to||(to.p.x-at.x)**2+(to.p.z-at.z)**2>bootReach*bootReach)continue
      for(const c of item.colliders){
        const hit=c.contactCollider(this.bootShapes[i],touch)
        if(!hit)continue
        met.approach=true
        // Wake in advance, but never impart a kick across a 4 cm air gap.
        if(hit.distance>.002)continue
        if(met.boot<0||this.bootSpeed[i].lengthSq()>this.bootSpeed[met.boot].lengthSq())met.boot=i
      }
    }
    // A live object running into it: pairs the broad phase already holds.
    for(const c of item.colliders)this.world.contactPairsWith(c,other=>{
      if(met.body||this.bootColliders.has(other.handle)||!other.parent()?.isDynamic())return
      this.world.contactPair(c,other,manifold=>{
        for(let i=0;i<manifold.numContacts();i++)if(manifold.contactDist(i)<=touch)met.body=true
      })
    })
    return met
  }
  /** A boot is far heavier than any loose object: whatever the solver
   * makes of a glancing contact with a thin or rounded edge, the object
   * leaves the blow at least at the boot's own speed along the ground,
   * more by its restitution. The solver carries it on from there. */
  private kick(item:Item,boot:Vector3){
    const along=Math.hypot(boot.x,boot.z)
    if(along<kickSpeed)return
    const v=item.body.linvel(),k=1+item.spec.restitution
    const now=(v.x*boot.x+v.z*boot.z)/along
    if(now>=k*along)return
    const add=k*along-now
    const x=v.x+add*boot.x/along,z=v.z+add*boot.z/along
    const p=item.body.translation(),r=.045
    const slope=(ground(p.x+x*r/along,p.z+z*r/along)-ground(p.x-x*r/along,p.z-z*r/along))/(2*r)
    // A toe pushing uphill imparts velocity along the soil tangent.
    const y=p.y-ground(p.x,p.z)<.03?Math.max(v.y,along*slope,boot.y):v.y
    item.body.setLinvel({x,y,z},true)
  }
  /** A soft object gives under a blow: it takes up the boot's speed only
   * to the point where its contents stop it, and it is not thrown up.
   * Falling is left alone. */
  private yieldTo({body,colliders,spec,kicked}:Item,soft:number){
    let underLoad=kicked,grounded=false
    for(const c of colliders)this.world.contactPairsWith(c,other=>{
      this.world.contactPair(c,other,manifold=>{
        for(let j=0;j<manifold.numContacts();j++)if(manifold.contactDist(j)<.001){
          underLoad=true
          if(other.parent()?.isFixed())grounded=true
          break
        }
      })
    })
    if(!underLoad)return
    const v=body.linvel(),w=body.angvel()
    const across=Math.hypot(v.x,v.z),k=Math.min(1/(1+step*(spec.damping??0)),soft/across)
    // The bag compresses against the soil. Do not convert a horizontal
    // tumbling impulse into a rebound of the full rigid hull.
    const y=Math.min(v.y,grounded&&!kicked?0:soft*rise)
    if(k<1||v.y!==y)body.setLinvel({x:v.x*k,y,z:v.z*k},false)
    const turn=Math.hypot(w.x,w.y,w.z),limit=soft/softRadius
    const loss=Math.min(1/(1+step*(spec.spin??0)),limit/turn)
    if(loss<1)body.setAngvel({x:w.x*loss,y:w.y*loss,z:w.z*loss},false)
  }
  /** Is there anything for the solver to do this frame? */
  private busy(){
    for(const item of this.items.values()){
      if(item.live?!item.body.isSleeping():item.forced)return true
      const p=item.live?item.body.translation():item.target.p
      for(const to of this.bootTo)if(to&&(to.p.x-p.x)**2+(to.p.y-p.y)**2+(to.p.z-p.z)**2<nearBoot*nearBoot)return true
    }
    return false
  }
  /** Yield of the soft upper soil. Estimate the impulse per unit
   * mass from the vertical velocity change during actual heightfield
   * contact. A corner digging into dust loses both spin and translation.
   * The loss coefficient (s/m) is an estimate. No damping in free fall.
   * Apollo 11 Preliminary Science Report, NASA SP-214, soil mechanics. */
  private soilLoss({body,colliders,fall}:Item){
    if(fall==null||fall>-.072)return
    const impact=body.linvel().y-fall
    if(impact<.05)return
    let touched=false
    for(const c of colliders)this.world.contactPairsWith(c,ground=>{
      if(ground.shapeType()!==R.ShapeType.HeightField)return
      this.world.contactPair(c,ground,manifold=>{
        for(let i=0;i<manifold.numContacts();i++)if(manifold.contactDist(i)<.001)touched=true
      })
    })
    if(!touched)return
    const yieldRate=1/(1+0.72*impact)
    const v=body.linvel(),w=body.angvel()
    body.setLinvel({x:v.x*yieldRate,y:v.y*yieldRate,z:v.z*yieldRate},false)
    body.setAngvel({x:w.x*yieldRate,y:w.y*yieldRate,z:w.z*yieldRate},false)
  }
  /** A boot can press a small part through the heightfield. Bring it
   * back up to the surface if the centre has been forced below it. */
  private surface(item:Item){
    if(!this.site)return
    const c=item.body.worldCom(),floor=ground(c.x,c.z)
    if(c.y>floor-sinkLimit)return
    const t=item.body.translation()
    item.body.setTranslation({x:t.x,y:t.y+floor+item.lift-c.y,z:t.z},true)
    const v=item.body.linvel()
    item.body.setLinvel({x:v.x,y:Math.max(0,v.y),z:v.z},true)
  }
  /** The script no longer holds it fast (in the soil, in a hand). */
  private unheld(item:Item){
    return !!item.script&&item.script.age>=(item.script.from??-Infinity)
  }
  /** Hand an object over at the next step, as if touched. */
  release(key:string){
    const item=this.items.get(key)
    if(item)item.forced=true
  }
  /** For tests and diagnostics. */
  stats(){
    let live=0,asleep=0
    for(const item of this.items.values())if(item.live){live++;if(item.body.isSleeping())asleep++}
    return {items:this.items.size,live,asleep,patches:this.patches.length,steps:this.steps,cost:this.cost}
  }
}
