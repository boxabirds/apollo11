import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {carryIn,fieldClock} from '../src/flight/operations.ts'
import {traverseSeconds,bayObserver,laserObserver,deployStops,loadedClearance,crossingSpace} from '../src/flight/science.ts'
import {plantedFeet} from '../src/flight/experimentSteps.ts'
import {job} from '../src/flight/fieldwork.ts'
import {walkingSpace} from '../src/flight/crewClearance.ts'
import {migrateUnload} from '../src/flight/eva.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {origin,pos} from '../src/world/fieldKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const depart=110*3600+57*60+53,arrival=depart+70
const base=Mission.field('science','easy').s
function loaded(){
  const m=new Mission('easy')
  const s=m.s=structuredClone(base),a=s.astronaut
  const {x,z,heading}=carryIn(0)
  Object.assign(a,{done:job.fetch,work:0,workAt:0,staging:false,carryTime:0,
    partnerX:x,partnerZ:z,partnerAngle:heading,partnerSpeed:0,partnerFeet:null,
    x:bayObserver.x,z:bayObserver.z,heading:bayObserver.heading,feet:null})
  s.hold=false
  s.running=true
  return m
}

test('both packages follow the pilot over the crater shoulder on a monotone mission clock',()=>{
  const m=loaded(),s=m.s,a=s.astronaut,f=new Frame(new Map())
  const dt=1/30
  let last:ReturnType<typeof solvePose>|undefined
  let prior=depart,distance=0,highest=0,knee=0,bend=0,rise=0,shaft=0
  let drop=1,low=10,high=-10,support=0,soft=0,turn=0
  for(let i=0;i<=Math.ceil(traverseSeconds/dt);i++){
    const x=a.partnerX,z=a.partnerZ
    m.step(dt)
    assert.equal(s.failure,'')
    assert.equal(a.done,job.fetch)
    const clock=fieldClock(s)
    assert(clock>=prior&&clock<=arrival)
    prior=clock
    const step=Math.hypot(a.partnerX-x,a.partnerZ-z)
    highest=Math.max(highest,step/dt)
    distance+=step
    const pilot=assistant(s)!
    f.reset()
    instruments(s,f,lead(s),pilot)
    seismicStation(s,f,pilot)
    const rig=solvePose(pilot.frame,pilot.pose,s.age,last,dt)
    const planned=plantedFeet(a,true)!,feet=a.partnerFeet!
    const motion=feet.tool!
    support=Math.max(support,Math.abs(motion.quick.q[0]))
    soft=Math.max(soft,Math.abs(motion.quick.q[0]-motion.slow.q[0]))
    const local=pilot.frame.clone().invert()
    const lateral=pilot.pose.left!.clone().applyMatrix4(local).x
    low=Math.min(low,lateral)
    high=Math.max(high,lateral)
    turn=Math.max(turn,Math.abs(pilot.pose.leftAxis!.clone().transformDirection(local).y))
    if(last)rise=Math.max(rise,Math.abs(rig.pelvis.elements[13]-last.pelvis.elements[13])/dt)
    for(const [j,l] of rig.limbs.entries()){
      const target=j?pilot.pose.left:pilot.pose.right
      assert.equal(feet.pads[j].sole.clearance,planned[j].clearance)
      drop=Math.min(drop,origin(l.arm.upper).y-origin(l.arm.lower).y)
      const axis=j?pilot.pose.leftAxis:pilot.pose.rightAxis
      assert(target&&axis)
      const at=pos(l.glove,0,-.093,.066)
      assert(at.distanceTo(target)<.0001)
      shaft=Math.max(shaft,Math.acos(Math.min(1,Math.abs(V(1).transformDirection(l.glove).dot(axis)))))
      bend=Math.max(bend,l.leg.flex)
      if(last)knee=Math.max(knee,origin(l.leg.lower).distanceTo(origin(last.limbs[j].leg.lower))/dt)
    }
    last=rig
  }
  assert.equal(prior,arrival)
  assert(drop>.08,'Both elbows must hang below the shoulder pivots '+drop)
  assert(high-low>.046&&turn>.01,'The cases must lag and tilt about the bar')
  assert(support>.63&&soft>.19,'The lifted boot must drive both support responses')
  assert(distance>20&&distance<22)
  assert(highest<.95,'loaded walk '+highest+' m/s')
  assert(rise<1,'pelvis speed '+rise+' m/s')
  assert(knee<3.9,'knee speed '+knee+' m/s')
  assert(bend<110*Math.PI/180,'knee flexion '+bend)
  assert(shaft<8*Math.PI/180,'shaft angle '+shaft)
  Object.assign(a,{work:job.reflector,workAt:0})
  assert.equal(fieldClock(s),arrival)
  a.workAt=1.87
  assert.equal(fieldClock(s),arrival+25)
})

test('prior traverse progress migrates once, including an occupied path and a completed carry',()=>{
  for(const progress of [0,.2,.5,.807,1]){
    const s=loaded().s,a=s.astronaut
    Object.assign(a,{unloadVersion:1,carryTime:19.89*progress})
    migrateUnload(s)
    assert(Math.abs(a.carryTime-progress*traverseSeconds)<1e-8)
    const p=carryIn(a.carryTime)
    assert(Math.hypot(a.partnerX-p.x,a.partnerZ-p.z)<1e-8)
    const saved=structuredClone(a)
    migrateUnload(s)
    assert.deepEqual(a,saved)
  }
  const s=loaded().s,a=s.astronaut,obstacle=carryIn(traverseSeconds*.5)
  Object.assign(a,{x:obstacle.x,z:obstacle.z,unloadVersion:1,carryTime:19.89*.5})
  migrateUnload(s)
  assert(a.carryTime<traverseSeconds*.5)
  assert(Math.hypot(a.partnerX-a.x,a.partnerZ-a.z)>=walkingSpace)
  Object.assign(a,{x:laserObserver.x,z:laserObserver.z,unloadVersion:1,carryTime:19.89})
  migrateUnload(s)
  assert.equal(a.carryTime,traverseSeconds)
  Object.assign(a,{work:job.reflector,workAt:8.1,unloadVersion:1,carryTime:19.89})
  migrateUnload(s)
  assert.equal(a.workAt,8.1)
  assert.equal(a.carryTime,traverseSeconds)
})

test('an observer can accelerate the crossing without advancing through an action stop',()=>{
  const m=loaded(),a=m.s.astronaut
  m.rate=8
  m.advance(.125,neutral())
  assert(Math.abs(a.carryTime-1)<.017)
  assert.equal(m.s.hold,false)
  for(let i=0;i<20;i++)m.advance(.25,neutral())
  assert.equal(a.carryTime,traverseSeconds)
  assert.equal(a.done,job.fetch)
  assert.equal(a.work,0)
  for(let i=0;i<160&&!m.s.hold;i++){
    if(!a.move&&!a.work)m.act()
    m.advance(.125,neutral())
  }
  assert(m.s.hold)
  assert.equal(a.work,job.reflector)
  assert.equal(a.workAt,deployStops[0])
})

test('the guided commander goes around the hanging seismometer and comes in after the last turn',()=>{
  const m=loaded(),a=m.s.astronaut
  let crossing=10,parked=10,passed=false
  for(let i=0;i<65*60;i++){
    if(!a.work&&!a.move)m.act()
    m.step(1/60)
    if(a.work===job.reflector&&!a.staging)break
    const {x,z,r}=loadedClearance(a)
    const gap=Math.hypot(a.x-x,a.z-z)-r
    if(a.carryTime===traverseSeconds)parked=Math.min(parked,gap)
    else{
      crossing=Math.min(crossing,gap)
      if(a.carryTime>3&&a.z<a.partnerZ-1)passed=true
    }
  }
  assert(passed&&crossing>=-1e-8&&crossing<.16)
  assert(parked>=-1e-8&&parked<.08)
  assert.equal(a.work,job.reflector)
  assert(!a.staging)
})

test('a manual interception arrests both loads and stepping aside resumes the same traverse',()=>{
  const m=loaded(),a=m.s.astronaut
  const path=carryIn(10)
  Object.assign(a,{x:path.x,z:path.z})
  const step=(x=0,z=0)=>{
    m.step(1/60,{...neutral(),x,z})
    const {x:px,z:pz,r}=loadedClearance(a)
    assert(Math.hypot(px-a.x,pz-a.z)>=r-1e-7)
  }
  for(let i=0;i<14*60;i++)step()
  const stopped=a.carryTime
  assert(stopped>7&&stopped<10)
  for(let i=0;i<110;i++){
    const dx=a.partnerX-a.x,dz=a.partnerZ-a.z
    step(dx/crossingSpace,dz/crossingSpace)
  }
  assert(Math.abs(a.carryTime-stopped)<.001)
  const other=new Mission('easy')
  other.s=structuredClone(m.s)
  for(let i=0;i<10*60;i++){
    const x=Math.cos(path.heading),z=-Math.sin(path.heading)
    step(x,z)
    other.step(1/60,{...neutral(),x,z})
  }
  assert(a.carryTime>stopped+3)
  assert.equal(a.carryTime,other.s.astronaut.carryTime)
  assert.deepEqual(a.partnerFeet?.tool,other.s.astronaut.partnerFeet?.tool)
})
