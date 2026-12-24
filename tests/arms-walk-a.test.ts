import test from 'node:test'
import assert from 'node:assert/strict'
import {judgeArms} from './armsWalk.ts'

// Seconds on the crew's own clock. The walk is in five files, to run beside each other.
test('both men: no arm flaps, hands stay on their hold, nobody is inside the other, and the camera is not lost',async()=>{
  assert.deepEqual(await judgeArms([[0,180],[180,330]],.018),{arms:true,hands:true,apart:true,camera:true})
})
