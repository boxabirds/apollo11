import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {FlightRecording} from '../src/flight/recording.ts'
import {neutral,type Phase,type State} from '../src/flight/state.ts'
import {greenwich} from '../src/flight/transferFrame.ts'
import {GET,moonAt,relative} from '../src/flight/transfer.ts'
import {lunarTrack,skyPositions} from '../src/flight/lunar.ts'
import {DEG} from '../src/flight/math.ts'
import {MOON,EARTH} from '../src/flight/dynamics.ts'
import {approachAt,earthsetAt,approachSeconds,departureSeconds,fromEarth,fromMoon,portraitRate,portraitStart,portraitEnd,earthPhotoAt,portraitSeconds,lookBackSeconds,navigationSeconds,eclipseSeconds,transit,transitSeconds,orbitMap,clearanceSeconds} from '../src/flight/journey.ts'
import {shadowStart,shadowEnd,shadowSeconds} from '../src/flight/pace.ts'
import {captureTime} from '../src/flight/docking.ts'
import {activePulse,events,dockPitch,turning} from '../src/flight/rendezvous.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {porchTime} from '../src/flight/firstStep.ts'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {ships,serviceAttitude,serviceView} from '../src/world/vehicles.ts'
import {lunarCamera,transferCamera,projection} from '../src/world/navigation.ts'
import {lightDeparture,transferPacket,transferTag} from '../src/world/marble.ts'
import {capturePose,Handover} from '../src/world/cameraPath.ts'
import {transferView,transferOrientation,lunarView} from '../src/world/celestial.ts'
import {World} from '../src/world/world.ts'
import {sightLine} from './sight-line.ts'
import {Quaternion,type Matrix4} from 'three'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const close=(a:number,b:number,tol=1e-6)=>assert(Math.abs(a-b)<=tol,`${a} expected ${b} ± ${tol}`)
const snapshots=new Map<Phase,State>()
function flight(phase:Phase){
  if(!snapshots.has(phase))snapshots.set(phase,Mission.start(phase,'easy').s)
  const m=new Mission('easy')
  m.s=structuredClone(snapshots.get(phase)!)
  return m
}
const axes=(m:Matrix4)=>[V(1,0,0),V(0,1,0),V(0,0,1)].map(v=>v.transformDirection(m))
const f=new Frame(new Map())

for(const p of ['outward','inward'] as const){
  const outbound=p==='outward',fix=outbound?GET.outboundFix:GET.inboundFix
  const end=outbound?GET.loi:GET.sm,early=outbound?14:2.7
  test(p+' crossing follows the flight clock across the correction at 15–144 Hz',()=>{
    let goal:State|undefined
    for(const hz of [15,24,30,50,60,90,120,144]){
      const m=flight(p),s=m.s
      m.proceed()
      m.step(early)
      assert(m.travelling)
      const offset=departureSeconds+(outbound?lookBackSeconds+portraitSeconds:0)
      const total=offset+navigationSeconds+(outbound?eclipseSeconds+approachSeconds:0)
      let n=0,crossings=0,frames=0
      while(s.phase===p&&n<=60*hz&&!s.failure){
        const last=s.leg
        const {position,portrait,departure,lookBack,pull,arrive}=transit(s)
        const elapsed=Math.max(0,n/hz-departureSeconds)
        const inset=outbound?Math.min(portraitSeconds,Math.max(0,elapsed-lookBackSeconds)):0
        close(position,Math.min(1,Math.max(0,(n/hz-offset)/navigationSeconds)),1e-6)
        if(departure!==undefined){
          assert(n/hz<departureSeconds+1e-6)
          assert(departure>=0&&departure<1)
        }else if(portrait!==undefined){
          close(portrait,inset/portraitSeconds,1e-6)
          close(s.time,portraitStart+portraitRate*inset,.0001)
        }else if(lookBack!==undefined)close(lookBack,elapsed/lookBackSeconds)
        else if(pull>=1-1e-7&&arrive<=1e-7)frames++
        m.advance(1/hz,neutral());n++
        if(!last&&s.leg)crossings++
      }
      assert.equal(s.failure,'')
      assert.equal(crossings,1)
      assert(Math.abs(frames-Math.ceil(transitSeconds*hz))<=1)
      assert.equal(n,Math.ceil(total*hz-1e-7))
      assert.equal(s.time,end)
      assert.equal(s.phase,outbound?'loi':'service')
      goal??=s
      close(s.orbit.r,goal.orbit.r,.002)
      close(s.orbit.v,goal.orbit.v,.00002)
      close(s.orbit.u,goal.orbit.u,.00002)
      close(s.mcc,goal.mcc,.00002)
      close(s.smRcs,goal.smRcs,.00003)
    }
  })

  test(p+' departure gives way to the chart without a time jump and respects Fast',()=>{
    const m=flight(p),s=m.s
    m.proceed();m.step(early)
    const shot=outbound?fromEarth:fromMoon
    close(transit(s,departureSeconds).stop,shot.end,.00001)
    close(transit(s,transitSeconds,true).stop,outbound?approachAt:end,.00001)
    assert.equal(transit(s,0,true).departure,undefined)
    for(const knot of [shot.start,shot.end]){
      const at=(t:number)=>transit({...s,time:knot+t,age:s.age+knot+t-s.time})
      close(at(-.0001).rate,at(0).rate,.0001)
      close(at(.0001).rate,at(0).rate,.0001)
      close(at(0).rate,shot.rate,.00001)
    }
    // Resume inside the viewing interval, without replaying its entrance.
    m.step((shot.start+shot.end)*.5-s.time)
    close(transit(s).departure!,.5)
    const timing=transit(s,.2)
    const resumed=new Mission('easy')
    resumed.s=structuredClone(s)
    resumed.advance(.2,neutral())
    close(resumed.s.time,timing.stop,1e-6)
    assert(transit(resumed.s).departure!>.5)
  })

  test(p+' route survives manual playback and restoration without spending fuel twice',()=>{
    const m=flight(p),s=m.s
    m.rate=1
    m.proceed()
    m.step(early)
    assert(!m.travelling)
    m.rate=16
    const t=s.time
    m.advance(.05,neutral())
    close(s.time,t+.8)
    m.rate=0
    assert(m.travelling)
    const state=structuredClone(s)
    const route=m.trajectory()
    assert.deepEqual(s,state)
    assert.equal(route[0].time,s.time-s.age)
    assert(route.some(q=>q.time===fix))
    close(route.at(-1)!.time,end,.001)
    for(const q of route){
      const moon=moonAt(q.time),span=Math.hypot(moon.x,moon.y,moon.z)
      assert(Math.hypot(q.x-1,q.y,q.z)*span>MOON.radius)
      assert(Math.hypot(q.x,q.y,q.z)*span>EARTH.radius)
    }
    m.step(m.pending);m.step(92)
    assert.equal(s.leg,1)
    const resumed=new Mission('easy')
    resumed.s=JSON.parse(JSON.stringify(s))
    const before=structuredClone(resumed.s)
    assert.deepEqual(resumed.trajectory(),route)
    assert.deepEqual(resumed.s,before)
    resumed.s.level='hard'
    assert(!resumed.travelling)
    assert.equal(resumed.speedFactor,1)
    resumed.fast=true
    assert(resumed.travelling)
    close(transit(resumed.s).position,transit(s).position)
  })

  test(p+' transfers retain the Moon direction, lighting and celestial poles through both local frames',()=>{
    const m=flight(p),s=m.s
    m.proceed()
    let previous:ReturnType<typeof V>[]|undefined,mesh=false,distant=false,previousSize=0
    let attitude:Quaternion|undefined
    while(s.phase===p&&!s.failure){
      f.reset()
      transferView(f,s)
      if(p==='outward')checkCoastEarth(f)
      else assert.equal(f.params[transferPacket+1],0)
      mesh||=f.mode===2;distant||=f.mode===1
      const d=relative(s.path!,moonAt(s.time))
      if(s.orbit.r>=200e6)close(f.moonSize,MOON.radius/Math.hypot(d.x,d.y,d.z))
      if(f.mode===1){
        const next=new Quaternion().fromArray(f.params,124).normalize()
        if(attitude)assert(next.angleTo(attitude)<3*DEG,'Moon texture shifted at '+s.time)
        attitude=next
      }
      if(f.mode===1&&Math.hypot(d.x,d.y,d.z)>59e6)close(f.earthSize,EARTH.radius/s.orbit.r)
      if(previousSize&&Math.hypot(d.x,d.y,d.z)<59e6)assert(Math.abs(f.earthSize-previousSize)/f.earthSize<.00035)
      previousSize=f.earthSize
      const b=f.basis!,pole=V().fromArray(b,6)
      close(V().fromArray(b).cross(V().fromArray(b,3)).dot(pole),1)
      const now=[f.earth.clone(),f.moon.clone(),f.sun.clone(),pole]
      now.forEach((v,j)=>{
        close(v.length(),1)
        if(previous)assert(v.angleTo(previous[j])<3*DEG,`discontinuity on axis ${j} at ${s.time}`)
      })
      previous=now
      m.step(s.time>end-1000||s.age<1000?10:30)
    }
    assert(mesh&&distant)
    assert.equal(s.time,end)
    assert.equal(s.failure,'')
  })
}

function checkCoastEarth(f:Frame){
  assert.equal(f.params[transferPacket],transferTag,'missing Earth on sky mode '+f.mode)
  assert.equal(f.params[transferPacket+1],11)
  close(f.params[transferPacket+2],6378137*f.earthSize/EARTH.radius,1e-8)
}

test('the outbound Earth material cannot carry into another phase or a near-Earth camera',()=>{
  const f=new Frame(new Map()),s=flight('outward').s
  transferView(f,s)
  checkCoastEarth(f)
  lightDeparture(f,{...s,phase:'loi'})
  assert.deepEqual([...f.params.slice(transferPacket,transferPacket+4)],[0,0,0,0])
  f.mode=7
  lightDeparture(f,s)
  checkCoastEarth(f)
  f.earthSize=.6
  lightDeparture(f,s)
  assert.notEqual(f.params[transferPacket],transferTag)
})

test('map, Earthset and insertion carry the current clock rate and acceleration through all joins',()=>{
  const m=flight('outward')
  m.s.level='hard'
  m.autoPlay=true
  const s=m.s,t=s.time
  m.advance(1/60,neutral())
  assert(s.order)
  m.step(t+14-s.time)
  assert(m.travelling)
  const arrival=departureSeconds+lookBackSeconds+portraitSeconds+navigationSeconds
  const chartEnd=arrival+eclipseSeconds
  close(transit(s,arrival).stop,shadowStart)
  close(transit(s,arrival+shadowSeconds).stop,shadowEnd)
  close(transit(s,transitSeconds,true).stop,approachAt)
  close(transit(s,departureSeconds+lookBackSeconds).stop,portraitStart)
  close(transit(s,departureSeconds+lookBackSeconds+portraitSeconds/2).stop,earthPhotoAt)
  close(transit(s,departureSeconds+lookBackSeconds+portraitSeconds).stop,portraitEnd)
  close(transit(s,chartEnd).stop,approachAt)
  close(transit(s,chartEnd+3.45).stop,earthsetAt)
  close(transit(s,chartEnd+approachSeconds).stop,GET.loi)
  const epsilon=.0001
  for(const knot of [fromEarth.start,fromEarth.end,portraitStart,portraitEnd,shadowStart,shadowEnd,approachAt,earthsetAt,GET.loi]){
    const rate=(dt:number)=>transit({...s,time:knot+dt,age:s.age+knot+dt-s.time}).rate
    close(rate(-epsilon),rate(0),.00002)
    close(rate(epsilon),rate(0),.00002)
    if(knot===earthsetAt)close(rate(0),39)
    if(knot===GET.loi)close(rate(0),1)
  }
  const mid=Math.round(60*chartEnd)+34
  for(let i=0;i<mid;i++)m.advance(1/60,neutral())
  assert(s.time>approachAt&&s.time<earthsetAt)
  const restore=flight('outward')
  restore.s=structuredClone(s)
  restore.autoPlay=true
  restore.rate=1
  const now=restore.s.time
  restore.advance(.05,neutral())
  close(restore.s.time,now+.05)
  restore.rate=0
  restore.s=structuredClone(s)
  for(let i=mid;i<Math.ceil((chartEnd+approachSeconds)*60-1e-6);i++){
    m.advance(1/60,neutral())
    restore.advance(1/60,neutral())
    close(restore.s.time,s.time,1e-8)
    assert.equal(restore.s.phase,s.phase)
  }
  assert.equal(s.phase,'loi')
  close(s.time,GET.loi)
  close(s.mcc,restore.s.mcc)
  close(s.smRcs,restore.s.smRcs)
  close(s.sps,restore.s.sps)
})

test('guided rendezvous plays every firing and slows down for the roll into docking attitude',()=>{
  const m=flight('rendezvous'),s=m.s
  const pulses=s.encounter!.pulses
  const seen=new Map<number,number>()
  let frames=0,roll=0,previous=1,eclipses=0
  while(s.phase==='rendezvous'&&frames<9600&&!s.failure){
    f.reset();lunarView(f,s,false)
    if(f.light<.5&&previous>=.5)eclipses++
    assert(Math.abs(f.light-previous)<.08)
    previous=f.light
    const pulse=activePulse(s)
    if(pulse)seen.set(pulse.begin,(seen.get(pulse.begin)??0)+1)
    if(s.time>=460287&&s.time<turning.settled)roll++
    m.advance(1/60,neutral())
    frames++
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,'dock')
  // Allow time for the attitude changes and four eclipses. The full
  // automated sequence should finish in under two and a half minutes.
  assert(frames/60>60&&frames/60<150)
  assert(roll>160)
  assert.equal(eclipses,2)
  assert.equal(seen.size,pulses.length)
  for(const n of seen.values())assert(n>30)
  const manual=flight('rendezvous')
  manual.rate=1
  const start=manual.s.time
  manual.advance(.1,neutral())
  close(manual.s.time,start+.1)
  manual.rate=50
  manual.advance(.1,neutral())
  close(manual.s.time,start+5.1)
  manual.rate=0;manual.s.level='hard'
  assert.equal(manual.speedFactor,1)
})

test('the Eagle tracking lens clears the real horizon and both spacecraft during the station-keeping roll',()=>{
  const m=flight('rendezvous'),s=m.s
  const shapes=new Map(['upper','drogue','lunarHatch','command','service','antenna'].map(id=>[id,sightLine(id)]))
  const calls=new Map<string,Matrix4>()
  const f=new Frame(new Map())
  f.draw=(id,pose)=>{if(typeof id==='string'&&shapes.has(id))calls.set(id,pose)}
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  const clear=()=>f.earth.angleTo(f.moon)-Math.asin(f.moonSize)
  for(const time of [460250,460293.57,460355,460385]){
    while(s.time<time-.0001&&s.phase==='rendezvous'&&!s.failure)m.step(Math.min(time-s.time,120))
    close(s.time,time)
    for(const aspect of [16/9,390/844]){
      calls.clear();w.reset();f.reset()
      w.draw(f,s,aspect,s.age)
      if(time===460250){assert(clear()<-Math.asin(f.earthSize));continue}
      if(time===460293.57){close(clear()/DEG,0,.015);continue}
      if(time===460355)close(clear()/DEG,3.1,.15)
      close(2*Math.asin(f.earthSize)/DEG,1.8973,.002)
      const c=f.cam,center=f.earth.clone().multiplyScalar(1e5).add(c.eye)
      const disc=c.ndc(center),eagle=c.ndc(V(0,4.7,0).applyMatrix4(calls.get('upper')!))
      close(disc.x,0,.025)
      assert(disc.y>.17&&disc.y<.33&&eagle.y<-.15&&eagle.y>-.36)
      assert(calls.has('command'))
      for(const [id,pose] of calls){
        for(const offset of [V(),c.right,c.up,c.right.clone().negate(),c.up.clone().negate()]){
          assert.equal(shapes.get(id)!(pose,c.eye,center.clone().addScaledVector(offset,1e5*f.earthSize)),'')
        }
      }
      const before=c.forward.clone(),earth=f.earth.clone()
      f.reset();w.yaw=.3;w.draw(f,s,aspect,s.age)
      assert(c.forward.angleTo(before)>.24)
      assert(earth.angleTo(f.earth)<.00001)
    }
  }
})

test('the transfer, release and four-jet clearance advance on the same orbit as the rehearsal',()=>{
  const m=flight('link'),s=m.s
  const initial=s.time,rcs=s.smRcs,sps=s.sps
  m.proceed()
  assert.equal(m.s.phase,'link')
  assert.equal(s.time,initial)
  let frames=0,sawOrbit=false,sawCoast=false,jets=0,releaseFuel=0,jetFuel=0
  while((s.phase==='link'||s.phase==='tei')&&!s.failure&&frames<5400){
    if(s.phase==='tei'&&!s.order&&s.age>3)m.proceed()
    if(orbitMap(s)!=null){
      if(s.phase==='link')sawOrbit=true
      else sawCoast=true
    }
    if(s.phase==='tei'&&s.leg===2&&!releaseFuel)releaseFuel=s.smRcs
    if(s.phase==='tei'&&s.leg===3&&!jetFuel)jetFuel=releaseFuel-s.smRcs
    if(s.leg===2&&s.telemetry.thrust){
      jets++
      assert.equal(s.telemetry.count,4)
      close(s.telemetry.thrust/s.telemetry.mass,2.2*.3048/clearanceSeconds)
      assert(s.time>GET.finalSep&&s.time<GET.finalSep+clearanceSeconds)
      close(axes(ships(s).cm)[1].x,1)
    }
    m.advance(1/60,neutral());frames++
  }
  assert(sawOrbit&&sawCoast&&jets>150)
  assert.equal(s.phase,'depart')
  assert.equal(s.time,GET.tei)
  const q=flight('depart').s
  close(s.orbit.r,q.orbit.r,.0001)
  close(s.orbit.u,q.orbit.u,.00001)
  close(s.orbit.v,q.orbit.v,.00001)
  close(s.burn!.duration,q.burn!.duration,.001)
  close(s.smRcs,q.smRcs,.00005)
  close(jetFuel,3.9812,.001)
  close(rcs-s.smRcs,39.34,.1) // includes crew transfer and coast usage
  assert.equal(s.sps,sps)
  assert(s.power.energy>q.power.energy*.999)
  assert.equal(s.failure,'')
})

// Record the transforms submitted by the real directors. Mesh buffers
// are CPU stand-ins so the same regression runs on a headless test host.
function testWorld(){
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  return w
}
function cameras(){
  const w=testWorld()
  const frame=new Frame(new Map())
  frame.cloth=()=>{}
  const shot=(s:State,mode:number,aspect:number,part:string)=>{
    frame.reset()
    frame.clock=s.time
    w.mode=mode
    let pose:Matrix4|undefined
    frame.draw=(name,m)=>{if(name===part)pose=m}
    w.draw(frame,s,aspect,s.age)
    w.frameCamera(frame,s)
    assert(pose,s.phase+' missing '+part)
    const c=frame.cam
    const centre=V(0,part==='upper'?4.7:-2,0).applyMatrix4(pose)
    const points=[centre,...axes(pose).map(v=>v.add(centre))].map(v=>c.ndc(v))
    return {points,view:c.forward.clone(),fov:c.fov,sun:frame.sun.clone(),light:frame.light}
  }
  const shots=(s:State,part:string)=>[shot(s,0,1.78,part),shot(s,0,.46,part),shot(s,1,1.78,part)]
  const change=(m:Mission,part:string,into:Phase,run:()=>void)=>{
    const s=m.s
    const prev=s.phase,before=shots(s,part)
    run()
    assert.equal(s.failure,'')
    assert.equal(s.phase,into)
    const after=shots(s,part)
    before.forEach((a,i)=>{
      const b=after[i],where=prev+' → '+into+' view '+i
      a.points.forEach((v,k)=>assert(v.distanceTo(b.points[k])<.005,where+' projected axis '+k+' shifted '+v.distanceTo(b.points[k])))
      assert(a.view.angleTo(b.view)<.001,where+' camera')
      assert(a.sun.angleTo(b.sun)<.001,where+' Sun')
      close(a.light,b.light,.002);close(a.fov,b.fov,.01)
    })
  }
  return change
}
function untilCutoff(m:Mission){
  while(m.pending>1/60+1e-6&&!m.s.failure)m.step(1/60)
  assert.equal(m.s.failure,'')
}

test('orbital cameras, docking axes and daylight carry across outbound handoffs on desktop and portrait',()=>{
  const change=cameras()
  const m=flight('tli')
  untilCutoff(m)
  change(m,'command','separate',()=>m.step(1/60))
  m.proceed();m.step(m.pending-.005)
  change(m,'command','transpose',()=>m.step(1/60))
  m.expedite();m.act()
  for(let i=0;i<36000&&m.s.docking.contactAge<captureTime('transpose')-.02&&!m.s.failure;i++)m.step(1/60)
  assert(m.s.docking.contactAge>=captureTime('transpose')-.02)
  change(m,'command','extract',()=>m.expedite())
  m.proceed();m.step(m.pending-.005)
  change(m,'upper','outward',()=>m.step(1/60))
  m.proceed();m.step(m.pending);m.step(m.pending-.005)
  change(m,'command','loi',()=>m.step(1/60))
  change(m,'command','capture',()=>m.proceed())
  untilCutoff(m)
  change(m,'command','orbit',()=>m.step(1/60))
  m.act();m.expedite();m.expedite()
  m.step(m.pending-.005)
  change(m,'upper','undock',()=>m.step(1/60))
  m.proceed();m.step(3);m.proceed();m.expedite()
  m.step(m.pending-.005)
  change(m,'upper','doi',()=>m.step(1/60))
  untilCutoff(m)
  change(m,'upper','low',()=>m.step(1/60))
  m.step(m.pending-.005)
  change(m,'upper','pdi',()=>m.step(1/60))
  change(m,'upper','brake',()=>m.proceed())
})

test('the hatch, ascent cabin, orbiting Eagle and departing Columbia stay in frame through changes of origin',()=>{
  const change=cameras()
  const landing=flight('landed')
  const time=landing.s.time
  landing.proceed()
  assert.equal(landing.s.time,time)
  landing.step(landing.pending-.005)
  change(landing,'upper','eva',()=>landing.step(1/60))
  close(landing.s.time,porchTime)
  const m=flight('return'),s=m.s
  const rest=s.time
  m.proceed()
  assert.equal(s.time,rest)
  assert(m.pending>36000)
  m.step(m.pending-.005)
  change(m,'upper','rise',()=>m.step(1/60))
  close(s.time,GET.liftoff)
  untilCutoff(m)
  change(m,'upper','rendezvous',()=>m.step(1/60))
  for(let j=1;j<events.length;j++)m.expedite()
  m.step(m.pending-.005)
  // Eagle drifts inside its half-degree deadband while Columbia waits.
  assert(axes(ships(s).cm)[1].angleTo(axes(ships(s).lm)[1].negate())<DEG)
  change(m,'upper','dock',()=>m.step(1/60))
  m.act()
  for(let i=0;i<36000&&s.docking.contactAge<captureTime('dock')-.02&&!s.failure;i++)m.step(1/60)
  assert(s.docking.contactAge>=captureTime('dock')-.02)
  change(m,'command','link',()=>m.expedite())
  m.proceed();m.step(m.pending-.005)
  change(m,'command','tei',()=>m.step(1/60))
  close(axes(ships(s).cm)[1].y,Math.sin(dockPitch))
  m.step(3);m.proceed()
  for(let j=0;j<3;j++)m.expedite()
  m.step(m.pending-.005)
  change(m,'command','depart',()=>m.step(1/60))
  untilCutoff(m)
  change(m,'command','inward',()=>m.step(1/60))
  m.proceed();m.step(m.pending);m.step(m.pending-.005)
  const cm=ships(s).cm
  axes(cm).forEach((a,i)=>assert(a.angleTo(axes(serviceAttitude(s))[i])<1e-6))
  const view=serviceView(cm,0,1.78)
  close(view.fov,47)
  const incoming=V(s.orbit.v,s.orbit.u,0).normalize()
  close(axes(cm)[1].dot(incoming),-Math.SQRT1_2)
  close(axes(cm)[1].z,Math.SQRT1_2)
  close(axes(serviceAttitude(s,0))[1].dot(incoming),-1)
  const right=V().crossVectors(view.at.clone().sub(view.eye),V(0,1,0)).normalize()
  assert(axes(cm)[1].dot(right)<-.88)
  assert(view.eye.distanceTo(view.at)>15)
  change(m,'command','service',()=>m.step(1/60))
})

test('the actual lunar overview retains the subsolar point, pole, and spacecraft under its marker',()=>{
  const m=flight('orbit'),s=m.s
  const direction=(p:{lat:number,lon:number})=>V(Math.cos(p.lat)*Math.cos(p.lon),Math.cos(p.lat)*Math.sin(p.lon),Math.sin(p.lat))
  m.proceed()
  const w={yaw:0,pitch:0,panX:0,panY:0,zoom:1}
  for(let j=0;j<100;j++){
    m.step(125)
    const sky=skyPositions(s.time)
    f.reset()
    lunarView(f,s,false)
    f.cam.eye.set(8,5,24);f.cam.target.set(0,0,0);f.cam.build(16/9)
    close(f.sun.y,direction(lunarTrack(s)).dot(direction(sky.sun)))
    const {point,b}=lunarCamera(f,s,1,w)
    assert.equal(f.mode,7)
    const local=new Quaternion().fromArray(f.params,124).normalize()
    assert(V(0,1,0).applyQuaternion(local).angleTo(direction(lunarTrack(s)))<1e-6)
    assert(f.sun.clone().applyQuaternion(local).angleTo(direction(sky.sun))<1e-6)
    close(point(s.orbit.theta,s.orbit.r).length(),0)
    const p=projection(f.cam,1600,900),marker=p(V())!,centre=p(b.moon)!
    close(Math.cos(s.orbit.theta),Math.cos(Math.atan2(marker.y-centre.y,marker.x-centre.x)))
    close(Math.sin(s.orbit.theta),Math.sin(Math.atan2(marker.y-centre.y,marker.x-centre.x)))
  }
})

// Frames at 60 Hz, only to end a crossing that hangs. Raised from 1900 on
// 22 December by the 4.3 s that the longer window passes and ramps take.
const longest=1900+258
test('both transfer arcs keep the departure in view, keep the ship on arrival, and avoid orientation flips',()=>{
  const w=testWorld()
  const f=new Frame(new Map());f.draw=()=>{};f.cloth=()=>{}
  for(const phase of ['outward','inward'] as const)for(const fast of [true,false]){
    const m=flight(phase),s=m.s,out=phase==='outward'
    m.proceed();m.step(out?14:2.7)
    m.fast=fast
    w.reset()
    const previous=new Map<number,Quaternion>()
    const size=new Map<number,{scale:number,major:number}>()
    const cleared=new Set<number>()
    const aspects=out&&!fast?[16/9,390/844,32/9,1/4]:[16/9,390/844]
    let count=0
    // The map hands over to the ship at the Moon's shadow. A fast crossing goes on to the approach.
    const handover=out?fast?approachAt:shadowStart:Infinity
    while(s.phase===phase&&s.time<handover&&count++<longest){
      const q=transit(s,0,fast)
      if(q.departure===undefined)for(const aspect of aspects){
        f.reset()
        w.draw(f,s,aspect,s.age)
        const c=f.cam
        const {b}=transferCamera(f,s,q,w)
        if(out)checkCoastEarth(f)
        const tangent=Math.tan(c.fov*DEG/2),depth=c.forward.dot(f.earth)
        const radius=f.params[transferPacket+2]
        // Keep measuring until the trailing limb has left the frustum.
        const visible=(axis:typeof c.right,t:number)=>
          Math.abs(axis.dot(f.earth))<=depth*t+radius*Math.hypot(1,t)
        const seen=visible(c.right,tangent*aspect)&&visible(c.up,tangent)
        if(out&&q.full&&!seen){
          assert(q.arrive>0,'Earth left before the turn')
          cleared.add(aspect)
        }
        if(out&&q.full&&seen){
          assert(!cleared.has(aspect),'Earth re-entered during the turn')
          const lens=tangent*Math.min(aspect,1)
          const scale=Math.tan(Math.asin(f.earthSize))/lens
          // At the edge of a wide screen perspective stretches the
          // disc. Project the two outer tangent rays as well.
          const angle=c.forward.angleTo(f.earth),r=Math.asin(radius)
          const major=(Math.tan(angle+r)-Math.tan(angle-r))/(2*lens)
          const last=size.get(aspect)
          if(last){
            const where='outbound Earth grew at '+s.time+' (aspect '+aspect+')'
            assert(scale<=last.scale+1e-7,where+' from '+last.scale+' to '+scale)
            assert(major<=last.major+1e-7,where+' across the screen from '+last.major+' to '+major)
          }
          if(q.lookBack!=null){
            close(Math.tan(c.fov*DEG/2)*Math.min(aspect,1),Math.tan(.597)*.658)
            if(q.portrait!=null)assert(scale>.074&&scale<.078)
          }
          size.set(aspect,{scale,major})
        }
        const view=projection(c,aspect,1)
        const subject=view(q.full&&q.pull<1?(out?b.earth:b.moon):V())
        assert(subject&&subject.x>0&&subject.x<aspect&&subject.y>0&&subject.y<1,phase+' '+s.time)
        assert(c.eye.distanceTo(b.earth)>EARTH.radius&&c.eye.distanceTo(b.moon)>MOON.radius)
        const next=transferOrientation(s).local.invert().multiply(capturePose(c).rotation)
        const last=previous.get(aspect)
        if(last)assert(next.angleTo(last)<5*DEG,phase+' turn at '+s.time)
        previous.set(aspect,next)
        if(q.arrive>0){
          const v=out?f.moon:f.earth,r=Math.asin(out?f.moonSize:f.earthSize)
          const half=c.fov*DEG*.5
          assert(Math.abs(Math.atan2(v.dot(c.up),v.dot(c.forward)))<half+r)
          assert(Math.abs(Math.atan2(v.dot(c.right),v.dot(c.forward)))<Math.atan(Math.tan(half)*aspect)+r)
        }
      }
      m.advance(1/60,neutral())
    }
    assert(count<longest&&previous.size===aspects.length)
    if(out&&!fast)assert.equal(cleared.size,aspects.length)
  }
})

test('assisted final descent retains all callouts and physics and yields immediately to the pilot',()=>{
  function descend(rate:number){
    const m=flight('final'),s=m.s
    m.proceed()
    m.rate=rate
    let peak=0,n=0
    while(s.phase==='final'&&n++<9000&&!s.failure){
      peak=Math.max(peak,m.speedFactor)
      if(s.descent.h<=31)assert.equal(m.speedFactor,1)
      m.advance(1/60,neutral())
    }
    assert.equal(s.phase,'landed')
    return {s,peak,n}
  }
  const one=descend(1),assisted=descend(0)
  assert(assisted.peak>2&&assisted.peak<3)
  assert(one.n>assisted.n*1.5)
  assert.deepEqual(assisted.s.log,one.s.log)
  assert.deepEqual(assisted.s.descent,one.s.descent)
  assert.deepEqual(assisted.s.stats,one.s.stats)
  const m=flight('final')
  m.proceed()
  for(let i=0;i<600;i++)m.advance(1/60,neutral())
  assert(m.speedFactor>2)
  const t=m.s.time
  m.advance(1/60,{...neutral(),y:1})
  close(m.s.time-t,1/60)
  assert.equal(m.speedFactor,1)
  for(const level of ['medium','hard'] as const){
    m.s.level=level
    m.s.descent.pilot=false
    assert.equal(m.speedFactor,1)
  }
})

test('the four lunar overview arcs clear the Moon in landscape and portrait',()=>{
  const w=testWorld(),f=new Frame(new Map())
  f.draw=()=>{};f.cloth=()=>{}
  const seen=new Set<string>()
  for(const start of ['orbit','link'] as const){
    const m=flight(start),s=m.s
    m.proceed()
    const moves=[16/9,390/844].map(aspect=>({aspect,move:new Handover()}))
    for(const {move} of moves)move.join(false)
    let n=0
    while(['orbit','link','tei'].includes(s.phase)&&n++<12000&&!s.failure){
      if(s.phase==='tei'&&!s.order&&s.age>3)m.proceed()
      const t=orbitMap(s)
      if(t!=null){
        if(t<1)seen.add(s.phase+s.leg)
        for(const {aspect,move} of moves){
          if(t===1){move.settle();continue}
          move.advance(true,1/60)
          f.reset()
          w.draw(f,s,aspect,s.age)
          const {b}=lunarCamera(f,s,t,w,move)
          const ray=f.cam.eye.clone().normalize()
          const closest=ray.multiplyScalar(Math.max(0,Math.min(f.cam.eye.length(),b.moon.dot(ray))))
          assert(closest.distanceTo(b.moon)>MOON.radius+15e3,s.phase+' obscured at '+s.time)
        }
      }
      m.advance(1/60,neutral())
    }
    assert.equal(s.failure,'')
    assert(n<12000)
  }
  assert.deepEqual([...seen],['orbit0','orbit2','link0','tei3'])
})

function onLunarMap(phase:'orbit'|'link'='orbit'){
  const m=flight(phase),s=m.s
  m.proceed()
  for(let i=0;i<4400&&orbitMap(s)!==1;i++)m.advance(1/60,neutral())
  assert.equal(orbitMap(s),1)
  return m
}

test('leaving and rejoining the lunar map after a large pan never flips the camera through the nadir',()=>{
  const s=onLunarMap().s
  const w=testWorld(),frame=new Frame(new Map())
  frame.draw=()=>{};frame.cloth=()=>{}
  // One near-vertical pass beside each end of the arc. Both are
  // reachable with the player's normal orbit and zoom controls.
  for(const aspect of [16/9,390/844])for(const [panX,panY,yaw,pitch,zoom] of [
    [-.793,-.247,-1.102,-.527,.733],[.017,-.284,2.425,-1.317,1.102]
  ]){
    w.reset()
    Object.assign(w,{panX,panY,yaw,pitch,zoom})
    const move=new Handover()
    move.join(true)
    let before:Quaternion|undefined
    for(let i=0;i<=240;i++){
      frame.reset();frame.clock=10+i/60
      w.draw(frame,s,aspect,s.age)
      w.frameCamera(frame,s)
      const share=move.advance(i<=120,i?1/60:0)
      const {b}=lunarCamera(frame,s,share,w,move)
      const {rotation}=capturePose(frame.cam)
      if(before)assert(before.angleTo(rotation)<5*DEG,'turn at '+[aspect,panX,i,before.angleTo(rotation)/DEG])
      assert(frame.cam.eye.distanceTo(b.moon)>MOON.radius+15e3,'eye under the relief')
      before=rotation
    }
  }
})

test('the accelerated lunar map keeps turning the same way when the ship moves through the camera arc',()=>{
  const m=onLunarMap(),s=m.s
  const start=s.time,states:State[]=[]
  for(let i=0;i<=240;i++){
    // Stress the camera even without the automatic rate ramp.
    if(i&&i<=120)m.step(1/60)
    else if(i)m.advance(1/60,neutral())
    states.push(structuredClone(s))
  }
  assert(s.time-start>1000)
  const w=testWorld(),frame=new Frame(new Map())
  frame.draw=()=>{};frame.cloth=()=>{}
  for(const aspect of [16/9,390/844])for(const [panX,panY,yaw,pitch,zoom] of [
    [0,0,0,0,1], [-.208,.078,-.218,.142,1.207],
    [2.054,1.490,2.687,-.120,1.092], [-.606,-.514,1.286,-.789,2.386],
    [-1.487,-2.336,.029,.751,.795], [.594,-.451,-2.582,-.762,.222]
  ]){
    w.reset()
    Object.assign(w,{panX,panY,yaw,pitch,zoom})
    const move=new Handover()
    move.join(false)
    let before:Quaternion|undefined
    for(const [i,state] of states.entries()){
      frame.reset();frame.clock=10+i/60
      w.draw(frame,state,aspect,state.age)
      w.frameCamera(frame,state)
      const share=move.advance(i>120,i?1/60:0)
      const {b}=lunarCamera(frame,state,share,w,move)
      // Measure camera motion against the stars. The local up vector
      // itself rotates over a degree per frame at full coast speed.
      const basis=frame.basis!
      const ground=M().makeBasis(V().fromArray(basis),V().fromArray(basis,3),V().fromArray(basis,6))
      const sky=ground.multiply(M().makeRotationZ(-greenwich(state.time)))
      const attitude=new Quaternion().setFromRotationMatrix(sky).invert().multiply(capturePose(frame.cam).rotation)
      if(before)assert(before.angleTo(attitude)<5*DEG,'turn at '+[aspect,panX,i,before.angleTo(attitude)/DEG])
      assert(frame.cam.eye.distanceTo(b.moon)>MOON.radius+15e3,'eye under the relief')
      before=attitude
    }
  }
})

test('resuming automatic speed in lunar orbit gives the map time to return and survives replay',()=>{
  for(const phase of ['orbit','link'] as const){
    const m=onLunarMap(phase),s=m.s
    for(let i=0;i<62;i++)m.advance(1/60,neutral())
    assert(m.speedFactor>600)
    const recording=new FlightRecording()
    m.rate=10
    const coast=s.time
    for(let i=0;i<120;i++)recording.advance(m,1/60,neutral())
    close(s.time-coast,20)
    const start=s.time
    m.rate=0
    const ticks:number[]=[]
    for(let i=0;i<120;i++){
      assert(m.speedFactor<=126,'map speed '+m.speedFactor+' at '+s.time)
      recording.advance(m,1/60,neutral())
      ticks.push(s.time)
    }
    close(s.time-start,252)
    const copy=new Mission('easy')
    copy.s=JSON.parse(JSON.stringify(s))
    close(copy.speedFactor,m.speedFactor)
    for(let i=0;i<120;i++)recording.advance(m,1/60,neutral())
    assert(m.speedFactor>600)
    const point=recording.select(m,-2.5)!
    close(point.s.time,ticks[89])
    assert.equal(point.rate,0)
  }
})

test('the docked pair keeps a steady camera while Earth passes under the spacecraft',()=>{
  const m=onLunarMap('link'),s=m.s,w=testWorld(),f=new Frame(new Map())
  f.draw=()=>{};f.cloth=()=>{}
  const before=new Map<number,Quaternion>()
  let lowest=1
  m.step(465760-s.time)
  while(s.time<466260){
    assert.equal(s.phase,'link')
    for(const aspect of [16/9,390/844]){
      f.reset();f.clock=s.age
      w.draw(f,s,aspect,s.age)
      lowest=Math.min(lowest,f.earth.y)
      const {rotation}=capturePose(f.cam),prev=before.get(aspect)
      if(prev)assert(prev.angleTo(rotation)<5*DEG,'docked view flipped at '+s.time)
      before.set(aspect,rotation)
    }
    m.step(19)
  }
  assert(lowest<-.995)
})
