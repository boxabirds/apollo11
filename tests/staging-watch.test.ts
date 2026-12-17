import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,towerWatch} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {RING,ESCAPE} from '../src/flight/saturn.ts'
import {discarded} from '../src/world/discard.ts'
import {setTerrain} from '../src/flight/terrain.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const hz=60
// The interstage ring lets go at RING and the escape tower with its cover at
// ESCAPE. Both are watched as they fly off, in real time, however the player
// hurries: at a faster clock they are gone within a frame or two.
const lead=4
test('the clock watches the tower for as long as the world draws it',()=>assert.equal(towerWatch,discarded.escape.visible))
const watched=(t:number)=>t>=RING-lead&&t<ESCAPE+discarded.escape.visible
test('the interstage ring and the escape tower fly off in real time, hurried or not',()=>{
  for(const level of ['easy','medium','hard'] as const){
    for(const mode of ['hurried','auto'] as const){
      const m=Mission.start('sii',level),s=m.s
      if(mode==='auto')m.autoPlay=true
      let fastest=0,seen=0
      for(let wall=0;wall<400&&s.phase==='sii'&&!s.failure&&s.running;wall+=1/hz){
        if(mode==='hurried'&&wall>.5&&!(m.fast&&m.rush))m.hasten()
        if(mode==='hurried'&&wall<=.5)m.hasten()
        if(level!=='easy')s.order=true
        if(watched(s.time)){fastest=Math.max(fastest,m.speedFactor);seen++}
        m.advance(1/hz,neutral())
      }
      assert(seen>0,level+' '+mode+' reaches the window')
      assert(fastest<=1+1e-9,level+' '+mode+' runs the clock at '+fastest+'x while the pieces fly off')
    }
  }
})
