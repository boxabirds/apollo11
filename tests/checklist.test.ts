import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand,request} from '../src/flight/checklist.ts'
import {job} from '../src/flight/fieldwork.ts'
import {neutral,sequence} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {GET} from '../src/flight/transfer.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('inactive, required, optional and active prompts follow the actual docking controller',()=>{
  const m=new Mission('easy'),s=m.s
  assert.equal(request(m),'confirm')
  m.act()
  assert.equal(request(m),undefined)
  s.phase='transpose'
  s.docking.roll=1
  assert.equal(request(m),undefined)
  s.docking.roll=0
  s.docking.contactAge=-1
  assert.equal(request(m),'pilot')
  m.setAutoPlay(true)
  crewCommand(m)
  assert.equal(request(m),'optional')
  assert.equal(s.docking.auto,true)
  m.setAutoPlay(false)
  assert.equal(request(m),'pilot')
  assert.equal(s.docking.auto,false)
  s.docking.contactAge=1
  assert.equal(request(m),undefined)
})

test('taking control stops the crew walk, restores manual descent on Hard and preserves the flight',()=>{
  const m=new Mission('hard'),s=m.s
  m.setAutoPlay(true)
  m.advance(.05,neutral())
  assert(s.walk)
  m.setAutoPlay(false)
  assert(!s.walk)
  s.phase='eva'
  m.setAutoPlay(true)
  s.astronaut.move=true
  m.setAutoPlay(false)
  assert(!s.astronaut.move)
  s.phase='final'
  m.setAutoPlay(true)
  crewCommand(m)
  assert(!s.descent.manual)
  m.setAutoPlay(false)
  assert(s.descent.manual)
  assert.equal(s.level,'hard')
})

for(const level of ['easy','medium','hard'] as const){
  test('Auto play flies every phase without a held frame on '+level,()=>{
    const m=new Mission(level,'gb'),s=m.s,a=s.astronaut
    const visited=[s.phase]
    m.setAutoPlay(true)
    m.onPhase=b=>visited.push(b.phase)
    let t=0,stuck=0
    const controls=neutral()
    // Vary display intervals. Inputs from the flight keys must be ignored
    // while the crew controls the ship, including during a docking.
    controls.z=1
    for(let i=0;i<180000&&s.phase!=='complete';i++){
      const dt=[1/20,1/30,1/60,1/25][i%4],before=s.time
      m.advance(dt,controls)
      stuck=s.time===before?stuck+dt:0
      t+=dt
      if(s.hold||s.failure||stuck>14||before>s.time+1e-7){
        assert.fail(JSON.stringify({level,t,at:s.time,before,phase:s.phase,hold:s.hold,stuck,error:s.failure,work:a.work}))
      }
    }
    assert.equal(s.phase,'complete')
    assert.deepEqual(visited,sequence)
    assert.equal(s.level,level)
    assert.equal(s.flag,'gb')
    assert.equal(a.done,job.board)
    assert(a.prints.length>100&&a.sample&&a.flag&&a.laser&&a.seismic)
    assert(s.stats.dockRate>0&&s.stats.dockRate<=.25)
    assert(Math.abs(s.stats.landingV)<1&&Math.abs(s.stats.touchdown-GET.touchdown)<8)
    assert(Math.abs(s.stats.waterAt-GET.splash)<15&&s.sea.stableAt>=0&&s.sea.released>=0)
    assert(s.flags.includes('auto-play'))
  })
}
