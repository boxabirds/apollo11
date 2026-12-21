import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {Frame,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'

// Read the same material byte as the fragment shader, after construction
// of both flexible meshes. Reusing aluminium for both put SUN on the liner.
test('the solar wind collector alone takes the foil markings',()=>{
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>{
    const bytes=new ArrayBuffer(size)
    return {getMappedRange:()=>bytes,unmap(){}}
  }} as unknown as GPUDevice
  const w=new World(device),f=new Frame(new Map())
  w.livePhysics=false
  w.draw(f,Mission.field('bulk','easy').s,16/9,0)
  const material=(name:string)=>{
    const index=f.names.slice(0,f.count).indexOf(name)
    assert(index>=0,name)
    const mesh=f.draws.find(a=>a.start===index)!.mesh
    const data=new Uint8Array(mesh.vertices.getMappedRange())
    const kinds=new Set<number>()
    for(let i=19;i<data.length;i+=VERTEX_BYTES)kinds.add(data[i])
    return [...kinds]
  }
  assert.deepEqual(material('flagLiner'),[1])
  assert.deepEqual(material('windFoil'),[98])
})
