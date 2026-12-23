import test from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {watch} from './jointTrace.ts'

type Works={mechanisms:{get(k:'unload'):{offered:boolean}|undefined,get(k:'film handoff'):{latched:boolean}|undefined}}
const dt=1/60,shut=1909 // s, age: the film is long in the pouch
// The pilot's knuckles met the film beside the cutter, and from about one
// start in seven the lever jammed until his time was up. After that his sleeve
// often caught on the camera on the commander's chest, on the way to the pouch.
const starts=[1818,1824,1830,1857,1869]
test('the film gets out of the stereo camera and into the pouch, wherever the walk is entered',{timeout:900_000},async()=>{
  const lost:string[]=[]
  for(const from of starts){
    const m=Mission.start('eva','easy')
    m.setAutoPlay(true)
    while(m.s.age<from)m.advance(dt,neutral())
    let got=false,stowed=false
    for await(const s of watch({from:m.s,until:s=>s.age>shut})){
      const {mechanisms}=s.world.equipment as unknown as Works
      got||=!!mechanisms.get('unload')?.offered
      stowed||=!!mechanisms.get('film handoff')?.latched
    }
    if(!got||!stowed)lost.push(from+(got?': not stowed':': not out'))
  }
  assert.deepEqual(lost,[])
})
