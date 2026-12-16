import type { Frame } from '../gpu/geometry.ts'
import type { Shield } from '../flight/entry.ts'
import type { Avcoat } from '../flight/entryThermal.ts'
import { smooth } from '../flight/math.ts'
import { shieldLight } from '../flight/shock.ts'

// Share the 3-float geometry stream, seven texels per CM. The first
// twenty floats hold five linear RGB exitances and a material fraction.
// Negative more.y tags an aft-shield profile, never a textile grid.
export function thermalSkin(f:Frame,h:Shield,instance:number){
  const a=h.profile
  if(!a||instance>=f.count)return
  const start=f.texels*3
  if(start+21>f.fabrics.length)return
  f.instances.set([start,-1],instance*24+20)
  let i=start
  function write(c:Avcoat){
    f.fabrics.set(shieldLight(c.layers[0],c.virgin[0]),i)
    f.fabrics[i+3]=.55*(1-c.virgin[0])+.45*smooth(0,.013,c.charDepth+c.ablated)
    i+=4
  }
  write(a.center)
  write(h)
  write(a.lee)
  write(a.yaw)
  write(a.shoulder)
  f.texels+=7
}
