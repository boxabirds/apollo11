import assert from 'node:assert/strict'
import {windowPass} from '../src/flight/pace.ts'
import {test} from 'node:test'
import type {Matrix4,Vector3} from 'three'
import g from '../src/data/spacecraft.json' with {type:'json'}
import {cabinSeats} from '../src/flight/clothing.ts'
import {captureTime,commandMass,approachFuel,deadband,migrateDocking,port,retract,retractStart,smRcs,lmRcs} from '../src/flight/docking.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {dockPitch,holdError,reboardingStep,turning} from '../src/flight/rendezvous.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {GET,LB} from '../src/flight/transfer.ts'
import {Frame,M,V,type Mesh} from '../src/gpu/geometry.ts'
import {atSight,inCabin} from '../src/world/cabin.ts'
import {contactYaw,orbitalJets} from '../src/world/rcs.ts'
import {ships} from '../src/world/vehicles.ts'
import {World} from '../src/world/world.ts'
import {SightMesh,sightLine} from './sight-line.ts'

const near=(a:number,b:number,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' expected '+b+' ± '+tol)
const up=(m:Matrix4)=>V(0,1,0).transformDirection(m),ahead=(m:Matrix4)=>V(0,0,1).transformDirection(m)
const start=(phase:'dock'|'rendezvous'|'transpose')=>Mission.start(phase,'easy','us')

test('Columbia flies the lunar docking on its own jets and tanks while Eagle only holds attitude',()=>{
  const m=start('dock'),s=m.s,e=s.telemetry
  near(e.mass,commandMass,1e-9);assert.equal(e.prop,s.smRcs);assert.equal(e.capacity,smRcs);assert.equal(e.stage,4)
  const sm=s.smRcs,lm=s.rcs,eagle=s.docking.held
  near(eagle/LB,5738,.5) // report table A-I
  m.act();assert(s.docking.auto)
  const f=new Frame(new Map())
  let pulses=0,columbia=0
  const firing=(frame:Matrix4,half:number,mid:Vector3)=>{
    let n=0
    for(let i=0;i<f.jetCount;i++){
      const p=V().fromArray(f.jets,16*i).applyMatrix4(frame.clone().invert())
      if(p.distanceTo(mid)<half)n++
    }
    return n
  }
  for(let i=0;i<9000&&s.docking.contactAge<0;i++){
    m.step(1/60)
    if(i%3)continue
    const {cm,lm:body}=ships(s)
    f.reset();orbitalJets(f,s,cm,body,1)
    if(firing(body,3,V(0,4.62,0)))pulses++
    if(firing(cm,3,V(0,-1.15,0)))columbia++
  }
  near(s.time,GET.dock,.05)
  near(s.stats.dockRate,.031,.002) // report §8.1, 0.1 ft/s
  near((commandMass-e.mass)/LB,approachFuel/LB,.1)
  assert((sm-s.smRcs)/LB>13)
  assert((lm-s.rcs)/LB<.2&&lm>s.rcs)
  assert(columbia>50,'Columbia fired in '+columbia+' frames')
  assert(pulses>10&&pulses<900,'Eagle fired in '+pulses+' frames')
  const held=s.docking.held
  while(s.phase==='dock'&&!s.failure)m.step(1/60)
  assert.equal(s.phase,'link')
  near((held-(e.mass-(commandMass-approachFuel)))/LB,5.2,.5) // +X thrust after contact
})

test('the player moves only Columbia, and Brake stops it with Columbia’s heavier mass',()=>{
  const m=start('dock'),s=m.s
  const held=s.docking.held
  for(let i=0;i<600;i++)m.step(1/60,{...neutral(),z:1})
  assert(s.docking.closing>.3)
  for(let i=0;i<1200&&s.docking.closing>0;i++)m.step(1/60,{...neutral(),z:-1})
  assert(s.docking.closing<=0&&s.docking.range>0);assert.equal(s.failure,'')
  assert((held-s.docking.held)/LB<.05)
})

test('Eagle rolls, pitches its roof over and trims at the recorded times, then holds inside half a degree',()=>{
  const m=start('rendezvous'),s=m.s
  while(s.leg<4)m.expedite()
  m.step(460300-s.time)
  let before=ships(s).lm,fastest=0
  const line=()=>V().setFromMatrixPosition(ships(s).cm).sub(V(0,4.7,0).applyMatrix4(ships(s).lm)).normalize()
  while(s.phase==='rendezvous'&&s.time<turning.settled+20){
    m.step(.25)
    const {lm}=ships(s)
    fastest=Math.max(fastest,Math.max(up(lm).angleTo(up(before)),ahead(lm).angleTo(ahead(before)))*4)
    before=lm
    if(Math.abs(s.time-turning.rolled)<.126)assert(ahead(lm).angleTo(line())<20*DEG,'windows face Columbia')
    if(Math.abs(s.time-turning.pitched)<.126)assert(up(lm).angleTo(line())<12*DEG,'port faces Columbia')
  }
  assert(fastest<6*DEG,'turns at '+fastest/DEG)
  while(s.phase==='rendezvous'&&!s.failure){
    for(const a of holdError(s.time))assert(Math.abs(a)<=deadband)
    before=ships(s).lm
    m.step(Math.min(1,s.target-s.time))
  }
  assert.equal(s.phase,'dock')
  const {lm,cm}=ships(s)
  assert(up(lm).angleTo(up(before))<.2*DEG&&ahead(lm).angleTo(ahead(before))<.2*DEG)
  assert(up(lm).angleTo(up(cm).negate())<1.1*DEG)
})

test('after capture both ships are still for 3 s, then swing about 15 degrees and come straight before the latches',()=>{
  for(let u=0;u<=3;u+=.1){near(contactYaw(u),0);near(retract(u,'dock'),0)}
  let peak=0,at=0
  for(let u=3;u<captureTime('dock');u+=.01){
    const yaw=Math.abs(contactYaw(u))
    if(yaw>peak){peak=yaw;at=u}
    // The low side of Eagle's rim must not pass through Columbia's ring.
    assert(.57*Math.sin(yaw)<g.extension*(1-retract(u,'dock'))+.002,'rims cross at '+u)
  }
  near(peak/DEG,15,.3);assert(at>3.5&&at<4.5)
  near(contactYaw(captureTime('dock')),0)
  const fired=captureTime('dock')-retractStart('dock')
  assert(fired>6&&fired<8) // debrief 12.36, bottle to latches
  assert(retractStart('transpose')<1)
})

test('a save from when Eagle flew this approach loads, keeps its motion and finishes',()=>{
  const old=start('dock').s
  const mass=old.docking.held
  delete (old.docking as Partial<State['docking']>).held
  Object.assign(old.telemetry,{mass,stage:6,prop:old.rcs,capacity:lmRcs})
  for(const state of [{range:9,x:.3,y:-.2,closing:.15,contactAge:-1},{range:0,x:.02,y:0,closing:0,contactAge:1.2}]){
    const m=new Mission('easy'),s=m.s=structuredClone(old)
    Object.assign(s.docking,state)
    migrateDocking(s);s.docking={...port(false),...s.docking}
    const once=structuredClone(s);migrateDocking(s);assert.deepEqual(s,once)
    near(s.docking.held,mass);near(s.docking.range,state.range);assert.equal(s.telemetry.prop,s.smRcs)
    s.docking.auto=true
    for(let i=0;i<9000&&s.phase==='dock'&&!s.failure;i++)m.step(1/60)
    assert.equal(s.phase,'link',s.failure)
    near(s.telemetry.mass/LB,42585,16)
  }
})

test('the command module pilot sits on the left for both dockings',()=>{
  const {s}=start('transpose')
  for(const t of [GET.csm,GET.csm+400])assert.deepEqual(cabinSeats({...s,time:t}),{solo:false,pilot:true})
  for(const t of [10800,3*3600+53*60])assert.equal(cabinSeats({...s,time:t}).pilot,false)
  assert.deepEqual(cabinSeats({...s,time:GET.dock}),{solo:true,pilot:true})
  for(const phase of ['transpose','dock'] as const)assert(inCabin({...s,phase},2))
})

test('the sight through Columbia’s left window meets Eagle’s target when the ships are lined up',()=>{
  const {s}=start('dock')
  Object.assign(s.docking,{x:0,y:0,range:3})
  s.time=turning.settled // no drift inside the deadband
  assert.equal(atSight(s),1)
  const {cm,lm}=ships(s),eye=V(...g.sightEye as [number,number,number])
  for(const name of ['command','portFrames','cabinHull','coverLiner','coas'])
    for(const [x,z] of [[0,0],[-.05,0],[.05,0],[0,.08],[0,-.04]]){
      const origin=name==='coas'?eye.clone().sub(V(g.sightEye[0],g.sightEye[1]+g.sightRange,g.sightEye[2])):eye
      if(name==='coas'&&(x||z))continue
      assert.equal(sightLine(name)(M(),origin,origin.clone().add(V(x,1,z).multiplyScalar(2.2))),'',name)
    }
  const inside=lm.clone().invert().multiply(cm)
  const from=eye.clone().applyMatrix4(inside),way=V(0,1,0).transformDirection(inside)
  // The centre of the cross stands above the roof on this line.
  const centre=V(-.61,6.33,-.76)
  assert(centre.clone().sub(from).cross(way).length()<.01)
  assert.match(sightLine('upper')(M(),from,from.clone().addScaledVector(way,20)),/upper hides/)
  assert(SightMesh.read('upper').points.some(p=>p.distanceTo(centre)<.03))
})

test('the twelve latches are inside Columbia’s ring and its outside is smooth',()=>{
  for(const name of ['ringAssembly','releaseRing']){
    const ring=SightMesh.read(name).points.filter(p=>p.y>g.commandRing-.2&&p.y<g.commandRing+.002)
    assert(Math.max(...ring.map(p=>Math.hypot(p.x,p.z)))<.57+.008,name)
    for(let i=0;i<12;i++){
      const a=(15+30*i)*DEG,handle=V(Math.sin(a)*.429,g.commandRing-.156,Math.cos(a)*.429)
      assert(ring.some(p=>p.distanceTo(handle)<.06&&Math.hypot(p.x,p.z)<.45),name+' latch '+i)
    }
  }
})

test('from Eagle’s cabin the camera travels out, across and into Columbia without a jump',()=>{
  const m=start('rendezvous'),s=m.s
  for(let i=0;i<5;i++)m.expedite()
  m.step(s.target-s.time-.2)
  const w=new World({} as GPUDevice);w.shake=false
  for(const member of w.crew)member.render=()=>{}
  const f=new Frame(new Map(['command','instrumentPanel','upper','lmPanes','commandPanes'].map(id=>[id,{} as Mesh])))
  w.mode=2
  // Compare in Eagle's frame, which both phases share.
  let previous:Vector3|undefined,outside=0
  // Out of one window and in at the other, with a second at each end. It was
  // six seconds in all while each pass took 2.2 s.
  for(let i=0;i<(2*windowPass+2)*60;i++){
    m.step(1/60)
    f.reset();f.clock+=1/60
    w.draw(f,s,1.6,1);w.frameCamera(f,s)
    const cam=f.outside?.cam??f.cam,eye=cam.eye.clone().applyMatrix4(ships(s).lm.invert())
    if(previous)assert(eye.distanceTo(previous)<.05+.12*eye.distanceTo(V(0,4.7,0)),'frame '+i+' moved '+eye.distanceTo(previous))
    if(eye.distanceTo(V(0,4.7,0))>6)outside++
    previous=eye
  }
  assert.equal(s.phase,'dock');assert(outside>20)
  assert.equal(w.windows.progress,undefined)
  const seat=V(...g.sightEye as [number,number,number]).applyMatrix4(ships(s).cm).applyMatrix4(ships(s).lm.invert())
  assert(previous!.distanceTo(seat)<.05)
})

test('the crew transfer names what the crew were doing at the recorded times',()=>{
  assert.match(reboardingStep(GET.dock+60),/tunnel/)
  assert.match(reboardingStep(128*3600+45*60),/dust/)
  assert.match(reboardingStep(GET.discard-60),/All three/)
  near(dockPitch/DEG,-54)
})
