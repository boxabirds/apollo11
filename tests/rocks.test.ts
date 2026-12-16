import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {facets} from '../src/flight/staticSurface.ts'
import {firstBlock,lunarSurface,rockField} from '../src/flight/rocks.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {SightMesh} from './sight-line.ts'

const bed=Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer
setTerrain(bed)
test('the collision list is the drawn field, indexed all round each stone, and follows the survey',()=>{
  const stones=rockField()
  // The mapped and scattered stones round Eagle, then West Crater's blocks.
  assert(stones.length-firstBlock===2200&&firstBlock>4000&&firstBlock<5200,firstBlock+' of '+stones.length)
  assert.equal(rockField(),stones)
  assert.deepEqual(stones.map(s=>s.id).sort((a,b)=>a-b),Array.from({length:stones.length},(_,i)=>i))
  for(const s of stones.filter(s=>s.id<firstBlock)){
    assert(Math.hypot(s.x,s.z)>4)
    assert.equal(s.kind,['basalt','breccia','scoria'][s.id%3])
    assert.equal(s.bed,ground(s.x,s.z))
    assert(s.top>s.bed&&s.matrix.determinant()>0)
    for(const k of [-1,1]){
      const d:number=s.radius+.887
      assert(lunarSurface().nearby(s.x+d*k,s.z).includes(s))
      assert(lunarSurface().nearby(s.x,s.z-d*k).includes(s))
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

