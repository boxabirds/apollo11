import test from 'node:test'
import assert from 'node:assert/strict'
import {judgeArms} from './armsWalk.ts'

// Seconds on the crew's own clock. The walk is in five files, to run beside each other.
test('both men: no arm flaps, hands stay on their hold, nobody is inside the other, and the camera is not lost',async()=>{
  assert.deepEqual(await judgeArms([[1830,1960],[1960,2040]],.08),{arms:true,hands:true,apart:true,camera:true})
})
