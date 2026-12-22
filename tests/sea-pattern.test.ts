import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {patches} from '../src/flight/sea.ts'

const shader=(name:string)=>readFileSync(new URL('../src/gpu/'+name+'.wgsl',import.meta.url),'utf8')
const water=shader('water'),waves=shader('waves')
const list=(code:string,name:string)=>code.match(new RegExp('const '+name+'=array<[^>]+>\\(([^;]+)\\);'))![1]

test('far whitecaps are thresholded as the near ones are',()=>{
  assert.equal(list(waves,'foamWeight'),list(water,'foamWeight'))
  // Near foam is a net of cells. The far sea shows its mean, from the same curves.
  const body=(code:string,name:string)=>code.match(new RegExp('fn '+name+'\\([^{]+\\{([^}]+)\\}'))?.[1]
  for(const name of ['froth','netCover','foamTone']){
    assert.ok(body(water,name),name)
    assert.equal(body(waves,name),body(water,name))
  }
  assert.match(body(waves,'whitecap')!,/netCover\(froth\(x\)\)\*foamTone\(froth\(x\)\)/)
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
