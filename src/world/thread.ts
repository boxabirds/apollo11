import {Quaternion,type Matrix4} from 'three'
import {clamp} from '../flight/math.ts'
import {V} from '../gpu/geometry.ts'
import {attitude,GripJoint,type Palm} from './gripJoint.ts'
import type {HandLoad} from './handLoad.ts'
import type {Pickup} from './workpiece.ts'

// Measure only the part of a change of attitude about the common
// axis. Translation, bending an elbow and whole-tool roll are not
// screw travel. Release and return a hand before taking another turn.
export class Thread{
  private readonly joint=new GripJoint(1)
  private last?:Quaternion
  private saved?:Quaternion
  angle=0
  turns=0
  roll=0
  constructor(readonly stop:number,readonly run:number){}
  release(){
    this.last=undefined
    this.saved=undefined
    this.joint.release()
  }
  get open(){return this.angle>=this.stop}
  get height(){return this.angle*this.run/this.stop}
  get gripping(){return this.joint.holding}
  private delta(current:Quaternion,previous:Quaternion,at:Matrix4){
    const q=current.clone().multiply(previous.clone().invert())
    const y=V(0,1).transformDirection(at)
    const along=V(q.x,q.y,q.z).dot(y)
    return 2*Math.atan2(q.w<0?-along:along,Math.abs(q.w))
  }
  private follow(working:Palm,bracing:Palm,at:Matrix4,dt:number){
    const moving=attitude(working.glove),fixed=attitude(bracing.glove)
    if(this.last&&this.saved){
      const brace=clamp(this.delta(fixed,this.saved,at),-dt*11,dt*11)
      this.roll+=brace
      const turn=this.delta(moving,this.last,at)-brace
      this.angle=clamp(this.angle+clamp(turn,-dt*11,dt*11)*clamp((working.curl-.54)/.34),0,this.stop)
    }else this.turns++
    this.saved=fixed
    this.last=moving
  }
  turn(dt:number,at:Matrix4,body:HandLoad,work:Pickup,brace?:Palm){
    const grip=this.joint.drive(work.hand,at,work,dt)
    if(grip&&brace&&work.hand&&dt>0){
      this.follow(work.hand,brace,body.frame(),dt)
    }else this.last=undefined
  }
}
