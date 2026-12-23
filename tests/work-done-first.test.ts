import test from 'node:test'
import assert from 'node:assert/strict'
import {undone} from './workDone.ts'

// One of four parts of the moonwalk, so that they can run side by side.
const from=0,until=460 // s, age
test('the first jobs are really done: the sample, the plaque and the television camera',async()=>{
  const {missed,ended}=await undone(from,until)
  assert.deepEqual(ended,['job 1','job 2'])
  assert.deepEqual(missed,[])
})
