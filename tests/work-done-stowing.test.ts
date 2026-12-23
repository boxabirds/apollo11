import test from 'node:test'
import assert from 'node:assert/strict'
import {undone} from './workDone.ts'

// One of four parts of the moonwalk, so that they can run side by side.
const from=1745,until=1935 // s, age
test('the second core, the films and the box are really stowed',async()=>{
  const {missed,ended}=await undone(from,until)
  assert.deepEqual(ended,['job 9','job 12'])
  assert.deepEqual(missed,[])
})
