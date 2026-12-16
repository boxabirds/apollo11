import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reactants,loadPower,lunarMeter,lunarFeeds,tickPower,type Power} from '../src/flight/power.ts'
import {GET} from '../src/flight/transfer.ts'

const hms=(h:number,m:number,s=0)=>3600*h+60*m+s
function near(a:number,b:number,tol=1e-7){
  assert(Math.abs(a-b)<=tol,a+' differs from '+b)
}
function charged(q:number[]){
  const w=reactants()
  w.lunar=q
  w.descent=q[0]+q[1]+q[2]+q[3]
  w.ascent=q[4]+q[5]
  return w
}
function checkLedger(a:Power,b:Power,tol=1e-6){
  for(let j=0;j<6;j++)near(a.lunar[j],b.lunar[j],tol)
  for(const k of ['descent','ascent','batteryAmps','batteryBus','overload'] as const)near(a[k],b[k],tol)
}
test('LM normal feeds follow the flight calls, balance breakers and pre-liftoff deadface',()=>{
  const w=reactants()
  let t=0
  for(const [to,active,tied] of [
    [hms(82,59,35),'1234',true],[hms(83,26,40),'',false],
    [hms(95,54),'1234',false],[hms(97,26),'56',false],[GET.undock,'1234',false],
    [hms(102,8,33)-.001,'1234',false],[hms(102,8,33),'123456',false],
    [GET.pdi,'123456',false],[GET.touchdown,'123456',false],
    [hms(102,55),'1234',false],[hms(104,35),'1234',true],
    [hms(121,43),'1234',false],[hms(123,56,53),'2456',false],
    [GET.liftoff-300,'56',false],[GET.liftoff,'56',false],
    [GET.discard,'',false]
  ] as const){
    tickPower(w,t,to);t=to
    const m=lunarMeter(w,to)
    assert.equal(m?.sources.map((b,i)=>b.connected?i+1:'').join('')??'',active)
    assert.equal(m?.tied??false,tied)
    if(!m)continue
    if(to<hms(83,26,40))near(w.batteryBus,27,.5)
    else assert(w.batteryBus>28.8&&w.batteryBus<32.5)
    near(m.sources.reduce((s,b)=>s+b.amps,0),w.batteryAmps)
    near(m.sources.reduce((s,b)=>s+b.bus*b.amps,0),m.watts)
    near(m.sources.reduce((s,b)=>s+(b.emf-b.amps*b.resistance)*b.amps,0),m.watts)
    for(const b of m.sources){
      if(!b.connected){near(b.amps,0);continue}
      assert(b.amps>0)
      near(b.emf-b.amps*b.resistance,b.bus)
    }
    if(to===GET.pdi)near(m.current,81,.02)
  }
  near(1600-w.descent,1055,.1);near(592-w.ascent,336,.1)
  near(Math.abs(w.lunar[0]-w.lunar[1]),2,.05)
  near(Math.abs(w.lunar[2]-w.lunar[3]),23,.05)
  assert.equal(w.overload,0)
})

test('a hold opens no contacts and consumes no charge, the light load redistributes instantly',()=>{
  const w=reactants()
  tickPower(w,0,GET.pdi)
  const before=structuredClone(w)
  const a=lunarMeter(w,GET.pdi)!
  assert.deepEqual(before,w)
  w.cabinLight=false;loadPower(w,GET.pdi)
  const b=lunarMeter(w,GET.pdi)!
  tickPower(w,GET.pdi,GET.pdi)
  near(a.watts-b.watts,54)
  assert.deepEqual(w.lunar,before.lunar)
  assert(a.sources.every((s,i)=>s.amps>b.sources[i].amps))
  assert(b.lmp>a.lmp&&b.cdr>a.cdr)
})

test('a dry side goes dark, a charged side survives, the balance tie can carry both',()=>{
  const a=charged([.05,.07,400,400,0,0]),b=structuredClone(a)
  const t=GET.undock
  tickPower(a,t,t+60)
  for(let i=0;i<3600;i++)tickPower(b,t+i/60,t+(i+1)/60)
  checkLedger(a,b)
  assert.equal(a.lunar[0],0);assert.equal(a.lunar[1],0)
  const split=lunarMeter(a,t+60)!
  assert(split.cdr>28.8&&split.lmp===0&&a.overload>40&&a.overload<55)
  const tied=hms(104,35)
  tickPower(a,tied,tied+60)
  const both=lunarMeter(a,tied+60)!
  assert(both.cdr>28.8&&both.cdr===both.lmp)
  assert.equal(a.lunar[0]+a.lunar[1],0)
  assert.equal(a.overload,0)
  const empty=charged([0,0,0,0,0,0])
  tickPower(empty,tied,tied+60)
  assert.equal(empty.batteryAmps,0);assert.equal(empty.batteryBus,0)
  assert.equal(empty.overload,60)
})

test('a weak parallel branch can sink current but earns no recharge',()=>{
  const t=hms(110,15),w=charged([.01,400,400,400,0,0])
  const m=lunarMeter(w,t)!
  assert(m.sources[0].amps<0)
  near(m.sources.reduce((v,s)=>v+s.amps,0),m.current)
  tickPower(w,t,t+600)
  near(w.lunar[0],.01)
  assert(w.lunar[1]<400&&w.lunar[2]<400&&w.lunar[3]<400)
})

test('source history survives a save and the old scalar-only checkpoints keep their Ah',()=>{
  const a=reactants(),b=reactants()
  tickPower(a,0,GET.discard)
  const t=hms(116,15)
  tickPower(b,0,t)
  const saved=JSON.parse(JSON.stringify(b))
  tickPower(saved,t,GET.discard)
  checkLedger(saved,a)
  const old=JSON.parse(JSON.stringify(b))
  delete old.lunar
  loadPower(old,t)
  near(old.descent,b.descent);near(old.ascent,b.ascent)
  assert.deepEqual(old.lunar,[b.descent/4,b.descent/4,b.descent/4,b.descent/4,b.ascent/2,b.ascent/2])
  const empty={...old,descent:0}
  tickPower(empty,t,t+10)
  assert.equal(empty.descent,0);assert.equal(empty.batteryBus,0)
})

test('all source balances converge from single jumps, switch steps and one-second replay',()=>{
  const whole=reactants(),events=reactants(),seconds=reactants()
  let t=0
  for(const end of [...lunarFeeds.map(x=>x.at),GET.discard]){
    tickPower(events,t,end)
    if(t===0||!lunarMeter(seconds,t))tickPower(seconds,t,end)
    else for(let i=t;i<end;i++)tickPower(seconds,i,Math.min(i+1,end))
    checkLedger(events,seconds)
    t=end
  }
  tickPower(whole,0,GET.discard)
  checkLedger(whole,seconds)
})

test('chapter starts and GET jumps reconstruct the same six-source ledger',async()=>{
  const {readFileSync}=await import('node:fs')
  const {setTerrain}=await import('../src/flight/terrain.ts')
  const {Mission}=await import('../src/flight/mission.ts')
  const {FlightArchive}=await import('../src/flight/seek.ts')
  setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
  const archive=new FlightArchive()
  function jump(time:number){
    const path=archive.seek(time,'medium','jp')
    let result=path.next()
    while(!result.done)result=path.next()
    return result.value
  }
  const chapter=Mission.start('rise','hard').s
  for(const s of [chapter,jump(hms(123,57)),jump(GET.pdi+13),jump(hms(108,30)),jump(GET.discard+5)]){
    const direct=reactants()
    tickPower(direct,0,s.time)
    assert.equal(s.failure,'')
    checkLedger(s.power,direct)
  }
})
