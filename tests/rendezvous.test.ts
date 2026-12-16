import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {elements,MOON,speed} from '../src/flight/dynamics.ts'
import {jetIsp,jetThrust,reach} from '../src/flight/docking.ts'
import {G0,DEG} from '../src/flight/math.ts'
import {GET,LB} from '../src/flight/transfer.ts'
import {releaseTime,relativePosition,planEncounter,driftAfterRelease,trimFlow} from '../src/flight/rendezvous.ts'
import {discardedRing,ships} from '../src/world/vehicles.ts'
import {V} from '../src/gpu/geometry.ts'
import g from '../src/data/spacecraft.json'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(a:number,b:number,tol=1e-5)=>assert(Math.abs(a-b)<tol, a+' expected '+b+' ± '+tol)

test('APS insertion and a finite rendezvous with an independently propagated target',()=>{
  const m=Mission.start('rendezvous','easy'),s=m.s
  near(s.time-GET.liftoff,434.9,.15)
  near((s.orbit.r-MOON.radius)/1852,10,.1)
  near(speed(s.orbit)/.3048,5537.9,4)
  const orbit=elements(MOON,s.orbit)
  near(orbit.apo/1852,48,.5);near(orbit.peri/1852,9.1,.5)
  const {columbia,pulses}=s.encounter!
  const start=relativePosition(s.orbit,columbia)
  assert(start.range>400000&&start.range<500000)
  assert.equal(pulses.length,9)
  for(const [i,dv,duration] of [[0,51.5,47],[1,19.9,17.8],[2,25.3,22.7],[3,1,.9],[4,1.5,1.4]]){
    const p=pulses[i]
    near(p.dv/.3048,dv,.1)
    near(p.end-p.begin,duration,.4)
  }
  near(pulses.slice(5).reduce((sum,p)=>sum+p.dv/.3048,0),31.4)
  near(pulses.slice(5).reduce((sum,p)=>sum+p.end-p.begin,0),28.4,.4)
  const before=s.rcs,mass=s.telemetry.mass
  m.expedite()
  near(s.time,GET.csi)
  near((before-s.rcs)/LB,47.1,.01)
  near(s.telemetry.mass/LB,5881.5,.1)
  const atIgnition=s.rcs,v=s.orbit.v
  m.step(1)
  assert.equal(s.telemetry.count,2)
  near(atIgnition-s.rcs,2*jetThrust/(G0*jetIsp)+trimFlow)
  near(s.orbit.v-v,.33,.02)
  m.expedite();m.expedite()
  near(s.time,GET.tpi)
  const tpi=relativePosition(s.orbit,columbia)
  assert(tpi.range>50000&&tpi.range<65000)
  near(tpi.elevation/DEG,27,2)
  const first=m.views[0]
  m.advanceView(first.time)
  near(s.time,first.time)
  m.expedite()
  const braking=m.views.find(v=>v.label==='Final braking')!
  m.advanceView(braking.time)
  const nearCM=relativePosition(s.orbit,columbia)
  assert(nearCM.range<35&&nearCM.closing>1)
  m.expedite()
  const goal=relativePosition(s.orbit,columbia)
  near(s.time,GET.station)
  near(goal.closing,0,.001)
  near(goal.range,23.205,.05)
  near(mass-s.telemetry.mass,before-s.rcs)
  const q=elements(MOON,s.orbit)
  near(q.apo/1852,63,.2)
  near(q.peri/1852,56.5,.4)
})
test('course solution changes with insertion error and cannot recover an arbitrary orbit',()=>{
  const m=Mission.start('rendezvous','easy'),s=m.s
  const imperfect=planEncounter({...s.orbit,v:s.orbit.v+.2},s.telemetry.mass,s.time)
  assert(imperfect)
  assert(Math.abs(imperfect.pulses[0].heading-s.encounter!.pulses[0].heading)>.05)
  assert(Math.abs(imperfect.pulses[1].dv-s.encounter!.pulses[1].dv)>.5)
  assert.equal(planEncounter({...s.orbit,v:s.orbit.v+20},s.telemetry.mass,s.time),null)
})
test('coast shortcuts and fine steps agree through the switch to manual translation',()=>{
  const m=Mission.start('rendezvous','easy'),s=m.s
  const slow=structuredClone(s)
  while(s.phase==='rendezvous'&&!s.failure)m.expedite()
  assert.equal(s.phase,'dock')
  m.s=slow
  for(let j=0;j<130000&&slow.phase==='rendezvous'&&!slow.failure;j++)m.step(.113)
  assert.equal(slow.phase,'dock',slow.failure)
  near(s.rcs,slow.rcs)
  near(s.orbit.r,slow.orbit.r,.001)
  near(s.orbit.theta,slow.orbit.theta)
})
test('capture yaw damps before latching. The collar stays on Eagle during jettison',()=>{
  const m=Mission.start('dock','easy'),s=m.s
  m.act()
  for(let i=0;i<10000&&s.docking.contactAge<0;i++)m.step(1/60)
  near(s.time,GET.dock,.1)
  m.step(2.9)
  near(V(0,1,0).transformDirection(ships(s).lm).angleTo(V(0,-1,0).transformDirection(ships(s).cm)),0,.0001)
  m.step(1.1)
  let q=ships(s)
  const yaw=V(0,1,0).transformDirection(q.lm).angleTo(V(0,-1,0).transformDirection(q.cm))
  near(yaw/DEG,15,.05)
  m.expedite()
  assert.equal(s.phase,'link')
  q=ships(s)
  near(V().applyMatrix4(q.lm).distanceTo(V().applyMatrix4(q.cm)),reach)
  m.act()
  near(s.time,GET.discard)
  const rcs=s.smRcs,sps=s.sps
  near(s.telemetry.mass/LB,37100.5)
  m.step(10)
  q=ships(s)
  near(q.gap,driftAfterRelease(10))
  near(q.gap,7,.08)
  near(V(0,g.commandRing,0).applyMatrix4(discardedRing(q.lm)).distanceTo(V(0,g.landerRing,0).applyMatrix4(q.lm)),0)
  m.expedite()
  near(s.age,releaseTime)
  m.act()
  near(s.time,GET.tei)
  assert.equal(s.phase,'depart')
  near(sps,s.sps)
  near(rcs-s.smRcs,34.02,.1) // clearance and a further five hours of attitude control
})
