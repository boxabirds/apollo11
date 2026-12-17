import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {FlightArchive} from '../src/flight/seek.ts'
import {Mission,flightStep} from '../src/flight/mission.ts'
import {firstTime,hatchClose,lastTime,landmarks,missionUTC,readGET,signedGET} from '../src/flight/missionTime.ts'
import {copyTerrain,ground,setTerrain} from '../src/flight/terrain.ts'
import {ESCAPE,SEP1,SEP2} from '../src/flight/saturn.ts'
import {GET} from '../src/flight/transfer.ts'
import {porchTime,initialClock,leftAt,lineAt,pullAt,deployedAt} from '../src/flight/firstStep.ts'
import {job} from '../src/flight/fieldwork.ts'
import {traverseSeconds} from '../src/flight/science.ts'
import {carryIn} from '../src/flight/operations.ts'
import type {Difficulty} from '../src/flight/state.ts'

const archive=new FlightArchive()
const seek=(time:number,level:Difficulty='easy',flag='nz')=>{
  const g=archive.seek(time,level,flag)
  let r=g.next()
  while(!r.done){
    assert(r.value>=0&&r.value<=1)
    r=g.next()
  }
  const s=r.value
  assert.equal(s.time,time)
  assert.equal(s.failure,'')
  assert.equal(s.level,level)
  assert.equal(s.flag,flag)
  assert.equal(s.start,s.phase)
  if(s.phase==='eva')assert.equal(s.astronaut.support?.time,time)
  return s
}
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('clock accepts signed/compact GET through millisecond precision and rejects ambiguous fields',()=>{
  assert.equal(readGET('T−002:35:00'),firstTime)
  assert.equal(readGET('t- 0:00:06.25'),-6.25)
  assert.equal(readGET(' +1092415,017 '),393855.017)
  assert.equal(readGET('195:26:15'),lastTime)
  assert.equal(signedGET(3599.9999),'T+001:00:00')
  assert.equal(signedGET(-.001,false),'T−000:00:01')
  assert.equal(signedGET(.9999,false),'T+000:00:00')
  for(const bad of ['1','000:60:00','100:00:60','-002:35:00.01','195:26:15.001','1:1000','12:30','1:00:00.1234','1.5h','', '1e4']){
    assert.equal(readGET(bad),null,bad)
  }
  for(const t of [NaN,-Infinity,firstTime-.001,lastTime+.001])assert.throws(()=>seek(t),RangeError)
  let last=firstTime-1
  for(const {time,name} of landmarks){
    assert(Number.isFinite(time)&&time>last,name)
    assert.equal(readGET(signedGET(time)),time)
    last=time
  }
  assert.equal(last,lastTime)
})

test('the timeline carries the coast, broadcast and moonwalk events of SP-4029 and the Flight Journal',()=>{
  const times=new Map(landmarks.map(e=>[e.name,[] as number[]]))
  for(const e of landmarks)times.get(e.name)!.push(e.time)
  for(const [name,get] of [['Evasive burn','004:40:01.72'],['S-IVB oxygen dump','005:03:07.6'],['S-IVB slingshot burn','005:37:47.6'],
    ['Television from Columbia and Eagle','055:09:00'],['Entering Eagle','055:38:42'],['Corona photographs','071:34:00'],
    ['Hatch open','109:07:33'],['Plaque unveiled','109:52:19'],['Plaque read aloud','109:52:40'],['Call from the President','110:16:30'],['Slow thermal roll begins','010:58:19'],['Television from Columbia: eating and drinking','155:36:16']])
    assert(times.get(name)?.includes(readGET(get)!),name)
  assert.deepEqual([...times.get('Television from Columbia: the Earth')!,...times.get('Television from Columbia: Earth and the cabin')!],[readGET('010:32:00'),readGET('033:59:00')])
})

test('GET dates cross UTC midnight and span the July flight independent of local timezone',()=>{
  assert.equal(missionUTC(firstTime),'16 Jul 1969 · 10:57:00 UTC')
  assert.equal(missionUTC(0),'16 Jul 1969 · 13:32:00 UTC')
  assert.equal(missionUTC(37680),'17 Jul 1969 · 00:00:00 UTC')
  assert.equal(missionUTC(369939.9),'20 Jul 1969 · 20:17:39.9 UTC')
  assert.equal(missionUTC(393855),'21 Jul 1969 · 02:56:15 UTC')
  assert.equal(missionUTC(GET.splash),'24 Jul 1969 · 16:50:35 UTC')
  assert.equal(missionUTC(lastTime),'24 Jul 1969 · 16:58:15 UTC')
})

test('the worker can transfer the measured landing site without detaching the live terrain',()=>{
  const z=ground(31,10),terrain=copyTerrain()!
  const worker=structuredClone(terrain,{transfer:[terrain]})
  assert.equal(terrain.byteLength,0)
  assert.equal(worker.byteLength,2*1024*1024)
  assert.equal(ground(31,10),z)
  setTerrain(worker)
  assert.equal(ground(31,10),z)
})

test('a cancelled partial run does not affect negative GET, countdown or staging decisions',()=>{
  const interrupted=archive.seek(lastTime,'hard','us',-1)
  const first=interrupted.next()
  assert(!first.done)
  const walk=new Mission('easy')
  walk.step(1)
  assert.equal(walk.s.time,firstTime+1)
  walk.step(2000)
  assert.equal(walk.s.time,hatchClose)
  assert.equal(walk.s.phase,'arm')
  assert.equal(Mission.start('ready','easy').s.time,hatchClose)
  const at=seek(firstTime+6.572)
  assert(at.armPosition>0&&at.armPosition<14.7)
  assert.equal(seek(hatchClose-1).phase,'hatch')
  assert.equal(seek(hatchClose).phase,'ready')
  assert.equal(seek(-10).phase,'count')
  assert.equal(seek(0).phase,'sic')
  const part=seek(SEP1-.3,'hard')
  assert(part.order,'previously armed stage command in the final second')
  assert.equal(seek(SEP1).phase,'sii')
  for(const level of ['medium','hard'] as const){
    const tower=seek(ESCAPE-8.1,level)
    assert.equal(tower.target,ESCAPE)
    assert(!tower.tower&&!tower.order)
    const m=new Mission(level,'nz')
    m.s=tower
    m.act()
    while(m.s.time<ESCAPE&&!m.s.failure)m.step(flightStep(m.s))
    assert(m.s.tower&&!m.s.order&&!m.s.failure)
    assert.equal(m.s.target,SEP2)
    assert.equal(seek(ESCAPE+1,level).target,SEP2)
  }
})

test('replaying an arbitrary epoch preserves the same propagation, landing support and surface clock',()=>{
  const powered=seek(10200.125)
  const before=structuredClone(powered)
  powered.telemetry.mass=0
  powered.power.stacks[1]=false
  const mid=seek(GET.outboundFix+400)
  assert(mid.path&&mid.leg===1&&mid.sps>0)
  assert.equal(seek(GET.pdi).phase,'pdi')
  assert.equal(seek(GET.pdi+701,'hard').descent.manual,true)
  const landed=seek(GET.touchdown+1)
  assert.equal(landed.phase,'landed')
  assert(landed.descent.impact)
  assert(Math.abs(landed.stats.touchdown-369939.9)<.3)
  assert.deepEqual(seek(10200.125),before)
  assert(landed.power.hydrogen<before.power.hydrogen)
  const a=seek(porchTime)
  assert.equal(a.phase,'eva')
  assert.equal(a.astronaut.exitTime,0)
  for(const [get,t] of [[393669,pullAt],[393678,deployedAt]]){
    const cue=seek(get,'hard')
    assert.equal(cue.phase,'eva')
    assert(Math.abs(cue.astronaut.exitTime-t)<1e-5)
    assert.equal(cue.astronaut.prints.length,0)
  }
  assert.equal(seek(initialClock(leftAt)-.05).astronaut.firstPrint,false)
  assert.equal(seek(initialClock(leftAt)+.05).astronaut.prints.length,1)
  assert(seek(initialClock(lineAt)+.05).flags.includes('smallStep'))
  const banner=seek(396583.615)
  assert.equal(banner.astronaut.work,job.flag)
  assert(banner.astronaut.prints.length>2)
  // 35 seconds into the recorded 70 s walk with both packages.
  const carry=seek(110*3600+58*60+28,'medium').astronaut
  assert.equal(carry.done,job.fetch)
  assert(Math.abs(carry.carryTime-traverseSeconds*.5)<1e-5)
  const pilot=carryIn(carry.carryTime)
  assert(Math.hypot(pilot.x-carry.partnerX,pilot.z-carry.partnerZ)<1e-5)
  const sample=seek(400540)
  assert(sample.astronaut.sampleMass>0&&sample.astronaut.done>=job.bulk)
  const closing=seek(401750)
  assert.equal(closing.astronaut.work,job.board)
  const returned=seek(405000)
  assert.equal(returned.astronaut.done,job.board)
  assert.equal(returned.phase,'return')
  assert(returned.astronaut.sampleMass>=sample.astronaut.sampleMass)
  returned.astronaut.prints.length=0
  assert.deepEqual(seek(396583.615),banner)
})

test('recovery advances the uncompressed clock with definitive chute and stable-I events',()=>{
  const end=seek(lastTime)
  assert.equal(end.phase,'splash')
  assert(end.sea.stableAt>0&&end.sea.released>=0)
  assert(Math.abs(end.stats.waterAt-GET.splash)<.5)
  assert(Math.abs(end.sea.clock+end.stats.waterAt-lastTime)<1e-5)
  assert(end.astronaut.prints.length>4)
  assert.equal(seek(GET.entry).phase,'entry')
  assert.equal(seek(GET.entry+541.2).phase,'drogue')
  assert.equal(seek(GET.entry+600).phase,'mains')
  const h=seek(GET.entry+75)
  assert(h.heat.elapsed>74.99&&h.stats.waterAt===0)
  const splash=seek(GET.splash+2)
  assert.equal(splash.phase,'splash')
  assert.equal(splash.sea.released,-1)
  assert(splash.sea.cuts.length>0)
  assert.deepEqual(seek(lastTime),end)
})

test('every marker can be resumed, stepped and retried in a different order without corrupting the cache',()=>{
  const modes:Difficulty[]=['medium','hard','easy']
  for(const [i,mark] of [...landmarks].reverse().entries()){
    const level=modes[i%3]
    const m=new Mission(level,'ie')
    m.s=seek(mark.time,level,'ie')
    m.checkpoint=structuredClone(m.s)
    for(let j=0;j<5;j++)m.step(flightStep(m.s))
    assert(!m.s.failure&&m.s.time>=mark.time-1e-5,mark.name)
    const checkpoint=structuredClone(m.checkpoint)
    m.retry()
    assert.deepEqual(m.s,checkpoint)
    // A boundary inside the five ticks advances the normal retry point.
    assert(m.s.time>=mark.time-1e-5&&m.s.time<=mark.time+.1)
    assert.equal(m.s.level,level)
    assert.equal(m.s.flag,'ie')
  }
})
