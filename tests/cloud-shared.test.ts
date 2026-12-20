import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

// The launch cloud's shading and density code is the cloud lab's as the owner
// approved it on 17 December 2026, byte for byte, and the lab and the game
// both build their shader from these files. The owner's values were tuned
// on exactly this code: a change to any of these hashes needs the owner's
// approval again. The approved files and their SHA-256 sums were kept in
// .work/lab-signed-off-20261217/ (SHA256SUMS).
const approved={
  // lab/cloud.wgsl as approved, which lab/shader.ts rebuilds from the pieces.
  cloud:'4e439a92e0b8647d7c193bc9acf357403fa8fb369f361f438e083e03b358c15b',
  // lab/detail.wgsl, lab/light.ts and the owner's values, unchanged.
  detail:'923ac192d976d0646413b4e59ebdb6ac7598ebfa4ceafd194a9dcb263543f9a4',
  light:'a91e73655e859002e72bf1448224c358bddddfc6ffb4edd0ee96a6e319c022ac',
  owner:'aece0e55ad68a1fe0cdbe4bc4eb8269fd1dff48a72f4b92328b6ddd768abfd7d',
}
// The pieces of the approved lab/cloud.wgsl that the game uses too, by lines:
// the input block and bindings (1-74), the media, phase, octaves, grid and
// light volumes (75-255), the flame capsule (368-384), the Sun (403), the
// camera ray (422-430) and the fast renderer with its empty-space grid (448-600).
const shared={
  'head.wgsl':'5c714eb40b5291c7f384d316d6cd03bcad33f6e634492fa95cb6c42816be5c21',
  'core.wgsl':'8812cc46c85267e40c29c43b73685bafb6359633acaff1201ef548008331aed8',
  'flame.wgsl':'8ef7b470a699f409598f4d41153e7fb5edd3937e8cff56f52cfa70b08a975389',
  'sun.wgsl':'03247fb979ca3cb6181c4d5dcbc94a35c8adf3835f7fd9d14bf580efdee615b6',
  'camera.wgsl':'6a3b43e589b64037df9ae80d0ce1e230b2994d3ab4680570876fbc94be313ca2',
  'march.wgsl':'443a15f2f4446bd2c3f540604b6af062335b4f9d80abc1999c4ce6833f1565e0',
  'detail.wgsl':approved.detail,
}
const sha=(text:string)=>createHash('sha256').update(text).digest('hex')
const read=(path:string)=>readFileSync(path,'utf8')
const raw=(path:string)=>readFileSync(path)
// The ?raw imports of a source file, in order, resolved from its folder.
function imports(path:string){
  const dir=path.slice(0,path.lastIndexOf('/')+1)
  const out=new Map<string,string>()
  for(const m of read(path).matchAll(/^import (\w+) from '([^']+)\?raw'/gm)){
    const parts=(dir+m[2]).split('/'),stack:string[]=[]
    for(const p of parts){if(p==='..')stack.pop();else if(p!=='.')stack.push(p)}
    out.set(m[1],stack.join('/'))
  }
  return out
}

test('the shared cloud shader is the approved lab code, byte for byte',()=>{
  for(const [name,hash] of Object.entries(shared))assert.equal(sha(read('src/gpu/cloudLook/'+name)),hash,name+' changed: it needs the owner\'s approval')
  // The lab puts its own stand-in scene, path tracer and image passes back between them: the approved file.
  const lab=imports('lab/shader.ts')
  const order=read('lab/shader.ts').match(/labShader=\[([^\]]+)\]/)![1].split(',')
  assert.equal(sha(order.map(name=>read(lab.get(name)!)).join('')),approved.cloud)
  assert.equal(sha(raw('src/world/cloudLight.ts').toString()),approved.light)
  assert.equal(sha(raw('src/data/owner-lighting-v1.json').toString()),approved.owner)
  assert.equal(read('src/data/owner-lighting-v1.json'),read('docs/research/owner-lighting-v1.json'))
})

test('the lab and the game build their cloud shaders from the same files',()=>{
  const lab=new Set([...imports('lab/shader.ts').values(),...imports('lab/cloud.ts').values()].filter(p=>p.startsWith('src/')))
  const game=new Set([...imports('src/gpu/launchCloud.ts').values()].filter(p=>p.startsWith('src/gpu/cloudLook/')))
  assert.deepEqual([...game].sort(),Object.keys(shared).map(n=>'src/gpu/cloudLook/'+n).sort())
  for(const p of game)assert(lab.has(p),p+' is not in the lab')
  // The game's shader is the shared pieces in the lab's order, then the host's own passes.
  const g=read('src/gpu/launchCloud.ts')
  assert.match(g,/cloudShader=\[head,core,flame,sun,camera,march\]\.join\(''\)\+'\\n'\+detail\+'\\n'\+hostPasses/)
  assert.match(read('lab/cloud.ts'),/module\('Cloud lab',labShader\+'\\n'\+detailShader\)/)
  // Both read the values from the shared modules, not from numbers typed in again.
  assert.match(read('lab/cloud.ts'),/from '\.\.\/src\/world\/cloudParams\.ts'/)
  assert.match(read('lab/cloud.ts'),/from '\.\.\/src\/world\/cloudLight\.ts'/)
  assert.match(read('src/world/cloudParams.ts'),/values:\{\.\.\.owner\.values,/)
})
