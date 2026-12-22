import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {landMesh,landRadius,roadMesh,perimeter,roads,placePlants,plantMesh,fromMap,mapWidth,maxPlants} from '../src/world/capeGround.ts'
import {padGround} from '../src/world/launchCloud.ts'
// @ts-expect-error The modelling kit is plain JavaScript.
import {finishes} from '../models/kit.mjs'

const shader=readFileSync('src/gpu/cape.wgsl','utf8'),materials=readFileSync('src/gpu/capeGround.wgsl','utf8')
const constant=(name:string)=>Number(shader.match(new RegExp('const '+name+'=(-?[\\d.]+)'))![1])
const read=({vertices}:{vertices:Uint8Array<ArrayBuffer>})=>{
  const f=new Float32Array(vertices.buffer),out=[]
  for(let i=0;i<vertices.length;i+=VERTEX_BYTES)out.push({x:f[i/4],y:f[i/4+1],z:f[i/4+2],k:vertices[i+19],up:new Int8Array(vertices.buffer)[i+13]})
  return out
}
// A photograph of even tone, with water over the eastern half when asked.
const photo=(tone:number,water=false,size=64)=>{
  const pixels=new Uint8ClampedArray(size*size*4)
  for(let i=0;i<size*size;i++){
    const wet=water&&i%size>=size/2
    pixels.set(wet?[60,80,115,255]:[tone+6,tone,tone*.7,255],4*i)
  }
  return {pixels,size}
}

test('the ground mesh is a whole disc at the height the launch cloud is solved for',()=>{
  const mesh=landMesh(),v=read(mesh)
  const curve=landRadius**2/(2*6371000)
  for(const p of v)assert(p.y<=padGround&&p.y>=padGround-curve-1e-3&&p.up===127)
  // Area of the triangles against that of the polygon: no holes, no overlaps.
  let area=0
  for(let i=0;i<mesh.indices.length;i+=3){
    const [a,b,c]=[...mesh.indices.subarray(i,i+3)].map(j=>v[j])
    area+=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))/2
  }
  const sides=72,whole=sides/2*landRadius**2*Math.sin(2*Math.PI/sides)
  assert(Math.abs(area/whole-1)<1e-4,area+' '+whole)
})
test('every finish of the ground has a branch in its shader and none is shared with other materials',()=>{
  const [low,high]=materials.match(/capeFinish=vec2i\((\d+),(\d+)\)/)!.slice(1).map(Number)
  const codes=[...materials.matchAll(/const kind\w+=(\d+)/g),...materials.matchAll(/;const kind\w+=(\d+)/g)].map(m=>Number(m[1]))
  for(const k of codes)assert(k>=low&&k<=high)
  const ours=Object.entries(finishes as Record<string,[string,number]>).filter(([,f])=>f[1]>=low&&f[1]<=high).map(([name])=>name)
  assert.deepEqual(ours.sort(),['farBlack','farRust','farSteel','farWhite','padConcrete','refractory','riverRock'])
  for(const mesh of [landMesh(),roadMesh(),plantMesh(photo(60))])for(const p of read(mesh))assert(p.k>=low&&p.k<=high)
})
test('roads lead to the perimeter road or a propellant store, and lie above the plain only by a hair',()=>{
  const distance=(x:number,z:number)=>Math.min(...perimeter.map(([ax,az],i)=>{
    const [bx,bz]=perimeter[(i+1)%perimeter.length],dx=bx-ax,dz=bz-az
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)))
    return Math.hypot(x-ax-t*dx,z-az-t*dz)
  }))
  const stores=[[256,373],[264,-404]],yard=85   // spheres in models/complex.mjs, metres of paving round them
  for(const {path} of roads)assert(path.some(([x,z])=>distance(x,z)<16||stores.some(([a,b])=>Math.hypot(x-a,z-b)<yard)),JSON.stringify(path))
  for(const p of read(roadMesh()))assert(p.y>padGround-1e-3&&p.y<padGround+3)
})
test('scrub grows on dark dry ground outside the fence, never in water or on sand',()=>{
  const dark=placePlants(photo(60))
  assert(dark.length>2000&&dark.length<=maxPlants,String(dark.length))
  assert.equal(placePlants(photo(200)).length,0)
  for(const p of dark){
    const far=Math.hypot(p.x,p.z)
    assert(far>=465&&far<=1100&&p.h>.9&&p.h<4.6)
  }
  const shoreline=placePlants(photo(60,true))
  assert(shoreline.length>500)
  const [x0,z0]=fromMap(0,0)
  for(const p of shoreline)assert(p.z<z0+.0035*Math.abs(p.x-x0)+1e-6,p.x+' '+p.z)
  // The same photograph always gives the same plants.
  assert.deepEqual(placePlants(photo(60)),dark)
})
test('plants are placed with the same map frame as the shader draws',()=>{
  assert.equal(mapWidth,constant('padMapWidth'))
  const [east,south]=shader.match(/capeDatum=vec2f\((-?[\d.]+),(-?[\d.]+)\)/)!.slice(1).map(Number)
  const turn=constant('capeTurn')
  for(const [n,e] of [[0,0],[500,-300],[-800,900]]){
    // capeMap in cape.wgsl.
    const c=Math.cos(turn),s=Math.sin(turn),x=c*e-s*n,y=s*e+c*n
    const back=fromMap(x+east,-y+south)
    assert(Math.hypot(back[0]-n,back[1]-e)<1e-6,back.join())
  }
})
test('plant sections cover the whole mesh in order',()=>{
  const {sections,indices,vertices,count}=plantMesh(photo(60))
  assert(count>2000)
  assert.equal(sections.at(-1)!.end,indices.length)
  const v=read({vertices})
  let at=0
  for(const s of sections){
    assert(s.end>at)
    for(let i=at;i<s.end;i++){
      const p=v[indices[i]]
      assert(Math.abs(p.x-s.x)<=s.dx+1e-3&&Math.abs(p.z-s.z)<=s.dz+1e-3&&Math.abs(p.y-s.y)<=s.dy+1e-3,[p.x-s.x,p.y-s.y,p.z-s.z,s.dy].join())
    }
    at=s.end
  }
})
test('the assembly building stands 525 ft over its plain and nothing of Pad 39A floats above the fence line',()=>{
  const model=(id:string)=>{
    const b=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh')),out=[]
    for(let i=0;i<b.readUInt32LE(4);i++)out.push([0,4,8].map(o=>b.readFloatLE(16+i*VERTEX_BYTES+o)))
    return out
  }
  const high=Math.max(...model('assembly').map(p=>p[1]))
  assert(Math.abs(high-160)<1.5,String(high))
  // No Shuttle-era tower: the tallest thing in the yard is a floodlight mast.
  const yard=model('padYard')
  assert(Math.max(...yard.map(p=>p[1]))<padGround+30)
  assert(yard.every(p=>Math.hypot(p[0],p[2])<430))
})
