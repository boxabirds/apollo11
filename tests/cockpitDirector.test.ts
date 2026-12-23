import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {coastCrossing,coastWindowHalf,coastWindowSeconds} from '../src/flight/pace.ts'
import {type Phase} from '../src/flight/state.ts'
import {CockpitDirector,hasCockpit} from '../src/world/cockpit.ts'

const neutral={mode:0,yaw:0,pitch:0,panX:0,panY:0,zoom:1}
const camera=()=>({...neutral,reset(){Object.assign(this,neutral)}})
const create=(phase:Phase,age:number=0)=>{
  const m=new Mission('easy')
  Object.assign(m.s,{phase,age,time:coastCrossing,target:1e4,order:true,running:true,hold:false})
  return {m,w:camera(),director:new CockpitDirector()}
}

// Changed on 17 December: the switch back restores the exterior camera the
// player chose, not the offsets. Offsets belong to the picture they were
// made in and are elastic (leash.ts).
test('cockpit switch restores the chosen exterior camera and is absent where the camera has no seat',()=>{
  const {m,w,director}=create('park')
  Object.assign(w,{mode:1,yaw:1.3,pitch:.73,panX:.4,panY:.24,zoom:.65})
  const outside={...w}
  for(const phase of ['arm','hatch','complete'] as const){
    m.s.phase=phase
    assert.equal(hasCockpit(m.s),false,phase)
    assert(!director.toggle(w,m.s))
    assert.deepEqual(w,outside)
  }
  for(const phase of ['sic','park','transpose','dock','loi','low','final','return','rise','link','tei','entry','mains','eva'] as const){
    m.s.phase=phase
    assert(director.toggle(w,m.s))
    assert.equal(w.mode,2)
    assert.equal(w.panY,0)
    if(phase==='park')assert(w.yaw>1.6)
    if(phase==='final')assert(w.pitch<-.15)
    w.panX=.31
    assert(director.toggle(w,m.s))
    assert.deepEqual(w,{...outside,...neutral,mode:1})
    assert.equal(director.update(w,m),false)
    Object.assign(w,outside)
  }
})
test('three window passes ease continuously and leave the flight state untouched',()=>{
  for(const [phase,start,length] of [['park',coastCrossing-coastWindowHalf,2*coastWindowHalf],['approach',8,80],['rise',6.5,157]] as const){
    const {m,w,director}=create(phase)
    const state=structuredClone(m.s)
    for(let i=-1;i<=240;i++){
      const t=start+length*i/240,before={...w}
      const key=phase==='park'?'time':'age'
      m.s[key]=state[key]=t
      assert.equal(director.update(w,m),i===0||i===240,phase+' frame '+i)
      if(i===240||i===-1)assert.equal(w.mode,0)
      else {
        assert.equal(w.mode,2)
        if(i>0)for(const prop of ['yaw','pitch','zoom'] as const){
          assert(Math.abs(w[prop]-before[prop])<.003)
        }
      }
    }
    assert.deepEqual(m.s,state)
  }
})
// Changed on 17 December: the director stays on duty. Looking around
// during a pass rides on its sightline and no longer ends the pass.
test('a held view puts a pass off, and looking around during it rides on the director',()=>{
  const {m,w,director}=create('approach',57)
  w.yaw=.5
  assert(!director.update(w,m))
  w.reset()
  assert(director.update(w,m))
  w.zoom*=.74;w.yaw+=.2
  m.s.age=70
  assert(!director.update(w,m))
  assert.equal(w.mode,2)
  const sight=director.sight!
  assert(Math.abs(w.yaw-sight.yaw-.2)<1e-12&&Math.abs(w.zoom/sight.zoom-.74)<1e-12)
  m.s.age=100
  assert(director.update(w,m))
  assert.deepEqual(w,{...neutral,reset:w.reset})
  m.s.age=38
  assert(director.update(w,m))
  director.toggle(w,m.s)
  assert(!director.update(w,m))
  assert.deepEqual(w,{...neutral,reset:w.reset})
})
test('automatic passages respect hard mode, manual rates and fast forward',()=>{
  const {m,w,director}=create('park',516)
  m.s.level='hard'
  assert(!director.update(w,m))
  m.setAutoPlay(true)
  m.fast=true
  assert(!director.update(w,m))
  m.fast=false
  m.rate=1
  assert(!director.update(w,m))
  m.rate=0
  assert.equal(m.speedFactor,8)
  assert(director.update(w,m))
  director.changePhase(w)
  assert.equal(w.mode,0)
})

// Changed on 17 December: a drag no longer pins the glance. It rides on it.
test('a manual parking-orbit glance widens to the panel on Medium, with or without a look around',()=>{
  for(const hz of [24,60,120])for(const dragged of [true,false]){
    const {m,w,director}=create('park')
    m.s.level='medium';m.s.order=false
    assert(director.toggle(w,m.s))
    const start={...w}
    for(let i=1;i<=8*hz;i++){
      if(i===hz&&dragged)w.pitch+=.2
      assert(!director.update(w,m,1/hz))
      assert.equal(w.mode,2)
      if(!dragged&&i<=3*hz)assert.deepEqual(w,start)
    }
    assert(w.yaw<1&&w.zoom>1)
    assert(Math.abs(w.pitch-director.sight!.pitch-(dragged?.2:0))<1e-12)
    director.toggle(w,m.s)
    assert.deepEqual(w,{...neutral,reset:w.reset})
  }
})
// Changed on 22 December from four seconds. The pass in through the window is
// part of the shot. It took 1.9 s and whipped round, and now takes 3.4 s. The
// shot is longer by as much, so the time to look out stays the same.
test('coast-crossing automatic shot leaves two seconds to look out after the pass in, at the adaptive rate',()=>{
  assert.equal(coastWindowSeconds,5.5)
  for(const hz of [30,60,120]){
    const {m,w,director}=create('park')
    m.s.time=coastCrossing-110
    m.s.age=350
    let frames=0
    while(m.s.time<coastCrossing+45){
      director.update(w,m,1/hz)
      if(w.mode===2)frames++
      const step=m.speedFactor/hz
      assert(step>0)
      m.s.time+=step;m.s.age+=step
    }
    assert(Math.abs(frames/hz-coastWindowSeconds)<=1.5/hz)
  }
})
