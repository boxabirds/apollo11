import {slant} from './daylight.ts'

// A slant column through the air above the *observer*. Between local
// and orbital views the camera is inside the shell and can look out
// along either half of a grazing chord. Concentrate samples near μ=0
// while factoring out most of the secant variation away from the limb.
// Heights in metres. See finiteAir() and chordAir() in globe.wgsl.
export const skySegments=24
const lower=10
const bias=.036
const offsets=Array.from({length:skySegments+1},(_,i)=>bias*i/((1+bias)*skySegments-i))
export const skyColumnSize=4*(skySegments+1)
export function skyColumns(out:Float32Array,offset:number,h:number){
  // The high-altitude fit takes over as the last gas disappears.
  const top=Math.max(0,Math.min(99999.999,h))
  // Anchor an interval at the tropopause where the lapse rate changes.
  // When flying lower, share the available depth between both ranges.
  const mid=Math.min(.68*top,11000)
  for(let i=0;i<=skySegments;i++){
    const c=offsets[i]
    const up=slant(h,c)
    const h0=i<=lower?mid*i/lower:mid+(top-mid)*(i-lower)/(skySegments-lower)
    const half=slant(h0,0)
    const j=offset+4*i
    out[j]=up.gas*(c+bias)
    out[j+1]=up.haze*(c+bias)
    out[j+2]=Math.log(2*half.gas)
    out[j+3]=Math.log(2*half.haze)
  }
}
