import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Frame,M,type Mesh,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {initShield} from '../src/flight/entry.ts'
import {initProfile} from '../src/flight/entryThermal.ts'
import {thermalSkin} from '../src/world/thermalSkin.ts'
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
  assert(bound(110)[1]<0) // the painted lining, madeEnamel in materials.wgsl
  assert(bound(8)[1]>bound(12)[1])
})

test('the cone and hatch share the four heat loads and keep the aft shield emission intact',()=>{
  const models=['recovered','hatchFrame','unifiedHatch','other']
  const h=initShield()
  h.profile=initProfile()
  const cols=[h,h.profile.lee,h.profile.yaw,h.profile.shoulder]
  for(const [i,c] of cols.entries())c.energy=(120+11*i)*1e6
  h.profile.center.virgin[0]=.25
  const f=new Frame(new Map(models.map(name=>[name,{} as Mesh])))
  f.texels=4
  f.draw('recovered',M(),1,0,true,.65)
  hatch(f,M(),false,.65)
  f.draw('other',M())
  thermalSkin(f,h,0)
  assert.equal(f.texels,12)
  for(let i=0;i<3;i++){
    const p=24*i
    assert.equal(f.instances[p+20],12,models[i])
    assert.equal(f.instances[p+21],-1,models[i])
  }
  assert.equal(f.instances[3*24+21],0)
  assert(Math.abs(f.fabrics[12+3]-.55*.75)<1e-6)
  assert.deepEqual([...f.fabrics.slice(32,36)],[120,131,142,153])
  // No profile on a single-column legacy save. Its scalar scorch survives.
  h.profile=null
  const old=f.count
  f.draw('recovered',M(),1,0,true,.5)
  thermalSkin(f,h,old)
  assert.equal(f.texels,12)
  assert.equal(f.instances[24*old+18],.5)
  assert.equal(f.instances[24*old+21],0)
})
