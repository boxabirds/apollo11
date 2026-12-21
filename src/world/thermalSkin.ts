import type { Frame } from '../gpu/geometry.ts'
import type { Shield } from '../flight/entry.ts'
import type { Avcoat } from '../flight/entryThermal.ts'
import { smooth } from '../flight/math.ts'
import { shieldLight } from '../flight/shock.ts'

// Share the 3-float geometry stream, eight texels per CM. The first
// twenty floats hold five linear RGB exitances and a material fraction.
// Negative more.y tags an aft-shield profile, never a textile grid.
export function thermalSkin(f:Frame,h:Shield,instance:number){
  const a=h.profile
  if(!a||instance>=f.count)return
  const start=f.texels*3
  if(start+24>f.fabrics.length)return
  for(let j=instance;j<f.count;j++){
    if(j!==instance&&f.names[j]!=='hatchFrame'&&f.names[j]!=='unifiedHatch')break
    f.instances.set([start,-1],j*24+20)
  }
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
  // MJ/m² on the aft shield. Their angular variation is a proxy
  // for the cone, whose own heat flow is not integrated separately.
  f.fabrics.set([h.energy,a.lee.energy,a.yaw.energy,a.shoulder.energy].map(v=>v*1e-6),i)
  f.texels+=8
}
