import type {Vector3} from 'three'
import {M,V} from '../gpu/geometry.ts'
import {cableRadius,trackOnSoil} from '../flight/tvLine.ts'
import {pilotTv} from '../flight/tvDeploy.ts'
import {clamp} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {Cord,type Pin} from './cord.ts'
import {GripJoint,palmPoint} from './gripJoint.ts'
import {glove,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {caseEnd,outlet,fairlead,type TvRig} from './tvDeploy.ts'
import {pos} from './fieldKit.ts'

// The short stiff length at the outlet gives each returning glove a
// purchase. The material that leaves it is free to fall once released.
const bite=.083
const from=pilotTv.pull[0],until=pilotTv.pull[1]

export class ServiceLine{
  readonly jaws=[new GripJoint(2),new GripJoint(3)]
  readonly pulls=[0,0]
  private near?:Cord
  private far?:Cord
  pin?:Pin
  private distance=0
  paid=0

  private haul(hands:Hands,start:Vector3,t:number,dt:number){
    const point=start.clone().addScaledVector(outlet,bite)
    const last=this.pin
    this.pin=undefined
    if(t<from||t>until+.2)return
    for(const joint of this.jaws){
      const hand=glove(hands,joint.id)
      const holding=joint.holding
      const seat=holding&&last?last.where:point
      const grip=joint.drive(hand,M().setPosition(seat),{point:V(),axis:outlet,radius:.007,half:.021},dt)
      if(!grip||!hand)continue
      const where=palmPoint(hand)
      this.pin={hand:joint.id,index:last?.index??0,where}
      this.near!.feed(this.pin,!holding)
      const length=where.distanceTo(start)
      if(holding)this.paid+=clamp(length-this.distance,0,1.15*dt)
      else this.pulls[joint.id-2]++
      this.distance=length
      break
    }
  }

  step(s:State,rig:TvRig,t:number,dt:number,hands:Hands,space:HandSpace){
    if(t<from||s.astronaut.wire?.line)return
    const exit=rig.cable[0],plug=pos(rig.camera,0,-.01,-caseEnd-.019)
    if(!this.near&&t>from+.32)this.paid=.203*clamp((t-from)/1.5,0,33)
    // The settled run uses the same survey as later boot and tool
    // contacts. Only paid-out slack is available for a loop at the bay.
    const laid=trackOnSoil(s,t,exit,plug,clamp(this.paid/7.1))
    const mouth=exit.clone().addScaledVector(outlet,fairlead)
    const root=laid[0],toe=laid.at(-1)!
    const near=this.near??=new Cord(mouth,root,22,cableRadius,mouth.distanceTo(root)+.278)
    const far=this.far??=new Cord(toe,plug,23,cableRadius,toe.distanceTo(plug)+.104)
    this.haul(hands,exit,t,dt)
    // At the moving end, tension lifts a little line from the last coil.
    const free=toe.distanceTo(plug)
    far.length=Math.max(free+.016,far.length+clamp(free+.097-far.length,-dt*.86,dt*.86))
    near.step(dt,mouth,root,space,this.pin)
    near.deposit(22)
    far.step(dt,toe,plug,space)
    rig.cable=[exit,...near.p,...laid.slice(1,-1),...far.p]
  }
}
