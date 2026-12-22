import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gearMaterials,Camera,M,V,X,Y,Z,Frame,Vertices,type Mesh} from '../src/gpu/geometry.ts'
import {solidBounds,Visibility} from '../src/gpu/visibility.ts'
import {Matrix4,Vector4} from 'three'

test('rigid clipping uses the packed vertex coordinates',()=>{
  const stream=new Vertices(4)
  stream.position(0,-6,24.5,.625)
  stream.position(1,0,3,-3)
  stream.position(2,3,-1,2)
  stream.position(3,-2.5,3.2,1.6)
  assert.deepEqual(solidBounds(stream.bytes),{x:-1.5,y:11.75,z:-.5,dx:4.5,dy:12.75,dz:2.5})
})

test('a shifted, reversed-depth camera and a separate sunlight view keep every intersecting box',()=>{
  const f=new Frame(new Map()),cam=new Camera()
  const clip=new Visibility()
  const b={x:.182,y:4,z:-.32,dx:.49,dy:3.2,dz:1.73}
  const corners=Array.from({length:8},(_,i)=>new Vector4(b.x+(i&1?b.dx:-b.dx),b.y+(i&2?b.dy:-b.dy),b.z+(i&4?b.dz:-b.dz),1))
  let seed=3854
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)*2
  const world=M()
  let keep=0,omit=0
  for(let j=0;j<40;j++){
    cam.eye.set(noise()*25,noise()*25,noise()*25)
    cam.target.set(noise()*8,noise()*8,noise()*8)
    cam.fov=60+25*noise();cam.shift=.68*noise()
    cam.build(.97+.58*noise())
    f.shadowAt.copy(cam.target);f.shadowWidth=27;f.shadowDepth=34
    f.sun.set(noise(),noise(),noise()).normalize();f.pack(1024,1024,1)
    for(const matrix of [cam.vp,f.shadowMatrix]){
      clip.set(matrix)
      for(let k=0;k<180;k++){
        const model=M(noise()*26,noise()*26,noise()*26).multiply(X(noise()*3)).multiply(Y(noise()*3)).multiply(Z(noise()*3)).scale(V(noise()*3,noise()*3,noise()*3))
        f.instances.set(model.elements,0)
        world.fromArray(f.instances,0)
        const points=corners.map(p=>p.clone().applyMatrix4(world).applyMatrix4(matrix))
        const outside=[0,1,2,3,4,5].some(i=>points.every(({x,y,z,w})=>[w+x,w-x,w+y,w-y,z,w-z][i]<0))
        if(!clip.visible(b,f.instances,0)){
          assert(outside)
          omit++
        }else if(!outside)keep++
      }
    }
  }
  assert(keep>2000&&omit>2000)
})

test('a retained row of tower bays keeps its global ID and misses never suppress skin or cloth',()=>{
  const cam=new Camera()
  cam.eye.set(0,0,5);cam.target.set(0,0,0);cam.fov=60;cam.build(1)
  const v=new Visibility()
  v.set(cam.vp)
  const m=new Float32Array(24*40),b={x:0,y:0,z:0,dx:.05,dy:.05,dz:.05}
  for(let i=0;i<40;i++)m.set(M(0,i-19,0).elements,24*i)
  const calls:number[][]=[]
  const pass={setVertexBuffer(){},setIndexBuffer(){},drawIndexed(...values:number[]){calls.push(values)}} as unknown as GPURenderPassEncoder
  const packet={mesh:{bounds:b,length:162} as Mesh,count:30,start:3,shadow:true,exterior:false}
  v.draw(pass,m,packet)
  assert.deepEqual(calls,[[162,5,0,0,17]])
  assert(!v.visible(b,m,0))
  for(const variant of [101,101.5,102,103,104]){
    m[17]=variant
    assert(v.visible(b,m,0))
  }
  m[17]=0
  m[21]=5
  assert(v.visible(b,m,0))
})

test('a visor can be just outside a close-up and still reflect the field at its edge',()=>{
  const a=new Visibility(),c=new Camera()
  c.eye.set(0,0,5)
  c.target.set(0,0,0)
  c.fov=90
  c.build(1)
  a.set(c.vp)
  assert.ok(a.sphere(V(0,0,0),.2))
  assert.ok(a.sphere(V(0,5.18,0),.2))
  assert.ok(!a.sphere(V(0,5.5,0),.2))
  assert.ok(!a.sphere(V(0,0,6),.2))
})

test('shorter lunar shaders are limited to meshes containing only supported materials',()=>{
  const v=new Vertices(5)
  for(const [i,k] of [0,17,17,104,8].entries())v.paint(i,0xffffff,k)
  assert.ok(gearMaterials(v.bytes))
  for(const k of [3,19,25,98,99,51,255]){
    v.paint(4,0,k)
    assert.ok(!gearMaterials(v.bytes))
  }
})

test('sparse rows of rocks retain the original IDs on both sides of every clipped run',()=>{
  const camera=new Camera()
  camera.eye.set(0,0,5)
  camera.target.set(0,0,0)
  camera.fov=60
  camera.build(1)
  const v=new Visibility()
  v.set(camera.vp)
  const m=new Float32Array(24*134),b={x:0,y:0,z:0,dx:.05,dy:.05,dz:.05}
  const visible=[7,8,9,10,32,33,34,95,96,115]
  for(let i=0;i<134;i++)m.set(M(0,visible.includes(i)?0:10,0).elements,24*i)
  const drawn:number[]=[]
  const pass={setVertexBuffer(){},setIndexBuffer(){},
    drawIndexed(_:number,count:number,_j:number,_k:number,first:number){
      for(let i=0;i<count;i++)drawn.push(first+i)
    }} as unknown as GPURenderPassEncoder
  v.draw(pass,m,{mesh:{bounds:b,length:3} as Mesh,count:126,start:4,shadow:true,exterior:false})
  assert.deepEqual(drawn,visible)
})
test('pebbles shade the ground by the boots, and are left out of the coarse outer strips of the Sun\'s map',()=>{
  const m=new Float32Array(24);m[0]=m[5]=m[10]=m[15]=1
  const box={x:0,y:0,z:.5,dx:.2,dy:.2,dz:.2}
  const mesh={length:12,sections:[{...box,end:6},{...box,end:12,chips:true}]}
  const stones={length:12,sections:[{...box,end:6},{...box,end:12,cobbles:.07}]}
  const drawn=(covered?:{matrix:Matrix4,x:number,y:number,pitch?:number},m0=mesh)=>{
    let n=0
    const clip=new Visibility();clip.set(new Matrix4(),covered)
    const pass={setVertexBuffer(){},setIndexBuffer(){},drawIndexed(count:number){n+=count}}
    clip.draw(pass as never,m,{mesh:m0,start:0,count:1} as never)
    return n
  }
  assert.equal(drawn(),12)
  assert.equal(drawn({matrix:new Matrix4(),x:.01,y:.01}),6)
  // A cobble still shades the ground where the map can show it.
  const strip={matrix:new Matrix4(),x:.01,y:.01}
  assert.equal(drawn({...strip,pitch:.02},stones as never),12)
  assert.equal(drawn({...strip,pitch:.086},stones as never),6)
})
