import type {Matrix4} from 'three'
import {child,type Frame} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'

// The surface plan (pp. 54, 70) identifies two diagonal hook points.
// The pair of hinged loops, their stowed angles and grip length are
// inferred. The operator and the gated hooks use one physical bar.
export const barHeight=.104
export const barRadius=.008
export const catchX=.064
export function bailFrame(lid:Matrix4,k:number,lift:number){
  return child(lid,k*.149,.204,-k*.097,k*(.974-.773*lift))
}
export const bailLift=(time:number,tau:number)=>smooth(-.447,-.03,time)*(1-smooth(5.817,6.2,tau))
export function drawBails(f:Frame,lid:Matrix4,angle:number){
  for(const k of [-1,1])f.draw('srcBail',bailFrame(lid,k,angle))
}

