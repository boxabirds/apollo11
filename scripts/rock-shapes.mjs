// Compile just the three indexed collision surfaces from the Sculta
// draws. Baking uses exact loft sections. Adjacent quads can have
// different diagonals, so retain the exporter's choice on every face.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const shapes={}
for(const name of ['basalt','breccia','scoria']){
  const b=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  assert.equal(b.readUInt32LE(),0x314c4353)
  const n=b.readUInt32LE(4),size=b.readUInt32LE(8)
  const points=[],lookup=new Map(),remap=[]
  for(let i=0;i<n;i++){
    const p=[16,20,24].map(k=>{
      const v=b.readFloatLE(i*24+k),microns=Math.round(v*1e6)
      assert.equal(Math.fround(microns/1e6),v)
      return microns
    })
    const key=p.join(',')
    if(!lookup.has(key)){
      lookup.set(key,points.length)
      points.push(p)
    }
    remap.push(lookup.get(key))
  }
  const index=Array.from({length:size},(_,i)=>remap[b.readUInt32LE(16+24*n+i*4)])
  shapes[name]={points,index}
}
writeFileSync('src/data/lithics.json',JSON.stringify(shapes)+'\n')
