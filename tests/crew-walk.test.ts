import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {FlightRecording} from '../src/flight/recording.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {stance} from '../src/flight/steps.ts'
import {suitControls} from '../src/flight/suitControls.ts'
import {request,routine} from '../src/flight/checklist.ts'
import {chooseWalker,walksPilot,canChangeWalker} from '../src/flight/crewWalk.ts'

const keys=(...k:string[])=>suitControls(new Set(k),{x:0,z:0},false)
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const seed=Mission.start('eva','easy').s
function placed(){
  const m=new Mission('easy'),s=m.s=structuredClone(seed)
  s.age=700;s.running=true;s.hold=false
  const x=22,z=-15
  Object.assign(s.astronaut,{x,z,heading:0,ladder:1,exitTime:120,pilotAt:40,printAt:1,
    partnerX:x+2,partnerZ:z,partnerAngle:0,done:job.inspection,feet:stance({x,z,yaw:0}),partnerFeet:stance({x:x+2,z,yaw:0})})
  return m
}
const dt=1/60
test('walk control is distinct from the camera and transfers only together, with both on the ground',()=>{
  const m=placed(),s=m.s,a=s.astronaut
  assert(!walksPilot(a))
  for(const change of [{pilotAt:-1},{pilotAt:698},{partnerX:42},{jumpDelay:.2},{h:.32},{work:job.board}]){
    const kept=structuredClone(a)
    Object.assign(a,change)
    assert(!canChangeWalker(s),JSON.stringify(change))
    assert(!chooseWalker(s,'pilot'))
    Object.assign(a,kept)
  }
  const before=[a.x,a.z,a.partnerX,a.partnerZ,a.prints.length]
  assert(chooseWalker(s,'pilot'))
  assert(walksPilot(a))
  assert.deepEqual([a.x,a.z,a.partnerX,a.partnerZ,a.prints.length],before)
  assert(chooseWalker(s,'commander'))
  assert(!walksPilot(a))
})
test('pilot walks, pivots, sidesteps, and hops on his own soles while the commander goes to the science bay',()=>{
  const m=placed(),s=m.s,a=s.astronaut
  assert(chooseWalker(s,'pilot'))
  const start=structuredClone(a)
  for(let i=0;i<90;i++)m.step(dt,keys('w'))
  assert(a.partnerZ>start.partnerZ+.6)
  assert(Math.abs(a.partnerX-start.partnerX)<1e-6)
  assert(Math.hypot(a.x-start.x,a.z-start.z)>.3)
  for(let i=0;i<45;i++)m.step(dt,keys('a'))
  assert(a.partnerAngle>.72)
  const x=a.partnerX,z=a.partnerZ
  for(let i=0;i<90;i++)m.step(dt,keys('q'))
  assert(a.partnerX>x&&a.partnerZ<z)
  const prints=a.prints.length
  let h=0
  for(let i=0;i<230;i++){
    m.step(dt,keys('j'))
    if(a.partnerJump?.h)assert(!canChangeWalker(s))
    h=Math.max(h,a.partnerJump?.h??0)
  }
  assert(h>.13&&!a.partnerJump)
  assert.equal(a.jumps,0)
  assert(a.prints.slice(prints).filter(p=>p.crew===1).length>=4)
  assert(!canChangeWalker(s))
  assert.equal(request(m),'walk')
  assert(!routine(m))
  assert(!chooseWalker(s,'commander'))
  m.act()
  assert(!walksPilot(a))
})
test('a fractional rewind and replay keep both suits, handover, boots and mid-hop sample exact',()=>{
  const m=placed(),rec=new FlightRecording(),a=m.s.astronaut
  m.rate=1
  for(let i=0;i<30;i++)rec.advance(m,1/59,keys())
  const before=structuredClone(m.s)
  rec.advance(m,1/59,keys())
  rec.boundary()
  assert(chooseWalker(m.s,'pilot'))
  for(let i=0;i<97;i++)rec.advance(m,1/59,i<52?keys('w'):i===56?keys('j'):keys())
  const jump=structuredClone(m.s)
  assert((a.partnerJump?.h??0)>.05)
  for(let i=0;i<130;i++)rec.advance(m,1/59,keys('e'))
  const end=structuredClone(m.s)
  assert.deepEqual(rec.select(m,-130/59)?.s,jump)
  assert.deepEqual(rec.select(m,-98/59)?.s,before)
  assert.deepEqual(rec.select(m,228/59)?.s,end)
  assert.deepEqual(m.s,end)
})
test('a handover requested during a joint job finishes it and the new pilot can complete the entire EVA',()=>{
  const m=Mission.start('landed','easy'),s=m.s,a=s.astronaut
  m.act()
  let requested=false,previous=-1,time=0
  const breaks:number[]=[]
  for(let i=0;i<60*3600&&s.phase==='eva';i++){
    if(!requested&&a.work===job.station&&a.workAt>35&&canChangeWalker(s)){
      const t=a.workAt
      assert(chooseWalker(s,'pilot'))
      assert.equal(a.workAt,t)
      assert(!walksPilot(a))
      requested=true
    }
    const active=walksPilot(a)
    if(active){
      assert(!a.work&&!a.staging)
      if(previous!==a.done){previous=a.done;breaks.push(previous);time=0}
      if(++time===120)m.act()
    }else if(s.hold||!a.move&&!a.work&&i%60===0)m.act()
    const p={x:a.partnerX,z:a.partnerZ}
    m.step(dt,active&&time<=55?keys('w'):keys())
    if(requested&&a.work!==job.board){
      const step=Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)
      assert(step<.135,'pilot jumped between routes at '+[a.done,a.work,a.workAt,step])
    }
    if(i%1800===0)assert(!s.failure,String(s.failure))
  }
  assert(requested)
  assert.equal(s.phase,'return','stuck after '+[breaks,a.done,a.work,a.workAt,a.staging,a.partnerX,a.partnerZ,a.x,a.z])
  assert(breaks.includes(job.station)&&breaks.includes(job.bulk)&&breaks.includes(job.inspection)&&breaks.includes(job.coreA),breaks.join(','))
  assert.equal(a.done,job.board)
  assert(a.flag&&a.seismic&&a.laser&&a.sample)
  assert(Math.abs(a.sampleMass-16.190033)<1e-5)
  assert(!a.pilotWalk)
})
test('the pilot bears the effort of his extra hop and the crew can take over safely',()=>{
  const m=placed(),a=m.s.astronaut
  assert(chooseWalker(m.s,'pilot'))
  const other=placed()
  assert(chooseWalker(other.s,'pilot'))
  for(let i=0;i<110;i++){
    m.step(dt,i===0?keys('j'):keys())
    other.step(dt)
  }
  const idle=other.s.astronaut.support!.crew,packs=a.support!.crew
  assert(packs[1].extra>idle[1].extra+100)
  assert.equal(packs[0].extra,idle[0].extra)
  assert.equal(a.pilotJumps,1)
  m.setAutoPlay(true)
  assert(!a.pilotWalk)
  assert(!walksPilot(a))
})
test('the control cue and helmet follow the chosen walker, with a separate camera override',async()=>{
  const {Control}=await import('../src/ui/control.ts')
  const {CrewViews,view}=await import('../src/flight/crewViews.ts')
  const m=placed(),s=m.s,a=s.astronaut,c=new Control(),v=new CrewViews()
  v.sync(s,view.commanderHelmet)
  c.update(m,'free',.1,false)
  assert(chooseWalker(s,'pilot'))
  const cue=c.update(m,'free',.1,false)
  assert(cue.yours&&/pilot/i.test(cue.label))
  assert.equal(v.transfer(view.commanderHelmet,true),view.pilotHelmet)
  assert.equal(v.transfer(view.director,true),view.together)
  assert.equal(v.toggle(view.together),view.pilotHelmet)
  assert.equal(v.sync(s,view.commanderHelmet),view.commanderHelmet)
  assert(walksPilot(a))
  a.partnerX+=10
  assert.equal(v.sync(s,view.together),view.together)
  assert.equal(v.toggle(view.together),view.pilotHelmet)
  assert(walksPilot(a))
})
test('mid-hop packed save, reloaded footsteps and readouts belong to the same walker',async()=>{
  await import('./domShim.ts')
  const {measurements}=await import('../src/ui/hud.ts')
  const {packSave,unpackSave}=await import('../src/flight/snapshot.ts')
  const m=placed(),s=m.s,a=s.astronaut
  const base=structuredClone(s)
  assert(chooseWalker(s,'pilot'))
  for(let i=0;i<194;i++)m.step(dt,i<148?keys('w'):i===150?keys('j'):keys())
  assert(a.pilotMetres>1)
  const rows=Object.fromEntries(measurements(s))
  assert.equal(parseFloat(rows.Eagle),+Math.hypot(a.partnerX,a.partnerZ).toFixed(1))
  assert.equal(parseFloat(rows['Pilot walked']),+a.pilotMetres.toFixed(2))
  const saved=unpackSave(JSON.parse(JSON.stringify(packSave({s,checkpoint:base}))))
  const other=new Mission('easy')
  other.s=saved.s
  assert((other.s.astronaut.partnerJump?.h??0)>.06)
  assert(!saved.checkpoint.astronaut.pilotWalk)
  assert.deepEqual(measurements(saved.s),measurements(s))
  for(let i=0;i<130;i++){
    const input=i<63?keys('a'):keys('w')
    other.step(dt,input)
    m.step(dt,input)
  }
  assert.deepEqual(JSON.parse(JSON.stringify(other.s.astronaut)),JSON.parse(JSON.stringify(a)))
})
test('a moving pilot retains launch momentum and cannot steer or change walker in midair',()=>{
  const m=placed(),a=m.s.astronaut
  assert(chooseWalker(m.s,'pilot'))
  for(let i=0;i<90;i++)m.step(dt,keys('w'))
  for(let i=0;i<65&&(!a.partnerJump||!a.partnerJump.h);i++)m.step(dt,keys('w','j'))
  assert((a.partnerJump?.h??0)>.001)
  const start=a.partnerZ
  for(let i=0;i<24;i++){
    assert(!chooseWalker(m.s,'commander'))
    m.step(dt,keys('s','d'))
  }
  assert(a.partnerZ>start+.19)
  assert.equal(a.partnerAngle,0)
  assert.equal(a.partnerX,24)
})
test('manual pilot steering cannot cross a suit, a flagstaff or Eagle',()=>{
  for(const stop of ['suit','flag','lander']){
    const m=placed(),a=m.s.astronaut
    Object.assign(a,{x:7,z:2,partnerX:7,partnerZ:0,partnerAngle:-Math.PI/2,
      flag:stop==='flag',flagX:6,flagZ:0,partnerFeet:stance({x:7,z:0,yaw:-Math.PI/2})})
    if(stop==='suit')Object.assign(a,{partnerAngle:0,partnerFeet:stance({x:7,z:0,yaw:0})})
    assert(chooseWalker(m.s,'pilot'))
    let nearest=Infinity
    for(let i=0;i<380;i++){
      m.step(dt,keys('w','shift'))
      assert(Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)>.89)
      nearest=Math.min(nearest,Math.hypot(a.partnerX-a.flagX,a.partnerZ-a.flagZ))
    }
    if(stop==='flag')assert(nearest>=.31)
    if(stop==='lander')assert(a.partnerX>=4.81)
  }
})
