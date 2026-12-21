import test from 'node:test'
import assert from 'node:assert/strict'
import {Camera,M,Vertices,type Mesh} from '../src/gpu/geometry.ts'
import {Visibility} from '../src/gpu/visibility.ts'
import {terrainPatches} from '../src/world/terrainPatches.ts'
import {withPebbles} from '../src/world/pebbles.ts'

test('the draw list can skip terrain sectors without losing a triangle at any stone radius',()=>{
  const verts=new Vertices(4)
  for(let i=0;i<4;i++)verts.position(i,i&1?28:-28,0,i&2?28:-28)
  const bed=withPebbles({vertices:verts.bytes,indices:Uint32Array.from([0,2,3,0,3,1])},0,0,false)
  const {vertices,indices,rings}=bed
  function triangles(a:number,b:number){
    const rows:string[]=[]
    for(let i=a;i<b;i+=3)rows.push([indices[i],indices[i+1],indices[i+2]].join(','))
    return rows.sort()
  }
  const before=Array.from(rings,(r,i)=>triangles(rings[i-1]??0,r))
  const sections=terrainPatches(bed,0,0)
  for(const [i,end] of rings.entries())assert.deepEqual(triangles(rings[i-1]??0,end),before[i])
  const v=new Visibility(),cam=new Camera()
  const m=new Float32Array(24)
  m.set(M().elements)
  cam.eye.set(0,1.3,0);cam.target.set(0,0,-6);cam.fov=41;cam.build(1.25)
  v.set(cam.vp)
  const p=new Float32Array(vertices.buffer)
  for(const length of [rings[3],rings[15],rings.at(-1)!]){
    const mesh={length,sections} as Mesh
    const packet={mesh,count:1,start:0,shadow:true,exterior:false}
    const shown=new Uint8Array(indices.length)
    const pass={setVertexBuffer(){},setIndexBuffer(){},drawIndexed(n:number,count:number,start:number){
      assert.equal(count,1)
      assert.equal(start%3,0)
      assert.equal(n%3,0)
      assert.ok(start+n<=length)
      shown.fill(1,start,start+n)
    }} as unknown as GPURenderPassEncoder
    v.draw(pass,m,packet)
    let skipped=0
    for(let i=0;i<length;i+=3){
      if(shown[i])continue
      skipped+=3
      for(let j=i;j<i+3;j++){
        const k=indices[j]*6
        assert.ok(!v.visible({x:p[k],y:p[k+1],z:p[k+2],dx:0,dy:.06,dz:0},m,0))
      }
    }
    assert.ok(skipped>.4*length)
  }
})
