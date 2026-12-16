import assert from 'node:assert/strict'
import test from 'node:test'
import {Mission} from '../src/flight/mission.ts'
import {assistedCap,closingTarget,contactLimit,jetIsp,jetThrust,translate} from '../src/flight/docking.ts'
import {G0} from '../src/flight/math.ts'
import {neutral,type Difficulty} from '../src/flight/state.ts'

const close={...neutral(),z:1},brake={...neutral(),z:-1}
function aligned(phase:'dock'|'transpose',level:Difficulty) {
  const m=Mission.start(phase,level,'us')
  Object.assign(m.s.docking,{roll:0,x:0,y:0,dx:0,dy:0,range:18})
  return m.s
}
test('the 5.48 m manual transposition approach retains full braking after a long Close',()=>{
  const m=Mission.start('transpose','easy','us')
  const s=m.s,d=s.docking
  for(let i=0;i<10000&&d.roll>0;i++)m.step(1/60)
  for(let i=0;i<4500&&d.range>5.48;i++)m.step(1/60,close)
  assert.ok(d.range>5.46&&d.range<=5.48)
  assert.equal(d.closing,.58)
  assert.equal(d.az,0)
  const mass=s.telemetry.mass
  m.step(1/60,brake)
  assert.equal(d.az,-4*jetThrust/mass)
  assert.ok(d.closing<.579)
  for(let i=1;i<120;i++)m.step(1/60,brake)
  assert.ok(Math.abs(d.closing-.4563)<.0002)
  for(let i=0;i<500&&d.closing>0;i++)m.step(1/60,brake)
  assert.ok(d.closing<=0&&d.range>2.73&&d.range<2.78)
  assert.equal(s.failure,'')
})

for(const phase of ['transpose','dock'] as const){
  test(phase+' target range, closing speed and axial controller agree',()=>{
    const s=aligned(phase,'easy'),d=s.docking
    const long=phase==='transpose'?.12945:.194
    for(const [range,x,y,want] of [[5.26,0,0,long],[1,.15,0,.06948],[1,.5,.4,-.04],
      [.15,.11,0,.03633],[.15,.08,.09,-.04],[.001,0,0,.030519]]){
      Object.assign(d,{range,x,y,dx:0,dy:0,auto:true,closing:want-.00025})
      assert(Math.abs(closingTarget(s)-want)<1e-9)
      assert(want<contactLimit)
      assert.equal(translate(s,neutral(),1/240,()=>{}),'')
      assert(Math.abs(d.az-.0004)<1e-9)
    }
  })
  for(const level of ['easy','medium'] as const){
    test(phase+' '+level+' never overrides a reverse request, even with old speed errors or off axis',()=>{
      const s=aligned(phase,level)
      for(const speed of [.5800000000000016,.58,.61,0,-.036]){
        for(const x of [0,4]){
          Object.assign(s.docking,{closing:speed,range:5.48,x,auto:true})
          const mass=s.telemetry.mass
          assert.equal(translate(s,brake,1/60,()=>{}),'')
          assert.equal(s.docking.auto,false)
          assert.equal(s.docking.az,-4*jetThrust/mass)
          assert.ok(Math.abs(s.docking.closing-(speed-4*jetThrust/mass/60))<1e-12)
        }
      }
    })
    test(phase+' '+level+' held Close consumes no axial propellant at the cap and captures at safe speed',()=>{
      const s=aligned(phase,level)
      for(const dt of [1/30,1/60,1/120]){
        const state=structuredClone(s)
        const d=state.docking
        let coast=0
        for(let i=0;i<60/dt&&d.contactAge<0;i++){
          const mass=state.telemetry.mass,v=d.closing
          assert.equal(translate(state,close,dt,()=>{}),'')
          assert.ok(d.closing<=assistedCap+1e-14)
          if(d.contactAge<0){
            const spent=mass*Math.abs(d.closing-v)/(jetIsp*G0)
            assert.ok(Math.abs((mass-state.telemetry.mass)-spent)<4e-12)
            if(v===assistedCap&&d.range>5){
              assert.equal(state.telemetry.mass,mass)
              assert.equal(d.az,0)
              coast++
            }
          }
        }
        assert.ok(coast>2/dt)
        assert.equal(d.contactAge,0)
        assert.ok(state.stats.dockRate>0&&state.stats.dockRate<.077)
      }
    })
  }
  test(phase+' Hard remains unrestricted and overspeed impact fails',()=>{
    const state=aligned(phase,'hard')
    state.docking.closing=.58
    state.docking.range=.4
    assert.equal(translate(state,close,1/60,()=>{}),'')
    assert.ok(state.docking.closing>.58)
    let result=''
    for(let i=0;i<60&&!result;i++)result=translate(state,close,1/60,()=>{})
    assert.match(result,/impact/)
  })
}
