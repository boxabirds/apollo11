import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {grouping,view,followsOne,type Group} from '../src/flight/crewViews.ts'
import {CrewDirector,protectedMoment} from '../src/flight/crewDirector.ts'
import {job} from '../src/flight/jobs.ts'
import {startBulk,cycle} from '../src/flight/bulk.ts'
import {exchanges} from '../src/flight/inspection.ts'
import {cameraLegs} from '../src/flight/errands.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const bulk=()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.hold=false;s.age=250;s.time=110*3600+1460
  Object.assign(a,{ladder:1,pilotAt:1,done:job.flag,work:job.bulk,workAt:startBulk+cycle*5+.1,
    mobility:{stage:'collect',time:0},pilotCamera:2,errand:{leg:cameraLegs.boot+5,t:1,stuck:0}})
  return s
}
test('the director stays opt-in and respects both intervals, a complete scoop and time to see the next shot',()=>{
  for(const delay of [20,30] as const){
    const s=bulk(),a=s.astronaut,d=new CrewDirector()
    const shot=(wall:number,held=false)=>d.update(s,'apart',wall,held)
    assert.equal(shot(0),view.director)
    d.delay=delay
    assert.equal(shot(1),view.commander)
    // The first scoop is still in the glove even after enough GET.
    s.time+=delay+1
    assert.equal(shot(20),view.commander)
    a.workAt+=cycle
    s.hold=true
    assert.equal(shot(22),view.commander)
    s.hold=false
    assert.equal(shot(23,true),view.commander)
    assert.equal(shot(24),view.pilot)
    // The pilot finishes evaluating the light. GET alone is not enough
    // while the camera is still arriving.
    a.errand!.leg=99
    s.time+=delay-.05
    assert.equal(shot(25),view.pilot)
    s.time+=.06
    assert.equal(shot(26),view.pilot)
    assert.equal(shot(34),view.commander)
    d.delay=0
    assert.equal(shot(35),view.director)
  }
})
test('camera exchanges, the cable, the film pocket and the rock are protected in either direction',()=>{
  const s=bulk(),a=s.astronaut
  for(const pass of exchanges){
    a.work=job.inspection
    for(let t=pass.offer[0];t<pass.take[1];t+=.1){a.workAt=t;assert(protectedMoment(s))}
  }
  for(const [work,workAt] of [[job.inspection,37],[job.seal,4.5],[job.coreA,22.566],[job.bulk,8.72],[job.basalt,8.86]]){
    Object.assign(a,{work,workAt,wire:{scoop:1,core:2},filmAt:38})
    assert(protectedMoment(s),'missing guard at '+[work,workAt])
  }
})
test('a seek discards the old focus and a paused clock cannot earn another shot',()=>{
  const d=new CrewDirector(),s=bulk(),a=s.astronaut
  d.delay=20
  assert.equal(d.update(s,'apart',1),view.commander)
  assert.equal(d.update(s,'apart',95),view.commander)
  a.workAt+=cycle
  s.time+=30
  assert.equal(d.update(s,'apart',98),view.pilot)
  s.time-=30
  assert.equal(d.update(s,'apart',110),view.commander)
  assert.equal(d.update(s,'together',120),view.together)
  assert.equal(d.update(s,'solo',140),view.director)
})
test('the complete walk frames both, follows each astronaut and never switches focus inside a key moment',()=>{
  const m=Mission.start('landed','easy'),s=m.s,a=s.astronaut
  m.act()
  const d=new CrewDirector()
  d.delay=30
  let group:Group='solo',last=0,one=0,when=-Infinity,changes=0
  const seen=new Set<number>()
  for(let i=0;i<60*3600&&s.phase==='eva';i++){
    if(s.hold||!a.move&&!a.work&&i%60===0)m.act()
    m.step(1/60)
    if(i%12)continue
    group=grouping(s,group)
    const q=d.update(s,group,s.age)
    if(q===last)continue
    if(group!=='solo'&&last!==view.director)assert(!protectedMoment(s),'key at '+[a.work,a.workAt])
    seen.add(q);last=q
    if(!followsOne(q))continue
    if(one&&one!==q){
      assert(s.time-when>=d.delay,'rate at '+[a.work,a.workAt])
      changes++
    }
    if(q!==one){one=q;when=s.time}
  }
  assert.equal(s.phase,'return')
  assert.deepEqual([...seen].sort(),[view.director,view.together,view.commander,view.pilot])
  assert(changes>=3&&changes<20,'changes in the walk '+changes)
})
test('an early scoop is no licence to leave the next one half done',()=>{
  const s=bulk(),d=new CrewDirector()
  d.delay=30
  assert.equal(d.update(s,'apart',0),view.commander)
  s.astronaut.workAt+=cycle
  s.time+=29
  assert.equal(d.update(s,'apart',7),view.commander)
  s.time+=2
  s.astronaut.workAt+=1
  assert.equal(d.update(s,'apart',9),view.commander)
  s.astronaut.workAt+=cycle
  assert.equal(d.update(s,'apart',18),view.pilot)
})
test('the director leaves the camera to the rock loupe and the boarding sequence',()=>{
  const s=bulk(),d=new CrewDirector()
  d.delay=20
  for(const work of [job.basalt,job.seal,job.board]){
    d.reset()
    Object.assign(s.astronaut,{work:job.bulk,workAt:startBulk+cycle*5+.1})
    assert.equal(d.update(s,'apart',0),view.commander)
    Object.assign(s.astronaut,{work,workAt:.2})
    s.time+=95
    assert.equal(d.update(s,'together',94),view.director)
  }
})
