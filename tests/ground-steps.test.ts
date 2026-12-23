import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'

setTerrain(readFileSync(new URL('../public/assets/world/tranquility.bin',import.meta.url)).buffer as ArrayBuffer)
// Each step between two pictures poses both men and all their tools, which takes 4 to 7 ms. With 25 of
// them in one picture the collection of the bulk sample came down to ten pictures a second.
const most=6
for(const hz of [60,120,144])test(`no picture of the bulk sample poses the crew more than ${most} times, at ${hz} Hz`,()=>{
  const m=Mission.field('bulk','easy');m.setAutoPlay(true)
  let steps=0,worst=0,at=0,quickest=0
  m.onSurfaceStep=()=>{steps++}
  while(m.s.phase==='eva'&&m.s.astronaut.done<5){
    steps=0
    quickest=Math.max(quickest,m.speedFactor)
    m.advance(1/hz,neutral())
    if(steps>worst){worst=steps;at=m.s.astronaut.workAt}
  }
  assert(quickest>10,'the collection is played fast')
  assert(worst<=most,`${worst} steps in one picture, at ${at.toFixed(1)} s of the job`)
})
