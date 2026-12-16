import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engineAirPath,cabinRumble} from '../src/sound/airPath.ts'

test('engine sound reaches an outside view only through air and keeps a low rumble in the cabin',()=>{
  assert(Math.abs(engineAirPath(false,0)-1)<.01)
  assert(Math.abs(engineAirPath(true,0)-1)<.01)
  let last=1
  for(const km of [5,10,20,40,60,80,120]){
    const outside=engineAirPath(false,km*1000)
    assert(outside<last,String(km))
    last=outside
    assert(engineAirPath(true,km*1000)>=cabinRumble)
  }
  assert(engineAirPath(false,60e3)<.05)
  assert(engineAirPath(false,120e3)<1e-3)
  assert.equal(engineAirPath(false),0)
  assert.equal(engineAirPath(true),cabinRumble)
})
