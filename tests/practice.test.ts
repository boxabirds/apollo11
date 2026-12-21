import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {PracticeLog} from '../src/flight/practice.ts'
import {job} from '../src/flight/jobs.ts'
import {levelAt} from '../src/flight/science.ts'
import {GET} from '../src/flight/transfer.ts'
import {cm} from '../src/flight/cabinControls.ts'
import {readDisplay} from '../src/agc/computer.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {readFileSync} from 'node:fs'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const title=()=> 'Test step'
const view={mode:2,yaw:1,pitch:2,panX:3,panY:4,zoom:1.2}

test('practice returns the instrument and camera to the first frame of the command, without editing either flight',()=>{
  const log=new PracticeLog()
  const m=Mission.start('loi','hard')
  m.configureCabin()
  const first=structuredClone(m.s),angle={...view}
  log.observe(m,title,angle)
  angle.mode=0
  for(const k of ['VERB','3','7','ENTR','4','0','ENTR'] as const){
    m.cabin!.key(k);m.step(.16);log.observe(m,title,angle)
  }
  for(let k=0;k<40&&m.s.cabin!.stage==='program';k++)m.step(.1)
  assert.equal(m.s.cabin!.stage,'prepare')
  log.observe(m,()=> 'Pitch',angle)
  const drive=structuredClone(m.s)
  m.cabin!.set(cm.pitch,'AUTO')
  for(let i=0;i<50;i++)log.observe(m,()=> 'Yaw')
  assert.equal(log.size,3)
  assert.equal(log.entries[0].name,'Yaw')
  assert.deepEqual(log.replay(1)!.point.s,drive)
  const start=log.replay(2)!
  assert.deepEqual(start.point.s,first)
  assert.deepEqual(start.view,view)
  assert.notEqual(start.point.s.cabin!.flight.computer.core,m.s.cabin!.flight.computer.core)
  start.point.s.time=0
  start.point.s.cabin!.crew=true
  assert.deepEqual(log.replay(2)!.point.s,first)
  assert.deepEqual(start.point.checkpoint,first)
  m.retry()
  assert.equal(m.s.cabin!.line,1)
  assert.ok(!log.replay(-1))
  log.reset()
  assert.equal(log.size,0)
})
test('a wrong digit leaves the real registers visible. VERB starts over and the crew can finish the entry',()=>{
  const m=Mission.start('loi','hard')
  m.configureCabin()
  for(const k of ['VERB','2','5'] as const)m.cabin!.key(k)
  m.step(.8)
  const j=m.s.cabin!
  assert.equal(readDisplay(j.flight.computer).verb,'25')
  assert.ok(j.wrongEntry)
  m.setAutoPlay(true)
  m.step(7)
  assert.equal(j.stage,'prepare')
  assert.equal(readDisplay(j.flight.computer).program,'40')
  assert.equal(j.wrongEntry,undefined)
})
test('the short ignition attempt remains available after a successful burn starts',()=>{
  const m=Mission.start('loi','medium')
  m.configureCabin()
  const log=new PracticeLog()
  log.observe(m,title)
  m.cabin!.key('PRO')
  m.step(207)
  log.observe(m,title)
  m.step(5)
  log.observe(m,title)
  assert.equal(log.size,2)
  assert.equal(m.s.cabin!.handover,'request')
  m.cabin!.key('PRO')
  m.step(4)
  assert.equal(m.s.phase,'capture')
  assert.equal(log.replay(0)!.point.s.cabin!.stage,'authorise')
  assert.ok(Math.abs(log.replay(0)!.point.s.time-GET.loi+12)<.02)
  assert.equal(log.replay(1)!.point.s.cabin!.stage,'test')
})
test('manual countdown retries still begin twelve seconds out and automatic crews add no tasks',()=>{
  const m=new Mission('medium'),log=new PracticeLog()
  Object.assign(m.s,{phase:'return',time:GET.liftoff-12,order:true,running:true})
  m.setAutoPlay(true)
  log.observe(m,title)
  assert.equal(log.size,0)
  m.setAutoPlay(false)
  for(let i=0;i<10;i++){
    log.observe(m,title)
    m.s.time++
  }
  assert.equal(log.size,1)
  assert.equal(log.replay(0)!.point.s.time,GET.liftoff-12)
})
test('reflector alignment, individual hammer blows and crew tasks keep distinct positions in the list',()=>{
  const m=new Mission('medium'),s=m.s,a=s.astronaut
  Object.assign(s,{phase:'eva',running:true,hold:true})
  Object.assign(a,{ladder:1,done:job.reflector-1,work:job.reflector,workAt:levelAt})
  const log=new PracticeLog()
  log.observe(m,title,view)
  const alignment=structuredClone(s)
  Object.assign(a,{done:job.coreA-1,work:job.coreA,workAt:1})
  for(let i=0;i<5;i++){
    a.workAt=2+i
    for(let frame=0;frame<60;frame++)log.observe(m,title)
  }
  assert.equal(log.size,6)
  assert.equal(log.entries[0].name,'First core · Hammer')
  assert.equal(log.entries[5].name,'Aim the laser reflector')
  assert.deepEqual(log.replay(5)!.point.s,alignment)
  assert.equal(m.checkpoint.astronaut.workAt,6)
})

test('resuming an unfinished rehearsal restores every completed switch without duplicating the current task',()=>{
  const rows:import('../src/flight/practice.ts').PracticeRow[]=[]
  const m=Mission.start('loi','hard')
  m.configureCabin()
  const log=new PracticeLog(row=>rows.push(structuredClone(row)))
  log.observe(m,()=> 'Select program 40',view)
  for(const k of ['VERB','3','7','ENTR','4','0','ENTR'] as const)m.cabin!.key(k)
  m.step(3)
  for(const [id,name] of [[cm.pitch,'Pitch'],[cm.yaw,'Yaw']]){
    log.observe(m,()=>name,view)
    m.cabin!.set(id,'AUTO')
  }
  assert.equal(rows.length,3)
  const restored=new PracticeLog()
  restored.reset(rows)
  restored.recover(m.practicePoints,title)
  assert.deepEqual(restored.entries,log.entries)
  assert.equal(restored.replay(1)!.point.s.cabin!.line,0)
  assert.equal(restored.replay(0)!.point.s.cabin!.line,1)
  assert.deepEqual(restored.replay(2)!.view,view)
  restored.reset()
  restored.recover(m.practicePoints,title)
  assert.equal(restored.size,2)
  assert.equal(restored.replay(1)!.point.s.cabin!.stage,'program')
})
test('practice records share only an unchanged trail and stop at a missing record',()=>{
  const rows:import('../src/flight/practice.ts').PracticeRow[]=[]
  const log=new PracticeLog(row=>rows.push(structuredClone(row)))
  const m=new Mission('medium'),s=m.s,a=s.astronaut
  Object.assign(s,{phase:'eva',running:true,hold:true})
  Object.assign(a,{ladder:1,done:job.coreA-1,work:job.coreA,workAt:2})
  a.prints=Array.from({length:3000},(_,i)=>({x:i,z:i*.4,yaw:0,impact:.22,crew:0,foot:1,time:i}))
  for(const n of [2,3,4,5]){
    a.workAt=n
    if(n===3)a.prints.push({...a.prints[0],x:1.23,time:3001})
    if(n===5)a.prints[2]={...a.prints[2],x:-1}
    log.observe(m,title,view)
  }
  assert.deepEqual(rows.map(r=>r.shared),[0,3000,3001,2])
  assert.deepEqual(rows.map(r=>r.mark.point.s.astronaut.prints.length),[3000,1,0,2999])
  const restored=new PracticeLog()
  restored.reset(structuredClone(rows))
  assert.deepEqual(restored.entries,log.entries)
  const point=restored.replay(2)!.point
  assert.equal(point.s.astronaut.prints.length,3001)
  point.s.astronaut.prints[2].x=123
  assert.equal(restored.replay(2)!.point.s.astronaut.prints[2].x,2)
  assert.equal(restored.replay(0)!.point.s.astronaut.prints[2].x,-1)
  restored.reset([rows[0],rows[2],rows[3]])
  assert.equal(restored.size,1)
})
