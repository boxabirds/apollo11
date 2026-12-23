import * as R from '@dimforge/rapier3d-compat'
import {Matrix4,Quaternion,Vector3} from 'three'

/** One part of a folding handle, in the frame of its lower end: +Y runs up to the joint above it. */
export type Section={
  /** From its lower end to the joint above, m. */
  length:number,radius:number,mass:number
  /** A ring at the lower end in place of a tube: half its thickness and its radius, m. */
  ring?:readonly [number,number]}
/** How a joint moves: dry friction, N·m, and drag, N·m·s. It catches this far from straight, rad. */
export type JointWear={dry:number,drag:number,catches:number,/** A spring that opens it, N·m. */ spring?:number}
export type Folding={sections:readonly Section[],offset:number,wear:JointWear,
  /** How far a joint opens before its stop, as a share of a half turn. 1 if not given: straight. */
  stop?:number}

// Bodies of equipment meet the suits, the pocket, the soil and one another.
const own=0x0004,peers=0x0020
const apartGroups=((own|peers)<<16)|peers,freeGroups=((own|peers)<<16)|peers|0x0001
const seated=.0015 // rad of play in a joint that has caught
const seating=.6 // rad/s, how fast a joint that has caught is drawn home. An estimate.
const slowTurn=.15 // rad/s, below which dry friction fades so that it cannot reverse a turn
const iterations=8
const quarter=Math.PI/2
const about=(a:number)=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),a)
const side=(i:number)=>i%2?-1:1
// Each body is turned a quarter about its pin from its neighbour, so that folded and
// straight lie a quarter to either side of zero and the angle never wraps.
const bias=(i:number)=>i%2?quarter:0

/** The frames of all the parts below `top`, whose origin is its lower end. 0 is folded and 1 straight. */
export function unfolded(top:Matrix4,open:readonly number[],{sections,offset}:Folding){
  const out:Matrix4[]=[]
  let at=top
  sections.forEach(({length},i)=>{
    const h=side(i)*offset
    at=at.clone().multiply(new Matrix4().makeTranslation(0,0,h)).multiply(new Matrix4().makeRotationX(-side(i)*Math.PI*(1-open[i])))
      .multiply(new Matrix4().makeTranslation(0,-length,-h))
    out.push(at)
  })
  return out
}
type Pose={p:Vector3,q:Quaternion}
const read=(m:Matrix4):Pose=>({p:new Vector3().setFromMatrixPosition(m),q:new Quaternion().setFromRotationMatrix(m)})

/** The free parts of a folding handle that hangs from a hand. Nothing drives a joint:
 * the parts fall, swing and are stopped, and a joint that comes straight stays so. */
export class SectionChain{
  private bodies:R.RigidBody[]=[]
  private colliders:R.Collider[]=[]
  private joints:R.RevoluteImpulseJoint[]=[]
  private top:R.RigidBody
  private from:Pose
  private to:Pose
  private before:number[]
  private after:number[]
  readonly caught:boolean[]
  /** Play left in each joint that has caught, rad. */
  private play:number[]=[]
  seen=true
  /** As last drawn. */
  shown?:{open:readonly number[],caught:boolean}
  /** `earlier` is the handle `dt` before, which gives each part its speed. */
  constructor(private world:R.World,private spec:Folding,top:Matrix4,open:readonly number[],earlier:{top:Matrix4,open:readonly number[],dt:number}){
    this.from=read(top);this.to=read(top)
    this.before=[...open];this.after=[...open];this.caught=open.map(()=>false)
    const body=(d:R.RigidBodyDesc,{p,q}:Pose)=>world.createRigidBody(d.setTranslation(p.x,p.y,p.z).setRotation(q))
    this.top=body(R.RigidBodyDesc.kinematicPositionBased(),this.to)
    const now=unfolded(top,open,spec).map(read),past=unfolded(earlier.top,earlier.open,spec).map(read)
    spec.sections.forEach(({length,radius,mass,ring},i)=>{
      const turn=about(bias(i+1)),back=about(-bias(i+1)),{p,q}=now[i]
      const b=body(R.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setAdditionalSolverIterations(iterations),{p,q:q.clone().multiply(turn)})
      const middle=new Vector3(0,ring?0:length/2,0).applyQuaternion(back)
      const shape=(ring?R.ColliderDesc.cylinder(...ring):R.ColliderDesc.capsule(length/2-radius,radius))
        .setTranslation(middle.x,middle.y,middle.z).setRotation(ring?about(quarter-bias(i+1)):back)
        .setMass(mass).setFriction(.4).setRestitution(0).setCollisionGroups(apartGroups)
      this.colliders.push(world.createCollider(shape,b))
      if(earlier.dt>0){
        const spin=q.clone().multiply(past[i].q.clone().invert())
        if(spin.w<0)spin.set(-spin.x,-spin.y,-spin.z,-spin.w)
        const s=Math.hypot(spin.x,spin.y,spin.z),w=new Vector3(spin.x,spin.y,spin.z).multiplyScalar(s>1e-9?2*Math.atan2(s,spin.w)/s/earlier.dt:0)
        const c=b.worldCom(),v=p.clone().sub(past[i].p).divideScalar(earlier.dt).add(w.clone().cross(new Vector3(c.x,c.y,c.z).sub(p)))
        b.setLinvel(v,true);b.setAngvel(w,true)
      }
      const above=i?this.bodies[i-1]:this.top,h=side(i)*spec.offset
      const joint=R.JointData.revolute(new Vector3(0,0,h).applyQuaternion(about(-bias(i))),
        new Vector3(0,length,h).applyQuaternion(back),new Vector3(1,0,0))
      joint.limitsEnabled=true;joint.limits=this.range(i,0,this.stop)
      const j=world.createImpulseJoint(joint,above,b,true) as R.RevoluteImpulseJoint
      j.setContactsEnabled(false)
      this.bodies.push(b);this.joints.push(j)
    })
  }
  private get stop(){return this.spec.stop??1}
  /** The turn of a joint while it is open from one share to another, rad. */
  private range(i:number,least:number,most:number):[number,number]{
    const a=side(i)*(least-.5)*Math.PI,b=side(i)*(most-.5)*Math.PI
    return [Math.min(a,b),Math.max(a,b)]
  }
  free(){for(const b of [...this.bodies,this.top])this.world.removeRigidBody(b)}
  follow(top:Matrix4,jump:number){
    const to=read(top)
    if(to.p.distanceTo(this.to.p)>jump)return false
    this.to=to
    return this.seen=true
  }
  /** Until the hand that let go is clear of them, the parts are still between its fingers. */
  clear(){for(const c of this.colliders)c.setCollisionGroups(freeGroups)}
  /** Before a step: the hand at this share of the frame, and the friction of the joints. */
  lead(u:number,step:number){
    this.top.setNextKinematicTranslation(this.from.p.clone().lerp(this.to.p,u))
    this.top.setNextKinematicRotation(this.from.q.clone().slerp(this.to.q,u))
    const {dry,drag,spring=0}=this.spec.wear
    this.joints.forEach((joint,i)=>{
      if(this.caught[i]){
        if(this.play[i]===seated)return
        this.play[i]=Math.max(seated,this.play[i]-seating*step)
        joint.setLimits(...this.range(i,this.stop-this.play[i]/Math.PI,this.stop))
        return
      }
      const above=i?this.bodies[i-1]:this.top,b=this.bodies[i],r=above.rotation()
      const pin=new Vector3(1,0,0).applyQuaternion(new Quaternion(r.x,r.y,r.z,r.w))
      const rate=pin.dot(b.angvel())-pin.dot(above.angvel())
      const push=pin.multiplyScalar((side(i)*spring-dry*Math.tanh(rate/slowTurn)-drag*rate)*step)
      b.applyTorqueImpulse(push,true)
      if(i)above.applyTorqueImpulse(push.negate(),true)
    })
  }
  read(){
    this.before=this.after
    this.after=this.bodies.map((b,i)=>{
      const a=(i?this.bodies[i-1]:this.top).rotation(),c=b.rotation()
      const d=new Quaternion(a.x,a.y,a.z,a.w).invert().multiply(new Quaternion(c.x,c.y,c.z,c.w))
      const turn=2*Math.atan2(d.x*Math.sign(d.w||1),Math.abs(d.w))
      const q=Math.max(0,Math.min(this.stop,side(i)*turn/Math.PI+.5))
      if(!this.caught[i]&&(this.stop-q)*Math.PI<this.spec.wear.catches){
        this.caught[i]=true
        this.play[i]=(this.stop-q)*Math.PI
      }
      return q
    })
  }
  /** Every joint has caught, and has come to rest against its stop. */
  get rigid(){return this.caught.every(Boolean)&&[...this.before,...this.after].every(q=>(this.stop-q)*Math.PI<2*seated)}
  done(){this.from=this.to}
  open(share:number){return this.before.map((q,i)=>q+(this.after[i]-q)*share)}
  get middle(){return this.bodies[this.bodies.length>>1].translation()}
  get reach(){return this.spec.sections.reduce((sum,s)=>sum+s.length,0)}
  /** The lowest part, for the ground under it. */
  get end(){return this.bodies.at(-1)!.translation()}
}
