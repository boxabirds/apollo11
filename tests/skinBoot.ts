import type {Vector3} from 'three'
import {ankleHeight} from '../src/world/overshoe.ts'
import {clamp} from '../src/flight/math.ts'

// CPU reference for bootSkin in surface.wgsl. Use the same deformed
// vertices in pressure-frame, aperture and sole-contact checks.
export function skinBoot(p:Vector3,side:number,swing:Vector3){
  p.x*=side
  const angle=swing.length()
  if(angle<1e-6||p.y<=.044||p.z>=.206)return p
  const y=clamp((p.y-.044)/.187),z=clamp((.206-p.z)/.116)
  const t=angle*y*y*(3-2*y)*z*z*(3-2*z)
  const s=Math.sin(t),c=Math.cos(t)
  const u=swing.x/angle,v=swing.z/angle
  const h=p.y-ankleHeight
  const along=(1-c)*(u*p.x+v*p.z)
  return p.set(p.x*c-v*h*s+u*along,ankleHeight+h*c+(v*p.x-u*p.z)*s,p.z*c+u*h*s+v*along)
}
