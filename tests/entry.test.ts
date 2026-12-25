import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Mission } from '../src/flight/mission.ts'
import { neutral, type State, type Difficulty, type Phase } from '../src/flight/state.ts'
import { setTerrain } from '../src/flight/terrain.ts'
import { EARTH, MOON, speed } from '../src/flight/dynamics.ts'
import { EI, beginEntry, entryOrbit, entryStep, initShield, heatFlux, migrateEntry,
  entryPropellant, pressureAltitude, mainSwitch, drogueAlt, recoveryTrack } from '../src/flight/entry.ts'
import { canopy, drogueArea, mainsArea, parachuteArea, recoveryAir, surfaceWind,
  trimCoefficients } from '../src/flight/entryMotion.ts'
import { GET, LB, flightPath, moonAt, relative, toOrbit, propagate } from '../src/flight/transfer.ts'
import { DEG, angle } from '../src/flight/math.ts'
import { groundTrack } from '../src/flight/geography.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(actual:number,expected:number,tolerance=1e-5)=>
  assert(Math.abs(actual-expected)<=tolerance,`${actual} outside ${expected} ± ${tolerance}`)

// Build one reference set through the same mission logic used by the
// chapter menu. Every trial below starts with a separate deep copy.
const checkpoints=new Map<Phase,State>()
function flight(phase:Phase,level:Difficulty='easy'){
  if(!checkpoints.size){
    const m=Mission.start('depart','easy')
    checkpoints.set('depart',structuredClone(m.s))
    m.onPhase=s=>checkpoints.set(s.phase,structuredClone(s))
    for(let i=0;i<20&&m.s.phase!=='splash'&&!m.s.failure;i++){
      const s=m.s
      if(!s.running||s.hold||s.phase==='orient'&&!s.shield||s.phase==='inward'&&!s.leg&&!s.order)m.act()
      else m.expedite()
    }
    assert.equal(m.s.failure,'')
    assert.equal(m.s.phase,'splash')
  }
  const m=new Mission(level)
  m.s=structuredClone(checkpoints.get(phase)!)
  m.s.level=level
  m.checkpoint=structuredClone(m.s)
  return m
}

test('TEI finite burn, RCS correction and ellipsoid-relative separation reach the entry corridor',()=>{
  const m=flight('depart')
  const s=m.s
  near(s.time,GET.tei)
  near(s.telemetry.mass/LB,36965.7,.1)
  near(s.burn!.duration,151.41,.05)
  m.expedite()
  near(s.time,487573.69,.05)
  near(s.telemetry.mass/LB,26792.7,.1)
  const cutoff=toOrbit(relative(s.path!,moonAt(s.time)),-1)
  near(cutoff.r-MOON.radius,58.1*1852,20)
  near(speed(cutoff)/.3048,8589,.5)
  near(flightPath(cutoff),5.13,.01)
  const outbound=s.smRcs,prop=s.sps
  m.act();m.expedite()
  near(s.time,GET.inboundFix)
  near(s.mcc/.3048,4.8,.005)
  const fix=groundTrack(s)
  // Geodetic fix computed from the propagated state. The archived
  // coordinates have only two decimal places.
  near(fix.lat/DEG,-13.16,.006)
  near((s.orbit.r-EARTH.radius)/1852,169087.2,.25)
  near(fix.lon/DEG,-37.79,.001)
  near(fix.hdg/DEG,129.30,.001)
  near(speed(s.orbit)/.3048,4075,1)
  const before=s.smRcs
  near(outbound-before,7.40,.03) // unresolved attitude use on the coast
  const span=s.path!.pulse!.span
  near(span,10,.005)
  m.step(span/2)
  assert(s.smRcs<before&&s.smRcs>before-4)
  const midway=JSON.parse(JSON.stringify(s)) as State
  m.step(span/2)
  assert(!s.path!.pulse)
  near(before-s.smRcs,6.26,.04)
  assert.equal(s.sps,prop)
  m.expedite()
  const resume=new Mission('easy')
  resume.s=midway
  resume.expedite()
  near(resume.s.smRcs,s.smRcs,.00005)
  near(resume.s.orbit.r,s.orbit.r,.01)
  near(s.time,GET.sm)
  near(s.telemetry.mass/LB,26656.5,.1)
  near(s.smRcs/LB,780,.05)
  near(s.sps/LB,5064,12)
  near((s.orbit.r-EARTH.radius)/1852,1778.3,.1)
  near(speed(s.orbit)/.3048,29615.5,1)
  near(flightPath(s.orbit),-35.26,.003)
  m.act()
  near(s.telemetry.mass/LB,12107.4,.01)
  // Integrate a second copy directly to EI. Nothing snaps to a
  // preloaded entry track at the handoff to rotating coordinates.
  const path=propagate({...s.path!},s.time,GET.entry)
  const arrived=groundTrack({phase:'orient',time:GET.entry,orbit:toOrbit(path),path})
  m.act();m.expedite()
  near(s.time,702185.7)
  near(s.telemetry.mass/LB,12095.5,.01)
  near(s.orbit.r-EARTH.radius,EI,.04)
  near(speed(s.orbit)/.3048,36194.4,.25)
  near(s.heat.speed/.3048,35024,2)
  near(flightPath(s.orbit),-6.483,.0001)
  near(s.heat.nav.lat/DEG,-3.19,.005)
  near(s.heat.nav.lon/DEG,171.96,.005)
  near(groundTrack(s).hdg/DEG,50.18,.005)
  near(s.heat.nav.lat,arrived.lat,2e-9)
  near(s.heat.nav.lon,arrived.lon,2e-9)
  near(groundTrack(s).hdg,arrived.hdg,2e-9)
  near(speed(s.orbit),Math.hypot(path.vx,path.vy,path.vz),1e-5)
  assert.equal(s.path,null)
})

test('two load pulses, radio outage, shallow skip and a continuous terminal heading',()=>{
  const m=flight('entry'),s=m.s,h=s.heat
  const changes:number[]=[],programs:number[]=[]
  let high=0,low=Infinity,peak=0,maxAirTurn=0,maxTrackTurn=0
  while(s.phase==='entry'&&!s.failure&&h.elapsed<650){
    const signal=s.signal,air=h.heading,track=h.track
    if(programs.at(-1)!==h.program)programs.push(h.program)
    m.step(1/60)
    if(signal!==s.signal)changes.push(h.elapsed)
    if(h.elapsed<200)low=Math.min(low,h.nav.h)
    if(h.elapsed>=200)high=Math.max(high,h.nav.h)
    peak=Math.max(peak,speed(s.orbit))
    maxAirTurn=Math.max(maxAirTurn,Math.abs(angle(h.heading-air))*60/DEG)
    maxTrackTurn=Math.max(maxTrackTurn,Math.abs(angle(h.track-track))*60/DEG)
    if(h.elapsed>60&&h.elapsed<85)assert(h.blackout&&h.plasma>.9)
  }
  assert.equal(s.failure,'')
  assert.deepEqual(programs,[63,64,65,67])
  assert.equal(changes.length,2)
  near(changes[0],17.3,.3)
  near(changes[1],231.3,.6)
  near(h.entryGAt,28,.6)
  assert(h.circularAt>120&&h.circularAt<140)
  near(peak/.3048,36277,3)
  near(h.peakG,6.56,.02)
  near(h.secondG,6,.06)
  assert(low>50000&&high-low>10000&&high<80000)
  assert(maxAirTurn<=2.01&&maxTrackTurn<.6)
  near(h.heading,recoveryTrack)
  near(h.track,recoveryTrack)
  near(h.elapsed,541.2,.06)
  near(h.elapsed-h.switchAt,2)
  near(h.cover,1.6)
  near(h.speed,145,6)
  near(h.mass/LB,11603.7,.2)
  // Houston called through the aircraft with no answer: the scripted "we read you again" no longer exists.
  assert(s.flags.includes('hot')&&s.flags.includes('aria:tape')&&!s.flags.includes('reacquire')&&s.signal)
})

test('Avcoat decomposes irreversibly and insulates the bondline during cooling',()=>{
  const h=flight('splash').s.heat
  assert(h.peakFlux>2e6&&h.peakFlux<3e6&&h.energy>1e8)
  assert(h.peakTemp>2700&&h.peakTemp<3000)
  assert(h.layers[0]<500&&h.layers.at(-1)!<310)
  assert(h.maxima.every((v,i)=>v>=h.layers[i]&&Number.isFinite(v)))
  assert(h.virgin.every(q=>q>=0&&q<=1))
  assert(h.virgin[0]<.01&&h.virgin.at(-1)===1)
  assert(h.pyrolysis>h.removed&&h.removed>0)
  assert(h.charDepth>h.ablated&&h.ablated>.002&&h.ablated<.006)
  near(heatFlux(.0001,10000)/heatFlux(.0001,5000),8)
  near(heatFlux(.0004,8000)/heatFlux(.0001,8000),2)
  const orbit=entryOrbit(),cold=initShield()
  beginEntry(orbit,cold)
  for(let i=0;i<100;i++)entryStep(orbit,cold,1/60,0)
  assert.equal(cold.ablated,0)
  assert.equal(cold.pyrolysis,0)
  const trim=trimCoefficients(30)
  near(trim.cl/trim.cd,.3,.002)
})

test('baroswitches, reefing timers, residual propellant and wind drift drive splashdown',()=>{
  const m=flight('mains'),h=m.s.heat
  near(pressureAltitude(h.nav.h),mainSwitch,1.2)
  near(h.mass/LB,11318.9,.25)
  near((h.rollFuel+h.damperFuel)/LB+11.9,40.8,.2)
  assert.equal(canopy(.5,false),0)
  near(parachuteArea(5,-1),drogueArea*65/114)
  near(parachuteArea(11.2,-1),drogueArea)
  near(parachuteArea(60,1.3),0)
  near(parachuteArea(60,5),mainsArea*280/4240)
  near(parachuteArea(60,10),mainsArea*1080/4240)
  near(parachuteArea(60,13),mainsArea)
  for(let i=0;i<750;i++)m.step(1/60)
  assert.equal(h.dumped,0)
  for(let i=0;i<180;i++)m.step(1/60)
  assert(h.dumped>0&&h.dumped<entryPropellant)
  const s=flight('splash').s
  near(s.stats.waterAt,GET.splash,.12)
  near(s.heat.elapsed,929.3,.12)
  near(s.heat.nav.h,0)
  near(s.heat.nav.lat/DEG,13.30,.003)
  near(s.heat.nav.lon/DEG,-169.15,.003)
  near(s.heat.mass/LB,10873,.2)
  near(s.heat.dumped/LB,205.1,.2)
  near(s.stats.splash,8.68,.07)
  const w=surfaceWind(0)
  near(s.heat.nav.n,w.n,.005)
  near(s.heat.nav.e,w.e,.005)
  near(Math.hypot(w.n,w.e)*3600/1852,18,.01)
  near(s.heat.canopyArea,mainsArea,.01)
  const sea=recoveryAir(0)
  near(sea.p,101325)
  assert(sea.t>300&&sea.t<306)
  near(pressureAltitude(25000),25000)
  near(pressureAltitude(7716),drogueAlt,1)
})

function runClock(hz:number,level:Difficulty,fast=false,manual=false){
  const m=flight('service',level),s=m.s,h=s.heat
  if(manual)m.rate=1
  m.act();m.act()
  const input=neutral(),times:Record<string,number>={}
  let wall=0,start=0,cover=0,drogueFrames=0,pilots=0,lines=0
  while(s.phase!=='splash'&&!s.failure&&wall<1900){
    if(fast)m.fast=true
    const p=s.phase,age=s.age
    if(level!=='easy'&&!s.order&&((p==='entry'&&h.nav.h<9400)||(p==='drogue'&&h.nav.h<4100)))m.act()
    const rate=m.speedFactor
    if(manual)assert.equal(rate,1)
    if(!fast&&p==='orient'&&age<8)assert.equal(rate,1)
    const launched=(t:number)=>t>=0&&t<.6
    const inShot=launched(h.cover)||launched(h.drogue)||launched(h.mains)||launched(h.mains-1.39)
    if(!manual&&inShot)assert(rate<1)
    if(launched(h.cover))cover++
    if(launched(h.drogue))drogueFrames++
    if(launched(h.mains))pilots++
    if(launched(h.mains-1.39))lines++
    if(p==='mains'&&h.nav.h<16)assert.equal(rate,1)
    if(p==='mains'&&h.nav.h<100&&!times.last100)times.last100=wall
    if(p==='mains'&&h.mains>12.86&&!times.full)times.full=wall-start
    m.advance(1/hz,input)
    wall+=1/hz
    if(hz===60&&inShot&&p===s.phase)assert(s.age>age)
    if(p!==s.phase){times[p]=wall-start;start=wall}
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,'splash')
  near(s.time,GET.splash,.1)
  near(s.heat.peakG,6.56,.005)
  near(s.heat.nav.lat/DEG,13.30,.001)
  near(s.heat.nav.lon/DEG,-169.15,.001)
  if(!manual){
    for(const n of [cover,drogueFrames,pilots])near(n/hz,fast?.6/.78:.6/.54,2/hz)
    near(lines/hz,.6/.85,2/hz)
  }
  const {orient,entry,drogue,mains,full}=times
  return {orient,entry,drogue,mains,full,wall,contact:wall-times.last100,state:s}
}

test('adaptive tracking keeps cover, drogue, pilot and first inflation visible at 24–120 Hz',()=>{
  const reference=runClock(60,'easy')
  for(const hz of [24,120]){
    const r=runClock(hz,'easy')
    near(r.wall,reference.wall,.25)
    near(r.state.heat.energy,reference.state.heat.energy,.01)
    near(r.state.stats.waterAt,reference.state.stats.waterAt,.00005)
  }
  console.log('CLOCK',reference.orient,reference.entry,reference.drogue,reference.mains,reference.full,reference.contact)
  near(reference.orient,31,2)
  near(reference.entry,34,3)
  near(reference.drogue,12,2)
  near(reference.mains,44,3) // 6 s of it for the helicopters to fly in at a believable speed
  near(reference.full,12.6,.5)
  near(reference.contact,8.3,.5)
})

test('fast tracking still shows deployment and leaves time for medium checks',()=>{
  const normal=runClock(30,'medium')
  const quick=runClock(20,'medium',true)
  console.log('WALL',normal.wall,quick.wall,quick.contact,quick.mains-quick.full)
  assert(normal.wall>110&&normal.wall<145)
  assert(quick.wall>48&&quick.wall<85)
  assert(quick.contact>2&&quick.mains-quick.full>5)
  near(quick.state.heat.peakG,normal.state.heat.peakG)
  near(quick.state.stats.waterAt,normal.state.stats.waterAt,.00005)
})

test('selecting 1× through service separation preserves real time through every handoff',()=>{
  for(const level of ['easy','hard'] as const){
    const r=runClock(15,level,false,true)
    near(r.orient,GET.entry-GET.sm,.08)
    near(r.entry,541.2,.08)
    near(r.wall,GET.splash-GET.sm,.25)
    near(r.state.stats.splash,8.676,.005)
  }
})

test('medium and hard pilots get both real arm windows and can retry a missed action',()=>{
  const medium=flight('entry','medium')
  medium.act()
  assert(!medium.s.failure&&!medium.s.order&&medium.s.notice.includes('Wait'))
  medium.expedite()
  assert(medium.s.heat.nav.h<9700&&medium.s.heat.nav.h>9500)
  medium.act();medium.expedite()
  assert.equal(medium.s.phase,'drogue')
  medium.expedite()
  assert(medium.s.heat.nav.h<4100&&medium.s.heat.nav.h>4050)
  medium.act();medium.expedite()
  assert.equal(medium.s.phase,'mains')
  const hard=flight('drogue','hard')
  hard.act()
  assert.match(hard.s.failure,/safe deployment/)
  hard.retry();hard.expedite()
  for(let i=0;i<4000&&!hard.s.failure;i++)hard.step(1/60)
  assert.match(hard.s.failure,/deployment missed/)
  hard.retry()
  assert(!hard.s.failure&&hard.s.heat.mains<0&&hard.s.heat.drogue===0)
  hard.expedite();hard.act();hard.expedite()
  assert.equal(hard.s.phase,'mains')
  const dry=flight('inward','hard')
  dry.s.smRcs=.01
  dry.act();dry.expedite()
  assert.match(dry.s.failure,/propulsion reserve/)
})

test('manual bank has inertia, consumes RCS, and can leave the hard-mode corridor',()=>{
  const m=flight('entry','hard')
  const input={...neutral(),x:1}
  m.advance(.5,input)
  assert(m.s.heat.bank>0&&m.s.heat.bank<1)
  assert(m.s.heat.rollRate>0&&m.s.heat.rollFuel>0)
  for(let i=0;i<5400&&!m.s.failure;i++)m.step(1/60,input)
  assert.match(m.s.failure,/entry load/)
  m.retry()
  assert.equal(m.s.heat.rollFuel,0)
  assert.equal(m.s.heat.bank,0)
  const blocked=flight('orient','hard')
  blocked.expedite()
  assert.match(blocked.s.failure,/shield/)
})

test('older saves retain the crew and recover the current phase on a complete material grid',()=>{
  function legacy(phase:Phase){
    const s=flight(phase,'medium').s
    s.flag='nz'
    s.stats.walked=215
    s.astronaut.sampleMass=7.1
    Object.assign(s.heat,{nav:undefined,layers:Array(20).fill(295),virgin:undefined,maxima:undefined})
    return s
  }
  const pre=legacy('depart')
  migrateEntry(pre,flight)
  assert.equal(pre.heat.layers.length,49)
  assert.equal(pre.time,GET.tei)
  const entry=legacy('entry')
  entry.age=86
  migrateEntry(entry,flight)
  near(entry.heat.elapsed,86,.02)
  assert(entry.heat.ablated>0&&entry.heat.charDepth>0&&entry.heat.blackout)
  assert.equal(entry.heat.layers.length,entry.heat.virgin.length)
  assert.equal(entry.flag,'nz')
  assert.equal(entry.stats.walked,215)
  assert.equal(entry.astronaut.sampleMass,7.1)
  const copy=JSON.parse(JSON.stringify(entry)) as State
  migrateEntry(copy,()=>{throw Error('unexpected replay of a current save')})
  assert.deepEqual(copy.heat,entry.heat)
  const early=legacy('drogue')
  early.age=90
  migrateEntry(early,flight)
  assert(early.heat.nav.h>mainSwitch&&early.heat.mains===-1)
  const water=legacy('splash')
  migrateEntry(water,flight)
  near(water.heat.nav.h,0)
  near(groundTrack(water).lon/DEG,-169.15)
})
