import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const step=1/60
const frames=250 // then the job's first call holds the clock for a moment
// A busy display: mostly 60 Hz, some long frames and a few short ones (ms).
const uneven=[16.7,16.7,16.7,33.3,16.7,8.4,16.7,16.7,25,16.7]
const displays:[string,(i:number)=>number][]=[['60 Hz',()=>1/60],['120 Hz',()=>1/120],['144 Hz',()=>1/144],
  ['uneven',i=>uneven[i%uneven.length]/1000]]

function walk(){
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(!(m.s.astronaut.work===1&&m.s.astronaut.workAt>3))m.advance(step,neutral())
  return m
}
for(const [name,frame] of displays)test('a job moves on by the time each frame lasts: '+name,()=>{
  const m=walk(),a=m.s.astronaut
  let last=NaN,worst=0
  for(let i=0;i<frames;i++){
    const dt=frame(i)
    m.advance(dt,neutral())
    const at=m.drawn(()=>m.s.age)
    if(i>2)worst=Math.max(worst,Math.abs(at-last-dt))
    last=at
  }
  assert.equal(a.work,1)
  assert(worst<1e-6,'off by '+(worst*1000).toFixed(2)+' ms')
})

test('drawing between two steps leaves the mission as it was, bit for bit',()=>{
  const plain=walk(),drawn=walk()
  for(let i=0;i<4000;i++){
    const dt=uneven[i%uneven.length]/1000
    plain.advance(dt,neutral());drawn.advance(dt,neutral())
    drawn.drawn(()=>assert(drawn.s.age<=plain.s.age))
    if(i%200===0)assert.deepEqual(drawn.s,plain.s)
  }
  assert.deepEqual(drawn.s,plain.s)
  assert(plain.s.astronaut.done>=1)
})

test('a draw that fails still puts the mission back',()=>{
  const m=walk()
  m.advance(1/120,neutral());m.advance(1/50,neutral())
  const before=structuredClone(m.s)
  assert.throws(()=>m.drawn(()=>{throw new Error('draw')}))
  assert.deepEqual(m.s,before)
})
