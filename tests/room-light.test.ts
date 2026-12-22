import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix4} from 'three'
import {rooms,placed,cutLevel,cutMesh,meshHash,readSidecar,writeSidecar,gridSize,openGrid,WORDS,GRID_SIGNATURE,type Sidecar} from '../src/gpu/rooms.ts'
import {RoomLight} from '../src/gpu/roomLight.ts'
import {Frame,type Mesh} from '../src/gpu/geometry.ts'
import {scenery} from '../scripts/light-scenes.ts'

const STRIDE=24,REBAKE='; run node scripts/bake-light.mjs'
const unpack=(path:string)=>{const b=gunzipSync(readFileSync(path));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer}
function model(id:string){
  const data=unpack('public/assets/models/'+id+'.mesh'),[,n,m]=new Uint32Array(data,0,3)
  return {vertices:new Uint8Array(data.slice(16,16+STRIDE*n)),indices:new Uint32Array(data.slice(16+STRIDE*n,16+STRIDE*n+4*m))}
}
const sidecar=(id:string)=>{
  const path='public/assets/light/'+id+'.light'
  return existsSync(path)?readSidecar(unpack(path)):undefined
}
function area({vertices,indices}:{vertices:Uint8Array,indices:Uint32Array}){
  const p=new Float32Array(vertices.buffer)
  let sum=0
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>6*indices[i+k])
    const [ux,uy,uz]=[0,1,2].map(k=>p[b+k]-p[a+k]),[vx,vy,vz]=[0,1,2].map(k=>p[c+k]-p[a+k])
    sum+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2
  }
  return sum
}
const device={createBuffer:({size}:{size:number})=>{
  const data=new ArrayBuffer(size)
  return {data,getMappedRange:()=>data,unmap(){},destroy(){}}
}} as unknown as GPUDevice
Object.assign(globalThis,{GPUBufferUsage:{STORAGE:128,COPY_DST:8}})

for(const id of new Set(Object.values(placed).flat()))test('the baked light of '+id+' belongs to its present mesh',()=>{
  const side=sidecar(id),mesh=model(id)
  assert(side,id+' has no baked light'+REBAKE)
  assert.equal(side.hash,meshHash(mesh.vertices,mesh.indices),id+' changed after its light was baked'+REBAKE)
  const cut=cutMesh(mesh.vertices,mesh.indices,side)
  assert.equal(cut.vertices.length/STRIDE,side.count)
  const before=area(mesh)
  assert(Math.abs(area(cut)-before)<before*1e-4,'Cutting changed the surface of '+id)
})
for(const [index,room] of rooms.entries())test('the game still draws '+room.id+' where its light was baked',()=>{
  const drawn=scenery(room.id).filter(p=>placed[room.id].includes(p.name))
  for(const id of placed[room.id]){
    const places=sidecar(id)?.places.filter(p=>p.room===index)??[]
    const now=drawn.filter(p=>p.name===id)
    assert(now.length,room.id+' no longer draws '+id)
    for(const p of now)assert(places.some(q=>q.matrix.every((x,i)=>Math.abs(x-p.matrix[i])<.002)),id+' moved in '+room.id+REBAKE)
  }
  const path='public/assets/light/'+room.id+'.grid'
  assert(existsSync(path),room.id+' has no grid'+REBAKE)
  assert.deepEqual([...new Uint32Array(unpack(path),0,6)].filter((_,i)=>i!==2),[GRID_SIGNATURE,index,...gridSize(room)])
})
test('light made for another mesh is refused and the mesh is drawn as it came',()=>{
  const mesh=model('couch'),light=new RoomLight(device)
  const count=mesh.vertices.length/STRIDE
  const side:Sidecar={hash:meshHash(mesh.vertices,mesh.indices),count,shortest:.01,levels:[],
    places:[{room:0,matrix:new Matrix4().toArray(),light:new Uint32Array(count*WORDS).fill(12345)}]}
  const good=writeSidecar(side),stale=writeSidecar({...side,hash:side.hash^1})
  assert.equal(light.fit('couch',mesh,stale.buffer),mesh)
  assert.equal(light.fit('couch',mesh),mesh)
  assert.equal(light.refused.length,2)
  light.finish()
  assert.equal(light.places.size,0)
  light.fit('couch',mesh,good.buffer)
  light.finish()
  assert.equal(light.refused.length,2)
  const [place]=light.places.get('couch')!
  const words=new Uint32Array((light.buffer as unknown as {data:ArrayBuffer}).data)
  assert.equal(words.length,place.offset+count*WORDS)
})
test('a room without its grid still has light at every point',()=>{
  for(const room of rooms){
    const grid=openGrid(room)
    for(let i=0;i<grid.length;i+=WORDS)assert((grid[i]&65535)>0,'A dark point in '+room.id)
  }
})
test('triangles that share an edge stay joined after a cut',()=>{
  // Two triangles on one diagonal, by index: a cut edge gives both the same middle.
  const v=new Uint8Array(4*STRIDE),p=new Float32Array(v.buffer)
  ;[[0,0,0],[1,0,0],[1,1,0],[0,1,0]].forEach((x,i)=>{p.set(x,6*i);v[STRIDE*i+14]=127})
  for(let mask=0;mask<32;mask++){
    const cut=cutLevel(v,new Uint32Array([0,1,2,0,2,3]),.01,e=>(mask>>e&1)===1)
    assert(Math.abs(area(cut)-1)<1e-6)
    const sides=new Map<string,number>()
    for(let i=0;i<cut.indices.length;i+=3)for(let k=0;k<3;k++){
      const a=cut.indices[i+k],b=cut.indices[i+(k+1)%3]
      sides.set(a+','+b,(sides.get(a+','+b)??0)+1)
    }
    const q=new Float32Array(cut.vertices.buffer)
    const rim=[...sides.keys()].filter(s=>!sides.has(s.split(',').reverse().join())).reduce((sum,s)=>{
      const [a,b]=s.split(',').map(x=>6*Number(x));return sum+Math.hypot(q[a]-q[b],q[a+1]-q[b+1])},0)
    assert(Math.abs(rim-4)<1e-6,'A crack inside with cuts '+mask)
  }
})
test('the shortest edge survives the sidecar to the last bit',()=>{
  const shortest=.014,v=new Uint8Array(3*STRIDE),p=new Float32Array(v.buffer),indices=new Uint32Array([0,1,2])
  // An edge between the exact number and its nearest 32-bit float.
  p.set([Math.fround(shortest),0,0],6);p.set([0,1,0],12)
  const ask=(length:number)=>{const seen:number[]=[];cutLevel(v,indices,length,e=>{seen.push(e);return false});return seen.length}
  assert.equal(ask(shortest),ask(Math.fround(shortest)))
})
test('the same part outside and inside a room is drawn apart, since each side has its own shader',()=>{
  const wheel={length:3} as unknown as Mesh,f=new Frame(new Map([['wheel',wheel]])),at=new Matrix4()
  f.draw('wheel',at);f.draw('wheel',at)
  f.enterRoom('eagle',at,1)
  f.draw('wheel',at);f.draw('wheel',at)
  const from=f.rooms[0].from
  assert.deepEqual(f.draws.map(d=>[d.count,d.start>=from]),[[2,false],[2,true]])
})
