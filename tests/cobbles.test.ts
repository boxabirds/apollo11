import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {clearGround,rockField,rockOutlines} from '../src/flight/rocks.ts'
import {landscape} from '../src/world/regolith.ts'
import {pebbleLimit,withPebbles} from '../src/world/pebbles.ts'
import {bankReach,bankedRock,cobbleDensity,outline,rockWords,withCobbles} from '../src/world/cobbles.ts'
import {terrainPatches} from '../src/world/terrainPatches.ts'
import {Land} from '../src/gpu/land.ts'
import {SightMesh} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const x0=12,z0=9
const land=landscape(1,x0,z0),pebbles=withPebbles(land,x0,z0,false)
const rocks=rockOutlines(x0,z0,bankReach,bankedRock,outline),benches=clearGround()
const bed=withCobbles(pebbles,land,x0,z0,rocks,benches,false)
const at=new Float32Array(bed.vertices.buffer)

test('cobbles and banked soil go between the ground and the pebbles, and leave both as they were',()=>{
  const added=bed.rings[0]-pebbles.rings[0]
  assert(added>0)
  assert.deepEqual(bed.indices.subarray(0,pebbles.rings[0]),pebbles.indices.subarray(0,pebbles.rings[0]))
  assert.deepEqual(bed.indices.subarray(bed.rings[0]),pebbles.indices.subarray(pebbles.rings[0]))
  assert.deepEqual(bed.rings,pebbles.rings.map(n=>n+added))
  assert.deepEqual(bed.vertices.subarray(0,pebbles.vertices.length),pebbles.vertices)
  for(const i of bed.indices)assert(i<bed.vertices.length/24)
  assert.equal(pebbleLimit(bed.rings,0),bed.bands!.at(-1))
})
test('no cobble lies on ground the crew work on, and the count follows the curve',()=>{
  const cobbles=new Map<string,[number,number]>()
  // Tops alone have full height in v. Banks and the soil have none.
  const uv=new Uint16Array(bed.vertices.buffer)
  for(let i=pebbles.vertices.length/24;i<bed.vertices.length/24;i++)
    if(uv[i*12+11]===65535)cobbles.set(at[i*6]+','+at[i*6+2],[at[i*6],at[i*6+2]])
  const area=Math.PI*40**2
  assert(cobbles.size>area*cobbleDensity*.85&&cobbles.size<area*cobbleDensity*1.05,cobbles.size+' cobbles')
  for(const [x,z] of cobbles.values())for(let k=0;k<benches.length;k+=3)
    assert(Math.hypot(x-benches[k],z-benches[k+1])>benches[k+2]-.04)
})
test('every rock near by that is wide enough has an outline that goes round it',()=>{
  const wide=rockField().filter(s=>s.radius*2>=bankedRock&&Math.hypot(s.x-x0,s.z-z0)<=bankReach)
  assert(rocks.length/rockWords>wide.length*.95,rocks.length/rockWords+' of '+wide.length)
  for(let k=0;k<rocks.length;k+=rockWords){
    const s=wide.find(s=>Math.fround(s.x)===rocks[k]&&Math.fround(s.z)===rocks[k+1])!
    for(let j=0;j<outline;j++)assert(rocks[k+3+j]>0&&rocks[k+3+j]<=s.radius+1e-6)
  }
})
test('pebbles too far from the eye to stand up are not drawn, and none that stand are left out',()=>{
  const sections=terrainPatches(bed,x0,z0),mesh={sections,length:0}
  const land={stones:{mesh,rings:bed.rings,high:bed.high},x:x0,z:z0}
  const eye={x:x0+11,y:1.6,z:z0-3}
  Land.prototype.visible.call(land as unknown as Land,{cam:{eye},fieldLight:true} as never)
  let first=0,drawn=0
  for(const part of sections){
    if(first>=bed.rings[0])for(let i=first;i<part.end;i+=3){
      const k=bed.indices[i]*6
      if(Math.hypot(at[k]-eye.x,at[k+2]-eye.z)<10.6)assert(!part.sunk&&part.end<=mesh.length)
      if(!part.sunk&&i<mesh.length)drawn++
    }
    first=part.end
  }
  const all=(bed.indices.length-bed.rings[0])/3
  assert(drawn>0&&drawn<all*.35,drawn+' of '+all)
})
test('the close look of a rock stays inside the shape boots meet, and near it from every side',()=>{
  const points=(name:string)=>{
    const p:number[][]=[]
    SightMesh.read(name).forEachFace((...face)=>{for(const v of face)p.push([v.x,v.y,v.z])})
    return p
  }
  const reach=(p:number[][],d:number[])=>Math.max(...p.map(v=>v[0]*d[0]+v[1]*d[1]+v[2]*d[2]))
  for(const kind of ['basalt','breccia','scoria']){
    const solid=points(kind)
    for(const n of [1,2,3]){
      const look=points(kind+n)
      for(let k=0;k<24;k++)for(const rise of [0,.4,.9]){
        const a=k/12*Math.PI,d=[Math.cos(a)*Math.cos(rise),Math.sin(rise),Math.sin(a)*Math.cos(rise)]
        const out=reach(solid,d),drawn=reach(look,d)
        assert(drawn<=out+.001&&drawn>out*.74,kind+n+' reaches '+drawn+' of '+out)
      }
    }
  }
})
