import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {at,faults,watch} from './cabinWatch.ts'

// Owner's report: "astronauts in the cabin seem to disappear now and then (e.g. T+97:35
// to 97:45)". Watch the cabin at the speed of the flight clock, four frames a second,
// and record where each man is drawn in every frame (cabinWatch.ts).
test('from 97:00 to 98:30 nobody vanishes from his couch or jumps across the cabin',()=>{
  const list=faults(watch('orbit',at(97,0),at(98,30)))
  assert.deepEqual(list.slice(0,12),[],list.length+' faults')
})
