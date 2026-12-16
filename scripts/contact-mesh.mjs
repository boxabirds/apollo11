// Evaluate the same packed Sculta vertices and 11-bit skin blend used by
// the WebGPU depth, material and selection passes. World units are metres.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {V} from '../src/gpu/geometry.ts'
import {handMatrices} from '../src/world/glove.ts'

const models=new Map()
export function geometry(name){
  if(!models.has(name)){
    const data=gunzipSync(readFileSync(new URL('../public/assets/models/'+name+'.mesh',import.meta.url)))
    if(data.toString('ascii',0,4)!=='SCL1')throw Error(name+' mesh header')
    const vertices=[]
    for(let i=0;i<data.readUInt32LE(4);i++){
      const o=16+24*i,code=data.readUInt16LE(o+20)
      vertices.push({p:V(data.readFloatLE(o),data.readFloatLE(o+4),data.readFloatLE(o+8)),bone:code>>11,blend:(code&2047)/2048})
    }
    models.set(name,vertices)
  }
  return models.get(name)
}

// Callback receives a reusable point in the requested coordinate frame.
export function skin(limb,relative,sample,step=1){
  const glove=relative.clone().multiply(limb.glove),matrices=handMatrices(limb)
  const data=geometry('glove'),q=V(),scratch=V()
  for(let i=0;i<data.length;i+=step){
    const {p,bone,blend}=data[i]
    q.copy(p).applyMatrix4(matrices[bone])
    if(blend)q.lerp(scratch.copy(p).applyMatrix4(matrices[bone+1]),blend)
    q.x*=-limb.k
    sample(q.applyMatrix4(glove),bone)
  }
}
export function boxMargin(q,x,y,z,w,h,d){
  return Math.max(Math.abs(q.x-x)-w,Math.abs(q.y-y)-h,Math.abs(q.z-z)-d)
}
