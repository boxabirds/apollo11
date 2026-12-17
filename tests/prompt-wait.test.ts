import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,seatingTime} from '../src/flight/mission.ts'
import {crewCommand,dwell,request} from '../src/flight/checklist.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,type Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

// Nothing counts down any more and the crew does not step in on a player
// who waits. Those rules went on 17 December, see control.test.ts.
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
test('the crew does one step when asked and leaves the player in control',()=>{
  for(const [from,to] of [['loi','capture'],['pdi','brake'],['ready','count']] as [Phase,Phase][]){
    const m=Mission.start(from,'easy')
    crewCommand(m)
    assert.equal(m.s.phase,to)
    assert.equal(m.autoPlay,false)
  }
})
