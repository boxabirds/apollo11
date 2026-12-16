import {test} from 'node:test'
import assert from 'node:assert/strict'
import {migrateLaunch} from '../src/flight/launchSave.ts'
import {Mission} from '../src/flight/mission.ts'
import {EARTH,elements} from '../src/flight/dynamics.ts'
import {launchCells} from '../src/flight/launchPower.ts'
import {launchAir,padPressure} from '../src/flight/launchAir.ts'
import {combustion,exhaust,launchTanks} from '../src/flight/launchExhaust.ts'
import {launchPropulsion,CECO1,OECO1,CECO2,OECO2,RING,ESCAPE,SEP1,SEP2,
  SECO_COMMAND,SECO_MASS,SECO,PARK_INSERTION} from '../src/flight/launchPropulsion.ts'
import {stack,TLI,TLI_SHUTDOWN,TLI_END,PERFORMANCE} from '../src/flight/saturn.ts'

const near=(x:number,y:number,tol:number)=>assert(Math.abs(x-y)<=tol,x+' outside '+y+' ± '+tol)
const vehicle=(t:number)=>launchPropulsion(t,0,PERFORMANCE)
test('AS-506 sounding reconstructs the independent pressure and density departures from PRA-63',()=>{
  const pad=launchAir(0)
  near(pad.t,302.6,1e-8)
  near(pad.p,padPressure,.01)
  near(100*(pad.rho/1.18355-1),-2.1,.32)
  near(100*(launchAir(44000).p/180.045-1),9,.28)
  near(100*(launchAir(46000).rho/.00181515-1),10.3,.28)
  assert(pad.sound>Math.sqrt(1.4*287.05287*pad.t))
  let last=pad
  for(let h=20;h<=80000;h+=20){
    const a=launchAir(h)
    assert(a.p<last.p&&a.rho<last.rho&&a.sound>280&&a.t>180)
    last=a
  }
})
test('AS-506 mass events distinguish stack, oxygen, fuel, and residuals',()=>{
  for(const [t,mass] of [[-6.4,2938315],[.3,2899008],[CECO1,1110189],[OECO1,827292],[SEP1-1e-8,823625],
    [SEP1,658630],[163.04,658547],[164,658363],[166.2,657459],[OECO2,213888],[SEP2-1e-8,213757],
    [SEP2,166636],[549.2,166634],[552.2,166571],[554.7,166396],[SECO_COMMAND,135182],
    [SECO_MASS,135102],[PARK_INSERTION,135102],[TLI,134051],[TLI_END,63116]])near(stack(t,0).mass,mass,.001)
  for(const [t,dropped] of [[RING,3982],[ESCAPE,4042],[561,61]])near(vehicle(t-1e-8).mass-vehicle(t).mass,dropped,.001)
  for(const [t,o,f] of [[-6.4,1499479,646319],[.3,1468594,637830],[CECO1,216633,99059],
    [OECO1,18041,13954],[SEP1-1e-8,15651,12705],[163.04,370778,71615],[OECO2,816,2572],
    [SEP2-1e-8,730,2531],[SEP2,87315,19780],[552.2,87315,19757],[554.7,87173,19734],
    [SECO_COMMAND,61300,14395],[SECO_MASS,61232,14382],[TLI,61151,13301],[TLI+2.5,61037,13250],
    [TLI_SHUTDOWN,2488,970],[TLI_SHUTDOWN+.2,2427,958],[TLI_END,2427,958]]){
    const {oxygen,fuel,residual,prop}=launchTanks(t)
    near(oxygen,o,.001);near(fuel,f,.001);near(oxygen+fuel-residual,prop,1e-7)
  }
  let prior=launchTanks(-6.4),m=Infinity
  for(let i=-64;i<=7000;i++){
    const t=i/10,at=launchTanks(t),run=vehicle(t)
    assert(run.mass<=m&&at.prop>=0&&at.prop<=run.capacity)
    if(t!==SEP1&&t!==SEP2)assert(at.fuel<=prior.fuel+1e-8&&at.oxygen<=prior.oxygen+1e-8)
    prior=at;m=run.mass
  }
})
test('nozzle sums, progressive ignition and individual cutoffs survive off-axis viewing',()=>{
  for(const t of [-6.4,-3.3,-3.15,-2.95,-2.5,0,120,135.2,135.4,135.8,136,162.2,162.32,163.8,165.4,166.2,
    CECO2,460.91,461.1,548.99,549,552.42,554.3,SECO_COMMAND,SECO_MASS,SECO,710,TLI+30,TLI_END]){
    const p=t<1?padPressure:0
    const f=launchPropulsion(t,p,PERFORMANCE),burn=stack(t,p),jets=exhaust(t,p)
    near(jets.force.reduce((a,b)=>a+b,0),burn.thrust-f.aux,1e-6)
    assert.equal(jets.force.filter(x=>x>0).length,burn.count)
    assert(jets.power.every(x=>x>=0&&x<=1))
  }
  for(const [a,b] of [[CECO1,135.88],[CECO2,461.02]]){
    const x=exhaust(a-.001,0),z=exhaust(b,0)
    let previous=x.power[0]
    for(let t=a;t<b;t+=.001){
      const p=exhaust(t,0).power
      assert(p[0]<=previous+1e-4)
      for(let i=1;i<5;i++)near(p[i],x.power[i],.02)
      previous=p[0]
    }
    near(z.power[0],0,1e-9)
  }
})
test('integrated thrust reproduces transient impulse independent of liquid accounting',()=>{
  const impulse=(a:number,b:number,engine:'inner'|'outer')=>{
    const n=4096,dt=(b-a)/n
    let f=0
    for(let i=0;i<n;i++)f+=vehicle(a+(i+.5)*dt)[engine]
    return f*dt
  }
  near(impulse(CECO1,135.88,'inner'),2659605,.5)
  near(impulse(OECO1,SEP1,'outer'),10612096,1)
  near(vehicle(CECO2+.3).inner/vehicle(CECO2).inner,.05,1e-6)
  near(impulse(OECO2,OECO2+.75,'outer'),581916,.2)
  near(impulse(552.2,554.7,'inner'),857243,.2)
  near(impulse(SECO_COMMAND,SECO,'inner'),188302,.15)
})
test('J-2 mixture and chemical mass balance at the AS-506 performance slices',()=>{
  for(const [t,force,ratio] of [[224.04,5141516,5.564],[CECO2,5124792,5.543],[461.64,4093107,5.543],
    [514.04,3082769,4.36],[544.04,3059402,4.29],[OECO2,2783479,4.29],[689.2,901223,4.932]]){
    const {thrust,flow}=vehicle(t),gas=combustion(t,flow)
    near(thrust,force,1)
    near(gas.ratio,ratio,.002)
    near(gas.oxygen+gas.fuel,flow,1e-7)
    assert(gas.equivalence>1&&gas.oxygenDemand>0&&gas.water<flow)
    if(t===689.2){near(gas.oxygen,178.24,.01);near(gas.fuel,36.14,.01)}
  }
  near(combustion(36,1).stoich,3.406,.002)
  near(combustion(224,1).stoich,7.936,.002)
})
for(const level of ['easy','medium','hard'] as const)test('continuous launch and handoff in '+level,()=>{
  const m=Mission.start('count',level)
  const s=m.s
  for(let k=0;k<46000&&s.time<PARK_INSERTION&&!s.failure;k++){
    if(s.hold||s.phase!=='count'&&s.phase!=='park'&&!s.order&&m.pending<=10)m.act()
    m.step(s.phase==='park'?PARK_INSERTION-s.time:1/60)
  }
  assert(!s.failure,s.failure)
  assert.equal(s.phase,'park')
  near(s.time,PARK_INSERTION,1e-5)
  assert(elements(EARTH,s.orbit).ecc<.00035)
  near(s.orbit.r,6562206.397335324,.005)
  near(s.orbit.u,1.815341789704069,.00001)
  near(s.orbit.v,7793.358480804482,.00001)
  near(s.orbit.theta,.4680188534724461,1e-9)
})


test('v1 resumes retain manual deviations and retry orders while adopting updated staging',()=>{
  const m=Mission.start('sic','medium','nz'),s=m.s
  const rows=[
    [83,2075383,6384515.317656981,402.1108538060933,695.8222303406233,.00588546477389227],
    [350,436270,6534615.803476826,237.54456836410898,4174.327767793293,.12077199550999794],
    [677.25,103455,6562130.079894073,3.826946100856303,7647.138642612086,.4301568178535477]
  ]
  for(const [t,capacity,r,u,v,theta] of rows){
    for(let k=0;k<22000&&s.time<t-1e-7;k++){
      if(!s.order&&m.pending<10)m.act()
      m.step(Math.min(1/60,t-s.time))
    }
    near(s.time,t,.00001)
    const old=structuredClone(s)
    old.telemetry.capacity=capacity
    old.orbit={r:r+7,u:u-.6,v:v+1,theta}
    if(old.phase==='sivb')old.target=699.54
    old.trim=-.37
    old.order=true
    migrateLaunch(old)
    near(old.orbit.r,s.orbit.r+7,.001)
    near(old.orbit.u,s.orbit.u-.6,1e-6)
    near(old.orbit.v,s.orbit.v+1,1e-6)
    near(old.orbit.theta,s.orbit.theta,1e-9)
    assert.equal(old.target,s.target)
    assert.equal(old.flag,'nz')
    assert(old.order&&old.level==='medium'&&old.trim===-.37)
    const migrated=structuredClone(old)
    migrateLaunch(old)
    assert.deepEqual(old,migrated)
  }
})


test('launch bus charge estimates distinguish ampere-minutes and ampere-hours',()=>{
  const {one,two,three,unit}=launchCells
  near(one.operations(-51).used,0,0)
  near(one.operations(SEP1).used,29.6/60,1e-9)
  near(one.instruments(SEP1).remaining,(640-90)/60,1e-9)
  near(two.main(55).current,36,1e-9)
  near(two.main(555).used,7.96,1e-9)
  assert(two.main(450).current>49&&two.main(450).current<57)
  near(two.instruments(SEP2).used,3.80,1e-9)
  near(two.recirculation1(SEP1).used,5.68,1e-9)
  near(two.recirculation2(SEP1).used,5.73,1e-9)
  near(three.aft2(560).current,19,1e-9)
  near(three.aft2(1300).current,0,1e-9)
  near(three.aft2(9600).current,70,1e-9)
  near(three.aft2(PARK_INSERTION).used,12.847,.001)
  near(unit.d10(35214).used,181.2,1e-9)
  near(unit.d30(35214).used,235.2,1e-9)
  near(unit.d40(35214).used,337.1,1e-9)
  for(const group of Object.values(launchCells))for(const cell of Object.values(group)){
    const end=cell(11723)
    assert(end.remaining>0)
    near(end.used+end.remaining,end.capacity,1e-9)
    near(cell(100).used,150*cell(100).current/3600,1e-10)
  }
})
test('S-IVB headspace and boiloff distinguish liquid inventory from delivered mass',()=>{
  const lead=launchTanks(SEP2),ignition=launchTanks(552.2),command=launchTanks(SECO_COMMAND)
  const coast=launchTanks(SECO_MASS),restarted=launchTanks(TLI),push=launchTanks(TLI_SHUTDOWN),end=launchTanks(TLI_END)
  const sum=(a:typeof coast)=>a.fuel+a.oxygen
  near(lead.fuel-ignition.fuel,23,1e-6)
  near(sum(command)-sum(coast),81,1e-6)
  near(coast.fuel-restarted.fuel,1081,1e-6)
  near(coast.fuel-restarted.fuel-(167-52),966,1e-6) // §7.5 estimate vs tables 20-5 and 20-7
  near(sum(coast)-sum(restarted),1162,1e-6)
  near(restarted.residual-coast.residual,59,1e-6)
  near(sum(restarted)-sum(push),70994,1e-6)
  near(sum(push)-sum(end),73,1e-6)
  near(restarted.prop-end.prop,70935,1e-6)
})
test('second ignition accounts for the commanded mixture shift without a mass discontinuity',()=>{
  near(combustion(TLI+5,200).ratio,4.5,1e-7)
  near(combustion(TLI+172,200).ratio,4.929,1e-7)
  let prior=launchTanks(SECO_COMMAND)
  for(let t=SECO_COMMAND+.1;t<TLI_END;t+=.1){
    const now=launchTanks(t)
    assert(now.fuel<=prior.fuel+1e-8&&now.oxygen<=prior.oxygen+1e-8&&now.residual>0)
    if(t>TLI&&t<TLI_SHUTDOWN+.2)assert(now.fuel<prior.fuel&&now.oxygen<prior.oxygen)
    near(now.fuel+now.oxygen-now.residual,now.prop,1e-7)
    prior=now
  }
})

