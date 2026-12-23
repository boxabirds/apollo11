import * as R from '@dimforge/rapier3d-compat'
import {CatmullRomCurve3,Quaternion,Vector3} from 'three'

/** What a hose is: metres, and kg for one metre. */
export type HoseSpec={length:number,radius:number,weight:number}
/** An end of a hose: its place, and the way the hose runs there, from the chest towards the case. */
export type HoseEnd={at:Vector3,way:Vector3}

// A corrugated hose as a chain of capsules on ball joints. At each joint a soft spring
// holds the next link in line, which is the stiffness of the hose. Estimates.
const count=12
const lever=.1,stiffness=120,stiffDamping=3 // m, N/m and N·s/m of that spring
const drag=1.2,turnDrag=6 // 1/s
const slip=.15 // friction of the hose on cloth
const iterations=8
// It meets the men who carry (0x10) and the cases (0x08), and no other hose. The two links at
// the chest start inside the outline of the man, and the last two inside that of the case.
const own=0x0004,men=0x0010,cases=0x0008
const groups=(i:number)=>(own<<16)|men|(i<2||i>count-3?0:cases)
const up=new Vector3(0,1,0),along=(d:Vector3)=>new Quaternion().setFromUnitVectors(up,d.clone().normalize())
const copy=(e:HoseEnd):HoseEnd=>({at:e.at.clone(),way:e.way.clone()})

/** One hose between a fitting on a man's chest and a socket on the case he carries. */
export class HoseChain{
  private links:R.RigidBody[]=[]
  private ends:R.RigidBody[]
  private from:HoseEnd
  private to:HoseEnd
  private before:Vector3[]
  private after:Vector3[]
  private size:number
  seen=true
  fresh=true
  /** `load` is the case, and `socket` the end of the hose in its frame. */
  constructor(private world:R.World,spec:HoseSpec,from:HoseEnd,readonly load:R.RigidBody,private socket:HoseEnd,shape:Vector3[],private velocity:Vector3){
    this.size=spec.length/count
    const half=this.size/2,nodes=evenly(shape,count)
    this.before=nodes.map(p=>p.clone());this.after=nodes.map(p=>p.clone())
    for(let i=0;i<count;i++){
      const way=nodes[i+1].clone().sub(nodes[i]),at=nodes[i].clone().add(nodes[i+1]).multiplyScalar(.5)
      const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z).setRotation(along(way))
        .setLinearDamping(drag).setAngularDamping(turnDrag)
        .setCanSleep(false).setAdditionalSolverIterations(iterations))
      world.createCollider(R.ColliderDesc.capsule(half,spec.radius).setMass(spec.weight*this.size).setFriction(slip)
        .setCollisionGroups(groups(i)),body)
      this.links.push(body)
    }
    this.from=copy(from);this.to=copy(from)
    this.ends=[from,this.plug(0)].map(e=>world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(e.at.x,e.at.y,e.at.z).setRotation(along(e.way))))
    const top=new Vector3(0,half,0),foot=new Vector3(0,-half,0),z=new Vector3(),reach=new Vector3(0,lever,0)
    const join=(a:R.RigidBody,p:Vector3,b:R.RigidBody,q:Vector3)=>{
      world.createImpulseJoint(R.JointData.spherical(p,q),a,b,true)
      world.createImpulseJoint(R.JointData.spring(0,stiffness,stiffDamping,p.clone().add(reach),q.clone().add(reach)),a,b,true)
    }
    join(this.ends[0],z,this.links[0],foot)
    for(let i=1;i<count;i++)join(this.links[i-1],top,this.links[i],foot)
    join(this.links[count-1],top,this.ends[1],z)
  }
  free(){
    for(const b of this.links)this.world.removeRigidBody(b)
    for(const e of this.ends)this.world.removeRigidBody(e)
  }
  /** The end on the case, after this much time. */
  private plug(dt:number):HoseEnd{
    const t=this.load.translation(),r=this.load.rotation(),v=this.load.linvel(),w=this.load.angvel(),c=this.load.worldCom()
    const q=new Quaternion(r.x,r.y,r.z,r.w),at=this.socket.at.clone().applyQuaternion(q).add(t)
    const speed=new Vector3(w.x,w.y,w.z).cross(at.clone().sub(c)).add(v)
    return {at:at.addScaledVector(speed,dt),way:this.socket.way.clone().applyQuaternion(q)}
  }
  /** Where the chest is now. False if it has jumped, as after a jump in time. */
  follow(from:HoseEnd,jump:number){
    if(from.at.distanceTo(this.to.at)>jump)return false
    this.to=copy(from)
    return this.seen=true
  }
  /** Before a step: the chest at this share of the frame, and the case where it is going. */
  lead(u:number,dt:number){
    const {from,to}=this,e=this.plug(dt)
    this.ends[0].setNextKinematicTranslation(from.at.clone().lerp(to.at,u))
    this.ends[0].setNextKinematicRotation(along(from.way).slerp(along(to.way),u))
    this.ends[1].setNextKinematicTranslation(e.at)
    this.ends[1].setNextKinematicRotation(along(e.way))
    ;[this.before,this.after]=[this.after,this.before]
  }
  read(){
    const half=new Vector3(0,this.size/2,0)
    this.links.forEach((b,i)=>{
      const t=b.translation(),r=b.rotation(),d=half.clone().applyQuaternion(new Quaternion(r.x,r.y,r.z,r.w))
      if(!i)this.after[0].copy(t).sub(d)
      this.after[i+1].copy(t).add(d)
    })
  }
  done(){this.from=copy(this.to)}
  get speed(){return Math.max(...this.links.map(b=>{const v=b.linvel();return Math.hypot(v.x,v.y,v.z)}))}
  stop(){for(const b of this.links){b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true)}}
  /** It has settled, and is on its way with the man who carries it. */
  start(){for(const b of this.links)b.setLinvel(this.velocity,true);this.fresh=false}
  /** The solver's cares: where it is, for the legs near it. */
  get middle(){return this.links[count>>1].translation()}
  get reach(){return this.size*count/2}
  /** The hose as drawn: a smooth curve through the joints, on its fittings. */
  points(n:number,share:number,[a,b]:[Vector3,Vector3]){
    const p=this.before.map((q,i)=>q.clone().lerp(this.after[i],share))
    const da=a.clone().sub(p[0]),db=b.clone().sub(p[count])
    p.forEach((q,i)=>q.addScaledVector(da,1-i/count).addScaledVector(db,i/count))
    const curve=new CatmullRomCurve3(p)
    return Array.from({length:n+1},(_,i)=>curve.getPoint(i/n))
  }
}
function evenly(shape:Vector3[],n:number){
  const at=[0];for(let i=1;i<shape.length;i++)at.push(at[i-1]+shape[i].distanceTo(shape[i-1]))
  return Array.from({length:n+1},(_,j)=>{
    const s=at.at(-1)!*j/n;let i=1;while(i<shape.length-1&&at[i]<s)i++
    return shape[i-1].clone().lerp(shape[i],(s-at[i-1])/(at[i]-at[i-1]))
  })
}
