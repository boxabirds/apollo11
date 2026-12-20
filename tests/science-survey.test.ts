import type {Mark} from '../src/flight/surfaceRoute.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import type {State} from '../src/flight/state.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/jobs.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {lunarSurface} from '../src/flight/rocks.ts'
import {fieldClock,carryIn,bayCrew,scienceCrew} from '../src/flight/operations.ts'
import {deploySeconds,unloadSeconds,seismicDeployment} from '../src/flight/science.ts'
import {offloadPhotos,deploymentPhotos,serviceTime,surveyStep,surveyTime,offloadCrew,deploymentCrew,surveyWalkStart,boulderStop} from '../src/flight/scienceSurvey.ts'
import {angle} from '../src/flight/math.ts'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {stereoCamera,onBoulder} from '../src/world/closeupCamera.ts'
import {inspectionPhoto} from '../src/world/pilotCamera.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {lead} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const get=(h:number,m:number,s:number)=>h*3600+m*60+s
const near=(n:number,m:number,eps=1e-6)=>assert(Math.abs(n-m)<eps,n+' vs '+m)
const spot=(t:number)=>deploymentCrew(t,scienceCrew(false,Math.min(surveyWalkStart,t)))
test('magazine S offload through the final level check, on one clock for both suits',()=>{
  // ALSJ a11.clsout, photo catalogue and Pustynski stations, in
  // docs/audit/surface-record.md. Intermediate triggers are estimates.
  const anchors:Record<number,number>={
    5927:get(110,53,38),5928:get(110,53,38),5929:get(110,54,4),5930:get(110,55,49),
    5941:get(110,57,5),5942:get(110,58,16),5943:get(110,58,24),5944:get(110,58,24),
    5945:get(110,59,28),5946:get(111,4,56),5947:get(111,6,20),5948:get(111,6,34),
    5952:get(111,7,40),5953:get(111,9,46)
  }
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=1220;a.pilotAt=40;a.ladder=1;a.survey=true
  let prior=get(110,52,25),frame=5927
  const pan:number[]=[]
  for(const bay of [true,false]){
    const id=bay?job.fetch:job.reflector,T=bay?unloadSeconds:deploySeconds
    Object.assign(a,{work:id,done:id-1,workAt:0,carryTime:0})
    const photos=[...(bay?offloadPhotos:deploymentPhotos)]
    let last:Mark[]|undefined
    const dt=1/120
    for(let i=0;i<18000;i++){
      const t=a.workAt,u=surveyTime(a),time=fieldClock(s)
      near(serviceTime(id,u),t)
      assert(time>=prior);prior=time
      const c=bay?offloadCrew(u):spot(t)
      const p=bay?t>=T?carryIn(a.carryTime):bayCrew(true,t):scienceCrew(true,t)
      if(last)for(const [k,q] of [c,p].entries()){
        const r:Mark=last[k]
        assert(Math.hypot(q.x-r.x,q.z-r.z)<=1.04*dt,'pace at '+[id,k,t])
        assert(Math.abs(angle(q.heading-r.heading))<2.42*dt,'turn at '+[id,k,t])
      }
      last=[c,p]
      assert(Math.hypot(c.x-p.x,c.z-p.z)>1.2,'too close at '+[id,t])
      if(photos.length&&photos[0].t<=u){
        const photo=photos.shift()!
        assert.equal(photo.frame,frame++)
        const expected=anchors[photo.frame]
        if(expected)near(time,expected,30)
        if(photo.frame===5946)assert.equal(seismicDeployment(t).wings,0)
        if(photo.frame===5947)assert.equal(seismicDeployment(t).wings,1)
        if(photo.frame>=5948)assert.equal(seismicDeployment(t).wings,2)
        if(photo.frame>=5930&&photo.frame<=5941){
          near(Math.hypot(c.x,c.z),20.08,.1)
          pan.push(c.heading)
        }
        Object.assign(a,c)
        const actor=lead(s)
        inspectionPhoto(s,actor,false)
        const camera=actor.pose.camera?.other
        assert(camera&&actor.pose.reachRight===1,'right hand at '+photo.frame)
        if(photo.target){
          const q=photo.target
          const x=s.descent.x+q.x,z=s.descent.z+q.z
          const target=V(x,ground(x,z)+q.y,z)
          assert(V(0,0,1).transformDirection(camera).angleTo(target.sub(origin(camera)))<.01)
        }
      }
      if(t===T){
        if(!bay||a.carryTime>=boulderStop)break
        a.carryTime=Math.min(boulderStop,a.carryTime+dt)
      }
      a.workAt=surveyStep(id,t,dt)
    }
    assert.equal(photos.length,0)
  }
  assert.equal(frame,5954)
  assert.equal(pan.length,12)
  for(let i=1;i<12;i++)near(angle(pan[i]-pan[i-1]),-Math.PI/6)
  near(prior,get(111,9,50))
})

test('the Gold camera changes hands, travels with the commander and comes to rest on the mapped rock',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=1200
  Object.assign(s.descent,{x:.001,z:.018})
  Object.assign(a,{ladder:1,pilotAt:91,done:job.inspection,work:job.fetch,survey:true,staging:false})
  const f=new Frame(new Map())
  let draws=0
  f.draw=id=>{if(id==='closeupCamera')draws++}
  for(const [bay,times] of [[true,[0,.6,1.13,2,14,32,59]],[false,[0,1.5,3.4,4.4,6,7.02,10,16,74]]] as const){
    a.work=bay?job.fetch:job.reflector;a.done=a.work-1
    for(const t of times){
      a.workAt=serviceTime(a.work,t)
      Object.assign(a,bay?offloadCrew(t):spot(a.workAt))
      const c=lead(s)
      draws=0
      inspectionPhoto(s,c,false)
      const model=stereoCamera(f,s,M(),c)
      assert.equal(draws,1)
      assert(model)
      const base=origin(model)
      if(!bay&&t>=6){
        near(base.y,lunarSurface().height(base.x,base.z),.012)
        assert(base.y>ground(base.x,base.z)+.25)
        assert(!c.pose.reachLeft)
      }else{
        const right=bay&&t<1,point=right?c.pose.right:c.pose.left
        assert(point&&point.distanceTo(pos(model,0,.725,-.045))<.069,'lost camera '+[bay,t])
        const arm=solvePose(c.frame,c.pose,s.age).limbs[right?0:1]
        assert(pos(arm.glove,0,-.093,.066).distanceTo(point)<.012,'glove '+[bay,t])
      }
    }
  }
})

test('play, a mid-traverse save and scrub in either direction agree through unloading and deployment',()=>{
  const m=Mission.field('science','easy')
  const archive=new FlightArchive([structuredClone(m.s)])
  const play=(m:Mission)=>{
    const {s}=m,a=s.astronaut
    if(s.hold||Math.round(s.age*60)%60===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  const times=[get(110,56,14),get(110,58,21),get(110,59,30),get(111,6,26),get(111,9,42)]
  const checkpoints:State[]=[]
  let copy:Mission|undefined,previous=0
  for(let i=0;i<15000&&m.s.astronaut.done<job.reflector;i++){
    play(m)
    if(copy)play(copy)
    const {s}=m,a=s.astronaut
    assert(s.time>=previous)
    previous=s.time
    if(s.time>=times[checkpoints.length]){
      checkpoints.push(structuredClone(s))
      if(checkpoints.length===2){
        assert.equal(a.work,job.fetch)
        assert(a.carryTime>0)
        copy=new Mission('easy')
        copy.s=JSON.parse(JSON.stringify(s))
      }
    }
  }
  assert.equal(checkpoints.length,times.length)
  assert.equal(m.s.astronaut.done,job.reflector)
  assert(copy)
  assert.deepEqual(JSON.parse(JSON.stringify(m.s)),JSON.parse(JSON.stringify(copy.s)))
  for(const i of [0,3,2,4,1,4]){
    const s=checkpoints[i]
    const it=archive.seek(s.time,'easy','us',Infinity)
    let q=it.next()
    while(!q.done)q=it.next()
    assert.deepEqual(q.value.astronaut,s.astronaut)
  }
})

test('the commander stays on the near side of the ALSCC boulder while lowering the camera',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  Object.assign(a,{done:job.fetch,work:job.reflector,staging:false,survey:true,ladder:1})
  const stone=origin(onBoulder(s))
  const previous=[V(),V()]
  for(let i=0;i<=11*120;i++){
    a.workAt=serviceTime(job.reflector,i/120)
    Object.assign(a,spot(a.workAt))
    const boots=lead(s).pose.treads!
    for(const k of [0,1]){
      const place=origin(boots[k])
      assert(Math.hypot(place.x-stone.x,place.z-stone.z)>.34,'over the rock at '+i)
      if(i)assert(place.distanceTo(previous[k])*120<5,'abrupt vertical motion at '+i)
      previous[k]=place
    }
  }
})
