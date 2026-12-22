import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {padModels,rest} from '../src/gpu/assemblies.ts'
import {headMeshes} from '../src/world/headMeshes.ts'

test('every Sculta design has a single runtime loader and a current asset',async()=>{
  const {designs}=await import(new URL('../models/assemblies.mjs',import.meta.url).href)
  const catalogue=JSON.parse(readFileSync('public/assets/models/manifest.json','utf8'))
  // The heads come from scripts/heads.py, everything else from a Sculta design.
  const keys=[...Object.keys(designs),...headMeshes].sort()
  assert.deepEqual([...padModels,...rest].sort(),keys)
  assert.deepEqual(Object.keys(catalogue).sort(),keys)
  for(const key of keys){
    const packed=readFileSync('public/assets/models/'+key+'.mesh')
    const info=catalogue[key]
    assert.equal(packed.length,info.bytes,key)
    const mesh=gunzipSync(packed)
    assert.equal(mesh.readUInt32LE(4),info.verts,key)
    assert.equal(mesh.readUInt32LE(8),info.tris*3,key)
    assert.equal(mesh.length,16+24*info.verts+12*info.tris,key)
    assert(info.parts>0&&info.verts>0&&info.tris>0,key)
  }
})
