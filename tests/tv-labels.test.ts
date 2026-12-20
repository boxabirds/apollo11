import {test} from 'node:test'
import assert from 'node:assert/strict'
import {landmarks,eventAt,readGET} from '../src/flight/missionTime.ts'
import {egressGuide,pullAt,deployedAt,resumeAt,initialClock} from '../src/flight/firstStep.ts'
import {tvPicture,tvViewName,viewTip} from '../src/flight/television.ts'
import type {State} from '../src/flight/state.ts'

const get=(s:string)=>readGET(s)!

test('report 6: each broadcast from Columbia is named for what it showed and lasts as long as it did',()=>{
  // SP-4029 timeline: TV 010:32-010:48 (recorded at Goldstone, replayed at
  // 011:26), 033:59-034:35, 055:08-056:44, 155:36-155:54. Flight Journal
  // starts the third at 055:09:00 and ends it at 056:44:10.
  const tv=landmarks.filter(e=>/television|TV/i.test(e.name))
  assert.deepEqual(tv.map(e=>[e.time,e.end]),[
    [get('010:32:00'),get('010:48:00')],[get('033:59:00'),get('034:35:00')],
    [get('055:09:00'),get('056:44:10')],[get('155:36:16'),get('155:53:55')]])
  for(const e of tv)assert.match(e.name,/^Television from Columbia/,e.name)
  // The first one was taped at Goldstone, not live.
  assert.doesNotMatch(tv[0].name,/live/i)
  assert.equal(new Set(tv.map(e=>e.name)).size,tv.length)
})

test('report 6: the scrubber does not call a quiet coast a broadcast',()=>{
  assert.match(eventAt(get('034:10:00')),/^Television from Columbia/)
  // Twenty hours after the broadcast ended the label had still named it.
  for(const t of ['034:36:00','045:00:00','056:45:00','160:00:00','190:00:00'])
    assert.doesNotMatch(eventAt(get(t)),/Television/,t)
  assert.equal(eventAt(get('045:00:00')),'Outbound correction')
  assert.equal(eventAt(get('160:00:00')),'Return correction')
})

test('report 7: the ladder prompts say where the TV picture comes from',()=>{
  const at=(t:number)=>egressGuide({astronaut:{exitTime:t}} as State)[1]
  assert.match(at(pullAt-.1),/TV camera/)
  // ALSJ 109:21:42-109:22:06: Houston asks Buzz to verify the TV circuit
  // breaker in, he confirms, and Houston has a picture.
  const breaker=at((deployedAt+resumeAt)/2)
  assert.match(breaker,/circuit breaker/)
  // The prompt is true of the game: the picture starts while it shows.
  assert(initialClock(deployedAt)<tvPicture&&initialClock(resumeAt)>tvPicture)
})

test('report 7: the TV view says what it is, and the camera button says when it is offered',()=>{
  // Named for where the camera is (tvDeploy.ts tvStage): in the bay, in the
  // commander's hands as he turns it over, on its tripod.
  assert.match(tvViewName('bay'),/equipment bay.*what Houston saw/)
  assert.match(tvViewName('hand'),/commander’s hands.*what Houston saw/)
  assert.match(tvViewName('tripod'),/tripod.*what Houston saw/)
  const before=viewTip({phase:'eva',time:tvPicture-30} as State)
  const after=viewTip({phase:'eva',time:tvPicture+30} as State)
  assert.match(before,/TV camera.*once/)
  assert.match(after,/TV camera/)
  assert.doesNotMatch(after,/once/)
  assert.equal(viewTip({phase:'outward',time:get('040:00:00')} as State),'Change camera (C)')
})
