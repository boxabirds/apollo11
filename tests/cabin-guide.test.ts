import {test} from 'node:test'
import assert from 'node:assert/strict'
import {library} from '../src/learn/library.ts'
import {Mission} from '../src/flight/mission.ts'
import {assistance,CabinFocus,directions,neighbour,neighbours,nextSkill,trimAction,type CabinHelp} from '../src/ui/cabinGuide.ts'
import {cm,interactive,keyId} from '../src/flight/cabinControls.ts'
import {needsPlayer,computerKey,targetControl,type Stage} from '../src/flight/cabinJob.ts'
import {operation} from '../src/agc/lessons.ts'
import {GET} from '../src/flight/transfer.ts'
import type {State} from '../src/flight/state.ts'

test('guided trim points to the adjustment first, including after an overshoot',()=>{
  const wheel=interactive.find(v=>v.id===cm.trimP)!
  assert.equal(trimAction(wheel,'+0.0°','+1.0°'),'panel:up')
  assert.equal(trimAction(wheel,'+1.1°','+1.0°'),'panel:down')
  assert.equal(trimAction(wheel,'−0.9°','−1.0°'),'panel:down')
  assert.equal(trimAction(wheel,'−1.0°','−1.0°'),'act')
  assert.equal(trimAction(wheel,'+0.0°'),undefined)
})
function start(){
  const m=Mission.start('loi','hard')
  m.configureCabin()
  return m
}
test('every job control links to its Learn explanation for this phase',()=>{
  for(const v of interactive){
    assert.ok(library[v.topic],v.name)
    if(v.id===cm.ems)assert.match(library[v.topic].model??'',/EMS/)
    if(v.id===cm.indicator)assert.match(library[v.topic].plain.join(' '),/GPI/)
    if(v.id===cm.scale)assert.match(library[v.topic].model??'',/50.15/)
  }
})

test('arrows connect all working controls in both directions and one clue lasts one operation',()=>{
  for(const item of interactive){
    const seen=new Set([item])
    for(const v of seen)for(const k of Object.keys(directions))seen.add(neighbour(v,k))
    assert.equal(seen.size,interactive.length,item.name)
  }
  const focus=new CabinFocus(),m=start(),j=m.s.cabin!
  assert.equal(focus.target(j,'Checklist'),undefined)
  focus.find()
  assert.equal(focus.target(j,'Checklist'),keyId('VERB'))
  m.cabin!.key('VERB')
  assert.equal(focus.target(j,'Checklist'),undefined)
  focus.select(keyId('2'))
  assert.equal(focus.target(j,'Checklist'),keyId('2'))
  m.cabin!.key('2')
  assert.equal(focus.target(j,'Hints'),keyId('VERB'))
  m.retry()
  assert.equal(focus.target(m.s.cabin!,'Hints'),undefined)
})
test('fewer hints follow an unaided job and a mistake restores assistance. Explicit settings always win',()=>{
  const j=start().s.cabin!
  const p={cabinHelp:'Automatic' as CabinHelp,cabinSkill:0}
  assert.equal(assistance(j,p),'Guided')
  j.pilotSteps=42;j.stage='done'
  p.cabinSkill=nextSkill(j,p)
  assert.equal(assistance(j,p),'Hints')
  j.crewSteps=1
  assert.equal(nextSkill(j,p),1)
  j.crewSteps=0;p.cabinSkill=nextSkill(j,p)
  assert.equal(assistance(j,p),'Checklist')
  j.errors=1;p.cabinSkill=nextSkill(j,p)
  assert.equal(assistance(j,p),'Hints')
  p.cabinHelp='Checklist'
  assert.equal(assistance(j,p),'Checklist')
  assert.equal(nextSkill(j,p),1)
  j.level='medium'
  assert.equal(assistance(j,p),'Guided')
})
test('take one crew example at a time, recover interrupted requests or retry a replaced burn program',()=>{
  const m=start(),j=m.s.cabin!,examples=new Map<Stage,State>()
  let n=0
  for(let i=0;i<11000&&!m.s.failure&&j.stage!=='done';i++){
    if(targetControl(j)&&needsPlayer(j)&&(j.stage!=='test'||m.s.time>GET.loi-210)){
      if(computerKey(j)&&!examples.has(j.stage))examples.set(j.stage,structuredClone(m.s))
      if(targetControl(j)===cm.pitch){
        assert.match(neighbours(j).next!,/YAW/)
        assert.equal(neighbours(j).result,'AUTO')
      }
      assert.ok(m.cabin!.show(),j.stage)
      assert.ok(!m.cabin!.show())
      n++
    }
    m.step(.1)
  }
  assert.equal(m.s.failure,'')
  assert.equal(j.stage,'done')
  assert.equal(j.pilotSteps,0)
  assert.equal(j.crewSteps,n)
  assert.equal(n,42)
  assert.equal(examples.size,9)
  for(const [stage,point] of examples){
    for(const input of ['V','V25E','V37E00E','V37E30E','V02N01E','V35E','V37E4','C','K','E','V99E']){
      m.setAutoPlay(false)
      m.checkpoint=point
      m.retry()
      const current=m.s.cabin!
      for(const key of operation(input))if(key!=='LR 1')m.cabin!.key(key)
      m.step(1.35)
      m.setAutoPlay(true)
      for(let i=0;i<220&&!m.s.failure&&current.stage===stage;i++)m.step(.1)
      if(m.s.failure){
        if(stage==='test'&&(input==='E'||input==='V99E')){
          assert.match(m.s.failure,/Steering test bypassed/)
        }else{
          assert.match(m.s.failure,/replaced P40/,stage+' '+input)
          assert.ok(input==='V37E00E'||input==='V37E30E')
        }
        m.setAutoPlay(false)
        m.retry()
        assert.deepEqual(m.s,point)
      }else assert.notEqual(current.stage,stage,stage+' stuck on '+input)
    }
  }
})
