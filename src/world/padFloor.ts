import type {Matrix4} from 'three'
import {V,type Camera} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {padGround,padTop,trenchFloor,trenchHalfWidth} from './launchCloud.ts'

// Solid ground of Pad 39A in site axes (+X north, +Z east), following
// models/complex.mjs: the mound, its berm and the crawlerway ramp. The
// trench is filled in and corners are square, so the surface is never
// lower than the drawn one. The tower and the vehicle are left out.
const edge=59.5,halfWidth=51,toe=92,foot=78
// The ramp is one loft: a crest at the hardstand, a front that runs down
// 360 m south, and paved side slopes. Half widths: the brow at the crest,
// the foot of the slope there, and the south end.
const rampTop=-14.427,rampBase=-32.21,rampNorth=-20,rampCrest=-60.5,rampEnd=-420
const rampBrow=51,rampFoot=77.7,rampNarrow=26
// Launcher base in site axes: south and north edges, half width (deck in
// models/complex.mjs), its top, and the slope of the skirt around it.
const launcher=[-15,37.1,21.4],deckTop=.2,skirt=1.1
// Eye height kept above that surface, about a standing observer.
export const eyeClearance=1.7
export function padFloor(x:number,z:number){
  const rise=padTop-padGround
  const mound=padTop-rise*Math.max((Math.abs(x)-edge)/(toe-edge),(Math.abs(z)-halfWidth)/(foot-halfWidth),0)
  let ramp=padGround
  if(x<rampNorth&&x>rampEnd){
    const along=Math.max((rampCrest-x)/(rampCrest-rampEnd),0)
    const side=(Math.abs(z)-rampBrow+along*(rampFoot-rampNarrow))/(rampFoot-rampBrow)
    const down=Math.max(along,side,0)
    ramp=rampTop-(rampTop-rampBase)*clamp(down)
  }
  // The launcher base stands over the middle of the mound. A skirt around
  // it keeps the surface continuous, so an orbiting eye rises over the
  // deck without a jump.
  const outside=Math.hypot(Math.max(launcher[0]-x,x-launcher[1],0),Math.max(Math.abs(z)-launcher[2],0))
  // The trench floor runs out past the berm as a low apron.
  const apron=Math.abs(z)<=trenchHalfWidth+.25?trenchFloor(x):padGround
  return Math.max(padGround,mound,ramp,apron,deckTop-skirt*outside)
}
/** Lift a camera that has orbited or panned below the site surface. */
export function keepAbove(cam:Camera,site:Matrix4){
  const p=cam.eye.clone().applyMatrix4(site.clone().invert())
  const lift=padFloor(p.x,p.z)+eyeClearance-p.y
  if(lift<=1e-4)return false
  cam.eye.add(V(0,1,0).transformDirection(site).multiplyScalar(lift))
  return true
}
