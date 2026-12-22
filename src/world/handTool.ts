import type {Matrix4,Vector3} from 'three'
import {V,M} from '../gpu/geometry.ts'
import {glove,type Control} from './handling.ts'
import {GripJoint,pressurePoint} from './gripJoint.ts'
import type {Handle} from './handLoad.ts'
import type {LooseSpec} from './loose.ts'
import type {LooseWorld} from './looseWorld.ts'

const still={center:V(),velocity:V(),angular:V()}

/** A detachable part which stays in the shared rigid body world even
 * in a glove. A successful grasp supplies a moving joint anchor.
 * Neither taking nor opening the hand sets a velocity on the part. */
export class HandTool{
  readonly joint:GripJoint
  readonly frame:Matrix4
  free=false
  constructor(readonly name:string,readonly spec:LooseSpec,id:number,at:Matrix4){
    this.frame=at.clone()
    this.joint=new GripJoint(id)
  }
  get held(){return this.joint.holding}
  read(world:LooseWorld){
    const now=world.pose(this.name)
    if(now)this.frame.copy(now)
  }
  solve(c:Control,world:LooseWorld,at:Matrix4,handle?:Handle,unlocked=true,pivot=false,velocity?:Vector3){
    const {dt,paused}=c.bench,{joint}=this,id=joint.id
    const hand=handle&&glove(c.hands,id)
    const grip=hand&&joint.drive(hand,this.frame,handle!,dt)
    if(!hand&&!paused)joint.release()
    if(!this.free&&unlocked&&grip)this.free=true
    const start=this.free?this.frame:at
    const initial=velocity?{...still,velocity}:still
    world.place({key:this.name,spec:this.spec,age:0,from:Infinity,frame:()=>start,initial:this.free?initial:undefined})
    if(!this.free)this.frame.copy(at)
    if(paused)return
    if(!grip||!hand||!this.free){
      world.grip(this.name)
      return
    }
    const wrist=M().makeRotationFromQuaternion(grip.rotation!).setPosition(pressurePoint(hand))
    world.grip(this.name,{hand:id,seat:grip.local,at:wrist,pivot})
  }
}
