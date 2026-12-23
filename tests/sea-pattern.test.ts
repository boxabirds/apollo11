import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {patches} from '../src/flight/sea.ts'

const shader=(name:string)=>readFileSync(new URL('../src/gpu/'+name+'.wgsl',import.meta.url),'utf8')
const water=shader('water'),waves=shader('waves')
const list=(code:string,name:string)=>code.match(new RegExp('const '+name+'=array<[^>]+>\\(([^;]+)\\);'))![1]

test('whitecaps seen from the air lie along the crests and are weighed as the near ones are',()=>{
  assert.equal(list(waves,'foamWeight'),list(water,'foamWeight'))
  const vector=(code:string,name:string)=>code.match(new RegExp('const '+name+'=vec2f\\(([^)]+)\\)'))![1].split(',').map(Number)
  // The wave pass draws the breaking out along the same crosswind axis as the sea's shader.
  assert.deepEqual(vector(waves,'crosswind'),vector(water,'crosswind'))
  const wind=vector(water,'downwind'),crest=vector(water,'crosswind')
  assert.ok(Math.abs(wind[0]*crest[0]+wind[1]*crest[1])<1e-6)
  // Streaks are several times as long as they are wide, across the wind.
  for(const name of ['streakCells','threadCells']){
    const [along,across]=vector(water,name)
    assert.ok(along>4*across,name)
  }
  // Close to the camera, and so round the capsule, the sea keeps its net of foam.
  const [inner,outer]=vector(water,'aerial')
  assert.ok(inner>=50&&outer>=2*inner)
})
test('foam outlives a change in the number of wave layers',()=>{
  // The descent adds layers at 265 m and 55 m. Only a new layer starts without foam.
  assert.match(waves,/select\(0\.,old,f32\(l\)<run\.warm\)/)
  assert.match(readFileSync(new URL('../src/gpu/water.ts',import.meta.url),'utf8'),/Math\.min\(this\.stages,depth\)/)
})
test('each wave patch is cut into cells smaller than itself, and left whole round Columbia',()=>{
  const share=list(water,'cellShare').split(',').map(Number)
  assert.equal(share.length,patches.length)
  for(const s of share)assert.ok(s>.3&&s<1)
  const calm=[...list(water,'calm').matchAll(/vec2f\(([\d.]+),([\d.]+)\)/g)].map(m=>[+m[1],+m[2]])
  // The hull solver floats on the longest patch, so its calm reaches well past the
  // capsule and its spread of wave crests. The others reach past the hull.
  assert.ok(calm[0][0]>=patches[0]/3)
  for(const [inner,outer] of calm)assert.ok(inner>=20&&outer>inner)
})
