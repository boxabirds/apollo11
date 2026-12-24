import {armSkin,trunkGap} from '../src/world/armature.ts'
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Mission} from '../src/flight/mission.ts'
import {hatchDistance,neutral} from '../src/flight/state.ts'
import {panelReadings,inCabin} from '../src/world/cabin.ts'
import {loadPower} from '../src/flight/power.ts'
import {GET} from '../src/flight/transfer.ts'
import {earthAxes,groundTrack} from '../src/flight/geography.ts'
import {M,Y,V} from '../src/gpu/geometry.ts'
import {solvePose} from '../src/world/body.ts'
import {armFloor} from '../src/world/access.ts'
import {EARTH} from '../src/flight/dynamics.ts'

test('crossing and stopping on the access arm reaches the seated view',()=>{
  const m=new Mission('easy')
  const s=m.s
  for(let j=0;j<48;j++)m.step(1/60,{...neutral(),z:1})
  assert(s.armSpeed>1)
  for(let j=0;j<30;j++)m.step(1/60)
  assert.equal(s.armSpeed,0)
  m.act()
  for(let j=0;j<1300&&s.phase==='arm';j++)m.step(1/60)
  assert.equal(s.armPosition,hatchDistance)
  assert.equal(s.phase,'hatch')
  assert.equal(s.armSpeed,0)
  assert(inCabin(s,0))
  m.act()
  assert(!inCabin(s,0))
  assert(inCabin(s,2))
  assert.equal(s.phase,'ready')
})
test('couch restraint and foot contacts obey bone and hinge constraints',()=>{
  const floor=armFloor(18)
  for(let i=0;i<3;i++){
    const b=solvePose(M((i-1)*.61,0,0),{step:0,eva:false,move:0,seated:true,centerSeat:i===1},1)
    for(const limb of b.limbs){
      assert(limb.leg.end.distanceTo(limb.ankle)<.0001)
      assert.ok(Math.abs(limb.sole.elements[14]+.646)<.0001)
      assert.ok(Math.abs(limb.arm.lower.determinant()-1)<.0001)
    }
  }
  for(let x=16;x>2.08;x-=.023){
    const base=M(x,armFloor(x),0).multiply(Y(-Math.PI*.5))
    const b=solvePose(base,{step:0,eva:false,move:0,deck:true},0)
    assert.ok(armFloor(x)>=floor)
    for(const limb of b.limbs){
      const at=V().setFromMatrixPosition(limb.sole)
      assert.ok(Math.abs(at.y-armFloor(at.x))<.001)
      assert.ok(limb.leg.end.distanceTo(limb.ankle)<.0001)
    }
  }
})
test('no arm of a man in his couch lies inside his own trunk',()=>{
  // m, from the middle of the upper arm to the fingers: a sleeve presses into the side it lies against.
  const pressed=[.115,.075,.045,.01,0,0,0],at=(m:ReturnType<typeof M>)=>V().setFromMatrixPosition(m)
  for(const centerSeat of [false,true]){
    const b=solvePose(M(),{step:0,eva:false,move:0,seated:true,centerSeat},1),inside=b.chest.clone().invert()
    for(const l of b.limbs)armSkin(l.shoulder.clone().applyMatrix4(inside),at(l.arm.lower).applyMatrix4(inside),at(l.wrist).applyMatrix4(inside),inside.clone().multiply(l.glove))
      .forEach(({p,r},i)=>assert(r-trunkGap(p)<pressed[i],(centerSeat?'middle':'side')+' couch, part '+i+': '+(r-trunkGap(p)).toFixed(3)))
  }
})
test('scheduled hold updates the instruments without consuming reactants',()=>{
  const m=Mission.start('hatch','easy'),s=m.s,w=s.power
  const fuel=w.hydrogen
  const volts=w.main
  assert.equal(panelReadings(s).velocity,0)
  w.stacks[0]=false
  loadPower(w,s.time)
  assert(w.main<volts&&panelReadings(s).warnings.has('FC 1'))
  w.stacks.fill(false)
  loadPower(w,s.time)
  assert.equal(w.main,0)
  assert.equal(panelReadings(s).powered,0)
  assert.equal(fuel,w.hydrogen)
  m.act()
  m.act()
  assert.equal(m.s.phase,'ready')
  w.stacks.fill(true)
  loadPower(w,s.time)
  m.act()
  assert.equal(s.phase,'count')
  const demand=w.amps*w.main
  w.cabinLight=false
  loadPower(w,s.time)
  assert(Math.abs(demand-w.amps*w.main-54)<.0001)
  w.stacks.fill(false)
  s.time=GET.sm
  loadPower(w,s.time)
  assert(w.main>25&&panelReadings(s).powered)
})
test('a vertical climb stays on the fixed pad despite Earth rotation',()=>{
  const m=Mission.start('sic','easy')
  const start=groundTrack(m.s)
  for(let j=0;j<131;j++)m.step(.1)
  const end=groundTrack(m.s)
  assert.ok(Math.hypot(start.lon-end.lon,start.lat-end.lat)*EARTH.radius<3)
  const basis=earthAxes(start)
  for(let i=0;i<9;i+=3)assert.ok(Math.abs(Math.hypot(...basis.slice(i,i+3))-1)<.0001)
})

import {cabinSeats,columbiaClothes} from '../src/flight/clothing.ts'
test('equipment changes at insertion, injection, the two transfers and return',()=>{
  const all=(t:number)=>[0,1,2].map(i=>columbiaClothes(t,i as 0|1|2))
  for(const t of [-90,360,GET.tli,GET.extract,GET.undock,GET.dock])assert.ok(all(t).every(v=>v==='sealed'))
  assert.ok(all(26*60).every(v=>v==='open'))
  // The LMP's suit came off at about 7 h, the others' about an hour later (flight surgeon, 009:16).
  assert.deepEqual(all(5*3600),['sealed','sealed','sealed'])
  assert.deepEqual(all(6*3600+58*60),['open','open','open'])
  assert.deepEqual(all(7*3600+30*60),['open','coveralls','open'])
  assert.deepEqual(all(7*3600+55*60),['open','coveralls','open'])
  assert.deepEqual(all(8*3600+1),['coveralls','coveralls','coveralls'])
  for(const t of [GET.outboundFix,GET.loi,GET.tei,GET.inboundFix,GET.sm,GET.entry,GET.splash]){
    assert.ok(all(t).every(v=>v==='coveralls'))
  }
  const {s}=new Mission('easy')
  assert.equal(cabinSeats(s).pilot,false)
  s.time=GET.undock
  assert.deepEqual(cabinSeats(s),{solo:true,pilot:true})
  s.time=GET.entry
  assert.deepEqual(cabinSeats(s),{solo:false,pilot:true})
})
test('the computer shows the boost display only in boost and the splash fix under the parachutes',()=>{
  const {s}=new Mission('easy')
  const show=(phase:typeof s.phase)=>{s.phase=phase;return panelReadings(s).display}
  for(const phase of ['hatch','ready','count','park','outward','orbit','low','inward','entry','splash'] as const)assert.equal(show(phase),'blank',phase)
  for(const phase of ['sic','sii','sivb','tli'] as const)assert.equal(show(phase),'boost',phase)
  for(const phase of ['drogue','mains'] as const)assert.equal(show(phase),'position',phase)
})
test('both hand frames retain contact with the cabin controls while breathing',()=>{
  for(let t=0;t<9;t+=.07){
    const pose=solvePose(M(),{step:0,eva:false,move:0,seated:true},t)
    for(const {k,glove} of pose.limbs)
      assert.ok(V(0,-.089,.06).applyMatrix4(glove).distanceTo(V(-k*.247,.946,-.065))<.0001)
  }
})
