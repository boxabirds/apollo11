import {clamp,smooth} from '../flight/math.ts'
import type {Frame} from './geometry.ts'

// Relative gain for a virtual tracking camera, separate from direct
// irradiance and geometric eclipse. Only the exterior view adapts.
// In a grazing pass, hold exposure until the beam clears the air.
// x * (1+B)/(1+B*x) is monotone so dawn never dims a bright panel.
export function trackingExposure(f:Frame){
  if(f.mode!==1&&f.mode!==2)return 1
  const moon=f.mode===2
  const body=moon?f.moonSize:f.earthSize
  const clearance=f.sun.y+Math.sqrt(Math.max(0,1-body*body))
  const shadow=(moon?3.32:2.64)*smooth(.002,.097,-clearance)
  let haze=0
  if(!moon&&f.earthSize>.7){
    const x=clamp(f.light*f.params[129]/f.params[134])
    haze=(3.2/(1+2.2*x)-1)*smooth(.7,.86,f.earthSize)*smooth(20e3,90e3,f.altitude)
  }
  return 1+Math.max(shadow,haze)*(1-clamp(f.heat*3))
}
