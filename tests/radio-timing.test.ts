import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {P64} from '../src/flight/eagle.ts'
import {resumeAt} from '../src/flight/firstStep.ts'
import {job} from '../src/flight/fieldwork.ts'
import {audible} from '../src/sound/missionVoices.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import type {Line,Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

// Historical ground elapsed times of each call, in seconds (AFJ and ALSJ).
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const at={
  stage:met(0,2,55),guidance:met(0,3,44),second:met(0,9,15),tli:met(2,26,38),extract:met(3,14,8),
  detach:met(4,16,45),moon:met(75,30,46),doi:met(101,18,0),approachMoon:met(102,42,8),
  aps:met(124,22,9),tei:met(135,36,28)
}
// What a player with authentic voices hears, unless asked otherwise.
const times=(m:Mission,line:Line,authentic=true)=>m.s.log.filter(r=>r.line===line&&audible(r,authentic)).map(r=>r.time)
// Advance in fixed steps until the clock reaches `time` or the phase ends.
function run(m:Mission,time:number,dt=1){
  const s=m.s,p=s.phase
  for(let n=0;n<400000&&s.time<time&&s.phase===p&&!s.failure;n++){
    if(!s.running||s.hold)break
    m.step(Math.min(dt,time-s.time))
  }
}
const once=(m:Mission,line:Line,from:number,width:number)=>{
  const t=times(m,line)
  assert.equal(t.length,1,line+' logged '+t.length+' times: '+t)
  assert.ok(t[0]>=from-1e-6&&t[0]<=from+width,line+' at '+t[0]+', expected '+from)
}
const quiet=(m:Mission,line:Line,before:number)=>{
  run(m,before-1)
  assert.deepEqual(times(m,line),[],line+' played before its historical moment')
}

test('"Thrust is Go, all engines" plays at 2:55, not at first stage separation',()=>{
  const m=Mission.start('sii','easy')
  assert.deepEqual(times(m,'stage'),[])
  quiet(m,'stage',at.stage)
  run(m,at.stage+3)
  once(m,'stage',at.stage,1)
  run(m,at.stage+60)
  assert.equal(times(m,'stage').length,1)
})
test('"Guidance has converged" plays at 3:44',()=>{
  const m=Mission.start('sii','easy')
  quiet(m,'guidance',at.guidance)
  run(m,at.guidance+3)
  once(m,'guidance',at.guidance,1)
})
test('"Staging, and ignition" plays at 9:15, not at the start of the third stage',()=>{
  const m=Mission.start('sivb','easy')
  assert.deepEqual(times(m,'second'),[])
  quiet(m,'second',at.second)
  run(m,at.second+3)
  once(m,'second',at.second,1)
})
test('a checkpoint taken after a call is not repeated, and one before it plays it once',()=>{
  const m=Mission.start('sii','easy')
  const before=structuredClone(m.s)
  run(m,at.stage+3)
  const after=structuredClone(m.s)
  const later=new Mission('easy');later.s=after
  run(later,at.stage+30)
  assert.equal(times(later,'stage').length,1)
  const again=new Mission('easy');again.s=before
  run(again,at.stage+30)
  once(again,'stage',at.stage,1)
})
test('"Go for TLI" is given during the parking orbit, "thrust is Go" at the restart',()=>{
  const m=Mission.start('park','easy')
  quiet(m,'tli',at.tli)
  run(m,at.tli+120,120)
  once(m,'tli',at.tli,120)
  m.s.order=true
  run(m,GET.tli+1,60)
  assert.equal(m.s.phase,'tli')
  assert.equal(times(m,'tli').length,1)
  assert.equal(m.s.log.at(-1)!.line,'restart')
})
test('"Go for separation" is given three minutes before the CSM separates',()=>{
  const m=Mission.start('separate','easy')
  quiet(m,'extract',at.extract)
  run(m,at.extract+60,60)
  once(m,'extract',at.extract,60)
  m.proceed()
  run(m,GET.csm+1,60)
  m.act()
  assert.equal(m.s.phase,'transpose')
  assert.equal(times(m,'extract').length,1)
})
test('"Go for LM ejection" is given before the springs fire, not after Eagle is clear',()=>{
  const m=Mission.start('extract','easy')
  quiet(m,'detach',at.detach)
  run(m,at.detach+2)
  once(m,'detach',at.detach,2)
  assert.ok(m.s.time<GET.extract)
  m.proceed()
  run(m,GET.extract+1)
  assert.equal(m.s.phase,'outward')
  run(m,GET.extract+60)
  assert.equal(times(m,'detach').length,1)
})
test('"Correction complete" is said when the pulse ends, on the outward and the return leg',()=>{
  for(const phase of ['outward','inward'] as Phase[]){
    const m=Mission.start(phase,'easy'),s=m.s
    s.order=true
    while(s.leg===0&&s.phase===phase)run(m,s.target,30)
    assert.equal(s.leg,1,phase)
    const pulse=s.path!.pulse!
    assert.ok(pulse,phase+' has a pulse')
    assert.deepEqual(times(m,'fixed'),[],phase+' spoke at ignition')
    run(m,pulse.at-5,5)
    assert.deepEqual(times(m,'fixed'),[],phase+' spoke before the pulse')
    run(m,pulse.at+pulse.span+3,.25)
    const t=times(m,'fixed')
    assert.equal(t.length,1,phase)
    assert.ok(t[0]>=pulse.at+pulse.span-1e-6&&t[0]<=pulse.at+pulse.span+.5,phase+' at '+t[0])
    run(m,pulse.at+pulse.span+60,5)
    assert.equal(times(m,'fixed').length,1)
  }
})
test('"Go for LOI" is given at 75:30:46, not half an hour before the burn',()=>{
  const m=Mission.start('outward','easy'),s=m.s
  s.order=true
  while(s.leg===0&&s.phase==='outward')run(m,s.target,30)
  quiet(m,'moon',at.moon)
  run(m,at.moon+120,60)
  once(m,'moon',at.moon,60)
})
test('Collins\' "beautiful burn" follows the burn and acquisition of signal, not the ignition',()=>{
  const m=Mission.start('depart','easy'),s=m.s
  assert.ok(!times(m,'tei').length)
  while(s.phase==='depart'&&!s.failure)m.step(.5)
  assert.equal(s.phase,'inward')
  assert.deepEqual(times(m,'tei'),[])
  run(m,at.tei-1,60)
  assert.deepEqual(times(m,'tei'),[])
  run(m,at.tei+120,60)
  once(m,'tei',at.tei,60)
})
// Open the gear, let the inspection run, and stop where the crew may leave Columbia.
function inspected(){
  const m=Mission.start('undock','easy'),s=m.s
  m.act()
  while(s.running&&s.phase==='undock')m.step(1)
  assert.equal(s.phase,'undock')
  return m
}
test('"Go for DOI" is given with Earth in contact, before the burn',()=>{
  const m=inspected(),s=m.s
  m.proceed()
  assert.equal(s.leg,1)
  quiet(m,'doi',at.doi)
  run(m,at.doi+60,30)
  once(m,'doi',at.doi,30)
  run(m,GET.doi+1,30)
  assert.equal(s.phase,'doi')
  assert.equal(times(m,'doi').length,1)
})
test('a jump over the undock still logs "Go for DOI" once, at its own time',()=>{
  const m=inspected(),s=m.s
  m.act()
  assert.equal(s.phase,'doi')
  once(m,'doi',at.doi,0)
})
test('"Go for landing" follows the P64 phase change by 36 seconds',()=>{
  const m=Mission.start('approach','easy'),s=m.s
  assert.equal(s.time,GET.pdi+P64)
  assert.deepEqual(times(m,'approachMoon'),[])
  run(m,at.approachMoon-1)
  assert.deepEqual(times(m,'approachMoon'),[])
  run(m,at.approachMoon+3)
  once(m,'approachMoon',at.approachMoon,1)
})
test('the ascent call "26, 36 feet per second up" comes eight seconds after liftoff',()=>{
  const m=Mission.start('rise','easy'),s=m.s
  const lift=s.time
  assert.deepEqual(times(m,'aps'),[])
  run(m,at.aps-1)
  assert.deepEqual(times(m,'aps'),[])
  run(m,lift+20)
  once(m,'aps',at.aps,1)
  assert.ok(Math.abs(at.aps-lift-8.2)<.1)
})
test('Houston sees Neil on the ladder when he starts down, not when the hatch is opened',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  assert.deepEqual(times(m,'eva'),[])
  for(let j=0;j<4000&&a.exitTime<resumeAt-.2&&!s.hold;j++){
    m.step(1/60)
    assert.deepEqual(times(m,'eva'),[],'at exit time '+a.exitTime)
  }
  assert.ok(a.exitTime<resumeAt)
  for(let j=0;j<600&&a.exitTime<resumeAt+.5&&!s.hold;j++)m.step(1/60)
  assert.equal(times(m,'eva').length,1)
  assert.ok(a.exitTime>=resumeAt)
})
test('"Rate of descent is high" needs sustained high sink under the player\'s control',()=>{
  const m=Mission.start('final','easy'),s=m.s
  s.hold=false
  for(let j=0;j<60*30&&s.phase==='final';j++)m.step(1/60)
  assert.deepEqual(times(m,'fast'),[],'the autopilot must not trigger it')
  const p=Mission.start('final','easy')
  p.s.hold=false;p.s.descent.pilot=true
  p.s.descent.h=200
  p.step(1/60)
  p.s.orbit.u=-12
  for(let j=0;j<60&&!times(p,'fast').length;j++){p.s.orbit.u=-12;p.step(1/60)}
  assert.deepEqual(times(p,'fast'),[],'a moment of high sink is not enough')
  for(let j=0;j<60*6&&!times(p,'fast').length;j++){p.s.orbit.u=-12;p.step(1/60)}
  assert.equal(times(p,'fast').length,1)
})
test('the reflector report follows the bubble confirmation, and the seismometer flip comes before the panels',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const seen:Record<string,number>={}
  for(let i=0;i<60*600&&a.done<job.reflector;i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    for(const line of ['seismic','laserSet'] as Line[])
      if(!(line in seen)&&times(m,line).length)seen[line]=a.work===job.reflector?a.workAt:Infinity
  }
  assert.equal(a.done,job.reflector)
  assert.ok(seen.seismic<18.271,'seismic at workAt '+seen.seismic)
  assert.ok(seen.laserSet>=18.271&&seen.laserSet<24,'laserSet at workAt '+seen.laserSet)
  assert.equal(times(m,'seismic').length,1)
  assert.equal(times(m,'laserSet').length,1)
  assert.ok(seen.seismic<seen.laserSet)
})

test('without tapes, each scripted line stays with the event it describes and plays once',()=>{
  const starts:[Phase,Line,number][]=[['transpose','extract',GET.csm],['approach','approachMoon',GET.pdi+P64],['depart','tei',0]]
  for(const [phase,line,time] of starts){
    const m=Mission.start(phase,'easy')
    const heard=times(m,line,false)
    assert.equal(heard.length,1,line)
    assert(Math.abs(heard[0]-(time||m.s.time))<1,line+' at '+heard[0])
    assert.deepEqual(times(m,line),[],line+' is not the tape')
  }
  const eagle=Mission.start('extract','easy')
  run(eagle,at.detach+5)
  assert.deepEqual(times(eagle,'detach',false),[],'Eagle is still attached')
  eagle.proceed();run(eagle,GET.extract+1);run(eagle,GET.extract+30)
  assert.equal(times(eagle,'detach',false).length,1)
  assert(times(eagle,'detach',false)[0]>GET.extract)
  const burn=inspected()
  burn.proceed();run(burn,GET.doi-30,30)
  assert.deepEqual(times(burn,'doi',false),[],'no ignition call before ignition')
  run(burn,GET.doi+1,30)
  assert.equal(times(burn,'doi',false).length,1)
})
