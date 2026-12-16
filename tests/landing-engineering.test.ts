import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {neutral} from '../src/flight/state.ts'
import {Mission} from '../src/flight/mission.ts'
import {GET,LB} from '../src/flight/transfer.ts'
import {DPS,APS,hoverThrottle,landingYaw,SURFACE_V} from '../src/flight/eagle.ts'
import {MOON,MOON_G,speed} from '../src/flight/dynamics.ts'
import {siteAngle,lunarHeight} from '../src/flight/lunar.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {firstContact,driftLimit,maxSink,impact} from '../src/flight/landing.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {lmReadings} from '../src/world/lmCabin.ts'
import {M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {bendProbe} from '../src/world/lander.ts'
import g from '../src/data/spacecraft.json'

const bin=readFileSync('public/assets/world/tranquility.bin')
setTerrain(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength) as ArrayBuffer)
const foot=.3048
const near=(a:number,b:number,tolerance=1e-6)=>assert(Math.abs(a-b)<=tolerance,`${a} vs ${b} ± ${tolerance}`)

test('queued and delayed descent orders produce the same integrated DOI and PDI',()=>{
  for(const queued of [true,false]){
    const m=Mission.start('undock','easy'),s=m.s
    m.proceed()
    if(queued){
      m.step(1.7)
      m.proceed()
      m.expedite()
    }else{
      m.expedite()
      const t=s.time
      for(let n=0;n<240;n++)m.advance(1/60,neutral())
      near(s.time,t)
      m.proceed()
    }
    m.expedite()
    assert.equal(s.phase,'doi')
    near(s.time,GET.doi)
    const b=s.burn!,e=s.telemetry
    assert(b.turnover!>14&&b.turnover!<16)
    near(e.mass/LB,33669.6,.02)
    const fuel=e.prop
    let dv=0
    for(let n=0;n<1800;n++){
      const prev=e.mass,prop=e.prop
      m.step(1/60)
      if(n===300)near(e.thrust/DPS.thrust,.13)
      if(n===1300)near(e.thrust/DPS.thrust,.4)
      dv+=2*(prop-e.prop)*G0*b.isp/(prev+e.mass)
    }
    assert.equal(s.phase,'low')
    near(dv/foot,76.4,.06)
    near(e.mass/LB,33401.6,.05) // Report A-I rounds to the nearest 0.1 lb.
    near((fuel-e.prop)/LB,265.7,.05)
    m.expedite()
    near(lunarHeight(s)/foot,49376,.1)
    near(speed(s.orbit)/foot,5564.9,10)
    const atRest=structuredClone(s)
    for(let n=0;n<600;n++)m.advance(1/60,neutral())
    assert.deepEqual(s,atRest)
    m.proceed()
    near(e.prop,atRest.telemetry.prop)
    near(e.mass,atRest.telemetry.mass)
  }
})

test('power programme, measured terrain, contact indicators and fuel ledger agree',()=>{
  const m=Mission.start('pdi','easy'),s=m.s
  const d=s.descent
  const startJets=s.rcs
  m.proceed()
  m.step(.5)
  near(d.throttle,.13*.25/.45)
  m.retry()
  assert.equal(m.s.time,GET.pdi)
  const q=m.s
  for(let j=0;j<26*60;j++)m.step(1/60)
  near(q.descent.throttle,.13)
  for(let j=0;j<60;j++)m.step(1/60)
  while(q.time<GET.pdi+385.9)m.step(1/60)
  near(q.descent.throttle,1)
  m.expedite()
  near(q.descent.h/foot,7129,1)
  near(q.orbit.u/foot,-125,.1)
  let previous=q.descent.h
  while(q.phase==='approach'&&!q.failure){
    m.step(1/60)
    if(previous<410)assert(Math.abs(q.descent.h-previous)<.5)
    previous=q.descent.h
  }
  assert(q.hold)
  for(let j=0;j<120;j++)m.advance(1/60,neutral())
  // Takeover, attitude hold at 102:43:13.
  near(q.time,GET.pdi+608)
  m.proceed()
  let contactTime=0
  while(q.phase==='final'&&!q.failure){
    m.step(1/60)
    if(q.phase==='final'&&q.descent.probe&&!contactTime){
      assert(lmReadings(q).contact)
      contactTime=q.time
      assert(q.descent.h>.75&&q.telemetry.thrust>1e4)
    }
  }
  assert.equal(q.phase,'landed')
  near(q.stats.touchdown,369939.9,.32)
  near(q.stats.landingV,-1.7*foot,.02)
  // "Approximately 2.1 ft/sec to the crew's left" (report §5.4).
  near(q.stats.landingH,2.1*foot,.05)
  assert(q.stats.touchdown-contactTime>1.5&&q.stats.touchdown-contactTime<4)
  near(q.telemetry.mass/LB,16153.2,5)
  near((DPS.fuel-q.stats.fuel)/LB,17414,6)
  near((startJets-q.rcs)/LB,95,.5)
  assert(q.descent.impact)
  assert(q.descent.impact.sink>.02&&q.descent.impact.sink<.0762)
  assert(q.descent.impact.stroke<.0254)
  assert.equal(q.telemetry.thrust+q.telemetry.flow+q.telemetry.count,0)
  const calls=q.log.filter(x=>['sixty','thirty'].includes(x.line))
  assert.deepEqual(calls.map(c=>c.line),['sixty','thirty'])
  near(calls[1].time-calls[0].time,30,.5)
})

test('probe closures and pad contacts match the rendered transforms over tilted relief',()=>{
  for(const d of [{x:0,z:0,tilt:0,roll:0},{x:-175,z:45,tilt:4.2,roll:-6},{x:37,z:-133,tilt:-11,roll:0}]){
    const frame=M(d.x,0,d.z).multiply(Z(-d.x/MOON.radius)).multiply(X(d.z/MOON.radius))
      .multiply(Z(d.tilt*DEG)).multiply(X(d.roll*DEG)).multiply(Y(landingYaw))
    const hit=firstContact(d)
    const pads:number[]=[],tips:number[]=[]
    for(let k=0;k<4;k++){
      const leg=frame.clone().multiply(Y(k*Math.PI/2))
      const gap=(v:ReturnType<typeof V>)=>ground(v.x,v.z)-v.y
      for(const [x,z] of [[0,0],[.289,0],[0,.289],[-.289,0],[0,-.289]]){
        pads.push(gap(V(x,.002,g.socket[1]+z).applyMatrix4(leg)))
      }
      if(!k)continue
      const mount=leg.multiply(M(0,.115,g.socket[1]+.429))
      const tip=V(0,-g.probeDrop,.054)
      const target=gap(tip.clone().applyMatrix4(mount))
      tips.push(target)
      const raised=M(0,target+.01,0).multiply(mount)
      assert.equal(bendProbe(raised),0)
      const lower=M(0,target-.34,0).multiply(mount)
      const bend=bendProbe(lower)
      assert(bend>0)
      near(gap(tip.applyMatrix4(lower.multiply(X(-bend)))),0,.006)
    }
    near(hit.padY,Math.max(...pads))
    near(hit.tipY,Math.max(...tips))
    assert.equal(hit.tip,tips.indexOf(Math.max(...tips))+1)
  }
})

test('impact energy closes across soil compaction and both primary honeycomb plateaux',()=>{
  const m=16153.2*LB/4
  let last=0
  for(const sink of [.1,.518,1,2.1,2.6,maxSink]){
    const q=impact(m*4,sink)
    const soilWork=.5*350254*q.sink**2
    const cartridgeWork=20017*Math.min(.254,q.stroke)+42358*Math.max(0,q.stroke-.254)
    near(soilWork+cartridgeWork,.5*m*sink*sink+m*MOON_G*q.drop,.000001)
    assert(q.drop>last&&!q.exhausted)
    last=q.drop
  }
  assert(impact(m*4,maxSink).stroke>.254)
  assert(impact(m*4,7).exhausted)
})

test('a hard vertical arrival narrows the drift envelope, and empty tanks stop producing thrust',()=>{
  near(driftLimit(-7*foot),4*foot)
  near(driftLimit(-8.5*foot),2*foot)
  near(driftLimit(-maxSink),0)
  const m=Mission.start('final','hard')
  const initial=structuredClone(m.s)
  for(const [sink,drift,reason] of [[9,.35,''],[9,.7,'sideways'],[10.1,.04,'vertical']] as const){
    m.s=structuredClone(initial)
    const s=m.s,d=s.descent
    const thrust=hoverThrottle(s.telemetry.mass)
    Object.assign(d,{x:0,z:0,h:.001,throttle:thrust,tilt:0,roll:0,tiltTarget:0,rollTarget:0,powerTarget:thrust})
    s.orbit.r=s.orbit.r-lunarHeight(s)+firstContact(d).padY+.001
    s.orbit.u=-sink*foot
    s.orbit.v=SURFACE_V+drift
    m.act()
    m.step(1/60)
    if(reason)assert(s.failure.includes(reason))
    else assert.equal(s.phase,'landed')
  }
  m.s=initial
  m.act()
  const e=m.s.telemetry
  e.prop=.01
  m.step(1/60)
  near(e.prop,0)
  const u=m.s.orbit.u
  m.step(1/60)
  near(e.thrust+e.flow+e.count+m.s.descent.throttle,0)
  near(m.s.orbit.u-u,-MOON_G/60,.0001)
})

test('surface rotation, ascent mass, effective impulse and encounter remain continuous',()=>{
  const m=Mission.start('return','easy'),s=m.s
  const before=structuredClone(s)
  m.proceed()
  m.expedite()
  const queued=structuredClone(m.s)
  m.s=before
  m.act()
  assert.equal(m.s.phase,'rise')
  near(m.s.orbit.theta,queued.orbit.theta,1e-7)
  near(m.s.orbit.theta,siteAngle(GET.liftoff,m.s.descent.x),1e-7)
  const e=m.s.telemetry
  const expected=e.prop
  while(m.pending>1/60+1e-9&&!m.s.failure)m.step(1/60)
  near((expected-e.prop)/LB,4836,.3)
  near(e.prop/LB,295,.3)
  m.step(1/60)
  const r=m.s
  assert.equal(r.phase,'rendezvous')
  near(r.time-GET.liftoff,434.88,.01)
  near(e.mass/LB,5928.6,.02)
  near(APS.isp*G0*Math.log(APS.initial/e.mass)/foot,6070.1,6)
  near(speed(r.orbit)/foot,5537.9,3.5)
  while(r.phase==='rendezvous'&&!r.failure)m.expedite()
  m.act()
  m.expedite()
  assert.equal(r.phase,'link')
  // Table A-I, less the thrust that Eagle kept on after contact (§5.7).
  near(e.mass/LB-36847.4,5738-5.2,1)
})
