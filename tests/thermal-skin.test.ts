import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Frame,M,type Mesh,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {hatch} from '../src/world/launcher.ts'

test('the shut hatch carries the same outer finish before and during heating',()=>{
  const models=['hatchFrame','unifiedHatch','groundCollar']
  const f=new Frame(new Map(models.map(name=>[name,{} as Mesh])))
  for(const [open,heat] of [[true,0],[false,0],[false,.625]] as const){
    f.count=0
    hatch(f,M(),open,heat)
    assert.equal(f.count,open?3:2)
    for(const name of models.slice(0,2)){
      const i=f.names.slice(0,f.count).indexOf(name)
      assert(i>=0)
      assert.equal(f.instances[24*i+17],open?0:81,name)
      assert.equal(f.instances[24*i+18],heat)
    }
  }
})

// Guard the material codes and depth split used for the separate outside
// panels. The cabin side of each part must retain its original finish.
test('the hatch cover lies outside the cabin lining and clear of the window',()=>{
  const mesh=gunzipSync(readFileSync('public/assets/models/unifiedHatch.mesh'))
  const bound=(code:number)=>{
    const values=[]
    for(let i=0;i<mesh.readUInt32LE(4);i++){
      const at=16+i*VERTEX_BYTES
      if(mesh[at+19]===code)values.push(mesh.readFloatLE(at+8))
    }
    assert(values.length>0)
    return [Math.min(...values),Math.max(...values)]
  }
  assert(bound(12)[0]>.05)
  assert(bound(30)[1]<0)
  assert(bound(8)[1]>bound(12)[1])
})
