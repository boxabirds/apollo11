import type {Matrix4,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {locate,tubeBetween} from './contactGeometry.ts'
import {origin,type Actor} from './fieldKit.ts'
import {gripSeat} from './glove.ts'
import type {Control} from './handling.ts'
import {Manipulator} from './manipulator.ts'
import type {Handle} from './handLoad.ts'

type Take=Handle&{
  torque?:number,lever?:boolean,play?:number
  /** The physical endpoints can extend beyond the safe grip interval. */
  shaft?:{a:Vector3,b:Vector3}
  /** In the tool frame. When omitted the wrist selects its own bearing. */
  palm?:Vector3
}
type Assignment={owner:Actor,hand:number,handle:Take}
const fist=0.093

/** One shared moving goal for all the operators of a tool. The motor
 * guides the gloves. The only inputs to the load are their measured
 * points of contact, their available torque and the reaction forces. */
export class CarryMotor{
  private arms=[0,1,2,3].map(i=>new Manipulator(i))
  private last?:Matrix4
  private speed=V()
  private approach=[0,0,0,0]
  readonly handles:(Take|undefined)[]=[]
  constructor(readonly name:string){}
  aim(control:Control,goal:Matrix4,assignments:Assignment[]){
    const {bench,space}=control
    if(bench.paused)return
    const load=bench.items.get(this.name)
    const current=load?.frame??goal
    if(this.last&&bench.dt&&load?.active.length&&!load.stand){
      const start=origin(this.last)
      const error=origin(goal).sub(start)
      const rate=20,cap=11
      const v=error.multiplyScalar(Math.min(rate,Math.sqrt(2*cap/Math.max(.0001,error.length()))))
      this.speed.add(v.sub(this.speed).clampLength(0,cap*bench.dt))
      goal=goal.clone().setPosition(start.addScaledVector(this.speed,bench.dt))
    }else this.speed.setScalar(0)
    const barriers=bench.dt?space.obstacles(n=>/hose |coupling |camera |suit |table /.test(n)):[]
    for(const {hand,handle,owner} of assignments){
      const joint=load?.joints[hand]
      this.handles[hand]=handle
      const held=!!joint?.holding
      const local=joint?.local??handle.point
      const transport=held&&this.last?local.clone().applyMatrix4(goal)
        .sub(local.clone().applyMatrix4(this.last)).clampLength(0,2.4*bench.dt):undefined
      const palm=control.hands[hand>>1]?.limbs[hand&1]
      let aim=handle
      // Approach a shared handle over the free end, clear of the
      // other glove. Advance only when the palm actually gets there.
      if(palm&&!held&&load?.active.length&&handle.shaft&&handle.palm){
        const stage=this.approach[hand]
        if(stage<2){
          const occupied=load.active[0].local
          const side=Math.sign(handle.point.clone().sub(occupied).dot(handle.axis))
          const before=handle.point.clone().addScaledVector(handle.palm,-fist)
          if(!stage)before.addScaledVector(handle.axis,side*fist)
          const center=V(...gripSeat()).applyMatrix4(palm.glove)
          if(center.distanceTo(before.clone().applyMatrix4(current))<.055)this.approach[hand]++
          aim={...handle,point:before}
        }
      }else this.approach[hand]=0
      const pose=owner.pose,left=!!(hand&1)
      this.arms[hand].drive(control,pose,{
        handle:held?{...handle,point:local,half:0}:aim,open:aim!==handle,
        current,goal,held,transport,barriers,carrying:true,seat:.016,speed:held?undefined:1.56
      })
      if(handle.shaft){
        const a=handle.shaft.a.clone().applyMatrix4(current)
        const b=handle.shaft.b.clone().applyMatrix4(current)
        const r=handle.radius
        pose[left?'shaftLeft':'shaftRight']={a,b,r}
        const obs=pose[left?'obstaclesLeft':'obstaclesRight']
        if(obs&&!held)obs.shapes.push(locate(tubeBetween(a,b,r)))
      }
      if(!held&&handle.palm)pose[left?'palmLeft':'palmRight']=handle.palm.clone().transformDirection(current)
    }
    this.last=goal
  }
  release(control:Control,hand:number,a:Actor){
    if(control.bench.paused||!this.handles[hand])return
    this.arms[hand].drive(control,a.pose)
    if(!this.arms[hand].busy)this.handles[hand]=undefined
  }
}
