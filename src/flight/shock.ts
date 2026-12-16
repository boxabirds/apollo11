import {blackbody} from '../data/blackbody.ts'
import {clamp,interpolate,mix} from './math.ts'

// Figures 4–5 of NASA's Apollo radiation analysis, 19720017314. Values
// read from the effective-radius and equilibrium-air plots. Altitude is
// USSA 1962 thousands of feet, speeds thousands of feet per second.
// Restrict the fit to the range of visible emission in this trajectory.
const height=[100,125,150,175,200,225,250,275]
const velocity=[10,15,20,25,30,35,40]
const gap=[
  [.090,.0754,.0640,.0560,.0537,.0569,.0579],
  [.089,.0734,.0613,.0532,.0514,.0546,.0551],
  [.088,.0722,.0590,.0510,.0494,.0527,.0525],
  [.087,.0703,.0571,.0492,.0477,.0514,.0507],
  [.086,.0688,.0550,.0473,.0468,.0496,.0487],
  [.085,.0679,.0532,.0456,.0452,.0481,.0467],
  [.083,.0655,.0512,.0438,.0437,.0465,.0446],
  [.077,.0638,.0491,.0414,.0424,.0445,.0423]
]
// Metres measured normal to the shield at the location of normal shock.
// For S/R away from that point the shader uses the wind-tunnel asymmetry
// from fig. 2. Nonequilibrium, boundary-layer and ablation displacement
// effects on shock shape are not resolved.
export function shockGap(h:number,v:number,incidence:number){
  const u=clamp((h/304.8-height[0])/25,0,height.length-1)
  const i=Math.min(height.length-2,Math.floor(u))
  const normal=mix(interpolate(v/304.8,velocity,gap[i]),interpolate(v/304.8,velocity,gap[i+1]),u-i)
  const radius=interpolate(incidence,[0,5,10,15,20,25,30,33],[15.2,14.91,14.05,12.91,11.62,10.02,8.1,7])
  return normal*radius*.3048
}

// The same grey emissivity as conduct(). The radiance of the hot solid
// is separate from the air/ablator blend in the wake. Interpolate each
// positive channel logarithmically for the Wien tail at low temperature.
export function shieldLight(kelvin:number,virgin:number){
  const t=clamp((kelvin-800)/40,0,blackbody.length-1)
  const i=Math.min(Math.floor(t),blackbody.length-2)
  const a=blackbody[i], b=blackbody[i+1]
  const emissivity=.70+.04*virgin
  return a.map((v,j)=>{
    const u=t-i
    if(v===0)return emissivity*mix(0,b[j],u)
    if(i===0||i+2>=blackbody.length||!blackbody[i-1][j])return emissivity*v*(b[j]/v)**u
    // Catmull–Rom interpolation in the logarithm of exitance.
    const m=.5*Math.log(b[j]/blackbody[i-1][j]),n=.5*Math.log(blackbody[i+2][j]/v)
    const slope=Math.log(b[j]/v)
    return emissivity*v*Math.exp(u*(m+u*(3*slope-2*m-n+u*(m+n-2*slope))))
  })
}
