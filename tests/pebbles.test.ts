import {refinePads} from '../src/world/regolith.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vertices} from '../src/gpu/geometry.ts'
import {pebbleLimit,withPebbles} from '../src/world/pebbles.ts'

const bed=(x:number,z:number)=>.13*x-.08*z+.2
function field(reverse=false){
  const verts=new Vertices(4)
  for(let i=0;i<4;i++){
    const x=i%2?3:-3,z=i<2?-3:3
    verts.position(i,x,bed(x,z),z)
    verts.normal(i,-.13,1,.08)
    verts.paint(i,152*0x010101,19)
  }
  return {vertices:verts.bytes,indices:Uint32Array.from(reverse?[0,2,3,3,1,0]:[0,2,1,1,2,3])}
}
function scan(x:number,z:number,reverse=false,mobile=false){
  const tile=withPebbles(field(reverse),x,z,mobile)
  const {vertices:bytes,indices}=tile,coords=new Float32Array(bytes.buffer)
  const points=new Set<string>()
  let low=0,high=0
  for(const i of indices)assert(i<bytes.length/24)
  for(let k=4;k<bytes.length/24;k++){
    const a=coords[k*6],y=coords[k*6+1],b=coords[k*6+2],h=y-bed(a,b)
    assert(Math.abs(h)<.042)
    assert.equal(bytes[k*24+19],19)
    if(h<0)low++
    if(h>.002)high++
    points.add([a,b].join(','))
  }
  assert(low>160&&high>160)
  return points
}
test('pebbles straddle the supporting slope and persist across different terrain meshes',()=>{
  const near=scan(0,0)
  assert.deepEqual(near,scan(3,4,true))
  const coarse=scan(-4,-3,true,true)
  for(const p of coarse)assert(near.has(p))
})

test('the smallest draw prefix still includes every nearby fragment from any patch centre',()=>{
  const tile=withPebbles(field(),16,0,false)
  const {indices,rings,vertices}=tile
  assert.equal(pebbleLimit(rings,0),6)
  for(const reach of [12,14,17,19,24]){
    const cap=pebbleLimit(rings,reach)
    const p=new Float32Array(vertices.buffer)
    for(let i=cap;i<indices.length;i++){
      const at=indices[i]*6
      assert(Math.hypot(p[at]-16,p[at+2])>reach-.06)
    }
  }
  assert.equal(pebbleLimit(rings,40),indices.length)
})

test('landing pads resolve a 5 cm bank with shared edges and no split triangle cracks',()=>{
  const side=19,pitch=.16
  const v=new Vertices(side*side)
  const cells:number[]=[]
  for(let i=0;i<side*side;i++){
    const x=(i%side-9)*pitch+11,z=(Math.floor(i/side)-9)*pitch-5
    v.position(i,x,bed(x,z),z);v.normal(i,-.13,1,.08);v.paint(i,0x908f8e,19)
    if(i%side&&i>=side)cells.push(i-side-1,i-1,i-side,i-side,i-1,i)
  }
  const g={vertices:v.bytes,indices:Uint32Array.from(cells)}
  assert.equal(refinePads(g,[]),g)
  const {vertices,indices}=refinePads(g,[[11,-5,.385,.045]])
  assert(indices.length<24000,'refinement should be local')
  const p=new Float32Array(vertices.buffer),count=vertices.byteLength/24
  const edges=new Map<number,number>()
  let length=0
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3]
      const key=Math.min(a,b)*count+Math.max(a,b)
      edges.set(key,(edges.get(key)??0)+1)
      const x=p[a*6],z=p[a*6+2]
      assert(Math.abs(p[a*6+1]-bed(x,z))<2e-6)
      assert.equal(vertices[a*24+19],19)
      if(Math.hypot(x-11,z+5)<.56)length=Math.max(length,Math.hypot(x-p[b*6],z-p[b*6+2]))
    }
  }
  for(const [key,hits] of edges){
    const a=Math.floor(key/count),b=key%count
    const rim=[0,2].some(k=>Math.abs(p[a*6+k]-[11,0,-5][k])>1.43&&p[a*6+k]===p[b*6+k])
    assert.equal(hits,rim?1:2)
  }
  assert(length>0&&length<=.031,'longest edge '+length)
})
