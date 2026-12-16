import type {Matrix4} from 'three'
import {child} from '../gpu/geometry.ts'
import {mix} from '../flight/math.ts'
import type {Actor} from './fieldKit.ts'
import {withBody} from './carried.ts'

/** kg and metres. Offset is the signed vertical displacement of the
 * centre of mass above the gripping hand. Length is the equivalent rod
 * length about the tipping axes. */
export type ToolLoad={mass:number,offset:number,length:number}
const limit=(x:number,max:number)=>max*Math.tanh(x/max)

/** World-space hand frame for a carried rigid assembly. Side is +1 for
 * the left glove, −1 right or 0 for both. Give the returned frame to
 * both the visual assembly and its grip targets. Apply the pivot before
 * any hand-to-object offset so the far end swings about the actual grip. */
export function toolGrip(actor:Actor,grip:Matrix4,side:number,load:ToolLoad,weight=1):Matrix4{
  const b=actor.pose.stride?.tool
  if(!b||weight<=0)return grip
  const {mass:m,offset:h,length:l}=load
  const inertia=m*(l*l/12+h*h)
  const w=(m+3*inertia)/(m+3*inertia+3.7)
  const drive=(j:number)=>mix(b.quick.q[j],b.slow.q[j],w)
  // The hand itself rides on the shoulder (withBody). Of the weight
  // shift and the bob only the load's lag behind the hand is left.
  // A light tool stays with the glove. A heavy one trails it (w to 1).
  const now=b.now??b.slow.q,trail=(j:number)=>w*(b.slow.q[j]-now[j])
  const sway=trail(0),lift=trail(1),swing=drive(2)
  const ax=drive(3),ay=drive(4),az=drive(5),turn=drive(6)
  const lag=.53*(drive(7)-b.heading)
  const local=actor.frame.clone().invert().multiply(grip)
  const x=local.elements[12],y=local.elements[13],z=local.elements[14]
  // Effective hand stiffness includes active support. The nominal pose
  // already carries steady lunar weight. Only changing support force
  // excites bounce. A hanging centre of mass reverses the tipping moment.
  const inverse=m/(211+53*m)
  const response=m*h/(4.6+49*inertia)
  const dx=.054*sway+z*lag-inverse*ax
  const dy=lift-.021*x*sway-inverse*ay
  const dz=.071*side*swing-x*lag-inverse*az
  const pitch=.066*side*swing+.79*lift-response*az
  const yaw=lag-.068*swing+.013*turn
  const roll=-.062*sway+response*ax
  return withBody(actor,child(actor.frame,x+weight*limit(dx,.071),y+weight*limit(dy,.055),z+weight*limit(dz,.069),
    weight*limit(pitch,.121),weight*limit(yaw,.144),weight*limit(roll,.122)),side,weight)
    .multiply(local.setPosition(0,0,0))
}
