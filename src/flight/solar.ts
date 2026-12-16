import {clamp} from './math.ts'

// Mean apparent solar radius at 1 AU. The uniforms carry sin(apparent
// body radius), and the dot product of centre directions gives cos(delta).
export const solarRadius=.00465
export const au=149597870700
export const solarAngle=(distance:number)=>Math.asin(695700000/distance)

/** Fraction of a uniform solar disk above a spherical body's limb.
 * Project both silhouettes into the Sun's small angular tangent plane.
 * Only partial eclipses need the area of the two circular segments.
 * This excludes atmospheric refraction, limb darkening and terrain. */
export function solarFraction(radiusRatio:number,cosSeparation:number,sunRadius=solarRadius){
  const radius=Math.asin(clamp(radiusRatio))/sunRadius
  const d=Math.acos(clamp(cosSeparation,-1,1))/sunRadius
  if(d>=radius+1)return 1
  if(d<=radius-1)return 0
  if(d<=1-radius)return 1-radius*radius
  const x=clamp((1+(d-radius)*(d+radius))/(2*d),-1,1)
  const y=Math.sqrt(1-x*x)
  const intersection=Math.acos(x)+radius*radius*Math.atan2(y,d-x)-d*y
  return clamp(1-intersection/Math.PI)
}
