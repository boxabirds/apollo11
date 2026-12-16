import {LB} from './transfer.ts'
import {clamp,G0} from './math.ts'

// SM-107 separation mass and roll inertia, Mission Report table A-I.
// The roll timer waits 2 seconds, then fires for 5.5 s. The separation
// jets continue firing after roll cutoff. Use the short free-flight
// solution while the two spacecraft are close enough to share a view.
// No fitting to the later, poorly observed SM slosh and breakup.
const mass=14549.1*LB,inertia=9143*1.355818
const jet=100*LB*G0
const thrust=4*jet
const acceleration=thrust/mass,alpha=thrust*2.015/inertia
export function serviceMotion(time:number){
  const t=Math.max(0,time)
  const roll=clamp(t-2,0,5.5)
  const omega=alpha*roll
  return {distance:.5*acceleration*t*t,velocity:acceleration*t,omega,
    angle:omega*(roll*.5+Math.max(0,t-7.5)),rolling:t>=2&&t<7.5}
}
