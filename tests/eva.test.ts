import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {recoverFilm,lockFilm} from '../src/flight/closeout.ts'
import {bulkMass,openAt,firstCut,firstTip,finalCut,finalTip,sealBulk} from '../src/flight/bulk.ts'
import {Mission,evaTicks} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {sampleBounds,skinOffset} from '../src/flight/specimen.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {offAt,firstView} from '../src/flight/firstStep.ts'
import {dataCamera} from '../src/flight/dataCamera.ts'
import {taskIndex,objective,tasks,secondExit,secondLanding} from '../src/flight/eva.ts'
import {body as B,limits,EVA_WALK,EVA_LOPE,EARTH_WALK,gaitParameters} from '../src/flight/locomotion.ts'
import {M,V,Y,Frame} from '../src/gpu/geometry.ts'
import {solvePose} from '../src/world/body.ts'
import {lead,equipment,assistant,seismicStation} from '../src/world/moonwalk.ts'
import {specimenOffset} from '../src/world/rockSample.ts'
import {tubeTop} from '../src/world/driveTube.ts'
import {job,coreSites,coreMass,earlyMass,rockMass,dropAt,inspectAt,closeAt,strokeCount,pullAt,strokesAt} from '../src/flight/fieldwork.ts'
import {tubeDrive} from '../src/flight/coring.ts'
import {SampleBag} from '../src/cloth/sampleBag.ts'
import {surfaceFrame} from "../src/world/lander.ts"
import type {Matrix4} from 'three'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,v:number,tolerance=1e-6)=>assert.ok(Math.abs(x-v)<tolerance, x+' expected '+v)
const origin=(frame:Matrix4)=>V().setFromMatrixPosition(frame)
function check(body:ReturnType<typeof solvePose>){
  assert.ok(body.helmet.elements.every(Number.isFinite))
  for(const {arm,leg,wrist,sole,ankle} of body.limbs){
    assert(arm.upper.elements.every(Number.isFinite))
    assert(leg.lower.elements.every(Number.isFinite))
    near(leg.upper.determinant(),1)
    near(arm.upper.determinant(),1)
    near(origin(arm.upper).distanceTo(origin(arm.lower)),B.humerus)
    near(origin(wrist).distanceTo(origin(arm.lower)),B.forearm)
    near(origin(leg.upper).distanceTo(origin(leg.lower)),B.thigh)
    near(leg.end.distanceTo(origin(leg.lower)),B.shin)
    near(leg.end.distanceTo(ankle),0,.0001)
    assert(leg.flex<=limits.knee_angle[1]&&leg.flex>=0)
    assert(-arm.flex<=limits.elbow_flex[1]&&arm.flex<=0)
    assert.ok(sole.elements.every(Number.isFinite))
  }
}
test('skeletal segment lengths, knee and elbow limits throughout gait and reach',()=>{
  near(gaitParameters(EVA_WALK).stride,4.56*.3048)
  for(const speed of [0,.35,EVA_WALK,EARTH_WALK,EVA_LOPE]){
    for(let j=0;j<156;j++){
      const a=j*Math.PI/39
      const frame=M(0,0,2).multiply(Y(.9))
      check(solvePose(frame,{eva:speed!==EARTH_WALK,move:speed,step:a,
        right:speed===0?V(0,1.05,2.23):undefined,reach:speed===0?Math.sin(a)**2:0},a))
    }
  }
})
function descend(m:Mission){
  for(let j=0;j<Math.ceil(offAt*60)+4&&m.s.astronaut.ladder<1;j++){
    if(m.s.hold)m.act()
    m.step(1/60)
  }
  assert.equal(m.s.astronaut.ladder,1)
  for(let j=0;j<420&&firstView(m.s);j++)m.step(1/60)
  assert(!firstView(m.s))
}
test('one ballistic lunar hop has no mid-air steering, no repeat on hold and two contact prints',()=>{
  const m=Mission.start('eva','easy','ca')
  const {astronaut:a,descent:d}=m.s
  const step=1/60
  descend(m)
  const initial=a.prints.length
  let high=0,frames=0,landed=false
  const start=ground(d.x+a.x,d.z+a.z)
  for(let i=0;i<185;i++){
    m.step(step,{...neutral(),jump:true,x:frames>0?1:0})
    const actor=lead(m.s)
    check(solvePose(actor.frame,actor.pose,m.s.age))
    if(a.h>0){frames++;near(a.dx,0);near(a.dz,0)}
    else if(frames&&!landed){
      near(a.h,0);near(a.dy,0)
      near(ground(d.x+a.x,d.z+a.z),start)
      assert.equal(a.prints.filter(p=>p.crew===0).length,initial+4)
      landed=true
    }
    high=Math.max(high,a.h)
  }
  near(high,1.23**2/(2*MOON_G),.0002)
  near(frames*step,2*1.23/MOON_G,step)
  assert.equal(a.jumps,1)
})
test('lunar gear, sample mass, seismic deployment and assisted walk back to Eagle',()=>{
  const m=Mission.start('eva','medium','fr'),s=m.s,a=s.astronaut
  descend(m)
  let task=0
  for(let frame=0;frame<evaTicks&&s.phase==='eva';frame++){
    const next=taskIndex(s)
    if(s.hold)m.act()
    else if(a.ladder>=1&&!a.move&&!a.work){
      if(objective(s).ready)task++
      m.act()
    }
    m.step(1/60)
    if(frame%11===0&&s.phase==='eva'){
      const actor=lead(s)
      check(solvePose(actor.frame,actor.pose,s.age))
    }
    assert(taskIndex(s)>=next)
  }
  // Every numbered task, and the pictures at Little West crater.
  assert.equal(task,tasks.length+1)
  assert.equal(s.phase,'return')
  assert(a.seismic&&a.core&&a.laser&&a.flag&&a.sample)
  near(a.sampleMass,earlyMass+.5452+bulkMass)
  assert(a.prints.some(p=>p.crew===1))
  assert(s.stats.walked>26)
})
test('hard mode requires manual approach to the sample and forbids remote tools',()=>{
  const m=Mission.start('eva','hard','de')
  descend(m)
  m.act()
  assert.equal(m.s.astronaut.move,false)
  assert.equal(m.s.astronaut.work,0)
  assert.match(m.s.notice,/reach/)
})

test('progressive core resistance and separate first and second recovery',()=>{
  near(Math.hypot(coreSites[0].x-coreSites[1].x,coreSites[0].z-coreSites[1].z),4.508,.004)
  for(let id=0;id<2;id++){
    let depth=tubeDrive(strokesAt,id).depth
    assert(depth>.076&&depth<.102)
    for(let j=0;j<strokeCount;j++){
      const drive=tubeDrive(strokesAt+(j+1)*1.15,id)
      assert.equal(drive.impacts,j+1)
      assert(drive.depth>depth)
      depth=drive.depth
    }
    near(tubeDrive(pullAt+4,id).depth,depth)
    assert(depth>.188&&depth<.23)
    assert(tubeDrive(pullAt,id).force>tubeDrive(strokesAt,id).force*8)
  }
})
test('glove contact, anvil impact, gear retention, both boarding climbs',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  descend(m)
  const bag=new SampleBag(),parts=new Map<string,Matrix4[]>()
  const f=new Frame(new Map())
  f.draw=(id,matrix)=>{
    const key=String(id)
    const list=parts.get(key)??[]
    list.push(matrix);parts.set(key,list)
  }
  f.earth.set(.43,.892,.083).normalize()
  const touched=new Set<number>(),stops:number[]=[]
  let high=false,peak=0,boarded=false,leadClimbed=false,phase=0
  let prior:Matrix4|undefined
  const strikes=[0,0]
  for(let j=0;j<evaTicks&&s.phase==='eva';j++){
    if(s.hold){stops.push(a.workAt);m.act()}
    else if(!a.move&&!a.work)m.act()
    m.step(1/60)
    const coring=a.work===job.coreA||a.work===job.coreB
    if(s.phase!=='eva'||j%5!==0&&!coring&&a.work!==job.basalt)continue
    parts.clear()
    const actor=lead(s),pilot=assistant(s)
    const field=equipment(s,f,actor,pilot,bag)
    seismicStation(s,f,pilot)
    for(const key of ['extension','tongs','tongSlide','bagRim','bagBase','sample10072','hammer','bulkPan','bulkRim','bulkBase']){
      assert.equal(parts.get(key)?.length,1,key+' at '+[a.work,a.workAt])
    }
    // The camera is one object: lying on the table, or worn and drawn with
    // one suit. In the bulk sample the pilot has it for a while (pilot-camera.test.ts).
    const place=dataCamera(s),withPilot=!!pilot?.pose.camera,lying=place.to==='table'&&place.u>=1&&!withPilot
    assert.equal(!!actor.pose.camera,!lying&&!withPilot,'camera worn at '+[a.work,a.workAt])
    for(const key of ['filmBack','filmBody','filmSnap','filmLock'])assert.equal(parts.get(key)?.length,lying?1:undefined,key+' at '+[a.work,a.workAt])
    for(const key of ['rockBox','rockLid','tongJaw','coreTube','coreBit','coreCoupling','corePlug'])assert.equal(parts.get(key)?.length,2,key)
    const {rock,holder,base}=field.sample
    if(a.work===job.basalt){
      if(prior)assert(origin(rock).distanceTo(origin(prior))<.035,'sample discontinuity '+a.workAt)
      if(a.workAt>4&&a.workAt<dropAt)near(origin(rock).distanceTo(specimenOffset.clone().applyMatrix4(holder)),0,.0001)
      if(a.workAt>dropAt+1.46){
        const bounds=sampleBounds(base.clone().invert().multiply(rock))
        near(bounds.min.y,-skinOffset,.00005)
        assert(bounds.min.x>-.108&&bounds.max.x<.108&&bounds.min.z>-.073&&bounds.max.z<.073)
      }
      prior=rock
    }
    for(const member of [actor,pilot]){
      if(!member)continue
      const pose=member.pose
      if(!pose.leftAxis&&!pose.rightAxis)continue
      if(a.work)touched.add(a.work)
      for(const idle of [s.age,s.age+3.61]){
        const rig=solvePose(member.frame,pose,idle)
        for(const limb of rig.limbs){
          const {arm,k,leg,ankle,glove,holding}=limb
          if(!holding||((k<0?pose.reachRight:pose.reachLeft)??1)<.9999)continue
          const target=(k<0?pose.right!:pose.left!).clone()
          if('contactOffset' in limb&&limb.contactOffset){
            assert(k>0?pose.panels?.length:pose.rightPanels?.length)
            assert(limb.contactOffset.length()<=.04)
            target.add(limb.contactOffset)
          }
          const err=arm.end.distanceTo(target)
          peak=Math.max(peak,err)
          assert(err<.001,'reach '+[member===pilot?'pilot':'commander',k,a.work,a.workAt,err])
          near(leg.end.distanceTo(ankle),0,.001)
          near(V(0,-.093,.066).applyMatrix4(glove).distanceTo(target),0,.001)
        }
      }
    }
    for(let n=0;n<3*bag.w;n++)near(bag.p[n],bag.rest[n])
    assert(bag.p.every(Number.isFinite))
    const {head,tube}=field.core
    if(head&&tube&&a.workAt>=strokesAt&&a.workAt<=pullAt){
      const cap=V(0,tubeTop,0).applyMatrix4(tube)
      if(origin(head).y-cap.y>.104)high=true
      if(high&&origin(head).distanceTo(cap)<.0001){strikes[a.work-job.coreA]++;high=false}
    }
    if(a.work===job.board){
      phase=a.workAt
      if(phase>secondExit&&phase<secondLanding){
        assert(pilot,'pilot remains aboard')
        const inward=surfaceFrame(s.descent.x,s.descent.floor,s.descent.z).invert()
        const cabin=origin(pilot.frame).applyMatrix4(inward)
        assert(cabin.y>3.7&&cabin.z<1.62)
        boarded=true
      }
      if(phase>secondLanding-.2)leadClimbed=origin(actor.frame).applyMatrix4(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z).invert()).y>3.24
    }
  }
  assert.deepEqual(strikes,[strokeCount,strokeCount])
  for(const id of [job.tools,job.basalt,job.coreA,job.coreB,job.seal,job.flag,job.bulk,job.inspection,job.reflector,job.board])assert(touched.has(id))
  assert.deepEqual(stops.slice(-4),[closeAt,inspectAt,recoverFilm,lockFilm])
  const cut=stops.indexOf(openAt)
  assert.deepEqual(stops.slice(cut,cut+6),[openAt,firstCut,firstTip,finalCut,finalTip,sealBulk])
  assert(peak<.001)
  assert(boarded&&leadClimbed&&phase>=secondLanding)
  assert.equal(s.phase,'return')
  near(a.sampleMass,earlyMass+coreMass[0]+coreMass[1]+rockMass+bulkMass)
})

