import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mission} from '../src/flight/mission.ts'
import {horizontalRate} from '../src/flight/pilot.ts'
import {lunarTrack} from '../src/flight/lunar.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import type {Matrix4} from 'three'

test('P63 exhaust points downrange through the roll and the indicated deceleration follows the actual speed',()=>{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const world=new World(device as unknown as GPUDevice)
  const frame=new Frame(new Map())
  const m=Mission.start('brake','easy','us')
  const s=m.s
  let model:Matrix4|undefined
  frame.draw=(name,m)=>{if(name==='descent')model=m}
  const t=102*3600+37*60+2
  for(const time of [t-40,t-10,t,t+10,t+40,t+135]){
    for(let i=0;i<16000&&s.time<time-1e-5;i++)m.step(Math.min(time-s.time,1/60))
    assert.ok(Math.abs(s.time-time)<1e-4)
    assert.equal(s.phase,'brake')
    frame.reset()
    frame.clock=s.time
    world.draw(frame,s,1.78,s.age)
    assert.ok(model)
    const jets=frame.jets
    const index=Array.from({length:frame.jetCount},(_,i)=>i*16).find(i=>Math.abs(jets[i+3]-.764)<.0001)
    assert.notEqual(index,undefined)
    const plume=V().fromArray(jets,index!+4)
    const bell=V(0,-1,0).transformDirection(model)
    assert.ok(plume.dot(bell)>.99999)
    const v=s.descent.vx,lon=lunarTrack(s).lon
    assert.ok(plume.x>.85&&plume.y<0&&v>0)
    const rate=horizontalRate(s)
    if(time===t){
      // The refitted braking programme holds 74.6° here, where it was 77.8°.
      assert.ok(rate< -3.46&&rate> -3.50)
      assert.ok(v>1015&&v<1022)
    }
    assert.ok(rate<0)
    m.step(1/60)
    assert.ok(lunarTrack(s).lon<lon)
    assert.ok(Math.abs((s.descent.vx-v)*60-rate)<.001)
  }
})
