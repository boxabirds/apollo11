import { Frame, V, child } from '../gpu/geometry.ts'
import { DEG, smooth } from '../flight/math.ts'
import type { Matrix4 } from 'three'

// Top of the structure on the 320 ft level, above the launcher platform.
export const armLevel=320*.3048+.19
export const armPivot=18.4
export const armFloor=(x:number)=>armLevel+.157*smooth(5.66,5.19,x)
    +.293*smooth(3.124,2.79,x)+.256*smooth(2.84,2.54,x)
    +.256*smooth(2.61,2.29,x)+.256*smooth(2.36,2.11,x)

// NASA Apollo 11 Press Kit p.165. The two retractions occur during the
// interval skipped between the suit checks and the final ten seconds.
export function armAngle(t:number){
  return -DEG*(12*smooth(-2580,-2568,t)+72*smooth(-320,-300,t))
}
export function swingArm(f:Frame,origin:Matrix4,t:number){
  const m=child(origin,armPivot,armLevel,0,0,armAngle(t))
  f.draw('access',m)
  if(f.mode!==5)return
  f.enterRoom('whiteRoom',m,1)
  f.draw('whiteRoom',m)
  for(let j=0;j<6;j++)f.draw('accessBay',child(m,-j*2.2,0,0))
  for(let j=0;j<4;j++)f.draw('fixture',child(m,-j*4.4,2.265,j%2?.397:-.397))
  f.draw('serviceBox',child(m,-2.18,1.492,.926,0,Math.PI*.5))
  f.draw('serviceBox',child(m,-11,1.53,-.928,0,-Math.PI*.5))
  // Pressure instruments and the White Room clock. The gauge faces are plain:
  // KSC-69PC-338 shows the instruments but no legible scale.
  f.draw('dialFace',child(m,-16.3712,2.165,-1.578).scale(V(1,.454,.454)),1,53,false)
  for(const k of [-1,1]){
    f.draw('dialFace',child(m,-15.577+.195*k,1.95,1.4182,0,Math.PI*.5).scale(V(1,.27,.27)),1,52,false)
    f.draw('dialFace',child(m,-14.28+.195*k,1.947,-1.4452,0,-Math.PI*.5).scale(V(1,.27,.27)),1,52,false)
  }
  // No placards: none of the arm or White Room signs once drawn here appears in a
  // photograph (KSC-69PC-338, KSC-69PC-399, 69-HC-717).
}
