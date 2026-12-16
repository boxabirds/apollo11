import { EARTH } from './dynamics.ts'
import { DEG } from './math.ts'

// WGS 84 ellipsoid and the Earth's second zonal harmonic.
export const a=6378137, f=1/298.257223563, e2=f*(2-f), j2=.00108262668
export const primeVertical=(lat:number)=>a/Math.sqrt(1-e2*Math.sin(lat)**2)

// Ground height is normal to the ellipsoid. Space-fixed flight path is
// measured from the geocentric horizontal (mission report table 7-I).
export function positionAt(lat:number,h:number){
  const n=primeVertical(lat)
  const x=(n+h)*Math.cos(lat), z=(n*(1-e2)+h)*Math.sin(lat)
  return {r:Math.hypot(x,z),latitude:Math.atan2(z,x)}
}
export function datum(lat:number){
  return positionAt(lat,0).r-EARTH.radius
}
export const EI=400000*.3048
export const entryFix={lat:-3.19*DEG,lon:171.96*DEG,hdg:50.18*DEG}
export const entrySpeed=36194.4*.3048,entryGamma=-6.483*DEG
export const entryPosition=positionAt(entryFix.lat,EI)
