import type {Frame} from './geometry.ts'
import {smooth} from '../flight/math.ts'

// The first three vectors of post.wgsl are the lens, close focus and TV.
// The last four are the eye and its camera axes in the wearer's shell.
export const opticWords=7*4
export function writeVisor(f:Frame,out:Float32Array){
  out[15]=0
  if(!f.visor||f.television===1||f.menu)return
  // Outer ellipsoid of models/leva.mjs. Keep this tied to the rendered
  // neck and the final camera (including a player's independent look).
  const m=f.visor.clone().invert(),c=f.cam,eye=c.eye.clone().applyMatrix4(m)
  eye.y-=.162;eye.z-=.021
  const rho=Math.hypot(eye.x/.153,eye.y/.162,eye.z/.175)
  // With the gold visor up he looks through clear layers, which return too little to draw.
  const weight=(1-smooth(.64,.97,rho))*(1-f.television)*(1-f.visorUp)
  if(weight===0)return
  eye.toArray(out,12)
  out[15]=weight
  c.right.clone().transformDirection(m).toArray(out,16)
  c.up.clone().transformDirection(m).toArray(out,20)
  c.forward.clone().transformDirection(m).toArray(out,24)
  out[19]=c.shift
}
