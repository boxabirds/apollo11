import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/jobs.ts'
import {ladderTime,pilotInside} from '../src/flight/closeout.ts'
import {tvPicture} from '../src/flight/television.ts'
import {CrewViews,view,viewChoices,viewName} from '../src/flight/crewViews.ts'

function walk(){
  const s=new Mission('easy').s
  s.phase='eva';s.time=tvPicture+360;s.age=100
  Object.assign(s.astronaut,{ladder:1,x:5.4,z:1,partnerX:7.4,partnerZ:1,pilotAt:1})
  return s
}
test('both helmets, one shot of both men at any distance, two follow shots when apart and TV only after the signal',()=>{
  const s=walk(),a=s.astronaut,v=new CrewViews()
  assert.equal(v.sync(s,0),0)
  assert.equal(v.group,'together')
  assert.deepEqual(viewChoices(v.group,true),[0,1,2,4,3])
  assert.equal(v.next(2,true),view.pilotHelmet)
  assert.equal(v.next(4,true),view.tv)
  assert.match(viewName(view.together,v.group),/Together/)
  assert.match(viewName(view.pilotHelmet,v.group),/Pilot/)
  a.partnerZ+=20
  assert.equal(v.sync(s,view.together),view.together)
  assert.deepEqual(viewChoices(v.group,false),[0,1,5,6,2,4])
  assert.equal(v.next(view.pilotHelmet,false),0)
  assert.equal(v.next(5,true),6)
  assert.equal(v.next(6,true),2)
  assert.equal(v.next(3,true),0)
  assert.equal(v.sync(s,view.pilotHelmet),view.pilotHelmet)
  assert.equal(v.sync(s,view.pilot),view.pilot)
  a.partnerZ=1.1
  assert.equal(v.sync(s,view.pilot),view.together)
  a.partnerZ=18
  assert.equal(v.sync(s,view.together),view.pilot)
})
test('walking near the boundary does not repeatedly swap shots or disturb either astronaut',()=>{
  const v=new CrewViews(),s=walk(),a=s.astronaut
  let mode=v.sync(s,view.commander)
  for(const gap of [4,5,5.5,6.1,6,6.5,6.95,5.8]){
    a.partnerX=a.x+gap
    const before=structuredClone(a)
    mode=v.sync(s,mode);assert.equal(mode,view.together)
    assert.deepEqual(a,before)
  }
  for(const gap of [8,7.1,6.2,5.5,6,5.1]){
    a.partnerX=a.x+gap
    mode=v.sync(s,mode);assert.equal(mode,view.commander)
  }
  a.partnerX=a.x+4.99
  assert.equal(v.sync(s,mode),view.together)
})
test('only show the pilot from his egress through his return to the cabin, including seeks and previous saves',()=>{
  const v=new CrewViews(),s=walk(),a=s.astronaut
  a.pilotAt=s.age+1
  assert.equal(v.sync(s,view.pilotHelmet),view.commanderHelmet)
  assert.deepEqual(viewChoices(v.group,true),[0,1,2,3])
  assert.equal(viewName(1,v.group),'Overhead')
  s.age=a.pilotAt
  assert.equal(v.sync(s,view.pilotHelmet),view.pilotHelmet)
  s.age+=ladderTime+15
  a.work=job.board;a.workAt=pilotInside-.01
  assert.equal(v.sync(s,view.pilotHelmet),view.pilotHelmet)
  a.workAt+=.02
  assert.equal(v.sync(s,view.pilotHelmet),view.commanderHelmet)
  assert.equal(v.sync(s,view.pilot),view.director)
  s.phase='return'
  assert.equal(v.sync(s,view.pilotHelmet),view.director)
})

test('V returns from the selected helmet to the appropriate exterior view',()=>{
  const s=walk(),v=new CrewViews()
  assert.equal(v.sync(s,1),1)
  assert.equal(v.toggle(1),2)
  assert.equal(v.toggle(v.sync(s,2)),1)
  s.astronaut.partnerZ=21
  assert.equal(v.toggle(v.sync(s,6)),4)
  assert.equal(v.toggle(v.sync(s,4)),6)
  s.astronaut.partnerZ=1
  assert.equal(v.toggle(v.sync(s,4)),1)
})
test('V follows the subject of the automatic view and comes back to the director',()=>{
  const s=walk(),v=new CrewViews()
  s.astronaut.partnerZ=21
  const helmet=v.toggle(v.sync(s,view.director),view.pilot)
  assert.equal(helmet,view.pilotHelmet)
  assert.equal(v.toggle(v.sync(s,helmet)),view.director)
})
