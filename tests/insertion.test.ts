import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {GET} from '../src/flight/transfer.ts'
import {lunarOrbit} from '../src/flight/handsOn.ts'
import {activeCabin} from '../src/flight/cabinFlight.ts'
import {needsPlayer,targetAction,targetControl,lead,type Stage} from '../src/flight/cabinJob.ts'
import {bankReady,controlById,cabinControls,cm,interactive,keyId,motorReady,newControls,setControl} from '../src/flight/cabinControls.ts'
import {engineOn} from '../src/flight/loiComputer.ts'
import {School} from '../src/agc/school.ts'
import {flightExercise} from '../src/agc/lessons.ts'
import {readDisplay} from '../src/agc/computer.ts'
import {keys,type Key} from '../src/agc/dsky.ts'
import {insertionBrief} from '../src/ui/insertion.ts'
import {cueDue} from '../src/ui/cabinGuide.ts'
import {insideJob} from '../src/world/cabinAim.ts'
import {brief} from '../src/ui/task.ts'
import {Control} from '../src/ui/control.ts'
import {tensionOf} from '../src/world/tension.ts'
import {fdaiScale,panelReadings} from '../src/world/cabin.ts'
import {gimbalReadings} from '../src/world/cabinAim.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {FlightRecording} from '../src/flight/recording.ts'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

const seed=Mission.start('loi','medium').s
function start(level:'hard'|'medium'='medium'){
  const m=new Mission(level)
  m.s=structuredClone(seed)
  m.s.level=level
  m.configureCabin()
  return m
}
function reach(m:Mission,stage:Stage,seconds:number){
  for(let i=0;i<seconds*10&&m.s.cabin!.stage!==stage&&!m.s.failure;i++)m.step(.1)
  assert.equal(m.s.cabin!.stage,stage,'Expected '+stage+' at '+(m.s.time-GET.loi))
  assert.equal(m.s.failure,'')
}
const display=(m:Mission)=>readDisplay(m.s.cabin!.flight.computer)
function numbers(m:Mission){
  const p=display(m)
  return p.verb+p.noun
}
function checkOrbit(m:Mission){
  const s=m.s,j=s.cabin!
  assert.equal(s.failure,'')
  assert.equal(s.phase,'orbit')
  assert.equal(j.stage,'done')
  assert.equal(display(m).program,'00')
  assert.ok(Math.abs(j.cutoff-GET.loi-357.53)<.08)
  assert.equal(j.remaining.length,3)
  // Collins read out minus 6.8 ft/s. Fixed step sampling and the
  // fitted engine impulse allow a few tenths either side.
  assert.ok(Math.abs(j.ems+6.8)<.55,'EMS after cutoff '+j.ems)
  assert.ok(j.remaining.every(v=>/^[+−]\d{5}$/.test(v)&&Math.abs(Number(v.replace('−','-')))<=15))
  assert.ok(j.heights)
  const {high,low}=lunarOrbit(s.orbit)
  assert.ok(Math.abs(high-315000)<1700&&Math.abs(low-112000)<1000)
  assert.ok(Math.abs(j.heights[0]*1852-high)<5000&&Math.abs(j.heights[1]*1852-low)<5000)
  assert.ok(!bankReady(j.control,'A')&&!bankReady(j.control,'B'))
  assert.ok(!j.control.busTie&&!j.control.servoPower)
  assert.ok(!Object.values(j.control.motors).some(Boolean))
  assert.ok(!engineOn(j.flight.computer))
}

test('unique instrument centres, two separate power checks, guard interlocks and spring returns',()=>{
  assert.equal(new Set(cabinControls.map(v=>v.id)).size,cabinControls.length)
  for(const k of keys)assert.ok(interactive.some(v=>v.key===k&&v.id===keyId(k)))
  assert.equal(interactive.filter(v=>v.key).length,19)
  const c=newControls()
  assert.ok(!setControl(c,cm.bankA,'NORMAL',0))
  assert.ok(setControl(c,cm.bankA,'OPEN',0))
  assert.ok(!bankReady(c,'A'))
  setControl(c,cm.bankA,'NORMAL',0)
  assert.ok(bankReady(c,'A')&&!bankReady(c,'B'))
  setControl(c,cm.bankA,'CLOSE',1)
  assert.ok(!bankReady(c,'A'))
  setControl(c,cm.pitch1,'START',2)
  assert.ok(!motorReady(c,'pitch'))
  c.servoPower=c.busTie=true
  setControl(c,cm.pitch1,'START',3)
  assert.equal(c.position[cm.pitch1],'ON')
  assert.ok(motorReady(c,'pitch'))
  assert.ok(c.releasedAt[cm.pitch1]>3)
  setControl(c,cm.pitch,'2',4)
  assert.ok(!motorReady(c,'pitch'))
  setControl(c,cm.pitch2,'START',5)
  assert.ok(motorReady(c,'pitch')&&!motorReady(c,'yaw'))
})
test('the chapter seed and the normal assisted mission are unchanged until the job is enabled',()=>{
  assert.equal(seed.cabin,undefined)
  const easy=new Mission('easy')
  easy.configureCabin()
  assert.equal(easy.s.cabinMode,undefined)
  for(const level of ['hard','medium'] as const){
    const m=start(level)
    assert.equal(m.s.time,GET.loi-lead(level))
    assert.ok(m.s.running)
    assert.equal(m.s.cabin!.level,level)
    const before=structuredClone(m.s)
    m.act();m.proceed();m.advanceView(GET.loi);m.expedite()
    assert.deepEqual(m.s,before)
    assert.ok(brief(m,['',''])?.pressure.includes('F5-'))
  }
})
test('the three settings of each indicator match the panel and change the readings',()=>{
  const c=newControls()
  assert.equal(c.position[cm.ems],'STBY')
  assert.ok(setControl(c,cm.ems,'BACKUP / VHF RNG',0))
  assert.ok(setControl(c,cm.ems,'NORMAL',0))
  assert.deepEqual(fdaiScale(c.position[cm.scale]),{error:[5,5,5],rate:[5,5,5]})
  assert.ok(setControl(c,cm.scale,'50/15',0))
  assert.deepEqual(fdaiScale(c.position[cm.scale]),{error:[50,15,15],rate:[50,10,10]})
  assert.ok(setControl(c,cm.scale,'5/1',0))
  assert.deepEqual(fdaiScale(c.position[cm.scale]),{error:[5,5,5],rate:[1,1,1]})
})

test('the entry monitor counts independent of navigation, the ball moves and missing the second bank retries at ignition',()=>{
  const m=start('hard')
  m.setAutoPlay(true)
  reach(m,'burn',512)
  m.setAutoPlay(false)
  const j=m.s.cabin!
  const startBall=panelReadings(m.s).ball
  assert.equal(j.ems,2910.8)
  assert.equal(j.control.position[cm.ems],'NORMAL')
  assert.equal(j.line,0)
  assert.ok(m.cabin!.set(cm.bankB,'OPEN'))
  m.step(60)
  const readings=panelReadings(m.s)
  assert.ok(readings.rate.some(v=>Math.abs(v)>.001))
  assert.ok(Math.abs(startBall.pitch-readings.ball.pitch)>.0005)
  assert.ok(j.ems>2300&&j.ems<2600)
  const before=j.ems,v=Math.hypot(...j.flight.velocity)
  setControl(j.control,cm.ems,'STBY',m.s.time)
  m.step(2)
  assert.equal(j.ems,before)
  assert.ok(Math.hypot(...j.flight.velocity)>v)
  m.step(305)
  assert.match(m.s.failure,/Second bank/)
  m.retry()
  assert.equal(m.s.time,GET.loi)
  assert.equal(m.s.cabin!.ems,2910.8)
  assert.ok(engineOn(m.s.cabin!.flight.computer))
  assert.ok(m.cabin!.set(cm.bankB,'OPEN'))
  assert.ok(m.cabin!.set(cm.bankB,'NORMAL'))
  m.setAutoPlay(true)
  reach(m,'done',425)
  checkOrbit(m)
})

test('the test actually moves both sets of pointers and returns both to zero',()=>{
  const m=start(),j=m.s.cabin!
  assert.equal(numbers(m),'5025')
  assert.equal(display(m).registers[0],' 00204')
  assert.ok(!m.cabin!.key('ENTR'))
  assert.equal(j.stage,'test')
  assert.ok(m.cabin!.key('PRO'))
  const pitch=[],yaw=[]
  for(let n=0;n<25*60;n++){
    m.step(1/60)
    const g=gimbalReadings(j)
    pitch.push(g.pitch);yaw.push(g.yaw)
  }
  for(const values of [pitch,yaw]){
    assert.ok(Math.max(...values)>1.96&&Math.min(...values)<-1.96)
    assert.ok(Math.abs(values.at(-1)!)<.01)
  }
  assert.ok(j.pitchChecked&&j.yawChecked)
  assert.deepEqual(j.sweep,{pitch:3,yaw:3})
  assert.equal(j.stage,'enable')
})
test('losing one direction on a gimbal fails the test and restores the unbroken motors',()=>{
  const m=start(),j=m.s.cabin!
  m.cabin!.key('PRO')
  // The first burst goes directly to +1.9929°. Disconnect before
  // that command, reconnect at the negative excursion about 2 s in.
  j.control.motors[cm.pitch1]=j.control.motors[cm.pitch2]=false
  m.step(2.3)
  assert.ok(j.flight.pitch<0)
  j.control.motors[cm.pitch1]=j.control.motors[cm.pitch2]=true
  m.step(22)
  assert.equal(j.sweep.pitch,1)
  assert.ok(!j.pitchChecked&&j.yawChecked)
  assert.match(m.s.failure,/Pitch did not complete/)
  m.retry()
  assert.equal(m.s.cabin!.stage,'test')
  assert.ok(motorReady(m.s.cabin!.control,'pitch'))
})
test('leaving the test incomplete stops before ignition and restores the complete offer',()=>{
  const m=start()
  const initial=structuredClone(m.s)
  m.step(175)
  assert.match(m.s.failure,/Steering test/)
  m.retry()
  assert.deepEqual(m.s,initial)
})
test('a missed burn never lights. Retry repeats the short countdown, preserving the computer and completed work',()=>{
  const m=start()
  m.cabin!.key('PRO')
  reach(m,'authorise',205)
  assert.ok(m.s.cabin!.pitchChecked&&m.s.cabin!.yawChecked)
  const earlier=structuredClone(m.checkpoint)
  assert.ok(Math.abs(earlier.time-GET.loi+12)<.02)
  for(let trial=0;trial<3;trial++){
    assert.equal(m.cabin!.key('PRO'),false)
    assert.match(m.s.cabin!.message,/Wait/)
    m.step(13)
    assert.equal(m.s.time,GET.loi)
    assert.equal(m.s.phase,'loi')
    assert.match(m.s.failure,/Ignition missed/)
    assert.ok(!engineOn(m.s.cabin!.flight.computer))
    assert.equal(m.s.sps,seed.sps)
    assert.equal(m.cabin,undefined)
    m.retry()
    assert.deepEqual(m.s,earlier)
  }
  m.step(9)
  assert.equal(numbers(m),'9940')
  assert.ok(display(m).flash)
  assert.ok(m.cabin!.key('PRO'))
  m.step(3.1)
  assert.equal(m.s.phase,'capture')
  assert.ok(engineOn(m.s.cabin!.flight.computer))
  assert.ok(m.repeat('authorise'))
  assert.deepEqual(m.s,earlier)
  assert.ok(m.repeat('test'))
  assert.equal(numbers(m),'5025')
})
test('the panel, key contacts and CPU survive a save, a rewind across PRO and a new branch',()=>{
  const m=start()
  m.cabin!.key('PRO');reach(m,'authorise',205)
  const recording=new FlightRecording(),step=()=>recording.advance(m,.05,neutral())
  for(let i=0;i<160;i++)step()
  const before=structuredClone(m.s)
  step()
  recording.boundary()
  assert.ok(m.cabin!.key('PRO'))
  step()
  const save=JSON.stringify(packSave({s:m.s,checkpoint:m.checkpoint}))
  assert.ok(save.length<100000)
  const resumed=new Mission('medium')
  Object.assign(resumed,unpackSave(JSON.parse(save)))
  assert.equal(resumed.s.cabin!.flight.computer.pressed,'PRO')
  for(let i=0;i<100;i++){step();resumed.advance(.05,neutral())}
  assert.deepEqual(resumed.s.cabin!.flight.computer.core,m.s.cabin!.flight.computer.core)
  assert.equal(resumed.s.phase,'capture')
  // The exact boundary is the new clip, already holding the key.
  assert.equal(recording.select(m,-5.05)!.s.cabin!.flight.computer.pressed,'PRO')
  assert.deepEqual(recording.select(m,-.05)!.s,before)
  assert.deepEqual(recording.select(m,5.10)!.s,m.s)
})

// Independent transcript of the pilot actions. See the page scans and
// the crew calls linked in docs/audit/guidance-computer.md. The two guard
// moves and selector check are extra actions on the simulated panels.
const request=(page:number,stage:Stage,id:string,action:string)=>['F5-'+page,stage,id,action]
const keySequence=(page:number,stage:Stage,...input:Key[])=>input.map(k=>request(page,stage,keyId(k),k))
const steering=keySequence(4,'test','PRO')
const ignition=keySequence(5,'authorise','PRO')
const pilotActions=[
  ...keySequence(2,'program','VERB','3','7','ENTR','4','0','ENTR'),
  ...[cm.pitch,cm.yaw].map(id=>request(3,'prepare',id,'AUTO')),
  request(3,'prepare',cm.trans,'ON'),request(3,'prepare',cm.rot2,'AC'),
  ...[cm.pitch1,cm.yaw1,cm.pitch2,cm.yaw2].map(id=>request(3,'prepare',id,'START')),
  request(3,'prepare',cm.trimP,'+1.0°'),request(3,'prepare',cm.trimY,'−0.2°'),
  request(4,'prepare',cm.rot2,'AC/DC'),request(4,'prepare',cm.sc,'CMC'),
  ...[cm.rollGyro,cm.pitchGyro,cm.yawGyro].map(id=>request(4,'prepare',id,'ATT 1 / RATE 2')),
  request(4,'prepare',cm.indicator,'GPI'),
  ...keySequence(4,'align','ENTR'),...steering,
  ...[cm.direct1,cm.direct2].map(id=>request(4,'enable',id,'MNA / MNB')),
  ...[cm.he1,cm.he2].map(id=>request(4,'enable',id,'AUTO')),
  request(4,'enable',cm.limit,'OFF'),request(4,'enable',cm.scale,'50/15'),
  request(4,'enable',cm.bankA,'OPEN'),request(4,'enable',cm.bankA,'NORMAL'),
  request(4,'monitor',cm.ems,'NORMAL'),...ignition,
  request(5,'burn',cm.bankB,'OPEN'),request(5,'burn',cm.bankB,'NORMAL'),
  ...[cm.bankA,cm.bankB,cm.pitch1,cm.yaw1,cm.pitch2,cm.yaw2].map(id=>request(6,'secure',id,'OFF')),
  ...keySequence(6,'secure','PRO'),
  ...[cm.direct1,cm.direct2].map(id=>request(6,'residuals',id,'OFF')),
  ...keySequence(6,'residuals','PRO'),...keySequence(6,'orbitCheck','VERB','8','2','ENTR'),
  ...keySequence(7,'confirmOrbit','PRO'),...keySequence(7,'idle','0','0','ENTR')
]
for(const level of ['medium','hard'] as const){
  test(level+' flies P40, measures the orbit and follows the normal second burn, in one handover',()=>{
    const m=start(level),control=new Control(),seen=new Set<Stage>()
    const practised=new Set<Stage>(),actions:string[][]=[]
    let chimes=0,steps=0,acted=false
    for(let n=0;n<20000&&activeCabin(m.s)&&!m.s.failure;n++){
      const s=m.s,j=s.cabin!
      control.update(m,tensionOf(s),.05,acted)
      acted=false
      if(control.chime){chimes++;control.chime=false}
      assert.ok(!j.wrongEntry,'unexpected incorrect entry during '+j.stage)
      if(j.stage==='authorise'){
        assert.equal(cueDue(j),j.handover==='request')
        assert.ok(insideJob(j))
      }
      if(j.stage==='ready')assert.equal(insideJob(j),level==='hard')
      if(j.stage==='count'&&!seen.has(j.stage)){
        assert.equal(insertionBrief(s,j).pressure.split(' · ')[0],'F5-4')
      }
      if(j.stage==='count'&&seen.has('monitor'))assert.match(insertionBrief(s,j).pressure,/^F5-5 /)
      seen.add(j.stage)
      const id=targetControl(j)
      if(id&&needsPlayer(j)&&n%10===0&&(j.stage!=='authorise'||j.handover==='request')){
        if(level==='medium')assert.equal(id,keyId('PRO'))
        if(controlById.get(id)?.key&&!practised.has(j.stage)){
          const before=structuredClone([s,m.checkpoint])
          const lesson=flightExercise(j,m.checkpoint.cabin)!
          assert.ok(lesson,j.stage)
          const school=new School(lesson)
          assert.notEqual(school.computer,j.flight.computer)
          for(let i=0;i<lesson.steps.length;i++){
            for(const k of school.current!.keys)assert.ok(school.input(k))
            for(let t=0;t<600&&school.step===i;t++)school.tick(.05)
            assert.equal(school.step,i+1,j.stage+' '+school.status+' '+JSON.stringify(school.panel))
          }
          assert.ok(school.complete&&school.retry())
          assert.deepEqual([s,m.checkpoint],before)
          practised.add(j.stage)
        }
        const input=targetAction(j)!,stage=j.stage
        const page=insertionBrief(s,j).pressure.split(' · ')[0]
        acted=m.cabin!.set(id,input)
        if(acted){
          steps++
          actions.push([page,stage,id,input])
        }
      }
      m.advance(.05,neutral())
    }
    assert.equal(chimes,1)
    assert.equal(m.s.cabin!.errors,0)
    assert.equal(practised.size,level==='medium'?2:9)
    if(level==='medium')assert.equal(steps,2)
    else assert.ok(steps>40)
    assert.deepEqual(actions,level==='hard'?pilotActions:[...steering,...ignition])
    for(const stage of ['test','stroke','count','ready','burn','secure','residuals','orbitCheck','confirmOrbit','idle'] as const)assert.ok(seen.has(stage),stage)
    checkOrbit(m)
    assert.equal(control.update(m,tensionOf(m.s),.05,false).step,'returning')
    assert.match(control.cue.line,/km/)
    m.act();m.expedite();m.expedite();m.expedite()
    assert.equal(m.s.phase,'undock')
    assert.ok(!m.s.cabin)
  })
}
test('the uninterrupted transfer and automatic crew fly into the same lunar orbit without a prompt',()=>{
  const m=Mission.start('outward','medium')
  m.configureCabin()
  m.setAutoPlay(true)
  const until=GET.loi-lead('medium')
  for(let n=0;n<10000&&m.s.phase==='outward';n++)m.advance(.1,neutral())
  assert.equal(m.s.phase,'loi')
  assert.ok(Math.abs(m.s.time-until)<.1)
  assert.ok(m.s.cabin!.crew)
  for(let n=0;n<10000&&activeCabin(m.s)&&!m.s.failure;n++)m.advance(.1,neutral())
  checkOrbit(m)
  assert.equal(m.s.cabin!.pilotSteps,0)
})

test('the Director leaves the restored work panel for ignition and respects a deliberate change of view',async()=>{
  const {CockpitDirector}=await import('../src/world/cockpit.ts')
  const m=start(),d=new CockpitDirector()
  const w={mode:2,yaw:0,pitch:0,zoom:1,panX:0,panY:0,reset(){this.mode=this.yaw=this.pitch=0;this.zoom=1}}
  d.update(w,m,.05)
  assert.ok(d.active)
  assert.equal(w.mode,2)
  d.changePhase(w)
  assert.equal(w.mode,0)
  w.mode=1
  d.findPanel(w)
  assert.equal(w.mode,2)
  d.changePhase(w)
  assert.equal(w.mode,1)
  d.manual()
  assert.ok(!d.update(w,m,.05))
  assert.equal(w.mode,1)
})
