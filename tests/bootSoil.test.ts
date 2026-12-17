import assert from 'node:assert/strict'
import test from 'node:test'
import {type Trace,trace,looseDepth,bootArea,depression,suitedWeight,pushOff,plannedContact,jumpLanding} from '../src/flight/bootSoil.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {advanceStep,stance} from '../src/flight/steps.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {offAt,firstView} from '../src/flight/firstStep.ts'

const near=(a:number,b:number,e=1e-8)=>assert(Math.abs(a-b)<=e,[a,b,e].join(' '))
test('descending contact recovers a variable-step quadratic trajectory even across a save',()=>{
  let history:Trace={}
  for(const t of [-.073,-.012,.003]){
    history=JSON.parse(JSON.stringify(history))
    trace(history,{x:6+2*t-4*t*t,z:-3-.19*t+2*t*t},looseDepth-.45*t-.5*MOON_G*t*t,548+t)
  }
  const e=history.entry!
  near(e.touch,548)
  near(e.x,6);near(e.z,-3)
  near(e.vx,2);near(e.vz,-.19);near(e.down,.45)
})

test('last centimetre of travel agrees with 240 Hz independent finite-difference survey',()=>{
  // The fast bound was surveyed at 1.4 m/s, the earlier lope. Lopes now top
  // out at Apollo 11's 1.04 m/s; the boot model still covers the faster case.
  const bounding=1.4
  const survey=[[.42,.901,.0322],[.9144,1.020,.0406],[bounding,.940,.0467]]
  for(const hz of [30,60,120])for(const [speed,target,slide] of survey){
    const step=stance({x:0,z:0,yaw:0})
    step.bound=Number(speed===bounding)
    let n=0,v=0,r=0
    for(let j=1;j<=20*hz;j++){
      const t=j/hz
      advanceStep(step,{x:0,z:t*speed,yaw:0},1/hz,t,0,p=>{
        if(t<=4)return
        const c=p.contact!
        assert.equal(c.kind,'step')
        assert(c.touch<p.time&&c.touch>p.time-.17)
        assert(c.vz>0&&c.dz>0)
        assert(c.down>0&&c.normalImpulse>0&&c.shearImpulse>0&&c.work>0)
        assert(c.load<=suitedWeight&&c.sink>.003&&c.sink<.03)
        v+=Math.hypot(c.vx,c.vz,c.down)
        r+=Math.hypot(c.dx,c.dz)
        n++
      })
    }
    assert(n>15)
    near(v/n,target,.036)
    near(r/n,slide,.001)
  }
})

test('one static boot, a pure pivot and a two-foot jump obey independent support bounds',()=>{
  near(bootArea,.0419354,1e-7)
  near(depression(7000*bootArea),.0076,.0001)
  const pivot=plannedContact({x:.3,z:0},{x:.3,z:0},.082,.76,1)
  near(pivot.shearImpulse,0)
  const jump=pushOff(110,2,1.23,.186)
  assert.equal(jump.kind,'launch')
  near(2*jump.normalImpulse,suitedWeight*1.23/MOON_G)
  near(jump.shearImpulse,0)
  for(const dt of [0,.008,.033]){
    const end=jumpLanding(2+dt,-1.23*dt-.5*MOON_G*dt*dt,.295,-.32,1.23+MOON_G*dt)
    const travel=2-end.touch
    near(1.23*travel-.5*MOON_G*travel*travel,looseDepth)
    near(end.dx,.295*travel);near(end.dz,-.32*travel)
    near(end.down,1.23-MOON_G*travel)
  }
})

test('both ladder placements, push-off and touchdown preserve absolute event ages',()=>{
  const m=Mission.start('eva','easy'),a=m.s.astronaut
  for(let j=0;j<Math.ceil(offAt*60)+5&&a.ladder<1;j++){
    if(m.s.hold)m.act()
    m.step(1/60)
  }
  for(let j=0;j<420&&firstView(m.s);j++)m.step(1/60)
  assert(!firstView(m.s))
  const steps=a.prints.length
  assert(steps>2&&a.prints.slice(2).every(p=>p.contact?.kind==='step'))
  for(let j=0;j<138;j++)m.step(1/60,{...neutral(),jump:true})
  const samples=[...a.prints.slice(0,2),...a.prints.slice(steps)]
  assert.deepEqual(samples.map(p=>p.contact!.kind),['placement','placement','launch','launch','landing','landing'])
  for(const p of samples){
    const c=p.contact!
    assert(c.touch<=p.time&&c.touch>p.time-.6)
    if(c.kind==='placement')assert(c.vx>0&&c.down>0)
    else near(c.shearImpulse,0)
  }
})
