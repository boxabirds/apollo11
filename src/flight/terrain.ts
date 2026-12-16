import gear from '../data/spacecraft.json'
import { clamp, mix, smooth, random } from './math.ts'

export const SITE = { lat:.67416, lon:23.47314 }
const extent=1024
let data:Int16Array|undefined
export let terrainRevision=0
let origin=0
export const hasTerrain = () => !!data
// A worker can take ownership of this buffer without detaching the live DTM.
export const copyTerrain=()=>data?.slice().buffer
export function setTerrain(binary:ArrayBuffer) {
  if(binary.byteLength!==extent*extent*2)throw new Error('Incomplete LROC terrain')
  terrainRevision++
  data = new Int16Array(binary)
  origin = elevation(0,0)
}
// Project the reference site into NAC DTM pixel centres (equirectangular,
// lat_ts 1° N, central meridian 180° E, R=1737400 m, 2 m / pixel).
// West is +x (downrange), north is +z. The tile is indexed east and south.
// Interpolate both axes with a continuous tangent. The DTM stores samples,
// not flat facets; a linear patch would turn each pixel edge into a crease.
function cubic(a:number,b:number,c:number,d:number,t:number){
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
function row(v:Int16Array,idx:number,t:number){
  return cubic(v[idx-1],v[idx],v[idx+1],v[idx+2],t)
}
function elevation(x:number,z:number) {
  if(!data)return 0
  const u=clamp(511.53800265-x/2,1,1021.9999)
  const v=clamp(512.10503903-z/2,1,1021.9999)
  const j=(v|0)*extent+(u|0),a=u%1
  return .01*cubic(row(data,j-extent,a),row(data,j,a),row(data,j+extent,a),row(data,j+2*extent,a),v%1)
}
function hash(x:number,z:number){
  let n=Math.imul(x,0x9e3779b1)^Math.imul(z,0x7fb5d329)
  n=Math.imul(n^n>>>16,0x7feb352d)
  n=Math.imul(n^n>>>15,0x846ca68b)
  return ((n^n>>>16)>>>0)/4294967296-.5
}
function noise(x:number,z:number) {
  const i=Math.floor(x),j=Math.floor(z),a=smooth(0,1,x-i),b=smooth(0,1,z-j)
  return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)
}
// A compact impact profile with an excavated bowl, a rounded ejecta rim,
// and continuous elevation at its boundary. Keep each centre far enough
// from its cell edges that the complete rim fits. Superimpose independent,
// differently rotated fields to avoid aligning the craters.
function crater(x:number,z:number,cell:number){
  const u=x/cell,v=z/cell,i=Math.floor(u),j=Math.floor(v)
  const r=.066+.199*(hash(i+27,j-143)+.5)
  const a=u-i-.5-hash(i+29,j+2)*(1-3.16*r)
  const b=v-j-.5-hash(i-72,j-25)*(1-3.16*r)
  const rr=(a*a+b*b)/(r*r)
  if(rr>=2.48)return 0
  const t=Math.sqrt(rr)*(1+.082*noise(u*17,v*17))
  const scuff=.44+.98*(hash(i+101,j-57)+.5)
  const bowl=-.26*(1-smooth(.09,.94,t))
  const rim=.068*(1-smooth(.018,t>.93?.54:.37,Math.abs(t-.93)))
  return (bowl+rim)*r*cell*scuff*(1-smooth(1.33,1.53,t))
}
export function measured(x:number,z:number){return elevation(x,z)-origin}
// Spatial frequencies above the DTM sampling limit are synthetic and
// deterministic. The collision and rendering systems use this same function.
export function ground(x:number,z:number){
  const range=Math.max(Math.abs(x),Math.abs(z))
  const far=smooth(910,1230,range)
  let h=measured(x,z)
  if(far>0)h=mix(h,35*noise(x/350,z/350)+12*noise((x+z)/81,(z-x)/81)+2.1*noise(x/12,z/12)+crater(x,z,193)+crater(.8*x+.6*z,.8*z-.6*x,37),far)
  const a=x*.8+z*.6,b=.8*z-.6*x
  const disturbance=.065*noise(a*1.37,b*1.37)+.026*noise((x-z)*2.91,(x+z)*2.91)+.011*noise(10.3*x,10.3*z)
  const impacts=crater(a+2.51,b+1.47,5.75)+crater(.3846*x+.9231*z-.21,.3846*z-.9231*x+.8,1.49)
  // Reduce small-scale relief in the scoured area under the descent engine.
  return h+disturbance*(.46+.54*smooth(.25,4.5,range))+impacts*smooth(1.8,5.2,range)
}
export const LEG_RADIUS=gear.socket[1]
export function footprint(x:number,z:number) {
  const a=ground(x+LEG_RADIUS,z), b=ground(x-LEG_RADIUS,z)
  const c=ground(x,z+LEG_RADIUS), d=ground(x,z-LEG_RADIUS)
  const dx = (a-b)/(2*LEG_RADIUS)
  const dz = (c-d)/(2*LEG_RADIUS)
  return {highest:Math.max(a,b,c,d), height:(a+b+c+d)*.25,
    slope:Math.atan(Math.hypot(dx,dz)), dx, dz, roughness:Math.abs(a+b-c-d)*.5}
}
export function rocks(count:number, radius:number, seed:number) {
  const rng=random(seed)
  return Array.from({length:count},()=>{
    const a=rng()*Math.PI*2
    const r=radius*Math.pow(rng(),.8)
    const x=r*Math.cos(a),z=r*Math.sin(a)
    const size=(.03+Math.pow(rng(),6)*.42)*clamp(r/10,.16,2)*Math.max(1,r/90)
    return { x,z,size,angle: rng()*Math.PI }
  })
}
