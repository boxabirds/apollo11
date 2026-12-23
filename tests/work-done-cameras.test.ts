import test from 'node:test'
import assert from 'node:assert/strict'
import {undone} from './workDone.ts'

// One of four parts of the moonwalk, so that they can run side by side.
const from=500,until=1315 // s, age
test('the camera really goes to the pilot and back',async()=>{
  const {missed,ended}=await undone(from,until)
  assert.deepEqual(ended,['job 4','job 5'])
  assert.deepEqual(missed,[])
})
