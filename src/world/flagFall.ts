import {Matrix4} from 'three'
import type {State} from '../flight/state.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {staff} from '../data/flagKit.ts'
import {X,Y} from '../gpu/geometry.ts'

// Aldrin, as the ascent engine lit: "I looked up long enough to see the
// flag fall over" (Apollo Expeditions to the Moon, SP-350, ch. 11.6). The
// staff had gone only a little way into the ground. Nothing records which
// way it fell or how fast, so this is a rod tipped outward by the exhaust
// and left to fall about its foot in lunar gravity.
const plumePush=1.1   // rad/s² at ignition, an estimate
const plumeFade=1.2   // s, the stage climbs away and the push dies
const step=1/120
/** The crossbar and cloth keep the staff just off the ground. */
export const flagRest=1.5
const settled=12      // s, long after any fall has ended

/** Lean of the staff from upright, radians, `age` seconds after ignition. */
export function flagLean(age:number){
  if(!(age>0))return 0
  if(age>=settled)return flagRest
  const tip=1.5*MOON_G/staff.total
  let lean=0,rate=0
  for(let t=0;t<age;t+=step){
    rate+=(tip*Math.sin(lean)+plumePush*Math.exp(-t/plumeFade))*step
    lean+=rate*step
    if(lean>=flagRest)return flagRest
  }
  return lean
}
/** Turn applied at the foot of the planted staff, before its own heading. */
export function flagFall(s:State):Matrix4{
  const a=s.astronaut,lean=s.phase==='rise'?flagLean(s.age):0
  if(!lean)return new Matrix4()
  const away=Math.atan2(a.flagX,a.flagZ)
  return Y(away).multiply(X(lean)).multiply(Y(-away))
}
