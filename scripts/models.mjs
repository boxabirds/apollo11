// Strict, reproducible Sculta WASM build. Keep individual GLB parts available
// for independent inspection, then pack vertex streams for native WebGPU.
import { loadSculta } from 'sculta-3d'
import { mkdirSync,writeFileSync,readFileSync,existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import {Matrix4,Matrix3,Quaternion,Vector3} from 'three'
import {specimenProperties} from './rock-inertia.mjs'
import {gloveWeights} from '../models/gloves.mjs'
import { drawing,finishes } from '../models/kit.mjs'
import {designs} from '../models/assemblies.mjs'
import {headMeshes} from '../src/world/headMeshes.ts'

const engine=await loadSculta()
const out='public/assets/models', previews='artifacts/models'
for (const dir of [out,previews])mkdirSync(dir,{recursive:true})
const requested=process.argv.slice(2)
for(const key of requested)if(!Object.hasOwn(designs,key))throw Error('Unknown assembly '+key)
// Heads come from scripts/heads.py. Keep their entries through a full build.
const manifest=existsSync(out+'/manifest.json')?JSON.parse(readFileSync(out+'/manifest.json','utf8')):{}
for(const [id,fn] of Object.entries(designs)){
  if(requested.length&&!requested.includes(id))continue
  const d=drawing()
  fn(d)
  const script=d.code()
  writeFileSync(previews+'/'+id+'.sculta',script+'\n')
  const session=engine.createSession()
  const r=session.eval(script,{strict:true})
  if(!r.ok||r.boolean_approximate)throw new Error(id+': '+r.text.slice(-1400))
  const parts=Object.values(r.parts)
  if(parts.some(p=>!p.watertight||p.non_manifold_edges||p.boundary_edges||p.nan_verts))throw Error('Bad solid in '+id)
  const glb=session.exportSceneBytes('glb')
  writeFileSync(previews+'/'+id+'.glb',glb)
  writeFileSync(previews+'/'+id+'.png',session.exportScenePngBytes(768,'quad'))
  const [packed,verts,tris,bounds] = pack(glb)
  writeFileSync(out+'/'+id+'.mesh',packed)
  if(id==='sample10072'){
    mkdirSync('src/data',{recursive:true})
    writeFileSync('src/data/specimen.json',JSON.stringify(specimenProperties(packed))+'\n')
  }
  manifest[id]={parts:parts.length,verts,tris,bounds,bytes:packed.length}
  console.log(id,parts.length+' solids',tris+' tris',Math.ceil(packed.length/1024)+' KiB')
  session.free()
}
const assembled=Object.fromEntries([...Object.keys(designs),...headMeshes].filter(name=>manifest[name]).map(name=>[name,manifest[name]]))
writeFileSync(out+'/manifest.json',JSON.stringify(assembled,null,2)+'\n')

// Compact Sculta's part-per-node GLB into one draw per moving assembly.
// Per vertex: float3 position, snorm8x4 normal, unorm8x4 colour + material,
// unorm16x2 UV. The zero UV channel is populated for flexible meshes at runtime.
function pack(glb){
  const view=new DataView(glb.buffer,glb.byteOffset)
  const end=20+view.getUint32(12,true)
  const json=JSON.parse(new TextDecoder().decode(glb.subarray(20,end)))
  const read=(i,n=1)=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView]
    const Type=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array})[a.componentType]
    return new Type(glb.buffer,glb.byteOffset+end+8+v.byteOffset+(a.byteOffset??0),a.count*n)
  }
  const pieces=[]
  let count=0,size=0
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  function visit(node,parent=new Matrix4()){
    const o = json.nodes[node]
    const local=o.matrix ? new Matrix4().fromArray(o.matrix) : new Matrix4().compose(
      new Vector3(...(o.translation??[0,0,0])), new Quaternion(...(o.rotation??[0,0,0,1])),
      new Vector3(...(o.scale??[1,1,1])))
    const world=parent.clone().multiply(local)
    const normalMat=new Matrix3().getNormalMatrix(world)
    for(const c of o.children??[]) visit(c,world)
    if(o.mesh===undefined)return
    for(const prim of json.meshes[o.mesh].primitives) {
      const name=o.name.split('_')[0]
      const [hex,surface]=finishes[name]
      const p=read(prim.attributes.POSITION,3),norm=read(prim.attributes.NORMAL,3),idx=read(prim.indices)
      pieces.push({name,hex,surface,p,norm,idx,world,normalMat})
      count+=p.length/3
      size+=idx.length
    }
  }
  for(const node of json.scenes[json.scene??0].nodes)visit(node)
  const b=Buffer.alloc(16+24*count+4*size)
  b.write('SCL1')
  b.writeUInt32LE(count,4)
  b.writeUInt32LE(size,8)
  let base=0, ip=16+24*count
  const pt=new Vector3(), n=new Vector3()
  for(const {name,hex,surface,p,norm,idx,world,normalMat} of pieces){
    const color=Buffer.from(hex,'hex')
    for(let i=0;i<p.length/3;i++){
      const offset=16+24*(base+i)
      pt.fromArray(p,i*3).applyMatrix4(world)
      n.fromArray(norm,i*3).applyNormalMatrix(normalMat)
      for(let j=0;j<3;j++){
        const v=pt.getComponent(j)
        if(!Number.isFinite(v+norm[i*3+j]))throw Error('NaN in vertex')
        lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v)
        b.writeFloatLE(v,offset+4*j)
        b.writeInt8(Math.round(n.getComponent(j)*127),offset+12+j)
        b[offset+16+j]=color[j]
      }
      b[offset+19]=surface
      if(name.startsWith('glv'))gloveWeights(name,pt,b,offset+20)
    }
    for(const i of idx){b.writeUInt32LE(base+i,ip);ip+=4}
    base+=p.length/3
  }
  return [gzipSync(b,{level:8}),count,size/3,[lo,hi].map(pt=>pt.map(v=>+v.toFixed(4)))]
}
