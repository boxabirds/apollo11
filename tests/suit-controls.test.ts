import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {suitControls,walkDevice} from '../src/flight/suitControls.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {EVA_LOPE} from '../src/flight/locomotion.ts'
import {stance} from '../src/flight/steps.ts'
import {walk} from '../src/flight/eva.ts'
import {FlightRecording} from '../src/flight/recording.ts'
import {neutral} from '../src/flight/state.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const seed=Mission.start('eva','easy').s
const dt=1/60
const keys=(...names:string[])=>suitControls(new Set(names),{x:0,z:0},false)
function placed(heading=0){
  const m=new Mission('easy'),s=m.s=structuredClone(seed)
  s.age=114
  s.running=true;s.hold=false
  const x=22,z=-15
  Object.assign(s.astronaut,{x,z,heading,ladder:1,exitTime:120,pilotAt:-1,printAt:1,feet:stance({x,z,yaw:heading})})
  return m
}
test('the actual walk integration follows the body in every quadrant',()=>{
  for(const yaw of [0,.36,-1.87,2.41,-3.97]){
    for(const [key,forward,left] of [['w',.56,0],['s',-.42,0],['q',0,.42],['e',0,-.42],['w shift',EVA_LOPE,0]] as const){
      const m=placed(yaw),s=m.s,a=s.astronaut
      const input=keys(...key.split(' '))
      for(let i=0;i<140;i++){s.age+=dt;walk(s,input,dt,m.call)}
      assert.equal(a.heading,yaw)
      const c=Math.cos(yaw),k=Math.sin(yaw)
      assert(Math.abs(a.dx*k+a.dz*c-forward)<1e-6,key+' forward component')
      assert(Math.abs(a.dx*c-a.dz*k-left)<1e-6,key+' lateral component')
      assert(a.prints.length>0)
    }
  }
})
test('turning pivots on the spot and the shifted keys are lateral steps',()=>{
  for(const [steer,strafe,sign] of [['a','q',1],['d','e',-1]] as const){
    const m=placed(.68),s=m.s,a=s.astronaut
    const original={...a}
    assert.deepEqual(keys(steer,'shift'),keys(strafe))
    for(let i=0;i<60;i++){s.age+=dt;walk(s,keys(steer),dt,m.call)}
    assert.equal(a.x,original.x);assert.equal(a.z,original.z)
    assert(sign*(a.heading-original.heading)>1)
  }
  assert.equal(keys('shift','s').run,false)
  assert.equal(keys('shift','e').run,false)
  assert.equal(keys('j').jump,true)
  assert.equal(keys('enter').jump,false)
  assert.equal(suitControls(new Set(),{x:.54,z:-1},false).turn,-.54)
  assert(suitControls(new Set(),{x:.54,z:-1},false).run)
})
test('rewind reconstructs actual manual turns, footprints and a jump, including fractional frames',()=>{
  const m=placed(.19),rec=new FlightRecording()
  const start=structuredClone(m.s)
  let half=start,jump=start
  for(let i=0;i<20*60;i++){
    const input=i<220?keys('w'):i<285?keys('d'):i<620?keys('e'):i===622?keys('j'):i<730?keys():keys('s')
    rec.advance(m,dt,input)
    if(i===599)half=structuredClone(m.s)
    if(i===664)jump=structuredClone(m.s)
  }
  const end=structuredClone(m.s)
  assert(jump.astronaut.h>.06)
  assert(half.astronaut.prints.length>2)
  assert(end.astronaut.prints.length>half.astronaut.prints.length)
  assert(Math.abs(rec.duration-20)<1e-8)
  const rewind=rec.select(m,-10)!.s
  assert.deepEqual(rewind,half)
  rewind.astronaut.prints[0].x=1000
  assert.deepEqual(rec.select(m,65/60)!.s,jump)
  assert.deepEqual(rec.select(m,-65/60)!.s,half)
  assert.deepEqual(rec.select(m,-10)!.s,start)
  assert.deepEqual(rec.select(m,20)!.s,end)
  assert.deepEqual(m.s,end)
  assert.equal(rec.select(m,2),undefined)
  rec.advance(m,dt,neutral())
  assert.equal(rec.duration,dt)
})

test('a live rewind retains fractional solver time, speed changes and retry on return',()=>{
  const m=placed(),rec=new FlightRecording()
  const input=keys('w')
  m.rate=1
  for(let i=0;i<301;i++)rec.advance(m,1/59,input)
  const then=structuredClone(m.s),residual=m.accum
  assert(Math.abs(residual)>1e-5)
  rec.advance(m,1/59,input)
  const next=structuredClone(m.s)
  m.rate=2
  for(let i=0;i<117;i++)rec.advance(m,1/59,input)
  const copy=rec.select(m,-2)!
  assert.equal(copy.rate,1)
  assert.equal(copy.accum,residual)
  assert.deepEqual(copy.s,then)
  const replay=Object.assign(new Mission('easy'),copy)
  replay.advance(1/59,input)
  assert.deepEqual(replay.s,next)
  assert.deepEqual(replay.checkpoint,then)
  const back=rec.select(replay,2)!
  assert.deepEqual(back.s,m.s)
  assert.deepEqual(back.checkpoint,m.checkpoint)
  assert.equal(back.rate,m.rate)
  assert.equal(back.accum,m.accum)
})
test('with a mouse, A and D sidestep and the mouse turns. With the keyboard alone, A and D turn and Q and E sidestep',()=>{
  const mouse=(names:string[],turn=0)=>suitControls(new Set(names),{x:0,z:0},false,'mouse',turn)
  for(const [side,step] of [['a','q'],['d','e']])assert.deepEqual(mouse([side]),keys(step),side+' sidesteps')
  assert.deepEqual(mouse(['w','a']),keys('w','q'),'walking and sidestepping at once')
  assert.equal(mouse(['w'],.4).turn,.4);assert.equal(mouse(['w'],-3).turn,-1)
  assert.equal(mouse(['w','shift']).run,true)
  assert.equal(keys('a').turn,1);assert.equal(keys('d').turn,-1)
  // The mouse's turn means nothing to the keyboard.
  assert.equal(suitControls(new Set(['w']),{x:0,z:0},false,'keyboard',.7).turn,0)
})
test('the walking device follows the last input that tells them apart',()=>{
  assert.equal(walkDevice('keyboard',{drag:true}),'mouse')
  assert.equal(walkDevice('mouse',{key:'q'}),'keyboard')
  assert.equal(walkDevice('mouse',{key:'e'}),'keyboard')
  for(const key of ['w','a','s','d','shift','j'])assert.equal(walkDevice('mouse',{key}),'mouse',key)
  assert.equal(walkDevice('keyboard',{key:'a'}),'keyboard')
})
