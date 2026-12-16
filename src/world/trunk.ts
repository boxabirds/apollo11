import type {Matrix4} from 'three'
import {V,X,Y,Z} from '../gpu/geometry.ts'
import {body} from '../flight/locomotion.ts'
import {DEG,clamp} from '../flight/math.ts'

// ILC CEI 2001A, reproduced in NASA-CR-102765 vol. II table 4-1.
// Use each quoted range as the excursion in the indicated direction.
const limit=5*DEG

/** ISB spine convention applied at one effective lumbar joint. Flexion
 * is about the hip axis, axial rotation about the upper segment's long
 * axis and lateral bending about the common perpendicular. The rig has
 * +X left, +Y superior and +Z anterior, hence intrinsic X, Z, Y. */
export function trunkAngles(pelvis:Matrix4,chest:Matrix4){
  const r=pelvis.clone().invert().multiply(chest).elements
  return {flex:Math.atan2(r[6],r[5]),lateral:Math.asin(clamp(-r[4],-1,1)),twist:Math.atan2(r[8],r[0])}
}

// Round the final degree before the stop to avoid snapping the hips
// when a moving handle passes through a bound. Preserve neutral motion.
function ease(angle:number){
  const gap=limit-Math.abs(angle),width=DEG
  if(gap>=width)return angle
  return Math.sign(angle)*(limit-Math.max(0,width+gap)**2/(4*width))
}

/** Transfer excess turn into both hips without detaching the lumbar
 * pivot. Run before the vertical reach solve, keeping each boot planted.
 * The chest orientation and the tool targets remain fixed. */
export function supportTrunk(pelvis:Matrix4,chest:Matrix4){
  const {flex,lateral,twist}=trunkAngles(pelvis,chest)
  const x=clamp(flex,-limit,95*DEG),y=ease(twist),z=ease(lateral)
  if(x===flex&&y===twist&&z===lateral)return
  const pivot=V(0,body.lumbarY,body.lumbarZ).applyMatrix4(pelvis)
  // T = P Rx(flex) Rz(lateral) Ry(twist). Invert the three rotations
  // from thorax to pelvis about the original pivot.
  pelvis.copy(chest).multiply(Y(-y)).multiply(Z(-z)).multiply(X(-x)).setPosition(pivot)
  pelvis.setPosition(V(0,-body.lumbarY,-body.lumbarZ).applyMatrix4(pelvis))
}
