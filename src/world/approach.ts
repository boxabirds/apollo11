import type {Matrix4} from 'three'
import {type Frame,V} from '../gpu/geometry.ts'
import {sourceAt,type Source} from '../flight/erosion.ts'
import {smoother as blend} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {composeView,type Tracking} from './firstCamera.ts'

// Match the approach and parked tracking shots in both velocity and
// acceleration. Derive the shot from actual clearance, never from a timer
// that can finish early when hovering or reversing the rate of descent.
export function approachView(view:Tracking,craft:Matrix4,h:number,aspect:number){
  const overhead=blend(41,13.2,h)*blend(.21,9.73,h)
  if(overhead<=0)return
  const narrow=blend(.93,.53,aspect)
  const aim=V(0,2.57-.24*narrow,0).applyMatrix4(craft)
  const angle=V(-3.39,14.987,6.34).multiplyScalar(.937+.064*narrow)
  composeView(view,aim,angle,47,overhead)
}

export class DustTrail {
  private last?:{descent:State['descent'],data:Source}
  draw(f:Frame,s:State,craft:Matrix4,elapsed:number){
    if(s.phase==='final'){
      const exit=V(0,.383,0).applyMatrix4(craft)
      const axis=V(0,-1,0).transformDirection(craft)
      const data=sourceAt(exit,axis,s.telemetry.thrust,s.age)
      if(data){
        f.erosion=data
        this.last={descent:s.descent,data}
      }else this.last=undefined
    }else if(s.phase==='landed'&&this.last?.descent===s.descent&&elapsed<2.4){
      // Contact stops mission time. Follow the last jet's in-flight
      // population on the same clock as landing-gear compression.
      f.erosion={...this.last.data,off:elapsed}
    }else this.last=undefined
  }
}
