import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MOON} from '../src/flight/dynamics.ts'
import {APS,landingYaw} from '../src/flight/eagle.ts'
import {burnBank,burnPitch,targetBurn} from '../src/flight/guidance.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {ascentCutoff} from '../src/flight/rendezvous.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {GET} from '../src/flight/transfer.ts'
import {migrateLunar} from '../src/flight/lunarSave.ts'
import {migrateTransfer} from '../src/flight/transferSave.ts'
import {Frame,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {surfaceFrame} from '../src/world/lander.ts'
import {descentJets} from '../src/world/rcs.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const lift=Mission.start('rise','easy').s
const near=(x:number,y:number,t:number)=>assert(Math.abs(x-y)<=t,x+' expected '+y+' ± '+t)

test('APS starts in the supported gear frame and eases out horizontal speed before pitch-over',()=>{
  const m=new Mission('easy'),s=m.s=structuredClone(lift)
  const f=new Frame(new Map()),d=s.descent,b=s.burn!
  const orientation=(t:number)=>Z((burnPitch(b,t)-90)*DEG-d.x/MOON.radius)
    .multiply(X(burnBank(b,t)*DEG+d.z/MOON.radius)).multiply(Y(landingYaw))
  const gear=surfaceFrame(d.x,d.floor,d.z)
  const start=orientation(0)
  for(let i=0;i<12;i++)near(start.elements[i],gear.elements[i],1e-12)
  // Eagle rested 4.4° nose up and 0.5° in roll (Mission Report table 9.6-IV).
  // The survey, once its mound over the descent stage is closed, gives 3.4°.
  assert(b.pad!.pitch>3&&b.pad!.pitch<5&&Math.abs(b.pad!.bank)<1)
  let frames=0,maxRate=0,lateral=0,drift=0
  const dt=1/60
  for(let i=0;i<600;i++){
    const a=i*dt,from=orientation(a),to=orientation(a+dt)
    const up=V(0,1,0).transformDirection(from)
    const rate=up.angleTo(V(0,1,0).transformDirection(to))/DEG/dt
    maxRate=Math.max(maxRate,rate)
    f.reset()
    descentJets(f,s,from,1)
    if(f.jetCount){
      const force=V()
      for(let j=0;j<f.jetCount;j++)
        force.addScaledVector(V().fromArray(f.jets,16*j+4),-f.jets[16*j+12])
      assert(force.length()<1e-6)
      frames++
    }
    const mass=s.telemetry.mass
    m.step(dt)
    const bank=burnBank(b,a+dt/2)*DEG
    const dv=Math.sin(bank)*dt*2*b.thrust/(mass+s.telemetry.mass)
    drift+=dt*(lateral+dv/2)
    lateral+=dv
  }
  assert(frames>=10&&frames<=220,'steering flash frames '+frames)
  // The leveling rate scales with the tilt: 4.0°/s for the former 4.78°.
  assert(maxRate>2.5&&maxRate<3.2)
  near(lateral,0,.002)
  near(drift,0,1)
  near(s.orbit.v+MOON.omega*s.orbit.r,0,.002)
  near(s.telemetry.pitch,90,1e-8)
  near(s.orbit.r-lift.orbit.r,79.52,.01)
})

test('in-progress old and new ascent saves preserve their flown state, cutoff and retry through rendezvous',()=>{
  for(const old of [true,false]){
    const m=new Mission('easy'),s=m.s=structuredClone(lift)
    if(old){
      // Reconstruct the previous radial solution, without the optional pad.
      const engine={...APS,thrust:15667.28674,isp:315.946974}
      s.burn=targetBurn(s.orbit,ascentCutoff,APS.initial,[433,40,-4],engine,10)
      s.target=s.time+s.burn.duration
      s.telemetry.pitch=90
    }
    m.checkpoint=structuredClone(s)
    for(let i=0;i<102;i++)m.step(1/60)
    const saved=JSON.parse(JSON.stringify({s,checkpoint:m.checkpoint}))
    for(const state of [saved.s,saved.checkpoint]){
      migrateLunar(state,Mission.start)
      migrateTransfer(state,Mission.start)
    }
    const restored=new Mission('easy')
    restored.s=saved.s
    restored.checkpoint=saved.checkpoint
    assert.equal(!!restored.s.burn?.pad,!old)
    m.expedite()
    restored.expedite()
    assert.equal(restored.s.phase,'rendezvous')
    assert.deepEqual(restored.s.orbit,m.s.orbit)
    assert.deepEqual(restored.s.encounter,m.s.encounter)
    assert.equal(restored.s.telemetry.mass,m.s.telemetry.mass)
    restored.checkpoint=saved.checkpoint
    restored.retry()
    near(restored.s.time,GET.liftoff,1e-6)
    restored.expedite()
    assert.deepEqual(restored.s.orbit,m.s.orbit)
  }
})
