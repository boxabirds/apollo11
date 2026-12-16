import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MissionTimeNotice,RateNotice,rateText} from '../src/ui/rateNotice.ts'

test('bottom cue announces acceleration, sustained assist, reversal and return to real time',()=>{
  const cue=new RateNotice()
  assert.equal(cue.update(1,0).visible,false)
  for(let i=1;i<=30;i++){
    const view=cue.update(1+i*.35,1/12)
    assert.equal(view.label,'Accelerating time…')
    assert.equal(view.compact,i>=24)
  }
  assert(cue.update(11.5,1).compact)
  const step=cue.update(32,.1)
  assert.equal(step.label,'Accelerating time…')
  assert(!step.compact,'a later increase after a plateau deserves a fresh notice')
  assert.equal(cue.update(31.8,.1).state,'up')
  assert.equal(cue.update(20,.1).label,'Slowing time…')
  assert.equal(cue.update(20.3,.1).state,'down')
  assert.equal(cue.update(1,.1).label,'Real time')
  assert.equal(cue.update(1,1.75).visible,false)
})

test('holds, a sub-real-time rate and rapid changes of direction have stable cues',()=>{
  const cue=new RateNotice()
  assert.equal(cue.update(5000,1).state,'up')
  assert(!cue.update(0,.05).visible)
  assert.equal(cue.update(.5,.1).state,'down')
  assert.equal(cue.update(.75,.1).state,'up')
  assert.equal(cue.update(.75,.1).state,'up')
  assert.equal(cue.update(.5,.1).state,'down')
  assert(!cue.update(0,.1).visible)
  assert(!cue.update(1,.1).visible)
  assert(!cue.update(1.01,.1).visible)
})

test('the centre uses a precise rate while the control stays compact during the crossing',()=>{
  assert.equal(rateText(0),'Paused')
  assert.equal(rateText(1),'1×')
  assert.equal(rateText(1.03),'1.03×')
  assert.equal(rateText(.56),'0.6×')
  assert.equal(rateText(4.588),'4.6×')
  assert.equal(rateText(58462.7),'58,463×')
  assert.equal(rateText(58462.7,true),'58.5k×')
})


test('EVA clock compression follows mission seconds and never changes crew motion',()=>{
  const cue=new MissionTimeNotice()
  assert.equal(cue.update(true,5,401000,1,0),undefined)
  const first=cue.update(true,5.1,401004,1,.1)!
  assert.equal(first.text,'Clock 40×')
  assert.equal(first.label,'Accelerating time…')
  assert(!first.compact)
  let later=first
  for(let n=1;n<=20;n++)later=cue.update(true,5.1+n*.4,401004+n*16,4,.1)!
  assert.equal(later.text,'Clock 160×')
  assert(later.compact)
  assert.equal(cue.update(true,13.1,401324,0,0),undefined)
  assert.equal(cue.update(true,13.2,401324.1,1,.1),undefined)
  assert.equal(cue.update(false,0,420000,3,.1),undefined)
})

test('clock jumps explain the time skipped by an order and clear on their own',()=>{
  const cue=new MissionTimeNotice()
  cue.jump(5.86)
  assert.equal(cue.update(false,0,0,0,.1),undefined)
  cue.jump(7621)
  assert.equal(cue.update(false,0,-10,1,0)?.text,'+2h 7m 1s')
  assert.equal(cue.update(false,2,-8,1,2)?.label,'Time advanced')
  assert.equal(cue.update(false,3,-7,1,1),undefined)
})

test('small clock drift, paused rendering and moving the camera leave the cue quiet',()=>{
  const cue=new MissionTimeNotice()
  for(let n=0;n<12;n++){
    assert.equal(cue.update(true,n/10,n*.102,1,.1),undefined)
    assert.equal(cue.update(true,n/10,n*.102,1,0),undefined)
  }
  assert.equal(cue.update(true,1.1,302,0,0),undefined)
  assert.equal(cue.update(true,1.2,302.1,1,.1),undefined)
})
