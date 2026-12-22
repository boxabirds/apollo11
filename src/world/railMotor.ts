import type {Matrix4} from 'three'
import {V} from '../gpu/geometry.ts'
import {attitude} from './gripJoint.ts'
import {cameraGrip} from './dataCamera.ts'
import {origin} from './fieldKit.ts'
import type {Bench} from './handling.ts'

/** Carry by the point in the glove. Transfer both the point and its
 * velocity to the final approach so a tilted camera cannot jerk the
 * wrist when the operator starts aligning the shoe. The motor can
 * command a descent. Only the rail itself can support the instrument. */
export function presentCamera(b:Bench,route:Matrix4,seat:Matrix4,turn:number){
  const cam=b.items.get('camera')?.body
  if(turn>.38||!cam)return route
  const frame=cam.frame()
  const p=origin(frame)
  const end=origin(seat),up=V(0,1).transformDirection(seat)
  const motor=b.keep('shoe',()=>{
    const grip=V(...cameraGrip).applyMatrix4(frame)
    const offset=V(...cameraGrip).applyQuaternion(attitude(seat))
    const velocity=cam.at(grip).clampLength(0,1.68)
    return {position:grip.sub(offset),velocity,down:false}
  })
  const d=p.sub(end)
  const lateral=d.clone().addScaledVector(up,-d.dot(up))
  if(lateral.length()<.058&&motor.velocity.length()<0.39&&cam.rotation.angleTo(attitude(seat))<0.62)motor.down=true
  const goal=end.addScaledVector(up,motor.down?0:0.175)
  if(b.dt>0){
    const u=goal.sub(motor.position),a=15
    const v=u.multiplyScalar(Math.min(19,Math.sqrt(1.38*a/Math.max(.001,u.length())))).clampLength(0,motor.down?0.75:1.76)
    motor.velocity.add(v.sub(motor.velocity).clampLength(0,b.dt*a))
    motor.position.addScaledVector(motor.velocity,b.dt)
  }
  return seat.clone().setPosition(motor.position)
}
