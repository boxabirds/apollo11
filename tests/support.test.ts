import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MOON_G as gravity} from '../src/flight/dynamics.ts'
import {advanceStep,onMarks,stance} from '../src/flight/steps.ts'
import {jumpStroke,launchSpeed,preload} from '../src/flight/leap.ts'

const near=(a:number,b:number,e=1e-9)=>assert(Math.abs(a-b)<e,[a,b].join(' vs '))
const start={x:0,z:0,yaw:0}

test('walking support is unilateral and the two-airborne interval is ballistic at every tick rate',()=>{
  for(const hz of [30,60,120])for(const speed of [.42,.9144,1.52]){
    const g=stance(start),dt=1/hz
    let flight=0,high=0,low=2,initial=0,impulse=0
    for(let i=1;i<=16*hz;i++){
      const {height:y=0,velocity:v=0}=g.vertical??{}
      advanceStep(g,{...start,z:speed*i/hz},dt,i/hz,0,()=>{})
      const m=g.vertical!
      assert(m.reaction>=0&&m.reaction<=4.75*gravity)
      if(i===6*hz)initial=v
      if(i<6*hz)continue
      impulse+=m.reaction*dt
      high=Math.max(high,m.height)
      low=Math.min(low,m.height)
      if(!g.pads.every(p=>p.moving))continue
      flight++
      near(m.reaction,0)
      near(m.velocity,v-gravity*dt)
      near(m.height,y+v*dt-.5*gravity*dt*dt)
    }
    assert.equal(flight>0,speed>1)
    assert(high-low>.009&&high-low<.081,[hz,speed,high-low].join(' '))
    // Endpoints may land at different phases. The mean reaction in
    // steady motion must still balance the lunar weight over ten seconds.
    near(impulse/(10+dt),gravity,.07)
    near(impulse-gravity*(10+dt),g.vertical!.velocity-initial)
  }
})

test('stopping on task marks fixes both soles and lets residual support motion decay',()=>{
  const dt=1/60,g=stance(start)
  for(let i=1;i<=3*60;i++)advanceStep(g,{...start,z:i*dt},dt,i*dt,0,()=>{})
  const marks=[-1,1].map(k=>({x:k*.18,z:3+.04*k,yaw:k*.067}))
  assert(!onMarks(g,marks))
  for(let i=181;i<=480;i++){
    advanceStep(g,{...start,z:3},dt,i*dt,0,()=>{},0,marks)
  }
  assert(onMarks(g,marks))
  near(g.vertical!.weight,0)
  near(g.vertical!.height,1.043,1e-5)
  near(g.vertical!.velocity,0,1e-5)
  const restored=JSON.parse(JSON.stringify(g))
  delete restored.vertical
  advanceStep(restored,{...start,z:3},dt,8+dt,0,()=>{},0,marks)
  near(restored.vertical.height,g.vertical!.height,1e-5)
  assert(onMarks(restored,marks))
})

test('takeoff and landing strokes meet the ballistic arc with equal and opposite speeds',()=>{
  const h=1e-6
  for(const speed of [0,.42,1.2]){
    const release=jumpStroke(0,.001,0,speed)!.height
    const launch=jumpStroke(h,0,0,speed)!
    const land=jumpStroke(0,0,h,speed)!
    near((release-launch.height)/h,launchSpeed,1e-5)
    near((land.height-release)/h,-launchSpeed,1e-5)
    const low=jumpStroke(preload*.24,0,0,speed)!
    assert(low.height<release-.045&&low.height>release-.095)
    near(jumpStroke(0,0,preload*.24,speed)!.height,low.height)
  }
})
