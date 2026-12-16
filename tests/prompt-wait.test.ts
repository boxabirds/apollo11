import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,seatingTime} from '../src/flight/mission.ts'
import {crewCommand,dwell,request} from '../src/flight/checklist.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {brief,dismissible,patience,timeLeft} from '../src/ui/task.ts'
import {neutral,type Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('only a required prompt in Easy counts down',()=>{
  const m=Mission.start('arm','easy'),task=brief(m,['Cross access arm','Board Columbia.'])
  assert(dismissible(task))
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
  assert.equal(timeLeft(task,true,patience+1),0)
  assert.equal(timeLeft(task,true,patience+1,true),undefined)
  crewCommand(m)
  assert(m.s.docking.auto&&!m.autoPlay)
  // Walking has no such coast. Standing still always hands over in the end.
  assert.equal(timeLeft({...task!,kind:'walk'},true,patience+1,true),0)
})
test('the cabin check waits until all three men are in their couches, then for their report, and is said once',()=>{
  const m=Mission.start('hatch','easy'),said=()=>m.s.log.filter(v=>v.line==='boarded').length
  const run=(t:number)=>{for(let i=0;i<t*60;i++)m.advance(1/60,neutral())}
  assert.equal(request(m),undefined)
  run(seatingTime-.2)
  assert.equal(said(),0);assert.equal(request(m),undefined)
  run(.4)
  assert.equal(said(),1);assert.equal(request(m),'confirm')
  // The pause after it covers the recording, which lasts 4.9 s.
  assert.equal(m.s.phase,'hatch')
  run(dwell(m.s)+.2)
  assert.equal(m.s.phase,'ready');assert.equal(said(),1)
  // A player who presses on at once is not held up.
  const quick=Mission.start('hatch','easy');quick.act()
  assert.equal(quick.s.phase,'ready')
})
test('when the wait is over the crew does that one step and leaves the player in control',()=>{
  for(const [from,to] of [['loi','capture'],['pdi','brake'],['ready','count']] as [Phase,Phase][]){
    const m=Mission.start(from,'easy')
    crewCommand(m)
    assert.equal(m.s.phase,to)
    assert.equal(m.autoPlay,false)
  }
})
