import {gripSeat} from '../src/world/glove.ts'
import {gripOn} from '../src/world/handLoad.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {M,V} from '../src/gpu/geometry.ts'
import {block,locate,pill,proximity} from '../src/world/contactGeometry.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {ReachMotor} from '../src/world/reachMotor.ts'

const dt=1/60
const handle={point:V(0,0,0),axis:V(1),half:.118,radius:.012}
const at=M(0,1,.47)
test('choose a free part of a handle, then follow the pickup if it moves before the grasp',async()=>{
  await ready()
  for(const sign of [1,-1]){
    const motor=new ReachMotor()
    const hand=V(0,1,0)
    const wall=locate(block(.11,.12,.05,M(-sign*.075,1,.46)))
    let closed=false
    for(let i=0;i<89;i++){
      const shift=Math.min(1,i/20)*.062
      const current=M(0,1+shift,.47)
      const command=motor.step(dt,hand,{current,handle,barriers:[wall]},rigidContact)
      assert.ok(command.point.distanceTo(hand)<=1.72*dt)
      hand.copy(command.point)
      assert.ok(!rigidContact(locate(pill(.036,0,M().setPosition(hand))),wall))
      if(command.curl>.78){
        assert.ok(hand.x*sign>.07&&hand.x*sign<=handle.half+.0001)
        assert.ok(Math.abs(hand.y-1.062)<.001&&Math.abs(hand.z-.47)<.001)
        closed=true
      }
    }
    assert.ok(closed)
  }
})
test('an unyielding barrier stops closure and the hand goes round a shorter one',async()=>{
  await ready()
  for(const size of [.095,2]){
    const motor=new ReachMotor(),hand=V(0,1,0)
    const barrier=locate(block(size,size,.009,M(0,1,.22)))
    const part={current:at,handle:{...handle,half:0},barriers:[barrier]}
    let curl=0
    for(let i=0;i<102;i++){
      const command=motor.step(dt,hand,part,rigidContact)
      hand.copy(command.point)
      assert.ok(proximity(hand,barrier,V())>.0359)
      curl=command.curl
    }
    if(size>1)assert.ok(hand.z<.18&&curl<.3)
    else assert.ok(hand.distanceTo(V(0,1,.47))<.001&&curl>.98)
  }
})
test('drive from the actual handle, limit strain at a jam, and stop driving a lost grasp',()=>{
  const motor=new ReachMotor(),hand=V(0,1,.47)
  const grip={current:at,handle,goal:M(0,1.71,.47)}
  for(let i=0;i<49;i++){
    const command=motor.step(dt,hand,{...grip,held:i>=11&&i<32})
    hand.copy(command.point)
    if(i<11)assert.equal(hand.y,1)
    if(i>20&&i<32)assert.ok(hand.y>1.006)
    assert.ok(hand.y<=1.022)
  }
  assert.ok(hand.distanceTo(V(0,1,.47))<.001)
})

test('a pinch must oppose both pads on the material, including the end of a short tab',()=>{
  const pose=M(),point=V(...gripSeat(true))
  for(const k of [-1,1]){
    const hand={glove:pose,wrist:pose,k,curl:1,radius:.006,pinch:true}
    const handle={point,axis:V(1),radius:.006,half:0,span:.015}
    assert.ok(gripOn(hand,pose,handle))
    assert.ok(!gripOn({...hand,curl:.87},pose,handle),'thumb still off the tab')
    assert.ok(!gripOn(hand,M(-k*.017),{...handle,span:.001}),'the extended axis is not a bar')
  }
})

test('a joint established away from the centre must not acquire the handle offset twice',()=>{
  for(const x of [-.09,-.034,.027,.108]){
    const motor=new ReachMotor(),hand=V(x,1,.47)
    const point=motor.step(dt,hand,{current:at,handle}).local
    assert.equal(point.x,x)
    for(let i=0;i<120;i++){
      const next=motor.step(dt,hand,{current:at,goal:at,held:true,handle:{...handle,point,half:0}})
      assert.ok(next.local.distanceTo(point)<1e-9)
      hand.copy(next.point)
    }
    assert.ok(hand.distanceTo(V(x,1,.47))<1e-6)
  }
})
