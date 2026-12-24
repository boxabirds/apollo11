import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dataBuffer} from '../src/gpu/geometry.ts'
import {RoomLight} from '../src/gpu/roomLight.ts'
import {counted,DeviceTooSmall,Loading,plainFailure} from '../src/gpu/loading.ts'

// Safari on an iPhone hands back an empty range when it cannot provide the
// buffer. The copy into it then failed with "Range consisting of offset and
// length are out of bounds", which the player saw on the title screen.
const device=(range:()=>ArrayBuffer)=>({createBuffer:()=>({getMappedRange:range,unmap(){}})}) as unknown as GPUDevice
const bytes=new Uint8Array(64).fill(7)
test('a buffer the device cannot provide is reported as a device that is too small',()=>{
  assert.throws(()=>dataBuffer(device(()=>new ArrayBuffer(0)),bytes,0),DeviceTooSmall)
  assert.throws(()=>dataBuffer(device(()=>{throw new DOMException('getMappedRange failed','OperationError')}),bytes,0),DeviceTooSmall)
})
test('the light of the cabins reports a refused buffer in the same way',()=>{
  Object.assign(globalThis,{GPUBufferUsage:{STORAGE:128,COPY_DST:8}})
  assert.throws(()=>new RoomLight(device(()=>new ArrayBuffer(0))).finish(),DeviceTooSmall)
})
test('a buffer the device provides receives the bytes',()=>{
  const memory=new ArrayBuffer(bytes.length)
  dataBuffer(device(()=>memory),bytes,0)
  assert.deepEqual(new Uint8Array(memory),bytes)
})
test('a phone is sent to a desktop computer, and a computer is not',()=>{
  const phone=plainFailure(new DeviceTooSmall(),true),desktop=plainFailure(new DeviceTooSmall(),false)
  assert.match(phone,/doesn’t run on this device.*desktop computer/)
  assert.doesNotMatch(desktop,/desktop/)
  assert.match(plainFailure(new RangeError('Out of memory'),true),/desktop computer/)
  for(const words of ['Failed to fetch','Load failed','network error','NetworkError when attempting to fetch resource.'])
    assert.match(plainFailure(new TypeError(words),true),/download was interrupted/)
  assert.equal(plainFailure(new TypeError('x is not a function'),true),'x is not a function')
  // Any other fault keeps its own words: it is not the device's.
  assert.equal(plainFailure(Error('Could not load x (404)'),true),'Could not load x (404)')
})
test('the share loaded follows the bytes received, and stays under 100 until everything is ready',async()=>{
  const seen:number[]=[],loading=new Loading(200)
  loading.changed=()=>seen.push(loading.percent)
  const response=counted(new Response(new Uint8Array(100),{headers:{'content-type':'image/webp'}}),n=>loading.add(n))
  const blob=await response.blob()
  assert.equal(blob.size,100)
  assert.equal(blob.type,'image/webp')
  assert.equal(loading.percent,50)
  loading.add(1000)
  assert.equal(loading.percent,99)
  assert.deepEqual(seen,[50,99])
})
