import {test} from 'node:test'
import assert from 'node:assert/strict'
import {play,type Run} from './cameraTrace.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'

// The Director changes the speed of the clock by an even factor a second. No
// change may happen in a frame: x19 to x1 at staging and x24 to x1.5 before
// both engine cutoffs once did, and the coasts went from x1 to x2000 in 0.4 s.
const steepest=6 // e-foldings a screen second. In one frame, x19 to x1 is 177.
const hz=60
for(const [name,run] of [
  ['the way out',{start:'sic',until:s=>s.phase==='undock'}],
  ['the way home',{start:'link'}],
] as [string,Run][])test('the speed of the clock changes evenly on '+name+', and is the speed the clock runs at',()=>{
  let last=0,at=0,frames=0,worst=0,where=''
  for(const q of play({...run,hz})){
    if(last&&q.rate>0){
      const v=Math.abs(Math.log(q.rate/last))*hz
      if(v>worst){worst=v;where=q.phase+' at '+q.time.toFixed(1)+': x'+last.toPrecision(3)+' to x'+q.rate.toPrecision(3)}
    }
    assert(!frames||q.time>=at,'the mission clock never runs back')
    last=q.rate;at=q.time;frames++
  }
  assert(frames>60*hz)
  assert(worst<steepest,worst.toFixed(1)+' e-foldings a second in '+where)
})
test('the speed shown in the entry is the one that the next frame flies, and a choice or a seek starts at once',()=>{
  const m=Mission.start('entry','easy')
  m.setAutoPlay(true)
  let shown=0,flown=0
  while(m.s.phase==='entry'&&m.s.age<300){
    const t=m.s.time
    shown+=m.speedFactor/hz
    m.advance(1/hz,neutral())
    flown+=m.s.time-t
  }
  assert(Math.abs(shown-flown)<.1,shown+' shown, '+flown+' flown')
  m.rate=4
  assert.equal(m.speedFactor,4)
  m.rate=0
  const copy=new Mission('easy')
  copy.setAutoPlay(true);copy.s=structuredClone(m.s)
  const asked=copy.speedFactor
  copy.advance(1/hz,neutral())
  assert(asked>0&&copy.speedFactor>0)
})
