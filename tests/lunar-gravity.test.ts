import assert from 'node:assert/strict'
import {test} from 'node:test'
import {elements,MOON,speed} from '../src/flight/dynamics.ts'
import {PDI,SURFACE_V,pitchTable,powerTable,throttleBand} from '../src/flight/eagle.ts'
import {DEG} from '../src/flight/math.ts'
import {localDatum,lunarCoast,lunarPerturbation,siteDatum} from '../src/flight/lunarGravity.ts'
import {lunarHeight,lunarTrack} from '../src/flight/lunar.ts'
import {migrateLunar} from '../src/flight/lunarSave.ts'
import {Mission} from '../src/flight/mission.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {neutral} from '../src/flight/state.ts'
import {GET,LB} from '../src/flight/transfer.ts'

const near=(a:number,b:number,error:number)=>assert(Math.abs(a-b)<=error,`${a} vs ${b} ± ${error}`)
const ft=.3048

test('projected R2 force agrees with finite differences of the rotating potential',()=>{
  // Independently construct the direction cosines with rotations about
  // the lunar pole and orbital line of nodes. Angles increase westward.
  function potential(r:number,a:number,t:number){
    const {cos,sin}=Math,i=178.4394*DEG,node=167.5323*DEG
    const N=node-MOON.omega*(t-293677.9036804)
    const w=a+node-22.389592*DEG+MOON.omega*(293677.9036804-273347.93)
    const x=cos(w)*cos(N)-sin(w)*cos(i)*sin(N)
    const y=cos(w)*sin(N)+sin(w)*cos(i)*cos(N),z=sin(w)*sin(i)
    const b=1738090/r
    return MOON.mu/r*1e-4*(b*b*(-2.07108*(3*z*z-1)/2+.20716*3*(x*x-y*y))+
      b**3*(.21*z*(5*z*z-3)/2+.34*1.5*x*(5*z*z-1)))
  }
  for(const t of [GET.loi,GET.undock,GET.doi,GET.pdi]){
    for(const a of [-.3,.41,1.75,4.99]){
      const r=1852000,d=3,h=d/r,f=lunarPerturbation(r,a,t)
      near(f.radial,(potential(r+d,a,t)-potential(r-d,a,t))/(2*d),1e-12)
      near(f.forward,(potential(r,a+h,t)-potential(r,a-h,t))/(2*d),1e-12)
    }
  }
})

test('orbital shape evolves after circularisation without an impulse or a fuel debit',()=>{
  const m=Mission.start('orbit','easy'),s=m.s
  m.act();m.expedite()
  near(s.burn!.yaw!,0,1e-9)
  near(s.burn!.startAngle,180-Math.atan2(74.3,140.8)/DEG,.15)
  m.expedite()
  const prop=s.sps
  const end={...s.orbit},predict={...s.orbit},start=s.time
  lunarCoast(end,start,GET.doi,1)
  lunarCoast(predict,start,GET.doi,60)
  // Targeting uses a coarser 60-second mesh than the actual flight.
  near(Math.hypot(end.r-predict.r,(end.theta-predict.theta)*end.r),0,.055)
  const flown={...s.orbit}
  lunarCoast(flown,start,GET.doi)
  near(Math.hypot(end.r-flown.r,(end.theta-flown.theta)*end.r),0,.0015)
  lunarCoast(flown,GET.doi,start)
  near(Math.hypot(s.orbit.r-flown.r,(s.orbit.theta-flown.theta)*s.orbit.r),0,.0001)
  // Historical GSFC arc 4, revolutions 3 and 12. The measured orbit
  // becomes rounder in the 18 h span between the two epochs.
  for(const [time,high,low] of [[293677.90368,65.9885,54.0695],[357901.512,64.1394,56.1539]]){
    m.step(time-s.time)
    const q=elements(MOON,s.orbit)
    near((q.apo+MOON.radius-siteDatum)/1852,high,.8)
    near((q.peri+MOON.radius-siteDatum)/1852,low,.45)
    assert.equal(s.sps,prop)
  }
  m.expedite();m.act();m.step(3);m.act()
  assert.equal(s.phase,'doi')
  near(s.orbit.r,end.r,.002)
  near((s.orbit.theta-end.theta)*end.r,0,.004)
})

test('the DOI coast changes both apsides and delivers its own velocity to P63',()=>{
  const m=Mission.start('low','easy'),s=m.s
  const q=elements(MOON,s.orbit),initial={...s.orbit}
  near((q.apo+MOON.radius-siteDatum)/1852,58.14,.03)
  near((q.peri+MOON.radius-siteDatum)/1852,8.63,.03)
  lunarCoast(initial,s.time,GET.pdi,1)
  m.expedite()
  assert.equal(s.phase,'pdi')
  const p=elements(MOON,s.orbit)
  near((p.apo+MOON.radius-siteDatum)/1852,58.5,.23)
  near((p.peri+MOON.radius-siteDatum)/1852,7.8,.05)
  near(lunarHeight(s),PDI,.03)
  near(s.orbit.r-localDatum,lunarHeight(s),1e-9)
  near(speed(s.orbit)/ft,5564.9,2)
  near(s.orbit.u,initial.u,1e-6)
  near(s.orbit.v,initial.v,1e-6)
  const atGate=structuredClone(s.orbit)
  m.act()
  assert.deepEqual(s.orbit,atGate)
  assert(s.descent.braking)
})

test('trim changes the reached velocity and P63 retargets commands from that state',()=>{
  for(const x of [-1,1]){
    const m=Mission.start('capture','easy'),s=m.s
    const controls={...neutral(),x}
    while(s.phase==='capture'&&!s.failure)m.step(1/60,controls)
    assert.equal(s.phase,'orbit',s.failure)
    m.act();m.expedite();m.expedite();m.expedite()
    m.act();m.step(3);m.act();m.expedite();m.expedite()
    assert.equal(s.phase,'pdi',s.failure)
    assert(x*s.orbit.u>5)
    const reached={...s.orbit}
    m.act()
    assert.deepEqual(s.orbit,reached)
    const b=s.descent.braking!
    assert(Math.abs(b.pitch[2]-pitchTable[2])>1)
    for(let i=0;i<b.pitch.length;i++)near(b.pitch[i],pitchTable[i],[2,4,6].includes(i)?4:0)
    assert(b.power[1]!==powerTable[1])
    assert(b.power[1]>=throttleBand.minimum&&b.power[1]<=throttleBand.maximum)
    m.expedite()
    near(s.descent.h/ft,7129,.04)
    near(s.orbit.u/ft,-125,.001)
  }
})

test('rate selection and clock replay give the same ignition state as entering the chapter',()=>{
  const archive=new FlightArchive()
  for(const phase of ['loi','doi','pdi'] as const){
    const s=Mission.start(phase,'easy','nz').s
    const run=archive.seek(s.time,'easy','nz',5000)
    let next=run.next()
    while(!next.done)next=run.next()
    const replay=next.value
    assert.equal(replay.phase,phase)
    near(replay.orbit.r,s.orbit.r,.002)
    near((replay.orbit.theta-s.orbit.theta)*s.orbit.r,0,.003)
    near(speed(replay.orbit),speed(s.orbit),.000005)
    near(replay.telemetry.prop/LB,s.telemetry.prop/LB,.001)
    near(lunarTrack(replay).lon,lunarTrack(s).lon,1e-8)
  }
  const m=Mission.start('low','easy'),start=m.s.time
  const p={...m.s.orbit}
  m.rate=50
  for(let n=0;n<240;n++)m.advance(1/60,neutral())
  near(m.s.time,start+200,1e-6)
  lunarCoast(p,start,m.s.time)
  near(p.r,m.s.orbit.r,.001)
  near((p.theta-m.s.orbit.theta)*p.r,0,.001)
})

test('pre-R2 saves preserve an active manual landing and migrate each flight state only once',()=>{
  const s=Mission.start('final','hard','nz').s
  const d=s.descent
  d.aimX=-12;d.aimZ=4;d.manual=true
  const v=s.orbit.v-SURFACE_V,h=lunarHeight(s)
  // Previous saves store final over the mean radius, with westward
  // inertial speed referred to that older rotating surface.
  s.orbit.r+=MOON.radius-localDatum
  s.orbit.v+=MOON.omega*(localDatum-MOON.radius)
  Reflect.deleteProperty(d,'gravityModel')
  Reflect.deleteProperty(d,'braking')
  const mass=s.telemetry.mass,t=s.time
  const restore=()=>migrateLunar(s,()=>{throw Error('active controls were discarded')})
  restore()
  near(s.orbit.v-SURFACE_V,v,1e-9)
  near(lunarHeight(s),h,1e-9)
  assert.equal(s.telemetry.mass,mass)
  assert.equal(s.time,t)
  assert(s.descent.manual&&d.aimX===-12&&d.aimZ===4)
  const once=structuredClone(s)
  restore()
  assert.deepEqual(s,once)
})
