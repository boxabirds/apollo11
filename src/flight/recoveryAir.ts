import {EARTH} from './dynamics.ts'
import {GET} from './transfer.ts'
import {DEG} from './math.ts'
import {seaHeading} from './sea.ts'

// The low clouds of the globe ride in air that moves west along the parallels,
// advect() in globe.wgsl. Places in that air keep their cloud, so the map of the
// recovery area and the deep clouds built on it use the same moving longitude.
export const lowCloudDrift=5/6373400           // radians a second
export const recoveryPoint={lat:13.30*DEG,lon:-169.15*DEG}
export const recoveryWidth=512000              // metres across the map
type Vec=readonly [number,number,number]
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const airPoint=(lat:number,lon:number,time:number):Vec=>{
  const l=lon+lowCloudDrift*time
  return [Math.cos(lat)*Math.cos(l),Math.cos(lat)*Math.sin(l),Math.sin(lat)]
}
// The map lies flat on the splash point at splashdown. Its axes are those of the
// recovery scene: along the sea's heading, and to the right of it.
export const recoveryFrame=(()=>{
  const {lat,lon}=recoveryPoint,l=lon+lowCloudDrift*GET.splash
  const north:Vec=[-Math.sin(lat)*Math.cos(l),-Math.sin(lat)*Math.sin(l),Math.cos(lat)]
  const east:Vec=[-Math.sin(l),Math.cos(l),0]
  const c=Math.cos(seaHeading),s=Math.sin(seaHeading)
  const blend=(a:number,b:number)=>north.map((n,i)=>a*n+b*east[i]) as unknown as Vec
  return {centre:airPoint(lat,lon,GET.splash),along:blend(c,s),across:blend(-s,c)}
})()
/** Where a place stands in the map, in metres from its centre, followed by the
 * map components of the scene's own X and Z axes. Writes into out. */
export function recoveryPlace(lat:number,lon:number,time:number,basis:ArrayLike<number>,out:Float32Array){
  const {along,across}=recoveryFrame,p=airPoint(lat,lon,time),a=lowCloudDrift*time,c=Math.cos(a),s=Math.sin(a)
  out[0]=dot(p,along)*EARTH.radius;out[1]=dot(p,across)*EARTH.radius
  for(let k=0;k<2;k++){
    const i=2*k,x=basis[i],y=basis[3+i]
    const way:Vec=[c*x-s*y,s*x+c*y,basis[6+i]]
    out[4+2*k]=dot(way,along);out[5+2*k]=dot(way,across)
  }
  return out
}
