import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Frame,M,MAX_DRAWS,type Mesh} from '../src/gpu/geometry.ts'
import {rockField} from '../src/flight/rocks.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {cycle} from '../src/flight/bulk.ts'
import {readSamples,ticks,finished} from '../src/sampling/trace.ts'

// The last scoop used all 6,144 instance slots before the flag liner
// could be drawn at workAt=425.61, particularly in portrait close-ups.
// Bound the cost before distance culling, even for a camera inside the cut.
test('all rocks, sample spills, active scoops and crew fit the same surface frame',()=>{
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  const c=readSamples(Uint8Array.from(gunzipSync(readFileSync('public/assets/world/samples.bin'))).buffer)
  const permanent=c.bulk.flat().filter(p=>p.kind!==3||!p.carried).length
  const largest=Math.max(...c.bulk.map(q=>q.length))
  // bulkSoil skips finished fine grains in previous loads. At the start
  // of any stroke, even the grains from two strokes ago must have settled.
  const end=ticks(c,false,2*cycle)
  assert(c.bulk.flat().every(p=>p.kind!==3||!p.carried||finished(c.data,p,end)))
  const cargo=permanent+2*largest+c.early.flat().length
  const site=rockField().length
  // Around 500 other instances at the last cut. Reserve extra for both
  // astronauts, tools and the whole lander regardless of the active view.
  const other=2048
  assert(site+cargo+other<MAX_DRAWS,'need room for '+(site+cargo+other)+' instances')
  const f=new Frame(new Map()),mesh={} as Mesh,pose=M()
  for(let i=0;i<site+cargo+other;i++)f.draw(mesh,pose)
  f.cloth(mesh,pose,{p:new Float32Array(999),w:9,h:37,wrap:false},1,0,true,'flagLiner')
  assert.equal(f.names[site+cargo+other],'flagLiner')
  assert.equal(f.count,site+cargo+other+1)
  assert(f.count*24<=f.instances.length)
})
