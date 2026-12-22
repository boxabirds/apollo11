import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Camera,M,V,VERTEX_BYTES,child} from '../src/gpu/geometry.ts'
import {cabinPorts,portAreas,sameAreas} from '../src/gpu/ports.ts'

// The innermost panes of the packed mesh: what lies outside shows only through them.
const LEVEL=1.242,SIDE=.966,NEAR_PANE=.012
const bytes=gunzipSync(readFileSync('public/assets/models/commandPanes.mesh'))
const glass=Array.from({length:bytes.readUInt32LE(4)},(_,i)=>{
  const p=16+i*VERTEX_BYTES
  return V(bytes.readFloatLE(p),bytes.readFloatLE(p+4),bytes.readFloatLE(p+8))
}).filter(p=>Math.abs(p.y-LEVEL)<NEAR_PANE&&p.z<1.05||Math.abs(Math.abs(p.x)-SIDE)<NEAR_PANE)

test('clouds are worked out wherever the cabin glass is on the screen',()=>{
  assert(glass.length>40)
  const cam=new Camera(),list=cabinPorts(1e4)
  let seen=0
  for(const x of [-.61,0,.61])for(let yaw=0;yaw<360;yaw+=15)for(const pitch of [-50,-15,20,55,80]){
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180
    cam.eye.set(x,.861,.713)
    cam.target.copy(cam.eye).add(V(Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b)))
    cam.fov=60;cam.build(1.54)
    const areas=portAreas(list,cam)
    for(const p of glass){
      if(p.clone().sub(cam.eye).dot(cam.forward)<=cam.near)continue
      const q=cam.ndc(p),u=.5+.5*q.x,v=.5-.5*q.y
      if(u<0||u>1||v<0||v>1)continue
      seen++
      assert(areas.some(([l,t,r,s])=>u>=l&&u<=r&&v>=t&&v<=s),`glass at ${p.toArray()} missed, yaw ${yaw} pitch ${pitch}`)
    }
  }
  assert(seen>1000)
})
test('a view that shows no window asks for no clouds',()=>{
  const cam=new Camera()
  cam.eye.set(0,.861,.713);cam.target.set(0,-1,.6);cam.fov=40;cam.build(1.5)
  assert.deepEqual(portAreas(cabinPorts(1e4),cam),[])
})

test('the open doorway is covered to the edges of its frame',()=>{
  const data=gunzipSync(readFileSync('public/assets/models/hatchFrame.mesh'))
  const door=child(M(),0,1.125,1.521,-28.8*Math.PI/180)
  // The whole innermost ring of the seal, both sides of it: rods .023 m thick round a .88 x .75 m opening.
  const edge=Array.from({length:data.readUInt32LE(4)},(_,i)=>{
    const p=16+i*VERTEX_BYTES
    return V(data.readFloatLE(p),data.readFloatLE(p+4),data.readFloatLE(p+8))
  }).filter(p=>p.z<-.1&&Math.abs(p.x)<.464&&Math.abs(p.y)<.399).map(p=>p.applyMatrix4(door))
  assert(Math.max(...edge.map(p=>Math.abs(p.x)))>.44,'the ring must reach past the opening')
  const cam=new Camera()
  for(const x of [-.61,0,.61])for(const aim of edge){
    cam.eye.set(x,.861,.713);cam.target.copy(aim);cam.fov=60;cam.build(1.54)
    assert(portAreas(cabinPorts(-9000,true),cam).some(([l,t,r,b])=>l<=.5&&r>=.5&&t<=.5&&b>=.5),aim.toArray().join())
  }
})

test('under a still camera, closing the hatch and losing the cover each redraw the clouds',()=>{
  const cam=new Camera()
  cam.eye.set(0,.861,.713);cam.target.set(0,1.1,1.5);cam.fov=120;cam.build(1.54)
  const at=(time:number,open=false)=>portAreas(cabinPorts(time,open),cam)
  assert(sameAreas(at(100),at(110)))
  assert(!sameAreas(at(-9000,true),at(-7000)),'hatch')
  assert(sameAreas(at(100),at(300)),'the side windows are out of this view')
  cam.target.set(1,.924,.675);cam.build(1.54)
  assert(!sameAreas(at(100),at(300)),'cover')
  assert(!sameAreas(undefined,at(100)),'from outside into the cabin')
})
