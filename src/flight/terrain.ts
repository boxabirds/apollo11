import gear from '../data/spacecraft.json'
import {mappedCraters} from '../data/siteMap.ts'
import { clamp, mix, smooth } from './math.ts'

export const LEG_RADIUS=gear.socket[1]
// The front footpad stands this far out along +x. Keep its surroundings level.
const levelRadius=5
export const SITE = { lat:.67416, lon:23.47314 }
// Eagle came to rest yawed 13.3° to the left of its westward approach
// (Mission Report table 9.6-IV: 13.32° abort guidance, 13.23° primary).
// The site frame is fixed to the landed spacecraft: +x leaves the ladder
// and +z the crew's right strut. The survey, the Sun and the Earth are
// turned into this frame, so the moonwalk never needs a compass rose.
export const SITE_YAW=13.3*Math.PI/180
const siteCos=Math.cos(SITE_YAW),siteSin=Math.sin(SITE_YAW)
/** Metres west and north of a point given in the site frame. */
export const compass=(x:number,z:number)=>({west:siteCos*x+siteSin*z,north:siteCos*z-siteSin*x})
/** Site-frame position of a point given in metres west and north. */
export const fromCompass=(west:number,north:number)=>({x:siteCos*west-siteSin*north,z:siteSin*west+siteCos*north})
/** A bearing in the site frame, from one measured west of north. */
export const siteBearing=(fromNorth:number)=>fromNorth-SITE_YAW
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
  clearStage(data)
  origin = elevation(0,0)
}
// The stereo model was made from pictures taken forty years after the
// landing, with Eagle's descent stage still standing. It appears as a
// mound 1.6 m high and some 10 m across on otherwise even ground that
// falls 3° to the east. That mound, not soil, marks where Eagle stands:
// 3.9 m east and 2.3 m south of the catalogued coordinates projected
// into the tile (equirectangular, lat_ts 1° N, central meridian 180° E,
// R=1737400 m, 2 m / pixel, at column 511.538 and row 512.105). Centre
// the site on it and close the surface underneath with a membrane held
// by the surrounding samples. Measured in docs/audit/landing.md.
const stage={u:513.48,v:513.24,radius:4.3}
const sweeps=400
function clearStage(h:Int16Array){
  const cells:number[]=[]
  for(let v=Math.floor(stage.v-stage.radius);v<=stage.v+stage.radius;v++)
    for(let u=Math.floor(stage.u-stage.radius);u<=stage.u+stage.radius;u++)
      if(Math.hypot(u-stage.u,v-stage.v)<stage.radius)cells.push(v*extent+u)
  const inside=new Set(cells),z=new Map<number,number>()
  const around=(j:number)=>[j-1,j+1,j-extent,j+extent]
  // Depend on the rim alone, so that clearing twice changes nothing.
  const rim=cells.flatMap(j=>around(j).filter(k=>!inside.has(k)).map(k=>h[k]))
  const mean=rim.reduce((a,b)=>a+b,0)/rim.length
  for(const j of cells)z.set(j,mean)
  for(let n=0;n<sweeps;n++)for(const j of cells)
    z.set(j,around(j).reduce((sum,k)=>sum+(z.get(k)??h[k]),0)/4)
  for(const j of cells)h[j]=Math.round(z.get(j)!)
}
// West and north here are compass directions from the centre of Eagle.
// The tile is indexed east and south.
// Interpolate both axes with a continuous tangent. The DTM stores samples,
// not flat facets; a linear patch would turn each pixel edge into a crease.
function cubic(a:number,b:number,c:number,d:number,t:number){
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
function row(v:Int16Array,idx:number,t:number){
  return cubic(v[idx-1],v[idx],v[idx+1],v[idx+2],t)
}
function elevation(west:number,north:number) {
  if(!data)return 0
  const u=clamp(stage.u-west/2,1,1021.9999)
  const v=clamp(stage.v-north/2,1,1021.9999)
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
// A worn crater, for a rim at t=1. Impacts and creeping soil round a pit
// off until no edge is left. The steepest part of the wall, at t=.58,
// rises 1.54 times the depth over one radius.
const lipWidth=.5,lipEnd=1.55
function worn(t:number,depth:number,lip:number){
  const bowl=t<1?depth*(1-t*t)**2:0
  const k=(t-lipEnd+lipWidth)/lipWidth
  return (k>-1&&k<1?lip*(1-k*k)**2:0)-bowl
}
const bowls=mappedCraters.map(([west,north,radius,depth,lip])=>({...fromCompass(west,north),radius,depth,lip}))
function mapped(x:number,z:number){
  let h=0
  for(const c of bowls){
    const dx=x-c.x,dz=z-c.z,reach=c.radius*lipEnd
    if(Math.abs(dx)<reach&&Math.abs(dz)<reach)
      h+=worn(Math.hypot(dx,dz)/c.radius*(1+.09*noise(x/c.radius*1.9+c.depth*97,z/c.radius*1.9)),c.depth,c.lip)
  }
  return h
}
// "Literally thousands of little, 1- and 2-foot craters around the area",
// among "a fairly large number" of five feet and up (Armstrong, 103:03:55).
// One to a cell at most. Their numbers fall as the square of the size, and
// nearly all are old: a few hold the depth of a fresh one, about a fifth
// of the width.
type Pits={cell:number,least:number,most:number,share:number,shallow:number,deep:number,aging:number}
const broad:Pits={cell:6.7,least:.55,most:1.7,share:.8,shallow:.018,deep:.16,aging:7}
const little:Pits={cell:1.49,least:.14,most:.42,share:.82,shallow:.035,deep:.17,aging:3.2}
function pits(x:number,z:number,{cell,least,most,share,shallow,deep,aging}:Pits){
  const u=x/cell,v=z/cell,i=Math.floor(u),j=Math.floor(v)
  if(hash(i+211,j+17)+.5>share)return 0
  const radius=least/Math.sqrt(1-(hash(i+27,j-143)+.5)*(1-(least/most)**2))
  // Keep the whole lip inside the cell.
  const slack=cell-2*lipEnd*radius
  const dx=(u-i-.5)*cell-hash(i+29,j+2)*slack,dz=(v-j-.5)*cell-hash(i-72,j-25)*slack
  const t=Math.hypot(dx,dz)/radius
  if(t>=lipEnd*1.06)return 0
  const depth=2*radius*(shallow+(deep-shallow)*(hash(i+101,j-57)+.5)**aging)
  return worn(t*(1+.11*noise(u*17,v*17)),depth,.16*depth)
}
export function measured(x:number,z:number){
  const p=compass(x,z)
  return elevation(p.west,p.north)-origin
}
// Spatial frequencies above the DTM sampling limit are synthetic and
// deterministic. The collision and rendering systems use this same function.
export function ground(x:number,z:number){
  const range=Math.max(Math.abs(x),Math.abs(z))
  // The survey tile is square to the compass, not to the site frame.
  const p=compass(x,z)
  const far=smooth(910,1230,Math.max(Math.abs(p.west),Math.abs(p.north)))
  let h=elevation(p.west,p.north)-origin
  if(far>0)h=mix(h,35*noise(x/350,z/350)+12*noise((x+z)/81,(z-x)/81)+2.1*noise(x/12,z/12)+crater(x,z,193)+crater(.8*x+.6*z,.8*z-.6*x,37),far)
  const a=x*.8+z*.6,b=.8*z-.6*x
  const disturbance=.065*noise(a*1.37,b*1.37)+.026*noise((x-z)*2.91,(x+z)*2.91)+.011*noise(10.3*x,10.3*z)
  // No invented pits where the commander stepped off, "on a very level
  // place" (Armstrong, 109:26:16), nor under the descent engine.
  const open=smooth(levelRadius,levelRadius+1.8,Math.hypot(x-LEG_RADIUS,z))*smooth(1.8,5.2,range)
  const impacts=open&&open*(pits(a+2.51,b+1.47,broad)+pits(.3846*x+.9231*z-.21,.3846*z-.9231*x+.8,little))
  // Reduce small-scale relief in the scoured area under the descent engine.
  return h+disturbance*(.46+.54*smooth(.25,4.5,range))+impacts+mapped(x,z)
}
export function footprint(x:number,z:number) {
  const a=ground(x+LEG_RADIUS,z), b=ground(x-LEG_RADIUS,z)
  const c=ground(x,z+LEG_RADIUS), d=ground(x,z-LEG_RADIUS)
  const dx = (a-b)/(2*LEG_RADIUS)
  const dz = (c-d)/(2*LEG_RADIUS)
  return {highest:Math.max(a,b,c,d), height:(a+b+c+d)*.25,
    slope:Math.atan(Math.hypot(dx,dz)), dx, dz, roughness:Math.abs(a+b-c-d)*.5}
}
