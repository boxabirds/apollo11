// Absolute light for the cloud lab, in one unit: kilocandela per square
// metre for radiance, kilolux for irradiance. Blackbody radiance comes from
// Planck's law through the CIE 1931 2° observer, so the fire and the Sun are
// on one scale and the exposure does the rest.

// CIE 1931 colour matching functions, the multi-lobe fit of Wyman, Sloan
// and Shirley, "Simple Analytic Approximations to the CIE XYZ Color
// Matching Functions", JCGT 2(2) 2013, table 1. Wavelength in nm.
const lobe=(l:number,mu:number,s1:number,s2:number)=>{const t=(l-mu)/(l<mu?s1:s2);return Math.exp(-.5*t*t)}
const xBar=(l:number)=>1.056*lobe(l,599.8,37.9,31)+.362*lobe(l,442,16,26.7)-.065*lobe(l,501.1,20.4,26.2)
const yBar=(l:number)=>.821*lobe(l,568.8,46.9,40.5)+.286*lobe(l,530.9,16.3,31.1)
const zBar=(l:number)=>1.217*lobe(l,437,11.8,36)+.681*lobe(l,459,26,13.8)
const h=6.62607015e-34,c=299792458,k=1.380649e-23
const peakEfficacy=683           // lm/W at 555 nm, SI definition of the candela
const kilo=1e-3
/** Spectral radiance, W/(m² sr m). */
const planck=(metres:number,kelvin:number)=>2*h*c*c/metres**5/Math.expm1(h*c/(metres*k*kelvin))
/** Linear sRGB (Rec. 709 primaries) from CIE XYZ, IEC 61966-2-1. */
export const xyzToRgb=(x:number,y:number,z:number):[number,number,number]=>
  [3.2406*x-1.5372*y-.4986*z,-.9689*x+1.8758*y+.0415*z,.0557*x-.204*y+1.057*z]
/** Blackbody radiance as linear sRGB in kcd/m², luminance in the fourth place. */
export function blackbody(kelvin:number):[number,number,number,number]{
  if(kelvin<200)return [0,0,0,0]
  let x=0,y=0,z=0
  for(let l=380;l<=780;l++){const b=planck(l*1e-9,kelvin)*1e-9;x+=b*xBar(l);y+=b*yBar(l);z+=b*zBar(l)}
  const s=peakEfficacy*kilo
  const [r,g,bl]=xyzToRgb(x*s,y*s,z*s)
  // Low temperatures fall outside the sRGB gamut in blue: clip, keep luminance.
  return [Math.max(0,r),Math.max(0,g),Math.max(0,bl),y*s]
}
export const tableStep=10,tableSize=1024   // kelvin per entry, entries: 0 to 10,230 K
export function planckTable(){
  const out=new Float32Array(tableSize*4)
  for(let i=0;i<tableSize;i++)out.set(blackbody(i*tableStep),i*4)
  return out
}
/** Colour of a blackbody of unit luminance. */
export function tint(kelvin:number):[number,number,number]{
  const [r,g,b,y]=blackbody(kelvin)
  return [r/y,g/y,b/y]
}
export const luminance=(rgb:readonly number[])=>.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]

// CIE standard general sky, type 13 (cloudless, polluted atmosphere), from
// CIE S 011/E:2003. The morning was hazy: diffuse 227 W/m² beside a direct
// beam of only 318 W/m² normal (AS-506 Table A-2).
export const sky={a:-1,b:-.32,c:16,d:-3,e:.3}
const gradation=(cosZ:number)=>1+sky.a*Math.exp(sky.b/Math.max(cosZ,.01))
const indicatrix=(chi:number)=>1+sky.c*(Math.exp(sky.d*chi)-Math.exp(sky.d*Math.PI/2))+sky.e*Math.cos(chi)**2
/** Luminance of the sky in a direction relative to the zenith. */
export function skyShape(dir:readonly number[],sun:readonly number[]){
  const cosZ=dir[1],zs=Math.acos(sun[1])
  const chi=Math.acos(Math.max(-1,Math.min(1,dir[0]*sun[0]+dir[1]*sun[1]+dir[2]*sun[2])))
  return indicatrix(chi)*gradation(cosZ)/(indicatrix(zs)*gradation(1))
}
// Colour of the sky from the horizon (whiter) to the zenith, of unit luminance.
export function skyColour(cosZ:number,blue:number):[number,number,number]{
  const zenith=[mixN(1,.55,blue),mixN(1,.72,blue),1.0]
  const horizon=[.93,.95,1]
  const w=Math.sqrt(Math.max(0,cosZ))
  const rgb=[0,1,2].map(i=>mixN(horizon[i],zenith[i],w))
  const y=luminance(rgb)
  return [rgb[0]/y,rgb[1]/y,rgb[2]/y]
}
const mixN=(a:number,b:number,t:number)=>a+(b-a)*t
/** Zenith luminance that gives this horizontal illuminance, and the mean
 * radiance of the upper hemisphere per channel, for the fast renderer's ambient. */
export function skyScale(sun:readonly number[],horizontal:number,blue:number){
  const nz=48,na=96
  let e=0,mean=[0,0,0],solid=0
  for(let i=0;i<nz;i++){
    const cz=(i+.5)/nz,sz=Math.sqrt(1-cz*cz)
    for(let j=0;j<na;j++){
      const a=(j+.5)/na*2*Math.PI,dir=[sz*Math.cos(a),cz,sz*Math.sin(a)]
      const d=1/nz*2*Math.PI/na   // solid angle: d(cosZ) dphi
      const l=skyShape(dir,sun),col=skyColour(cz,blue)
      e+=l*cz*d;solid+=d
      for(let c=0;c<3;c++)mean[c]+=l*col[c]*d
    }
  }
  const zenith=horizontal/e
  return {zenith,mean:mean.map(m=>m*zenith/solid)}
}
