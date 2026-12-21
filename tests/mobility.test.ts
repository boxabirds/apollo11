import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {dataCamera} from '../src/flight/dataCamera.ts'
import {firstCut,bulkCrew,bulkSeconds} from '../src/flight/bulk.ts'
import {angle} from '../src/flight/math.ts'
import {release,cloud} from '../src/flight/regolith.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {scuffPose} from '../src/flight/mobility.ts'
import {workProgress} from '../src/flight/operations.ts'
import type {State,Print} from '../src/flight/state.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const get=(m:number,s:number)=>110*3600+m*60+s
const within=(t:number,m:number,s:number)=>assert(Math.abs(t-get(m,s))<30,t-get(m,s)+' s from 110:'+m+':'+s)

// Apollo Lunar Surface Journal, Mobility and Photography. The film shows
// preparation before the call. He does not make the first cut until later.
test('prepare the bulk sample and try the gaits, break for the call, kick the soil before the bootprint pictures',()=>{
  const m=Mission.field('flag','easy'),s=m.s,a=s.astronaut
  const points:State[]=[]
  let fraction=0
  const kicks:{t:number,mark:Print}[]=[]
  let table=Infinity,west=Infinity,hop=Infinity,first=Infinity,camera=Infinity,seconds=0
  let previous=s.time,age=s.age
  let copy:Mission|undefined
  const step=(v:Mission)=>{
    const q=v.s,r=q.astronaut
    if(q.hold||!r.work&&!r.move&&Math.round(q.age*60)%30===0)v.act()
    v.step(1/60)
  }
  for(let i=0;i<36000&&a.done<job.bulk&&!a.pilotCamera;i++){
    const n=a.prints.length
    step(m)
    assert(s.time>=previous);previous=s.time
    if(copy)step(copy)
    if(a.work===job.bulk&&!a.staging){
      const progress=workProgress(s,bulkSeconds)
      assert(progress>=fraction)
      fraction=progress
      const plan=dataCamera(s)
      if(plan.to==='table'&&plan.u===1)table=Math.min(table,s.time)
      if(a.errand?.leg===2)west=Math.min(west,s.time)
      if(a.partnerJump?.h)hop=Math.min(hop,s.time)
      if(a.workAt>=firstCut)first=Math.min(first,s.time)
      if(a.pilotCamera)camera=s.time
      if(s.time>=get(16,30)&&s.time<get(18,21)){
        seconds+=s.age-age
        assert.equal(plan.to,'table')
        assert.equal(plan.u,1)
        assert.equal(a.bulkMass,0)
        if(!copy){
          copy=new Mission('easy');copy.s=JSON.parse(JSON.stringify(s))
          points.push(structuredClone(s))
        }
      }
    }
    for(let j=n;j<a.prints.length;j++){
      const mark=a.prints[j]
      if(mark.contact?.kind!=='scuff')continue
      const foot=scuffPose(a)
      assert(foot&&foot.lift<.0001&&foot.foot===mark.foot)
      kicks.push({t:s.time,mark})
      if([1,5,9,11].includes(kicks.length))points.push(structuredClone(s))
    }
    age=s.age
  }
  within(table,12,32)
  within(west,13,15)
  assert(hop>west&&hop<get(15,47),'hops before the call')
  assert(seconds>10)
  // The 22:40 call is before the cable clearance.
  within(first,23,32)
  within(camera,24,35)
  assert.equal(kicks.length,11)
  within(kicks[0].t,18,31)
  within(kicks[8].t,19,30)
  within(kicks[9].t,20,6)
  assert(kicks[9].mark.z-kicks[8].mark.z>4)
  for(const [i,{t,mark}] of kicks.entries()){
    assert(t>=get(18,31)&&t<get(21,8))
    assert.equal(mark.foot,i===8?1:-1)
    assert.equal(mark.crew,1)
    const fan=release(mark,s.descent.x,s.descent.z)
    assert(fan&&fan.mass>=.0045&&fan.mass<=.0135,'mass at ' +i+': '+fan?.mass)
    const grains=cloud(fan)
    const x=grains.reduce((u,g)=>u+g.mass*g.vx,0),z=grains.reduce((u,g)=>u+g.mass*g.vz,0)
    const facing=i===0?Math.PI-.231:i===1?1.339:-.231
    assert(Math.abs(angle(Math.atan2(x,z)-facing))<.24,'direction at kick '+i)
  }
  assert(copy)
  const plain=(q:State)=>JSON.parse(JSON.stringify(q))
  assert.deepEqual(plain(copy.s),plain(s))
  const saved=packSave({s,checkpoint:points[2]})
  assert(saved.sole64?.length)
  const restored=unpackSave(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(restored.s,plain(s))
  assert.deepEqual(restored.checkpoint,plain(points[2]))
  const archive=new FlightArchive([points[0]])
  for(const i of [3,1,4,2,4]){
    const result=archive.seek(points[i].time,'easy','us',Infinity)
    let at=result.next()
    while(!at.done)at=result.next()
    assert.deepEqual(at.value.astronaut,points[i].astronaut)
  }
})

test('all 22 collection trips respect the 1.04 m/s limit on the outward and return legs',()=>{
  let last=bulkCrew(0)
  for(let i=1;i<=bulkSeconds*120;i++){
    const next=bulkCrew(i/120)
    const pace=Math.hypot(next.x-last.x,next.z-last.z)*120
    assert(pace<1.040001,pace+' m/s at '+i/120)
    last=next
  }
})
