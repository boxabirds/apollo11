// node --import tsx scripts/audit-sunrise.mjs
// Compare both run-time horizons to a denser independent reconstruction
// from the mission's 128 px/degree SLDEM belt. Keep that atlas off the
// main thread in the game.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {MOON} from '../src/flight/dynamics.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {ridgeSunrise} from '../src/flight/pace.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lunarView} from '../src/world/celestial.ts'
import {LunarHorizon} from '../src/world/lunarHorizon.ts'
import {decodeMap,globalField,orbitField,highWidth,highHeight} from '../src/world/moon-height.ts'
import {Frame,V} from '../src/gpu/geometry.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const source=id=>gunzipSync(readFileSync('public/assets/world/'+id+'.bin'))
const relief=source('lola'),f=new Frame(new Map()),seed=Mission.start('low','easy').s
const gpu=new Uint16Array(highWidth*highHeight)
decodeMap(source('equator'),orbitField,gpu,false)
const atlas=new DataView(gpu.buffer)
const pixel=(i,j)=>{
  const z=gpu[j*highWidth+i]
  return atlas.getFloat16?atlas.getFloat16(2*(j*highWidth+i),true):
    (z&32768?-1:1)*(1024+(z&1023))*2**(((z>>10)&31)-25)
}
function height(lon,lat){
  const u=(lon/DEG+360)%360/60,k=Math.floor(u)
  const x=(u-k)*7680+15.5,y=(3-lat/DEG)*128+15.5+800*k
  assert(Math.abs(lat/DEG)<3)
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  return ((1-a)*pixel(i,j)+a*pixel(i+1,j))*(1-b)+((1-a)*pixel(i,j+1)+a*pixel(i+1,j+1))*b
}
// The Sun is a distant uniform disc in the local camera plane. For each
// column, project the survey point into the observer's tangent frame and
// find the highest silhouette in angular elevation.
function reference(lon,lat,r,sun,radius,n=41){
  const R=MOON.radius,horizontal=Math.hypot(sun.x,sun.z)
  const up=V(Math.cos(lon)*Math.cos(lat),Math.sin(lon)*Math.cos(lat),Math.sin(lat))
  const east=V(-Math.sin(lon),Math.cos(lon),0),north=V().crossVectors(up,east)
  const toward=east.clone().multiplyScalar(-sun.x).addScaledVector(north,sun.z).normalize()
  const right=V().crossVectors(up,toward)
  const pivot=Math.acos(R/r),elevation=Math.asin(sun.y)
  let light=0,total=0
  const q=V()
  for(let i=0;i<n;i++){
    const x=((2*i+1)/n-1)*radius
    const dir=toward.clone().addScaledVector(right,x/horizontal).normalize()
    let peak=-Math.PI
    for(let p=pivot-.16;p<=pivot+.16;p+=DEG/256){
      q.copy(up).multiplyScalar(Math.cos(p)).addScaledVector(dir,Math.sin(p))
      q.multiplyScalar(R+height(Math.atan2(q.y,q.x),Math.asin(q.z))).addScaledVector(up,-r)
      peak=Math.max(peak,Math.asin(q.dot(up)/q.length()))
    }
    const y=Math.sqrt(radius*radius-x*x)
    total+=2*y
    light+=clamp(y+elevation-peak,0,2*y)
  }
  return light/total
}
function view(t){
  const m=new Mission('easy')
  m.s=structuredClone(seed)
  m.step(t-seed.time)
  lunarView(f,m.s,false)
  return [f.longitude*DEG,f.latitude*DEG,MOON.radius+f.altitude,f.sun,f.params[131]]
}
function half(solve){
  let lo=ridgeSunrise-22,hi=ridgeSunrise+22
  while(hi-lo>.001){
    const t=(lo+hi)/2
    if(solve(...view(t))>.5)hi=t
    else lo=t
  }
  return +((lo+hi)/2).toFixed(3)
}
const benchmarks=[]
for(const [label,w] of [['desktop',globalField.w],['reduced',globalField.w/2]]){
  const raw=new Uint16Array(w*w/2)
  decodeMap(relief,globalField,raw,w<globalField.w)
  const map=new LunarHorizon(raw,w,w/2)
  const halfGET=half(map.visible.bind(map)),args=view(halfGET)
  const cost=[]
  for(let j=0;j<15;j++){
    const count=120,t=performance.now()
    for(let i=0;i<count;i++)map.visible(...args,f.params)
    cost.push((performance.now()-t)/count)
  }
  cost.sort((a,b)=>a-b)
  const centerline=Math.asin(f.params[168])
  const crest=Math.cos(centerline)*args[2]-MOON.radius
  benchmarks.push({label,halfGET,bytes:map.heights.byteLength,equivalentHeightM:+crest.toFixed(1),
    medianMs:+cost[7].toFixed(4)})
}
const high=half(reference)
console.table(benchmarks)
console.log('SLDEM half-light GET',high,'s')
for(const result of benchmarks){
  assert(Math.abs(result.halfGET-ridgeSunrise)<.5)
  assert(Math.abs(result.halfGET-high)<1)
}
