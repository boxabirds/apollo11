import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {freshGame,neutral} from '../src/flight/state.ts'
import {BTU,capacity,evaStart,evaStop,packs,packsAt,reserve,restoreSuits,supportStep,supplyFault,oxygenFraction} from '../src/flight/lifeSupport.ts'
import {earlyMass,job} from '../src/flight/fieldwork.ts'
import {LB} from '../src/flight/transfer.ts'
import {setTerrain} from '../src/flight/terrain.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function close(x:number,y:number,tolerance:number){
  assert(Math.abs(x-y)<=tolerance,x+' vs '+y+' ± '+tolerance)
}
function field(time=evaStart){
  const s=freshGame('hard','us')
  s.phase='eva'
  s.time=time
  s.astronaut.ladder=1
  restoreSuits(s)
  return s
}

test('both integrated work schedules match the reported rounding and gross consumables',()=>{
  const end=packsAt(evaStop)
  assert.equal((evaStop-evaStart)/60,146)
  for(const [id,btu,o2,water,wh] of [[0,2170,.54,2.9,133],[1,2982,.60,4.4,135]]){
    const p=end.crew[id]
    close(p.energy/BTU,btu,3)
    close((capacity.oxygen-p.oxygen)/LB,o2,.001)
    close((capacity.water-p.water)/LB,water,.004)
    close(capacity.battery-p.battery,wh,1e-5)
    assert(p.co2>0&&p.heat>p.watts&&p.extra===0)
    const limit=reserve(p,id)
    assert(limit.time>3*3600&&limit.resource==='Battery')
    const start=packsAt(evaStart).crew[id]
    assert(start.oxygen<capacity.oxygen-.06*LB)
    assert(start.water<=8.00001*LB&&start.battery<capacity.battery)
  }
})
test('estimates remain within four points of five independent spoken pressure checks',()=>{
  let sum=0
  for(const [hour,minute,second,id,percent] of [
    [109,37,10,0,81],[109,37,52,1,80],[110,41,25,1,63],[110,42,1,0,66],[111,32,9,0,54]
  ]){
    const t=hour*3600+minute*60+second
    const estimate=oxygenFraction(packsAt(t).crew[id])*100
    close(estimate,percent,4)
    sum+=(estimate-percent)**2
  }
  assert(Math.sqrt(sum/5)<2.6)
})
test('a compressed task costs its full mission interval and excess effort only during live walking',()=>{
  const start=evaStart+6*60,span=1844
  const s=field(start)
  const a=s.astronaut
  a.dx=1.6
  s.time+=span
  assert.equal(supportStep(s,start,1/60),'')
  const crew=a.support!.crew
  assert(crew[0].extra>0&&crew[0].extra<7)
  const log=packsAt(s.time).crew
  close(crew[0].energy-log[0].energy,crew[0].extra,1e-6)
  assert.deepEqual(crew[1],log[1])
  const before=structuredClone(crew)
  assert.equal(supportStep(s,s.time,1/60),'')
  assert.deepEqual(crew,before)
  // Manual movement under rate acceleration may straddle several rows.
  const run=(dt:number)=>{
    const s=field(start)
    s.astronaut.dz=-1.4
    for(let t=0;t<span;t+=dt){
      const when=s.time
      s.time+=dt
      supportStep(s,when,dt)
    }
    return s.astronaut.support!.crew[0]
  }
  close(run(1).extra,run(span).extra,.0001)
})
test('chapter starts and old saves reproduce the packs, holds suspend elapsed time and live saves retain effort',()=>{
  const m=Mission.field('science','hard'),s=m.s,a=s.astronaut
  assert.equal(a.done,job.inspection)
  assert.equal(a.support!.time,s.time)
  const saved=JSON.stringify(a.support)
  s.hold=true
  for(let i=0;i<10;i++)m.step(.02)
  assert.equal(JSON.stringify(a.support),saved)
  s.hold=false
  const old=JSON.parse(JSON.stringify(s))
  old.astronaut.support=null
  restoreSuits(old)
  assert.deepEqual(old.astronaut.support,packsAt(s.time))
  const before=structuredClone(a.support!.crew[0])
  m.step(1/60,{...neutral(),jump:true})
  for(let i=0;i<120;i++)m.step(1/60)
  assert.equal(a.jumps,1)
  close(a.support!.crew[0].extra-before.extra,(355*LB+earlyMass)*1.23**2/(2*.25),1e-4)
  // Negative local z is forward. Backing up uses the shorter shuffle.
  for(let i=0;i<300;i++)m.step(1/60,{...neutral(),z:-1,yaw:.84,run:true})
  const paid=a.support!.crew[0].extra
  assert(paid>before.extra+500)
  const resumed=JSON.parse(JSON.stringify(s))
  restoreSuits(resumed)
  assert.deepEqual(resumed.astronaut.support,a.support)
  resumed.time+=47
  restoreSuits(resumed)
  close(resumed.astronaut.support.crew[0].extra,paid,1e-5)
  assert(resumed.astronaut.support.crew[0].oxygen<a.support!.crew[0].oxygen)
  resumed.time-=200
  restoreSuits(resumed)
  assert.deepEqual(resumed.astronaut.support,packsAt(resumed.time))
})
test('late crews have individual oxygen, cooling and electrical limits',()=>{
  const dry=packsAt(evaStop)
  dry.crew[1].water=0
  assert.equal(supplyFault(dry),'Lunar module pilot out of cooling water')
  assert.deepEqual(reserve(dry.crew[1],1),{resource:'Water',time:0})
  for(const [work,motion,expected] of [[0,0,'battery'],[job.board,0,'oxygen'],[0,1.6,'oxygen']] as const){
    const s=field(evaStop),a=s.astronaut
    a.work=work
    a.dx=motion
    let fault=''
    for(let t=0;!fault&&t<16000;t++){
      s.time++
      // Continuous loping with one extra standing jump every eight s.
      fault=supportStep(s,s.time-1,1,motion>0&&t%8===0?1:0)
    }
    assert(fault.includes(expected),expected+' vs '+fault)
    const crew=a.support!.crew
    for(const [i,p] of crew.entries()){
      assert(Math.min(p.oxygen,p.water,p.battery)>=0)
      assert(p.heat===p.watts+packs[i].heat)
    }
    const depleted=crew.findIndex((p,i)=>reserve(p,i).time===0)
    assert(depleted>=0)
    assert.equal(reserve(crew[depleted],depleted).time,0)
  }
})
