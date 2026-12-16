import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {M,V,X,Y} from '../src/gpu/geometry.ts'
import {facets} from '../src/flight/staticSurface.ts'
import {firstBlock,lunarSurface,rockField} from '../src/flight/rocks.ts'
import {ground,rocks,setTerrain} from '../src/flight/terrain.ts'
import {SightMesh} from './sight-line.ts'

const bed=Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer
setTerrain(bed)
test('the collision list preserves the seeded WebGPU field and refreshes on DTM changes',()=>{
  const stones=rockField()
  // The scatter round Eagle, and the blocks of the West Crater field.
  assert.equal(stones.filter(s=>s.id<firstBlock).length,2649)
  assert.equal(stones.length,2649+2200)
  assert.equal(rockField(),stones)
  const byId=new Map(stones.map(s=>[s.id,s]))
  const field=[...rocks(963,61,419),...rocks(816,175,129),...rocks(916,790,922)]
  for(const [id,{x,z,size,angle}]of field.entries()){
    const s=byId.get(id)
    if(Math.hypot(x,z)<4.8){assert(!s);continue}
    assert(s)
    const r=size*(.64+.22*Math.cos(.493*id))
    const adjacent=Math.min(1,Math.hypot(x,z)/21)
    const matrix=M(x,ground(x,z)-r*.11,z).multiply(Y(angle*2))
      .multiply(X(.33*Math.sin(3*id))).scale(V(1,.65+.59*adjacent,1.35).multiplyScalar(r))
    assert.equal(s.kind,['basalt','breccia','scoria'][id%3])
    assert.equal(s.shade,.82+.24*Math.sin(3.7*id))
    assert.deepEqual(s.matrix.elements,matrix.elements)
    for(const k of [-1,1]){
      const d:number=s.radius+.887
      assert(lunarSurface().nearby(x+d*k,z).includes(s))
      assert(lunarSurface().nearby(x,z-d*k).includes(s))
    }
  }
  try{
    setTerrain(new ArrayBuffer(bed.byteLength))
    const next=rockField()
    assert.notEqual(stones,next)
    assert(next.some((s,i)=>s.bed!==stones[i].bed))
    assert(lunarSurface().nearby(next[0].x,next[0].z).includes(next[0]))
  }finally{setTerrain(bed)}
})

test('every Sculta fragment triangle and diagonal survives the collision export',()=>{
  for(const name of ['basalt','breccia','scoria']){
    const shape=SightMesh.read(name)
    const stone=rockField().find(s=>s.kind===name)!
    const f=facets(stone)
    let j=0
    shape.forEachFace((a,b,c)=>{
      for(const v of [a,b,c])assert.deepEqual(v.clone().applyMatrix4(stone.matrix),f.vertices[f.index[j++]])
    })
    assert.equal(j,f.index.length)
    assert.equal(Math.max(...f.vertices.map(p=>p.y)),stone.top)
    for(const p of f.vertices)assert(Math.hypot(p.x-stone.x,p.z-stone.z)<=stone.radius+1e-8)
  }
})

