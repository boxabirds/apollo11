import type {Vector3} from 'three'
import {smooth} from '../flight/math.ts'

// Lunar soil sends far less light toward a viewer who faces the Sun than to
// one with it behind him, so a photographer opens the lens. Armstrong took
// his up-Sun picture at f/5.6 and planned f/8 or f/11 down-Sun (Surface
// Journal commentary at 109:32:26). This takes the smaller step.
const upSunStop=5.6,downSunStop=8
export const upSunGain=(downSunStop/upSunStop)**2
/** Eagle's shadow already opens the lens this far: together they go no further. */
export const widest=2.67
const settling=1.5 // s, time constant of the eye and hand, estimate
const jump=1       // s between frames, beyond which the scene has changed

/** 1 facing the Sun's azimuth, falling smoothly to 0 across it and behind. A
 * view straight down has no azimuth and counts for nothing. */
export function facingSun(eye:Vector3,target:Vector3,sun:Vector3){
  const x=target.x-eye.x,y=target.y-eye.y,z=target.z-eye.z
  const reach=Math.hypot(x,y,z)*Math.hypot(sun.x,sun.z)
  return reach>0?smooth(0,1,(x*sun.x+z*sun.z)/reach):0
}
/** Never darker than given, and never opened past the widest. */
export const opened=(exposure:number,facing:number)=>
  Math.max(exposure,Math.min(widest,exposure*(1+(upSunGain-1)*facing)))

/** Follows the view a little late, and at once after a scrub or a new scene. */
export class SunwardLens{
  private last?:number
  facing=0
  reset(){this.last=undefined}
  follow(clock:number,facing:number){
    const dt=this.last===undefined?-1:clock-this.last
    this.facing=dt<0||dt>jump?facing:this.facing+(facing-this.facing)*(1-Math.exp(-dt/settling))
    this.last=clock
    return this.facing
  }
}
