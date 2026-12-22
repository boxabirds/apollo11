import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4} from 'three'
import {gunzipSync} from 'node:zlib'
import {Frame,gearMaterials,type Mesh} from '../src/gpu/geometry.ts'
import {teamBadge,teamSize} from '../src/world/suitPatches.ts'
import {swingArm} from '../src/world/access.ts'

type Kit={finishes:Record<string,[string,number]>}
type Sheet={code:()=>string}
const kit:Kit&{drawing:()=>Sheet}=await import(new URL('../models/kit.mjs',import.meta.url).href)
const {designs}:{designs:Record<string,(d:Sheet)=>void>}=await import(new URL('../models/assemblies.mjs',import.meta.url).href)
const shader=readFileSync('src/gpu/materials.wgsl','utf8')
const first=110,last=139 // the finish codes kept for materials.wgsl

test('every made finish in the kit is one the shader knows',()=>{
  const names=new Map([...shader.matchAll(/const (made\w+)=(\d+);/g)].map(m=>[Number(m[2]),m[1]]))
  for(const [name,[,code]] of Object.entries(kit.finishes)){
    if(code<first||code>last)continue
    const constant=names.get(code)
    assert(constant,name+' uses finish '+code+', which materials.wgsl does not name')
  }
})

// Finish 0 is one flat colour with no surface to it. The white of the eye is
// the only finish still drawn that way.
test('no model part is left in the flat finish',()=>{
  const flat=Object.entries(kit.finishes).filter(([,[,code]])=>code===0).map(([name])=>name)
  assert.deepEqual(flat,['sclera'])
})

// Tile 52 of the markings is the "Mag. S" label of the film magazine. The gauges
// once shared it, and showed the label cropped to a disc.
const magazineTile=52
test('the White Room gauges have faces of their own',()=>{
  const f=new Frame(new Map(Object.keys(designs).map(id=>[id,{} as Mesh])))
  f.mode=5
  swingArm(f,new Matrix4(),0)
  const drawn=f.names.slice(0,f.count)
  assert.equal(drawn.filter(x=>x==='gaugeFace').length,4)
  for(let i=0;i<f.count;i++)assert.notEqual(f.instances[i*24+17],magazineTile,drawn[i])
})

// The suit technicians wear a NASA badge where the crew have a name tag. The
// tag was part of the jacket both wear, and cut through the badge.
test('the name tag is not part of the jacket the technicians share',()=>{
  const code=(id:string)=>{const d=kit.drawing();designs[id](d);return d.code()}
  assert.doesNotMatch(code('jacket'),/chalk/)
  assert.match(code('jacketTag'),/chalk/)
})

test('the technicians’ badge sits clear above the pocket flap',()=>{
  const d=kit.drawing();designs.jacket(d)
  // Boxes drawn in blanket cloth as [width, depth, height], turned about the
  // upright axis only, then moved to [x, depth, height].
  const flaps=[...d.code().matchAll(/blanket_\d+ = box\(([^)]*)\)([^\n]*)/g)]
    .map(m=>({height:Number(m[1].split(',')[2]),at:m[2].match(/move\(([^)]*)\)/)![1].split(',').map(Number)}))
    .filter(b=>b.height<.06)
  assert.equal(flaps.length,2)
  for(const {height,at} of flaps)assert(at[2]+height/2<teamBadge.y-teamSize/2,'flap reaches '+(at[2]+height/2))
})

// One finish the crew shader lacks sends the whole mesh through the lander's
// far longer shader. The four slowest scenes on the Moon are full of these.
test('the suits and hand tools keep to the short crew shader',()=>{
  const header=16,vertexBytes=24
  for(const id of ['helmet','torso','arm','boot','lifeSupport','rcu','cabinBoot','rockBox','rockLid','tongs','hammer','bulkPan','coreTube','extension','sampleTable','mesaTape','pocket','tvCamera','tvTripod','windPole','swcRack']){
    const mesh=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
    const vertices=mesh.subarray(header,header+vertexBytes*mesh.readUInt32LE(4))
    assert(gearMaterials(vertices),id)
  }
})
