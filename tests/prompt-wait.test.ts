import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand} from '../src/flight/checklist.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {brief,dismissible,patience,timeLeft} from '../src/ui/task.ts'
import type {Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('only a required prompt in Easy counts down',()=>{
  const m=Mission.start('loi','easy'),task=brief(m,['Start capture burn','Fire the engine.'])
  assert(task?.held&&dismissible(task))
  assert.equal(timeLeft(task,true,0),patience)
  assert.equal(timeLeft(task,true,2),patience-2)
  assert.equal(timeLeft(task,true,60),0)
  assert.equal(timeLeft(task,false,60),undefined)
  assert.equal(timeLeft(undefined,true,60),undefined)
  assert.equal(timeLeft({...task!,held:false},true,60),0)
  assert.equal(timeLeft({...task!,kind:'optional'},true,60),undefined)
  assert(!dismissible({...task!,kind:'optional'}))
})
test('an untouched approach goes to the crew, and one being flown is left alone',()=>{
  const m=Mission.start('dock','easy');m.s.docking.auto=false
  const task=brief(m,['Dock','Close in.'])
  assert.equal(task?.kind,'pilot')
  assert.equal(timeLeft(task,true,9),0)
  assert.equal(timeLeft(task,true,9,true),undefined)
  crewCommand(m)
  assert(m.s.docking.auto&&!m.autoPlay)
  // Walking has no such coast. Standing still always hands over in the end.
  assert.equal(timeLeft({...task!,kind:'walk'},true,9,true),0)
})
test('when the wait is over the crew does that one step and leaves the player in control',()=>{
  for(const [from,to] of [['loi','capture'],['pdi','brake'],['ready','count']] as [Phase,Phase][]){
    const m=Mission.start(from,'easy')
    crewCommand(m)
    assert.equal(m.s.phase,to)
    assert.equal(m.autoPlay,false)
  }
})
