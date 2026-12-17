import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,flightStep} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {P64} from '../src/flight/eagle.ts'
import {EARTH} from '../src/flight/dynamics.ts'
import {resumeAt} from '../src/flight/firstStep.ts'
import {job} from '../src/flight/fieldwork.ts'
import {audible} from '../src/sound/missionVoices.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {localDatum} from '../src/flight/lunarGravity.ts'
import type {Line,Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

// Historical ground elapsed times of each call, in seconds (AFJ and ALSJ).
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const at={
  stage:met(0,2,55),guidance:met(0,3,44),second:met(0,9,15),tli:met(2,26,38),extract:met(3,14,8),
  detach:met(4,16,45),moon:met(75,30,46),doi:met(101,18,0),approachMoon:met(102,42,8),
  aps:met(124,22,9),tei:met(135,36,28),
  clock:4,towerClear:11.3,maxq:94,staging:met(0,2,44),skirt:met(0,3,13),visual:met(0,3,28),goStaging:met(0,8,52),
  seco:met(0,11,42),park:met(0,11,51),separated:met(4,17,13),undock:met(100,18,1),wings:met(100,18,4),
  alarm1201:met(102,42,19),alarm1202:met(102,42,58),desolation:met(109,43,16),plaque:met(109,52,57),president:met(110,16,30),honor:met(110,17,44),
  aria:met(195,7,15),dsky:met(195,12,22),hornet:met(195,15,3)
}
// Houston's clearance for takeoff (Lunar Surface Journal 124:04:51).
const clearance=met(124,4,51)
// The Air Boss, 13 s after Swim 1's stable 2 report at 195:18:47 on the reel.
const airBoss=met(195,19,0)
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
    for(const line of ['seismic','laserSet','arrays'] as Line[])
      if(!(line in seen)&&times(m,line).length)seen[line]=a.work===job.reflector?a.workAt:Infinity
  }
  assert.equal(a.done,job.reflector)
  assert.ok(seen.seismic<18.271,'seismic at workAt '+seen.seismic)
  assert.ok(seen.laserSet>=18.271&&seen.laserSet<24,'laserSet at workAt '+seen.laserSet)
  assert.equal(times(m,'seismic').length,1)
  assert.equal(times(m,'laserSet').length,1)
  assert.ok(seen.seismic<seen.laserSet)
  // Aldrin's report on the two solar arrays comes when they open, not at the flip.
  assert.ok(seen.arrays>=30.731&&seen.arrays>seen.laserSet,'arrays at workAt '+seen.arrays)
  assert.equal(times(m,'arrays').length,1)
  assert.deepEqual(times(m,'arrays',false),[])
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

// Tapes that exist only as tapes, heard once at their recorded moment with the same result at any pace.
const steps=[.25,1,3]
test('the calls on the way up come at their recorded seconds, whatever the pace',()=>{
  for(const dt of steps){
    const m=Mission.start('sic','easy')
    for(const line of ['clock','towerClear','maxq'] as Line[])assert.deepEqual(times(m,line),[],line)
    for(const line of ['clock','towerClear','maxq'] as Line[]){quiet(m,line,at[line as 'clock']);run(m,at[line as 'clock']+dt+1,dt);once(m,line,at[line as 'clock'],dt+.5)}
    run(m,at.maxq+60,dt)
    for(const line of ['clock','towerClear','maxq'] as Line[])assert.equal(times(m,line).length,1,line)
    // Without tapes the old line stays where it was, ten seconds earlier than the commentary.
    assert.equal(times(m,'maxq',false).length,1)
    assert.ok(times(m,'maxq',false)[0]<at.maxq-9)
    assert.deepEqual(times(m,'clock',false),[])
    assert.deepEqual(times(m,'towerClear',false),[])
  }
})
test('the calls during second stage burn follow the stage, the skirt and the escape tower',()=>{
  for(const dt of steps){
    const m=Mission.start('sii','easy')
    for(const line of ['staging','skirt','visual','goStaging'] as Line[]){
      assert.deepEqual(times(m,line),[],line+' at the start of the stage')
      quiet(m,line,at[line as 'staging']);run(m,at[line as 'staging']+dt+1,dt);once(m,line,at[line as 'staging'],dt+.5)
    }
    assert.ok(m.s.time<GET.csm)
    assert.deepEqual(times(m,'staging',false),[])
  }
})
test('"Staging" is said after the first stage has gone, with the tapes of both calls in order',()=>{
  const m=Mission.start('sii','easy')
  const order=['staging','stage','skirt','tower','visual','guidance','goStaging'] as Line[]
  run(m,at.goStaging+3)
  const seen=m.s.log.filter(r=>order.includes(r.line)&&audible(r,true)).map(r=>r.line)
  assert.deepEqual(seen,order)
})
test('the orbit calls come in order: shutdown and the numbers at 11:42, Houston\'s copy at 11:51',()=>{
  for(const dt of steps){
    const m=Mission.start('park','easy')
    assert.deepEqual(times(m,'park'),[],'Houston has not yet copied the orbit')
    assert.equal(times(m,'park',false).length,1,'without tapes the old call stays at insertion')
    quiet(m,'seco',at.seco);run(m,at.seco+dt+1,dt);once(m,'seco',at.seco,dt+.5)
    assert.deepEqual(times(m,'park'),[])
    quiet(m,'park',at.park);run(m,at.park+dt+1,dt);once(m,'park',at.park,dt+.5)
    run(m,at.park+120,dt)
    assert.equal(times(m,'seco').length,1);assert.equal(times(m,'park').length,1)
    assert.deepEqual(times(m,'seco',false),[])
    assert.equal(times(m,'park',false).length,1)
  }
})
test('"we are separated" follows the extraction by fourteen seconds, once',()=>{
  const m=Mission.start('extract','easy')
  m.proceed()
  run(m,GET.extract+1)
  assert.equal(m.s.phase,'outward')
  assert.deepEqual(times(m,'separated'),[])
  run(m,at.separated-1)
  assert.deepEqual(times(m,'separated'),[])
  run(m,at.separated+3)
  once(m,'separated',at.separated,1)
  run(m,at.separated+120)
  assert.equal(times(m,'separated').length,1)
  assert.deepEqual(times(m,'separated',false),[])
})
test('Eagle\'s undocking is acknowledged at 100:18, after Earth contact, with "The Eagle has wings" three seconds later',()=>{
  const m=inspected(),s=m.s
  assert.deepEqual(times(m,'undock'),[],'the tape is not played at the release')
  assert.equal(times(m,'undock',false).length,1,'without tapes the scripted line is said at the release')
  m.proceed()
  assert.equal(s.leg,1)
  quiet(m,'undock',at.undock)
  run(m,at.undock+4,.5)
  once(m,'undock',at.undock,1)
  assert.equal(times(m,'wings').length,1)
  assert.ok(Math.abs(times(m,'wings')[0]-times(m,'undock')[0]-3)<.6)
  run(m,GET.doi+1,30)
  assert.equal(times(m,'undock').length,1)
  assert.deepEqual(times(m,'wings',false),[])
})
test('a jump over the undock still logs both calls at their own times, once',()=>{
  const m=inspected()
  m.act()
  once(m,'undock',at.undock,0)
  once(m,'wings',at.wings,0)
})
test('the second 1201 alarm is called at 102:42:19, with Houston\'s decision to carry on',()=>{
  for(const dt of [.5,2]){
    const m=Mission.start('approach','easy')
    quiet(m,'alarm1201',at.alarm1201)
    run(m,at.alarm1201+dt+1,dt)
    once(m,'alarm1201',at.alarm1201,dt+.5)
    assert.deepEqual(times(m,'alarm1201',false),[])
  }
})
test('Houston\'s "Roger. 1202. We copy it." is heard at the second 1202 alarm, 102:42:58',()=>{
  for(const dt of [.5,2]){
    const m=Mission.start('approach','easy')
    quiet(m,'alarm1202',at.alarm1202)
    run(m,at.alarm1202+dt+1,dt)
    once(m,'alarm1202',at.alarm1202,dt+.5)
    assert.deepEqual(times(m,'alarm1202',false),[],'nothing is said without tapes')
  }
})
test('the last height call, "20 feet, down a half", is made once at 20 feet, not at 10',()=>{
  const m=Mission.start('final','easy'),s=m.s
  s.hold=false
  assert.deepEqual(times(m,'low',false),[])
  let h=Infinity
  for(let j=0;j<60*400&&s.phase==='final'&&!times(m,'low',false).length;j++){m.step(1/60);h=s.descent.h}
  assert.equal(times(m,'low',false).length,1)
  assert.ok(h<20*.3048&&h>15*.3048,'called at '+h/.3048+' feet')
  for(let j=0;j<60*120&&s.phase==='final';j++)m.step(1/60)
  assert.equal(times(m,'low',false).length,1)
})
test('"Watch that horizontal drift" is a hint for the player\'s own flying, never for the autopilot',()=>{
  const m=Mission.start('final','easy'),s=m.s
  s.hold=false
  for(let j=0;j<60*400&&s.phase==='final';j++)m.step(1/60)
  assert.notEqual(s.phase,'final','the autopilot landed')
  assert.deepEqual(times(m,'drift',false),[])
  assert.deepEqual(times(m,'drift'),[])
  const p=Mission.start('final','easy')
  const d=p.s.descent
  p.s.hold=false;d.pilot=true;d.vx=6
  Object.assign(p.s.orbit,{r:localDatum+ground(d.x,d.z)+(d.x*d.x+d.z*d.z)/(2*localDatum)+8,u:-.6})
  p.step(1/60)
  assert.equal(times(p,'drift',false).length,1,'flown by the player, the drift is called')
})
test('the heat shield check at service module separation has no radio line of its own and does not repeat another',()=>{
  const m=Mission.start('orient','easy'),s=m.s
  for(let i=0;i<600&&!s.shield&&!s.failure;i++){if(s.hold||i%10===0)m.act();m.step(1/60)}
  assert.ok(s.shield,'the shield check was accepted')
  assert.deepEqual(s.log.filter(r=>(r.line as string)==='ready'),[])
  assert.ok(!s.flags.includes('heatcheck'))
})
test('Aldrin\'s call "40 feet, picking up some dust" is made once, as the lander passes 40 feet',()=>{
  const m=Mission.start('final','easy'),s=m.s
  s.hold=false
  assert.deepEqual(times(m,'dust'),[])
  let h=Infinity
  for(let j=0;j<60*400&&s.phase==='final'&&!times(m,'dust').length;j++){m.step(1/60);h=s.descent.h}
  assert.equal(times(m,'dust').length,1)
  assert.ok(h<40*.3048&&h>30*.3048,'called at '+h/.3048+' feet')
  for(let j=0;j<60*120&&s.phase==='final';j++)m.step(1/60)
  assert.equal(times(m,'dust').length,1)
  assert.deepEqual(times(m,'dust',false),[])
})
test('on the surface "Magnificent desolation" follows the second man down, and the President calls after the flag',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut
  assert.ok(s.time<at.desolation)
  for(let i=0;i<60*1500&&s.time<at.honor+20&&s.phase==='eva';i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(s.time<at.desolation)assert.deepEqual(times(m,'desolation'),[])
    if(s.time<at.plaque)assert.deepEqual(times(m,'plaque'),[],'the plaque is read at 109:52')
    if(!a.flag||s.time<at.president)assert.deepEqual(times(m,'president'),[],'before the flag or the call')
  }
  assert.ok(s.time>=at.honor+20,'reached '+s.time)
  once(m,'desolation',at.desolation,2)
  once(m,'plaque',at.plaque,2)
  assert.ok(a.flag)
  once(m,'president',at.president,2)
  once(m,'honor',at.honor,2)
  assert.ok(Math.abs(times(m,'honor')[0]-times(m,'president')[0]-(at.honor-at.president))<1,'Armstrong answers 74 seconds after the President begins')
  for(const line of ['desolation','plaque','president','honor'] as Line[])assert.deepEqual(times(m,line,false),[],line)
})
test('the President\'s call is not made without the flag',()=>{
  // The call now comes at the end of the flag job, after the flag stands
  // (flight/ceremony.ts), so start before it and keep the flag down.
  const m=Mission.field('flag','easy'),s=m.s,a=s.astronaut
  assert.ok(!a.flag&&s.time<at.president)
  for(let i=0;i<60*600&&s.time<at.honor+30&&s.phase==='eva';i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    a.flag=false
  }
  assert.deepEqual(times(m,'president'),[])
  assert.deepEqual(times(m,'honor'),[])
})
test('Houston\'s clearance to take off is heard at 124:04:51, not when the ascent chapter opens, and the count at the launch, once each',()=>{
  const m=Mission.field('boarding','easy'),s=m.s
  for(let i=0;i<60*900&&s.phase==='eva'&&!s.failure;i++){
    if(s.hold||i%30===0&&s.astronaut.ladder>=1&&!s.astronaut.move&&!s.astronaut.work)m.act()
    m.step(1/60)
  }
  assert.equal(s.phase,'return')
  // The chapter opens about 12 hours before the clearance. Nothing is said yet, with tapes or without.
  assert.ok(s.time<clearance-3600,'the chapter opens at '+s.time)
  assert.deepEqual(times(m,'rise'),[])
  assert.deepEqual(times(m,'rise',false),[])
  assert.deepEqual(times(m,'abortStage'),[])
  // A player who lifts off at once still hears the clearance, logged at its own time.
  m.act()
  assert.equal(s.phase,'rise')
  once(m,'rise',clearance,0)
  assert.equal(times(m,'rise',false).length,1,'the scripted clearance is said when there are no tapes')
  once(m,'abortStage',GET.liftoff,1)
  assert.ok(Math.abs(s.time-times(m,'abortStage')[0])<6,'close enough to be spoken after a jump')
  assert.deepEqual(times(m,'abortStage',false),[])
  run(m,s.time+60,1)
  assert.equal(times(m,'rise').length,1);assert.equal(times(m,'abortStage').length,1)
})
test('waiting for liftoff, Houston\'s clearance comes as the clock crosses 124:04:51, once',()=>{
  const m=Mission.field('boarding','easy'),s=m.s
  for(let i=0;i<60*900&&s.phase==='eva'&&!s.failure;i++){
    if(s.hold||i%30===0&&s.astronaut.ladder>=1&&!s.astronaut.move&&!s.astronaut.work)m.act()
    m.step(1/60)
  }
  assert.equal(s.phase,'return')
  m.proceed()
  for(const dt of [1]){
    run(m,clearance-5,dt)
    assert.deepEqual(times(m,'rise'),[],'not before its time')
    assert.deepEqual(times(m,'rise',false),[])
    run(m,clearance+5,dt)
    once(m,'rise',clearance,dt+.5)
    assert.equal(times(m,'rise',false).length,1)
  }
  run(m,GET.liftoff-1,10)
  assert.equal(times(m,'rise').length,1)
})
// Fly the descent under the parachutes to the water in the game's own steps.
function toWater(m:Mission){
  const s=m.s
  for(let n=0;n<60*1500&&s.phase!=='splash'&&!s.failure;n++)m.step(flightStep(s))
  assert.equal(s.phase,'splash')
}
test('after blackout Houston calls and nobody answers: the old "we read you again" is gone, and the tapes follow the clock',()=>{
  const m=Mission.start('entry','easy'),s=m.s
  const seen:Record<string,number>={}
  const lines=['aria','dsky','hornet'] as Line[]
  let altitude=0
  while(s.phase!=='splash'&&!s.failure&&s.time<GET.splash+1){
    m.step(flightStep(s))
    for(const line of lines){
      const t=times(m,line)
      if(t.length&&!(line in seen))seen[line]=s.time
    }
    if(times(m,'feet1500').length&&!altitude)altitude=s.orbit.r-EARTH.radius
  }
  for(const line of lines){
    once(m,line,at[line as 'aria'],1)
    assert.ok(seen[line]-at[line as 'aria']<1,line+' heard at '+seen[line])
    assert.deepEqual(times(m,line,false),[],line)
  }
  // Armstrong's "1,500 feet" is tied to the height, not to the clock: 457 m, as the capsule passes it.
  once(m,'feet1500',GET.entry,GET.splash-GET.entry)
  assert.ok(altitude<1500*.3048&&altitude>1500*.3048-30,'heard at '+altitude/.3048+' feet')
  assert.deepEqual(times(m,'feet1500',false),[])
  assert.ok(at.aria<at.dsky&&at.dsky<at.hornet)
  assert.deepEqual(m.s.log.filter(r=>(r.line as string)==='reacquire'),[])
  assert.ok(s.flags.includes('hot'))
})
test('the Air Boss reports on scene over the floating capsule at about 195:19:00, once',()=>{
  const m=Mission.start('entry','easy'),s=m.s
  toWater(m)
  assert.deepEqual(times(m,'airBoss'),[])
  for(let n=0;n<60*1500&&s.phase==='splash'&&!s.failure&&s.time<airBoss+10;n++)m.step(flightStep(s))
  assert.ok(s.time>=airBoss+10||s.phase!=='splash','the clock reached '+s.time)
  once(m,'airBoss',airBoss,3)
  assert.deepEqual(times(m,'airBoss',false),[])
})
test('a flight restored after a tape does not hear it again, and one restored before hears it once',()=>{
  const m=Mission.start('sii','easy')
  run(m,at.skirt-2)
  const before=structuredClone(m.s)
  run(m,at.skirt+3)
  const after=structuredClone(m.s)
  const later=new Mission('easy');later.s=after
  run(later,at.visual+3)
  assert.equal(times(later,'skirt').length,1)
  const again=new Mission('easy');again.s=before
  run(again,at.visual+3)
  once(again,'skirt',at.skirt,1)
})
