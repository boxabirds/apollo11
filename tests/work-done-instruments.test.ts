import test from 'node:test'
import assert from 'node:assert/strict'
import {undone} from './workDone.ts'

// One of four parts of the moonwalk, so that they can run side by side.
const from=1300,until=1760 // s, age
test('the instruments really stand on the soil, uncovered and aimed, and the first core is stowed',async()=>{
  const {missed,ended}=await undone(from,until)
  assert.deepEqual(ended,['job 7','job 8'])
  assert.deepEqual(missed,[])
})
