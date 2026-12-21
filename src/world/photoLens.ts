import {Quaternion} from 'three'
import {Camera,V} from '../gpu/geometry.ts'
import {DEG,clamp} from '../flight/math.ts'
import {capturePose} from './cameraPath.ts'

export type Aim={x:number,y:number}
const centre={x:.5,y:.5}

/** A separate optical camera. Keep the viewpoint fixed, including inside a
 * helmet or cabin. A drag or pinch holds the same world ray under the hand. */
export class PhotoLens {
  readonly camera=new Camera()
  private readonly start
  private orientation=new Quaternion()
  readonly widest:number
  readonly closest=12
  zoom=1

  constructor(readonly original:Camera){
    this.start=capturePose(original)
    this.widest=clamp(this.start.tangent/Math.tan(56*DEG),.4,1)
    this.reset()
  }
  reset(){
    this.zoom=1
    this.orientation.copy(this.start.rotation)
  }
  private ray(p:Aim,aspect:number){
    const t=this.start.tangent/this.zoom
    return V((2*p.x-1-this.start.shift)*t*aspect,(1-2*p.y)*t,-1).normalize()
  }
  move(from:Aim,to:Aim,aspect:number,scale=1){
    const under=this.ray(from,aspect)
    this.zoom=clamp(this.zoom*scale,this.widest,this.closest)
    const next=this.ray(to,aspect)
    this.orientation.multiply(new Quaternion().setFromUnitVectors(next,under)).normalize()
  }
  magnify(factor:number,aspect:number,focus=centre){
    this.move(focus,focus,aspect,factor)
  }
  roll(degrees:number){
    this.orientation.multiply(new Quaternion().setFromAxisAngle(V(0,0,1),DEG*degrees)).normalize()
  }
  build(aspect:number){
    const c=this.camera
    c.eye.copy(this.original.eye)
    c.target.set(0,0,-this.start.distance).applyQuaternion(this.orientation).add(c.eye)
    c.vertical.set(0,1,0).applyQuaternion(this.orientation)
    c.near=this.start.near
    c.shift=this.start.shift
    c.fov=2*Math.atan(this.start.tangent/this.zoom)/DEG
    c.build(aspect)
    return c
  }
}
