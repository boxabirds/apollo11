import {type Vector3} from 'three'
import {V,type Frame} from '../gpu/geometry.ts'
import {ground} from '../flight/terrain.ts'
import {advanceStep,stance,type Stride} from '../flight/steps.ts'
import {smooth} from '../flight/math.ts'
import {bootContact} from '../flight/bootContact.ts'
import type {Print,State} from '../flight/state.ts'
import {origin,type Actor} from './fieldKit.ts'

/** A local refinement of the walk to an object which can move after
 * the walk has begun. Drive the ordinary foot planner at the corrected
 * destination. A grounded boot stays where it touched down. Keep the
 * extra steps out of the mission clock, save and distance counters. */
export class Footwork{
  private offset=V()
  private rate=V()
  private stride?:Stride
  private start=-1
  private marks:Print[]=[]
  private end=-1
  shift(s:State,a:Actor,dt:number,correction:Vector3,planted=false){
    const {pose,frame}=a,d=s.descent
    if(!pose.stride)return
    if(!this.stride){
      this.start=this.end=s.age
      if(planted){
        this.offset.copy(correction)
        const p=origin(frame).add(this.offset)
        this.stride=stance({x:p.x-d.x,z:p.z-d.z,yaw:Math.atan2(frame.elements[8],frame.elements[10])})
      }else this.stride=structuredClone(pose.stride)
    }
    const feet=this.stride
    if(dt>0&&s.age>this.end){
      const error=correction.clone().sub(this.offset)
      const accel=1.8,rate=error.multiplyScalar(Math.min(8,Math.sqrt(2*accel/Math.max(.001,error.length())))).clampLength(0,.62)
      this.rate.add(rate.sub(this.rate).clampLength(0,accel*dt))
      this.offset.addScaledVector(this.rate,dt)
      const point=origin(frame).add(this.offset)
      const c={x:point.x-d.x,z:point.z-d.z,yaw:Math.atan2(frame.elements[8],frame.elements[10])}
      advanceStep(feet,c,dt,s.age,0,p=>this.marks.push(p),0,undefined,d)
      this.end=s.age
    }
    const p=origin(frame).add(this.offset)
    p.y=ground(p.x,p.z)+(feet.relief??0)
    frame.setPosition(p)
    pose.stride=feet
    pose.step=feet.phase
    pose.move=feet.speed
    pose.treads=feet.pads.map((pad,i)=>bootContact(s,pad.sole,i,feet))
    pose.freeFoot=feet.pads.map(p=>p.moving?smooth(.045,.287,p.u)*smooth(.95,.716,p.u):0)
  }
  tracks(f:Frame){
    if(!f.tracks||this.start<0)return
    const marks=f.tracks.marks.slice()
    const start=marks.findIndex(m=>m.time>this.start)
    const end=marks.findLastIndex(m=>m.time<=this.end)
    if(start>=0||this.marks.length){
      // During the return to the ladder the other operator is inside.
      marks.splice(start<0?marks.length:start, start<0?0:Math.max(0,end-start+1),...this.marks)
      f.tracks.marks=marks
    }
  }
}
