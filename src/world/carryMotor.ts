import type {Matrix4,Vector3} from 'three'
import {attitude} from './gripJoint.ts'
import {V,M} from '../gpu/geometry.ts'
import {panel,rodPanel} from './gloveContact.ts'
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
  /** Free approach vector from a housing face to a pre-grasp point. */
  entry?:Vector3
  /** In the tool frame. When omitted the wrist selects its own bearing. */
  palm?:Vector3
}
type Assignment={owner:Actor,hand:number,handle:Take,open?:boolean}
const fist=0.093

/** One shared moving goal for all the operators of a tool. The motor
 * guides the gloves. The only inputs to the load are their measured
 * points of contact, their available torque and the reaction forces. */
export class CarryMotor{
  private escape:(Vector3|undefined)[]=[]
  private arms=[0,1,2,3].map(i=>new Manipulator(i))
  private last?:Matrix4
  private speed=V()
  private approach=[0,0,0,0]
  readonly handles:(Take|undefined)[]=[]
  constructor(readonly name:string,private clearance=0){}
  aim(control:Control,goal:Matrix4,assignments:Assignment[],initial=goal){
    const {bench,space}=control
    if(bench.paused)return
    const load=bench.items.get(this.name)
    const current=load?.frame??initial
    if(this.last&&bench.dt&&load?.active.length&&!load.stand){
      const start=origin(this.last)
      const error=origin(goal).sub(start)
      const rate=20,cap=11
      const v=error.multiplyScalar(Math.min(rate,Math.sqrt(2*cap/Math.max(.0001,error.length()))))
      this.speed.add(v.sub(this.speed).clampLength(0,cap*bench.dt))
      goal=goal.clone().setPosition(start.addScaledVector(this.speed,bench.dt))
      // The palm can be in free space while the object ahead of it
      // hits a case. Project the carrying goal with the actual compound
      // shape. The reaction of the load itself is solved separately.
      if(this.clearance){
        const q=attitude(this.last)
        q.rotateTowards(attitude(goal),4.25*bench.dt)
        goal.makeRotationFromQuaternion(q).setPosition(start)
        const surfaces=space.obstacles(n=>/case |leg |table |suit |hose |coupling |camera /.test(n))
        const p=origin(goal)
        for(const part of load.material.parts){
          const test=locate(part,goal)
          const s=test.shape,d=this.clearance
          test.shape=s.kind==='box'?{kind:s.kind,x:s.x+d,y:s.y+d,z:s.z+d}
            :{kind:s.kind,radius:s.radius+d,half:s.half+d}
          test.reach+=d*1.74
          for(const solid of surfaces){
            if(test.center.distanceToSquared(solid.center)>(test.reach+solid.reach)**2)continue
            const hit=space.query(test,solid)
            if(!hit)continue
            const {normal,depth}=hit
            this.speed.addScaledVector(normal,-Math.min(0,this.speed.dot(normal)))
            test.center.addScaledVector(normal,depth)
            goal.setPosition(p.addScaledVector(normal,depth))
          }
        }
      }
    }else this.speed.setScalar(0)
    const barriers=bench.dt?space.obstacles(n=>/hose |coupling |camera |suit |table |case |bail /.test(n)):[]
    for(const {hand,handle,owner,open} of assignments){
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
      if(palm&&!held&&handle.entry?.lengthSq()){
        const center=V(...gripSeat()).applyMatrix4(palm.glove)
        const seat=handle.point.clone().applyMatrix4(current)
        const before=handle.point.clone().add(handle.entry)
        if(center.distanceTo(before.clone().applyMatrix4(current))<0.059||center.distanceTo(seat)<0.059)this.approach[hand]=1
        if(!this.approach[hand])aim={...handle,point:before}
      }else if(palm&&!held&&load?.active.length&&handle.shaft&&handle.palm){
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
        handle:held?{...handle,point:local,half:0}:aim,open:open||aim!==handle,
        current,goal,held,transport,barriers,carrying:true,seat:this.clearance?0.017:.016,speed:held?undefined:1.56
      })
      this.escape[hand]=undefined
      this.guard(control,hand,owner,held)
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
    return goal
  }
  private guard(control:Control,hand:number,owner:Actor,held=false){
    const load=control.bench.items.get(this.name)
    if(!this.clearance||!load)return
    const pose=owner.pose,left=hand&1
    const volumes=load.material.parts.map(p=>locate(p,load.frame))
    const surfaces=control.space.obstacles(n=>/bail |case |camera |table /.test(n))
    const close=[...volumes,...surfaces]
    const guard=pose[left?'obstaclesLeft':'obstaclesRight']
    if(guard)guard.shapes.push(...surfaces)
    pose[left?'facesLeft':'facesRight']=close
    const leather=pose[left?'panels':'rightPanels']??=[]
    const opening=pose[left?'gripLeft':'gripRight']??0
    const palm=control.hands[hand>>1]?.limbs[hand&1]
    const near=palm&&V(...gripSeat()).applyMatrix4(palm.glove).distanceTo(origin(load.frame))
    const free=this.escape[hand]?opening<.45:!held&&near&&near>.086
    if(guard&&free&&this.escape[hand])guard.shapes.push(...volumes)
    if(this.escape[hand])pose.handArc={x:0,y:0,z:0}
    for(const b of free?close:surfaces){
      const at=M().makeRotationFromQuaternion(b.rotation).setPosition(b.center)
      const h=b.shape
      leather.push(h.kind==='box'?panel(at,h.x,h.y,h.z):rodPanel(at,h.radius,h.half))
    }
  }
  release(control:Control,hand:number,a:Actor){
    if(control.bench.paused||!this.handles[hand])return
    const tool=control.bench.items.get(this.name)
    const palm=control.hands[hand>>1]?.limbs[hand&1]
    if(this.clearance&&palm&&tool&&!this.escape[hand]){
      const away=origin(palm.glove).sub(origin(tool.frame)).normalize()
      this.escape[hand]=away.multiplyScalar(.141)
    }
    this.arms[hand].drive(control,a.pose,undefined,this.escape[hand])
    if(this.arms[hand].busy)this.guard(control,hand,a)
    if(!this.arms[hand].busy)this.handles[hand]=undefined
  }
}
