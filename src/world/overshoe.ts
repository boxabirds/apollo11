import {Matrix4,Quaternion,type Vector3} from 'three'
import {V,type Frame} from '../gpu/geometry.ts'
import {body} from '../flight/locomotion.ts'
import {clamp,smooth} from '../flight/math.ts'
import type {PressureCover} from '../cloth/cover.ts'
import {legRows} from '../cloth/suitPattern.ts'
import type {Skeleton} from './body.ts'

type Limb=Skeleton['limbs'][number]
export const ankleHeight=.128

/** Swing of the shin in the planted sole frame. Leave twist to the
 * trouser leg so that the fittings keep their bearing on the foot.
 * At the most folded crawl poses the cloth takes up the last part of
 * the swing above the rim. The limit keeps the instep from inverting. */
export function ankleSwing(sole:Matrix4,shin:Matrix4){
  const up=V(0,1,0).transformDirection(shin).transformDirection(sole.clone().invert())
  const length=Math.hypot(up.x,up.z)
  const angle=Math.atan2(length,up.y)
  const bend=Math.min(angle,.92)/Math.max(length,1e-9)
  return V(up.z*bend,0,-up.x*bend)
}

export function drawOvershoe(f:Frame,{k,leg,sole}:Limb){
  drawBoot(f,sole,k,ankleSwing(sole,leg.lower))
}

export function drawBoot(f:Frame,sole:Matrix4,k:number,swing:Vector3){
  const idx=f.count
  f.draw('boot',sole,1,105,true,k)
  if(idx===f.count)return
  f.instances[idx*24+20]=swing.x
  f.instances[idx*24+22]=swing.z
}

// At the opening the protective overshoe encloses the pressure garment.
// Gather just the last rings of the thermal cover inside that opening,
// preserving the solver's folds and the rest lengths of its stitched grid.
export function tuckAnkles(cover:PressureCover,rig:Skeleton){
  const {p,pattern}=cover
  const local=rig.chest.clone().invert()
  const point=V(),tail=V(),axis=V()
  const step=(body.thigh+body.shin)/legRows
  for(const [i,{sole,leg,ankle}] of rig.limbs.entries()){
    const rings=pattern.limb[i].leg
    const swing=ankleSwing(sole,leg.lower)
    const angle=swing.length()
    const up=V(0,1,0)
    if(angle>1e-7)up.applyAxisAngle(swing.divideScalar(angle),angle)
    up.transformDirection(sole)
    axis.set(0,1,0).transformDirection(leg.lower)
    const rotation=new Quaternion().setFromUnitVectors(axis,up)
    const toShin=leg.lower.clone().invert().multiply(rig.chest)
    const collar=local.clone().multiply(new Matrix4().makeRotationFromQuaternion(rotation)
      .multiply(leg.lower).setPosition(ankle))
    for(let j=legRows;j>=0;j--){
      const rise=step*(legRows-j)
      const w=1-smooth(.118,.212,rise)
      if(!w)break
      const radius=.054+.019*smooth(.02,.116,rise)+.026*smooth(.116,.165,rise)
      for(const id of rings[j]){
        point.fromArray(p,3*id)
        tail.copy(point).applyMatrix4(toShin)
        const size=Math.min(1,radius/Math.max(.001,Math.hypot(tail.x,tail.z)))
        tail.x*=size;tail.z*=size
        // The lower hem disappears inside the lining, above the rigid foot.
        tail.y=Math.max(.045+.53*rise,tail.y+body.shin)
        tail.applyMatrix4(collar)
        point.lerp(tail,w).toArray(p,3*id)
      }
    }
  }
}
