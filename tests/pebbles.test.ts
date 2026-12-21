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
