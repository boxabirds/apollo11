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
  f.draw('whiteRoom',m)
  for(let j=0;j<6;j++)f.draw('accessBay',child(m,-j*2.2,0,0))
  for(let j=0;j<4;j++)f.draw('fixture',child(m,-j*4.4,2.265,j%2?.397:-.397))
  f.draw('serviceBox',child(m,-2.18,1.492,.926,0,Math.PI*.5))
  f.draw('serviceBox',child(m,-11,1.53,-.928,0,-Math.PI*.5))
  const placard=(tile:number,x:number,y:number,z:number,w:number,h:number,yaw=0)=>{
    f.draw('placard',child(m,x,y,z,0,DEG*yaw).scale(V(1,h,w)),1,tile,false)
  }
  // Pressure instruments and the White Room clock.
  f.draw('dialFace',child(m,-16.3712,2.165,-1.578).scale(V(1,.454,.454)),1,53,false)
  for(const k of [-1,1]){
    f.draw('dialFace',child(m,-15.577+.195*k,1.95,1.4182,0,Math.PI*.5).scale(V(1,.27,.27)),1,52,false)
    f.draw('dialFace',child(m,-14.28+.195*k,1.947,-1.4452,0,-Math.PI*.5).scale(V(1,.27,.27)),1,52,false)
  }
  placard(54,3.623,2.302,0,.35,.371,180)
  placard(45,-2.167,1.993,.956,.36,.361,74)
  placard(48,-2.18,1.493,.844,.189,.052,90)
  placard(46,-4.399,1.45,-.965,.315,.281,-74)
  placard(47,-6.64,1.55,.947,.347,.322,113)
  placard(44,-11,1.99,-.958,.33,.314,-76)
  placard(43,-13.084,1.66,.918,.39,.341)
  placard(42,-13.084,1.36,-.926,.356,.309)
  placard(50,-13.083,2.711,0,.664,.426)
  placard(51,-16.049,2.695,0,.526,.25)
  placard(44,-15.086,1.717,-1.882,.242,.233,-90)
  placard(48,-15.574,1.864,1.504,.225,.113,90)
}
