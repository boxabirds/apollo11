import {Matrix4,Quaternion,type Vector3} from 'three'
import {V,type Frame} from '../gpu/geometry.ts'
import {supportLimit} from '../flight/soleSupport.ts'
import {ground} from '../flight/terrain.ts'
import {body} from '../flight/locomotion.ts'
import {clamp,smooth} from '../flight/math.ts'
import type {PressureCover} from '../cloth/cover.ts'
import {legRows} from '../cloth/suitPattern.ts'
import type {Skeleton} from './body.ts'

type Limb=Skeleton['limbs'][number]
export const ankleHeight=.128

/** A boot in the air can turn round the ankle as the knee comes forward.
 * Blend into that motion before the instep folds onto the toe. Keep the
 * solved ankle exactly in place and leave support contacts unchanged. */
export function releasedSole(sole:Matrix4,ankle:Vector3,shin:Matrix4,release:number){
  if(!release)return sole
  const up=V(0,1,0).transformDirection(shin).transformDirection(sole.clone().invert())
  const length=Math.hypot(up.x,up.z)
  const extra=Math.atan2(length,up.y)-.66
  const band=.12
  if(extra<=-band||length<1e-9)return sole
  const angle=release*(extra<band?(extra+band)**2/(4*band):extra)
  const axis=V(up.z,0,-up.x).divideScalar(length)
  const frame=sole.clone().multiply(new Matrix4().makeRotationAxis(axis,angle))
  return frame.setPosition(ankle).multiply(new Matrix4().makeTranslation(0,-ankleHeight,0))
}

// Only use the available swing over the surface. Turning about the
// ankle lowers the toe on the way past a rock. Check the contact hull
// and the edge of the tread against the local height field.
function clearsSurface(sole:Matrix4){
  const y=sole.elements[13]
  if(supportLimit(sole,y)>y)return false
  const p=V()
  const clears=(x:number,z:number)=>{
    p.set(x,0,z).applyMatrix4(sole)
    return p.y>ground(p.x,p.z)+.003
  }
  return clears(0,.2151)&&clears(0,-.1151)&&clears(.0762,.139)&&clears(-.0762,.139)&&
    clears(.0762,-.039)&&clears(-.0762,-.039)
}

export function swingOverSurface(sole:Matrix4,ankle:Vector3,shin:Matrix4,free:number){
  const full=releasedSole(sole,ankle,shin,free)
  if(full===sole||clearsSurface(full))return full
  let safe=sole,lo=0,hi=free
  for(let n=0;n<7;n++){
    const mid=.5*(lo+hi),q=releasedSole(sole,ankle,shin,mid)
    if(clearsSurface(q)){safe=q;lo=mid}
    else hi=mid
  }
  return safe
}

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
    // If a planted foot or a rock limits rotation, let the fabric
    // take up the remaining bend over a longer part of the lower leg.
    const fold=smooth(.075,.43,axis.distanceTo(up))
    const rotation=new Quaternion().setFromUnitVectors(axis,up)
    const toShin=leg.lower.clone().invert().multiply(rig.chest)
    const collar=local.clone().multiply(new Matrix4().makeRotationFromQuaternion(rotation)
      .multiply(leg.lower).setPosition(ankle))
    for(let j=legRows;j>=0;j--){
      const rise=step*(legRows-j)
      const w=1-smooth(.118+.037*fold,.212+.114*fold,rise)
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
