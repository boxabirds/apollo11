import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {atTable,markWind} from '../src/flight/windTimes.ts'
import {trip} from '../src/flight/crater.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import type {State} from '../src/flight/state.ts'
import {crewList,surfaceWork} from '../src/flight/surfaceWork.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const read=(s:State,key:string)=>crewList(s).find(row=>row.id===key)!
const advance=(m:Mission)=>{
  const s=m.s,a=s.astronaut
  if(s.hold||!a.move&&!a.work&&Math.round(60*s.age)%60===0)m.act()
  m.step(1/60)
}
test('both cuff lists use the recorded order and named roles, with no invented times for omitted activities',()=>{
  assert.equal(surfaceWork.length,new Set(surfaceWork.map(row=>row.id)).size)
  const list=crewList()
  for(const role of ['commander','pilot'] as const){
    const schedule=list.filter(row=>row[role])
    assert(schedule.length>23)
    assert(schedule.every(row=>row.state==='waiting'))
    assert(schedule.every((row,i)=>row.get>109*3600&&row.get<112*3600&&(!i||row.get>=schedule[i-1].get)))
  }
  const foil=list.find(row=>row.id==='plant-foil')!
  assert.equal(foil.get,110*3600+200)
  assert(foil.pilot&&!foil.commander)
  assert.match(list.find(row=>row.id==='foil-pictures')!.commander!,/photograph/i)
  assert.match(list.find(row=>row.id==='camera-back')!.note!,/estimate|uncertain/i)
})
test('the live checklist follows both jobs through a pause, save, rewind and the TV sweep',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const q:State[]=[]
  const at=[1,atTable,11.9,39,markWind+.02,69.4,84]
  for(let i=0;i<60*440&&q.length<at.length;i++){
    advance(m)
    if((a.windAt??0)>=at[q.length])q.push(structuredClone(s))
  }
  assert.equal(q.length,at.length)
  assert(q[1].hold)
  assert.equal(read(q[2],'tv-pan').state,'doing')
  assert.equal(read(q[2],'weigh-bag').state,'doing')
  assert.equal(read(q[2],'plant-foil').state,'waiting')
  assert.equal(read(q[3],'weigh-bag').state,'done')
  assert.equal(read(q[5],'foil-pictures').state,'doing')
  assert.equal(read(q[5],'plant-foil').state,'done')
  assert.equal(read(q[5],'check-shadow').state,'doing')
  const early=structuredClone(q[2])
  early.time+=1800
  assert.deepEqual(crewList(early),crewList(q[2]),'a long pause cannot complete the work')
  const snapshot=unpackSave(JSON.parse(JSON.stringify(packSave({s:q[2],checkpoint:q[0]}))))
  assert.deepEqual(crewList(snapshot.s),crewList(q[2]))
  const replay=new FlightArchive([q[0]])
  for(const i of [5,3,2,6,4]){
    const g=replay.seek(q[i].time,'easy','us',Infinity)
    let next=g.next()
    while(!next.done)next=g.next()
    assert.deepEqual(crewList(next.value),crewList(q[i]))
  }
})
test('the checklist distinguishes a shared camera, the box left to the pilot and an optional crater visit',()=>{
  const m=Mission.field('inspection','easy'),s=m.s,a=s.astronaut
  let together=false,apart=false,grip=false
  for(let i=0;i<60*900&&a.done<job.coreA;i++){
    advance(m)
    if(i%24)continue
    if(a.work===job.inspection&&a.workAt>18.5&&a.workAt<20){
      const pair=read(s,'camera-pass')
      assert(pair.commander&&pair.pilot&&pair.state==='doing')
      together=true
    }
    if(a.trip===trip.pictures){
      assert.equal(read(s,'little-west').state,'doing')
      assert(read(s,'second-box').state!=='waiting')
      apart=true
    }
    if(a.wire&&a.wire.core>1&&a.wire.core<12){
      assert.equal(read(s,'free-heel').state,'doing')
      grip=true
    }
  }
  assert(together&&apart&&grip)
  assert.equal(read(s,'little-west').state,'done')
  const skipped=structuredClone(s)
  Object.assign(skipped.astronaut,{tripTime:0,trip:trip.out})
  assert.equal(read(skipped,'little-west').state,'skipped')
  assert.equal(read(skipped,'second-box').state,'done')
})
test('the complete walk starts and finishes each activity in order, including both sets of parallel work',()=>{
  const m=Mission.start('landed','easy'),s=m.s
  m.act()
  const changes=new Map(surfaceWork.map(row=>[row.id,['waiting']]))
  for(let i=0;i<60*3600&&s.phase==='eva';i++){
    if(i%6===0)for(const row of surfaceWork){
      const state=row.read(s),history=changes.get(row.id)!
      if(history.at(-1)!==state)history.push(state)
    }
    advance(m)
  }
  assert.equal(s.phase,'return')
  for(const row of surfaceWork){
    const state=row.read(s),history=changes.get(row.id)!
    if(history.at(-1)!==state)history.push(state)
  }
  assert.deepEqual([...changes].filter(([,history])=>history.join()!=='waiting,doing,done'),[])
})
test('an older save never gets ticks for the optional sequences it left out',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva'
  Object.assign(a,{ladder:1,done:job.seal,legacyTransfer:true})
  for(const id of ['foil-pictures','free-toe','free-heel','stereo-film','pocket','little-west'])
    assert.equal(read(s,id).state,'skipped',id)
  for(const id of ['call','bulk','table','first-core','seal'])assert.equal(read(s,id).state,'done',id)
})
