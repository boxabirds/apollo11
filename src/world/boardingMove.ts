import {Quaternion,type Matrix4,type Vector3} from 'three'
import {M,V,child,type Camera,type Frame} from '../gpu/geometry.ts'
import {mix,smoother} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {project,sight,type Sight} from './windowFlight.ts'

// From the White Room into the left couch. The access arm and the cabin
// are drawn in different frames, so the path is kept in the cabin's own
// coordinates and the pad is drawn until the eye is through the hatch.
export const padCabin=child(M(),0,98.28,0,0,Math.PI*.5)
const inward=padCabin.clone().invert()
export const boardingSeconds=3.2
/** The share of the move at which the eye is inside and the sealed
 * cabin, with its crew, takes over from the open one on the pad. */
export const throughHatch=.6
// Keep looking at the couches until clear of the opening, then turn up
// toward the panel before settling. The seated crew come in below the frame.
const inside=V(0,.9,1.02),aisle=V(-.3,.8,.86)
const lookUp=(()=>{
  const forward=V(-.1,.86,.5).normalize()
  return new Quaternion().setFromRotationMatrix(M().lookAt(V(),forward,V(0,0,1)))
})()

function along(points:Vector3[],u:number){
  // Cubic Bézier. Both ends are at rest, so only its shape matters.
  const p=points.map(q=>q.clone())
  for(let n=p.length-1;n>0;n--)for(let i=0;i<n;i++)p[i].lerp(p[i+1],u)
  return p[0]
}
export function boardingPose(from:Sight,seat:Sight,progress:number):Sight{
  const u=smoother(0,1,progress)
  const eye=along([from.eye,inside,aisle,seat.eye],u)
  const orientation=from.orientation.clone().slerp(lookUp,smoother(.36,.74,progress))
    .slerp(seat.orientation,smoother(.58,1,progress))
  return {eye,orientation,fov:mix(from.fov,seat.fov,u),near:Math.min(from.near,seat.near),range:1}
}

/** Follows the crew aboard. It belongs to the walk along the arm, so a
 * mission that starts or is restored in the cabin opens in the seat. */
export class BoardingMove{
  private last?:{state:State,pose:Sight,clock:number}
  private start?:{state:State,pose:Sight}
  private elapsed=0
  private clock=0
  reset(){this.start=this.last=undefined}
  /** Remember the view from the arm, whichever camera was chosen. */
  watch(f:Frame,s:State){
    this.start=undefined
    this.last={state:s,pose:sight(f.cam,inward),clock:f.clock}
  }
  progress(f:Frame,s:State){
    if(this.last){
      if(this.last.state===s&&f.clock-this.last.clock<.25){
        this.start=this.last;this.elapsed=0;this.clock=this.last.clock
      }
      this.last=undefined
    }
    if(this.start?.state!==s){this.start=undefined;return}
    this.elapsed+=Math.max(0,f.clock-this.clock)
    this.clock=f.clock
    const progress=this.elapsed/boardingSeconds
    if(progress>=1){this.start=undefined;return}
    return progress
  }
  place(cam:Camera,seat:Sight,progress:number,aspect:number,vehicle?:Matrix4){
    project(cam,boardingPose(this.start!.pose,seat,progress),aspect,vehicle)
  }
}
