import type {Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {DEG} from '../flight/math.ts'

// The part of the picture left free by the HUD while the player lines up
// the reflector: [centre x, centre y, half width, half height] in device
// coordinates, y up. Measured in Chrome on 17 December 2026 at 1440×900,
// 1024×700, 390×844 and 844×390 with the instruction card, the radio line
// above it, the top bar and the error readouts as they were then. A
// landscape phone has no free middle, so use the space right of the card.
const tall=[0,.265,.85,.2],wide=[.685,.06,.24,.42],desk=[0,.28,.6,.3]
const portrait=.8,letterbox=1.9
export const freeArea=(aspect:number)=>aspect<portrait?tall:aspect>letterbox?wide:desk
// World.look widens the lens below this aspect.
const narrow=.78

/** Look back along `direction` at two instruments so that both, with a
 * margin, fall inside the free part of the picture. */
export function frameTogether(a:Vector3,b:Vector3,direction:Vector3,fov:number,aspect:number,margin:number){
  const [cx,cy,hx,hy]=freeArea(aspect)
  const tanY=Math.tan(fov*DEG/2)*Math.max(1,narrow/aspect),tanX=tanY*aspect
  const centre=a.clone().add(b).multiplyScalar(.5)
  const distance=(a.distanceTo(b)/2+margin)/Math.min(tanY*hy,tanX*hx)
  const back=direction.clone().normalize(),forward=back.clone().negate()
  const right=V().crossVectors(forward,V(0,1,0)).normalize()
  const up=V().crossVectors(right,forward)
  const aim=centre.addScaledVector(right,-cx*tanX*distance).addScaledVector(up,-cy*tanY*distance)
  return {aim,offset:back.multiplyScalar(distance)}
}
