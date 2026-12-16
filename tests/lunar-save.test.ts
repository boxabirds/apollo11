import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {Mission} from '../src/flight/mission.ts'
import {migrateLunar} from '../src/flight/lunarSave.ts'
import {liftoffPhase,siteAngle} from '../src/flight/lunar.ts'
import {DEG} from '../src/flight/math.ts'
import {GET} from '../src/flight/transfer.ts'
import type {State} from '../src/flight/state.ts'
import {compass} from '../src/flight/terrain.ts'

const legacy=(s:State)=>{
  Reflect.deleteProperty(s.descent,'doiPitch')
  Reflect.deleteProperty(s.descent,'circularizePitch')
}
test('earlier flight saves can resume across lunar burn boundaries without losing the crew or controls',()=>{
  for(const p of ['orbit','undock','doi','low','brake','approach'] as const){
    const m=Mission.start(p,'easy','nz'),s=m.s
    if(p==='orbit'){m.act();m.expedite()}
    if(p==='undock')m.act()
    for(let i=0;i<203;i++)m.step(1/60)
    const q=structuredClone(s)
    legacy(s)
    s.orbit.v+=2
    s.descent.aimZ=2
    migrateLunar(s,Mission.start)
    assert(Math.hypot(s.orbit.r-q.orbit.r,(s.orbit.theta-q.orbit.theta)*q.orbit.r)<.001,p)
    assert(Math.hypot(s.orbit.u-q.orbit.u,s.orbit.v-q.orbit.v)<1e-7,p)
    assert.equal(s.time,q.time)
    assert.equal(s.flag,'nz')
    assert.equal(s.descent.aimZ,2)
    const a=structuredClone(s)
    migrateLunar(s,Mission.start)
    assert.deepEqual(s,a)
    m.expedite()
    assert.equal(s.failure,'')
  }
})
test('an older EVA resumes on the same ground and an airborne return keeps its separation',()=>{
  const m=Mission.start('eva','easy','nz'),s=m.s
  legacy(s)
  s.astronaut.sample=true
  s.descent.x=19
  migrateLunar(s,Mission.start)
  assert.equal(s.descent.x,19)
  // The phase follows the distance west, not the site frame's x.
  assert.equal(s.orbit.theta,siteAngle(s.time,compass(19,s.descent.z).west))
  assert(s.astronaut.sample)
  const flight=Mission.start('rendezvous','easy'),r=flight.s
  const error=4663.466389*DEG-liftoffPhase
  const columbia=r.encounter!.columbia
  const separation=columbia.theta-r.orbit.theta
  legacy(r)
  r.orbit.theta+=error
  columbia.theta+=error
  migrateLunar(r,Mission.start)
  assert(Math.abs(columbia.theta-r.orbit.theta-separation)<1e-10)
  flight.expedite()
  assert.equal(r.time,GET.csi)
})
