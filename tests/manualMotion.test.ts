import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,evaTicks} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {tableSpace,walkingSpace,avoidOverlap} from '../src/flight/crewClearance.ts'
import {job,ladderTime,buddyReturn,windSite} from '../src/flight/fieldwork.ts'
import {carryIn,returnFoil,collectFoilTime,secondStaff,staffSite} from '../src/flight/operations.ts'
import {crossingSpace,traverseSeconds} from '../src/flight/science.ts'
import {boulderStop} from '../src/flight/scienceSurvey.ts'
import {blockingPilot} from '../src/flight/eva.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function checkpoint(done:number,previous=false){
  const m=Mission.start('eva','easy')
  for(let i=0;i<evaTicks&&m.s.astronaut.done<done;i++){
    const {astronaut:a,hold}=m.s
    // Loading a save made before the survey starts free movement at
    // the bay. Keep the five original interception tests on that route.
    if(previous&&a.work===job.fetch&&!a.staging)a.survey=false
    if(hold||a.ladder===1&&!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  assert.equal(m.s.astronaut.done,done)
  m.s.level='hard'
  return m
}
test('a manual run at the pilot cannot cut through a ladder dismount already in progress in a save',()=>{
  const m=checkpoint(job.contingency),start=structuredClone(m.s)
  // A new game pairs both men's routes here. Only earlier saves can
  // still have a freely steered commander while the pilot comes down.
  start.astronaut.pilotAt=start.age
  let nearest=Infinity
  for(const z of [0,.46,.75,.96,1.12,1.29,1.7]){
    const s=m.s=structuredClone(start),a=s.astronaut
    let moving=true
    for(let i=0;i<(ladderTime+4)*60;i++){
      const dx=a.x-buddyReturn.x,dz=a.z-z
      if(Math.hypot(dx,dz)<.29)moving=false
      m.step(1/60,{...neutral(),yaw:Math.atan2(dx,dz),run:true,z:moving?-1:0})
      const p=assistant(s)?.frame.elements
      if(!p)continue
      const c=lead(s).frame.elements
      if(p[13]-c[13]<1.78)nearest=Math.min(nearest,Math.hypot(c[12]-p[12],c[14]-p[14]))
    }
  }
  assert(nearest>=walkingSpace-1e-7&&nearest<1.16,'closest approach '+nearest)
})
test('instruments and foil wait with the carrier during interception and resume after the player moves',()=>{
  for(const scenario of ['earlier walk','survey','foil']){
    const science=scenario!=='foil'
    const m=checkpoint(science?job.fetch:job.coreB,scenario==='earlier walk'),start=structuredClone(m.s)
    const duration=science?traverseSeconds:collectFoilTime
    const route=science?carryIn:returnFoil
    for(const attack of ['block','walk','lope','jump','wait']){
      const s=m.s=structuredClone(start),a=s.astronaut
      const clock=()=>science?a.carryTime:a.foilTime
      // Far enough along that a loping commander gets there first. At
      // Apollo 11's 1.04 m/s he only overtakes the 0.945 m/s carry near
      // its end (26 to 27 s of 28.32); at 1.4 m/s that was 12 s.
      const block=route(science?26.5:6.19)
      if(attack==='block'&&scenario==='survey'){
        // A commander leaving after the stereo pair cannot overtake the
        // loaded pilot from the photo site. Intercept from the side.
        Object.assign(a,{x:block.x+3,z:block.z,dx:0,dz:0,feet:null})
      }
      let nearest=Infinity,walking=true,stall=0
      for(let i=0;i<(duration+4)*60;i++){
        const dx=a.x-(attack==='block'?block.x:a.partnerX),dz=a.z-(attack==='block'?block.z:a.partnerZ)
        if(attack==='block'&&Math.hypot(dx,dz)<.29)walking=false
        const before=clock()
        m.step(1/60,{...neutral(),yaw:Math.atan2(dx,dz),z:walking&&attack!=='wait'?-1:0,
          run:attack!=='walk',jump:attack==='jump'&&i%177===32})
        const distance=Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)
        nearest=Math.min(nearest,distance)
        if(clock()===before&&before<duration)stall++
        // After a long wait the pilot leaves the route to go around.
        if(before<duration&&!a.carryRejoin){
          const p=route(clock())
          assert(Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)<1e-7)
        }
      }
      const limit=science?walkingSpace:tableSpace
      assert(nearest>=limit-1e-7,[science,attack,nearest].join(' '))
      if(attack==='wait')assert.equal(clock(),duration)
      if(attack==='block'){
        assert(stall>60,scenario+' '+stall+' blocked ticks')
        // Step aside from the reserved route and let the carrier pass.
        const bearing=science?Math.PI/2:-Math.PI/2
        for(let i=0;i<(duration+6)*60&&clock()<duration;i++){
          m.step(1/60,{...neutral(),yaw:bearing,z:i<4*60?-1:0})
        }
        assert.equal(clock(),duration)
      }
    }
  }
})
test('the pilot says so, then carries the instruments around a commander who never moves',()=>{
  const earlier=checkpoint(job.fetch,true).s,survey=checkpoint(job.fetch).s
  assert(earlier.astronaut.carryTime<.1)
  assert.equal(survey.astronaut.carryTime,boulderStop+1/60)
  const m=new Mission('hard')
  for(const hz of [30,60,120])for(const at of [5,9.24,13,17,19.8,22]){
    const start=at<boulderStop?earlier:survey
    const s=m.s=structuredClone(start),a=s.astronaut,spot=carryIn(at)
    a.x=spot.x;a.z=spot.z;a.dx=a.dz=0;a.feet=null
    let nearest=Infinity,fastest=0,slip=0,notice=0,detour=0,resumed=0
    let x=a.partnerX,z=a.partnerZ,soles=a.partnerFeet?.pads.map(p=>({...p.sole,moving:p.moving}))
    let frames=0
    for(;frames<90*hz&&a.carryTime<traverseSeconds;frames++){
      const clock=a.carryTime,away=!!a.carryRejoin
      m.step(1/hz,neutral())
      assert(a.carryTime>=clock)
      if(!notice&&blockingPilot(s))notice=frames/hz
      if(a.carryRejoin)detour+=1/hz
      else if(away)resumed++
      nearest=Math.min(nearest,Math.hypot(a.x-a.partnerX,a.z-a.partnerZ))
      fastest=Math.max(fastest,Math.hypot(a.partnerX-x,a.partnerZ-z)*hz)
      x=a.partnerX;z=a.partnerZ
      const next=a.partnerFeet!.pads.map(p=>({...p.sole,moving:p.moving}))
      // A boot on the ground stays there, on both changes of controller.
      if(soles&&(away||a.carryRejoin))for(let i=0;i<2;i++){
        const p=soles[i],q=next[i]
        if(!p.clearance&&!q.clearance&&!p.moving&&!q.moving)slip=Math.max(slip,Math.hypot(p.x-q.x,p.z-q.z))
      }
      soles=next
    }
    const label=[hz,at,'nearest',nearest,'fastest',fastest,'slip',slip,'notice',notice,'detour',detour,'end',frames/hz].join(' ')
    assert.equal(a.carryTime,traverseSeconds,label)
    assert(notice>0&&detour>0&&resumed===1,label)
    assert(nearest>=crossingSpace-1e-7,label)
    assert(fastest<1.3,label)
    assert(slip<.002,label)
    assert(!blockingPilot(s),label)
    if(process.env.REPORT)console.log(label)
  }
})

test('a legacy overlap can be escaped without moving one astronaut through the other',()=>{
  assert.deepEqual(avoidOverlap(.04,0,-.04,0,1),{x:0,z:0})
  assert.deepEqual(avoidOverlap(.04,0,.03,0,1),{x:.03,z:0})
  assert.deepEqual(avoidOverlap(0,0,0,.03,1),{x:0,z:.03})
})

test('releasing a strafe preserves heading and an airborne save retains the actual two boot trajectories',()=>{
  const m=Mission.field('science','hard'),s=m.s,a=s.astronaut
  const yaw=a.heading-Math.PI
  for(let i=0;i<180;i++)m.step(1/60,{...neutral(),yaw,x:i<110?-1:0})
  assert(Math.abs(a.heading-yaw-Math.PI)<1e-6)
  const start=structuredClone(s)
  let resumed=false,landed=false,peak=0,previous=lead(s).pose.treads!
  const b=Mission.field('science','hard')
  for(let i=0;i<320;i++){
    const input={...neutral(),yaw,z:i<127?-1:1,x:i<127?0:1,jump:i===115,run:true}
    m.step(1/60,input)
    if(resumed){
      b.step(1/60,input)
      assert.deepEqual(a.feet,b.s.astronaut.feet)
    }else if(a.h>.23){
      b.s=JSON.parse(JSON.stringify(s))
      resumed=true
    }
    if(resumed&&!a.h)landed=true
    const soles=lead(s).pose.treads!
    for(let j=0;j<2;j++){
      const p=soles[j].elements,q=previous[j].elements
      peak=Math.max(peak,Math.hypot(p[12]-q[12],p[13]-q[13],p[14]-q[14])*60)
    }
    previous=soles
  }
  assert(resumed&&landed&&a.jumps===start.astronaut.jumps+1)
  assert(peak<7.5,'peak sole speed '+peak)
})

test('the pilot can finish a blocked foil carry and the commander can regain the table past the mast',()=>{
  const m=Mission.field('basalt','hard'),start=structuredClone(m.s)
  for(const hz of [30,60,120])for(const target of [returnFoil(5.31),windSite]){
    const s=m.s=structuredClone(start),a=s.astronaut
    let worst=Infinity,delay=0,walking=true
    for(let i=0;i<18*hz;i++){
      const x=a.x-target.x,z=a.z-target.z
      if(Math.hypot(x,z)<.3)walking=false
      const t=a.foilTime
      m.step(1/hz,{...neutral(),z:walking?-1:0,run:true,yaw:Math.atan2(x,z)})
      if(a.foilTime===t)delay++
      worst=Math.min(worst,Math.hypot(a.x-a.partnerX,a.z-a.partnerZ))
    }
    assert(delay>hz&&a.foilTime<6)
    s.level='easy'
    for(let i=0;i<46*hz&&(a.done===job.coreB||a.foilTime<collectFoilTime);i++){
      if(a.done===job.coreB&&(s.hold||!a.move&&!a.work&&i%hz===0))m.act()
      m.step(1/hz)
      worst=Math.min(worst,Math.hypot(a.x-a.partnerX,a.z-a.partnerZ))
      const staff=staffSite(a)
      if(staff)assert(Math.hypot(a.x-staff.x,a.z-staff.z)>=.377-1e-8)
    }
    assert.equal(a.done,job.tools)
    assert(worst>=tableSpace-1e-7)
    assert.equal(a.foilTime,collectFoilTime)
    assert.equal(staffSite(a),secondStaff)
  }
})
