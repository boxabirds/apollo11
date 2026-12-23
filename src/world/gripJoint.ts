import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {gripOn,keptOn,padContacts,type Hold,type Handle} from './handLoad.ts'
import {gripSeat} from './glove.ts'

export type Palm=Parameters<typeof gripOn>[0]&{holding:boolean,contactOffset?:Vector3}
export const palmPoint=(hand:Palm)=>V(...gripSeat(hand.pinch)).applyMatrix4(hand.glove)
// The glove skin solver displaces the palm a little as the finger
// pads meet the tube. This moves the centre of pressure within the
// fist by at most one pad thickness. Large errors remain reach errors.
export function pressurePoint(hand:Palm){
  const p=palmPoint(hand)
  if('shaft' in hand&&hand.shaft&&hand.contactOffset)p.sub(hand.contactOffset.clone().clampLength(0,.012))
  return p
}
export const attitude=(at:Matrix4)=>new Quaternion().setFromRotationMatrix(at).normalize()

// A finger contact makes a joint at a material point of the handle. A
// reach by itself cannot acquire it. The elastic glove has a small amount
// of give as it squeezes. A tool which gets away breaks the joint.
// In the first pictures after a jump in time the arms and the load are still being moved clear
// of each other, by 12 cm at once where it was measured. A hold that was made before the jump
// lasts that long, s, and no farther than this, m. A hand that opens lets go at once, as ever.
const clearing=.3,clearingReach=.15
export class GripJoint{
  /** This is the first picture after a jump in time. A closed hand on its handle took hold of
   * it earlier, and may have turned on it since: it keeps the hold and is not tested as a
   * hand that has just arrived. Set by the bench for the length of that picture. */
  static resuming=false
  local?:Vector3
  private anchor?:Vector3
  private last?:Vector3
  private frame?:Quaternion
  private tool?:Quaternion
  private unloaded=0
  /** What is left of `clearing`, s. */
  private grace=0
  get holding(){return !!this.local}
  release(){
    this.local=undefined
    this.last=undefined
    this.anchor=undefined
    this.frame=undefined
    this.tool=undefined
    this.unloaded=0
    this.grace=0
  }
  constructor(readonly id:number){}
  drive(hand:Palm|undefined,at:Matrix4,handle:Handle,dt:number,slide=false):Hold|undefined{
    if(!hand||!hand.holding||hand.curl<.43){
      this.release()
      return
    }
    const target=palmPoint(hand)
    if(this.local&&this.last){
      const reach=this.local.clone().applyMatrix4(at)
      // Compare the preceding glove position with the preceding object.
      // At low frame rates a good grip can move several cm in a frame.
      const gap=this.last.distanceTo(reach),moved=target.distanceTo(this.last)
      if(this.grace?Math.max(gap,moved)>clearingReach:gap>.049||moved>.039+dt*2.95){
        this.release()
      }else this.grace=Math.max(0,this.grace-dt)
    }
    if(this.local&&handle.shell){
      // A glove can roll slightly across a housing. One instant of
      // unloading is elastic. Persistent loss of opposition releases it.
      const pads=padContacts(hand,at,handle,true)
      this.unloaded=pads.thumb&&pads.fingers>=2?0:this.unloaded+dt
      if(this.unloaded>.05){this.release();return}
    }
    if(!this.local){
      // At a time link the fingers may already be feeding stock. A
      // new grasp needs the full closing stroke. Keep the same palm,
      // axis and finger contact tests in both cases.
      if(hand.curl<.78&&!(dt===0&&slide))return
      const g=gripOn(hand,at,handle)??(GripJoint.resuming?keptOn(hand,at,handle):undefined)
      if(!g)return
      this.local=g.local
      if(GripJoint.resuming)this.grace=clearing
      if(handle.half===0)this.local.copy(handle.point)
      this.frame=attitude(hand.glove)
      this.tool=attitude(at)
      this.anchor=this.local.clone().applyMatrix4(at).sub(target).clampLength(0,.009)
        .applyQuaternion(this.frame.clone().invert())
    }
    const rotation=attitude(hand.glove)
    const point=target.clone().add(this.anchor!.clone().applyQuaternion(rotation))
    if(slide){
      // Feed a relaxed grip along the stock. Never move an existing
      // joint across the handle, or to a different piece of metal.
      const n=handle.axis.clone().normalize()
      const feed=handle.point.clone().sub(this.local).dot(n)
      this.local.addScaledVector(n,Math.max(-.64*dt,Math.min(.64*dt,feed)))
    }
    this.last=point
    return {id:this.id,local:this.local.clone(),target:point,weight:smooth(.38,.88,hand.curl),
      rotation:rotation.multiply(this.frame!.clone().invert()).multiply(this.tool!)}
  }
}
