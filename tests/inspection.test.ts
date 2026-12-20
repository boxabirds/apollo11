import assert from 'node:assert/strict'
import {test} from 'node:test'
import {job,tasks} from '../src/flight/fieldwork.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {dataCamera} from '../src/flight/dataCamera.ts'
import {surfaceCrew,type State} from '../src/flight/state.ts'
import * as eva from '../src/flight/eva.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin,place,pos} from '../src/world/fieldKit.ts'
import {cameraFrame} from '../src/world/dataCamera.ts'
import {closeups,exchanges,exposures,inspectionCrew,inspectionEnd,surveyStops} from '../src/flight/inspection.ts'
import {angle} from '../src/flight/math.ts'
import glove from '../src/data/glove.json' with {type:'json'}
import type {Matrix4} from 'three'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(m:number,s:number)=>110*3600+m*60+s
let anchor:State
const start=()=>structuredClone(anchor??=Mission.field('inspection','easy').s)

test('inspection fills the time between the sealed samples and the science bay',()=>{
  assert.equal(job.inspection,job.bulk+1)
  assert.equal(job.fetch,job.inspection+1)
  const s=new Mission('easy').s,a=s.astronaut
  Object.assign(a,{done:job.bulk,work:job.inspection,staging:false})
  const duration=tasks[job.inspection-1].seconds
  let last=fieldClock(s)
  assert.equal(last,met(36,7))
  for(let tick=1;tick<=duration*60;tick++){
    a.workAt=tick/60
    const now=fieldClock(s)
    assert(now>last&&now-last<.8,'clock jumped or stopped at '+a.workAt)
    last=now
  }
  assert(last>=met(52,16)&&last<met(52,57))
  Object.assign(a,{done:job.inspection,work:0,workAt:0})
  assert.equal(fieldClock(s),last)
})

test('a save made after the old camera hand-back keeps its next task and progress',()=>{
  for(let done=0;done<=12;done++)for(const work of done===12?[0]:[0,done+1]){
    const a={...surfaceCrew(),done,work,workAt:work?2.53:0,inspectionVersion:0}
    eva.migrateInspection(a)
    eva.migrateInspection(a)
    assert.equal(a.done,done+Number(done>=4))
    assert.equal(a.work,work+Number(work>=5))
    assert.equal(a.workAt,work?2.53:0)
  }
})

test('each man can reach forward to the other without crossing his chest',()=>{
  for(const pass of exchanges){
    const {pilot:p,commander:c}=pass
    const bearing=Math.atan2(p.x-c.x,p.z-c.z)
    for(const a of [angle(bearing-c.heading),angle(p.heading-bearing-Math.PI)]){
      assert(a>0&&a<Math.PI/4,'handoff behind or across the body')
    }
  }
})

test('both routes clear the pads and one another at walking speed',()=>{
  let last=[inspectionCrew(false,0),inspectionCrew(true,0)]
  const hz=120
  for(let i=1;i<=inspectionEnd*hz;i++){
    const t=i/hz,now=[inspectionCrew(false,t),inspectionCrew(true,t)]
    for(const [j,p] of now.entries()){
      assert(Math.hypot(p.x-last[j].x,p.z-last[j].z)*hz<=1.04,'too fast at '+t)
      assert(Math.abs(angle(p.heading-last[j].heading))*hz<2,'spun at '+t)
      for(const [x,z] of [[4.25,0],[0,4.25],[-4.25,0],[0,-4.25],[2.101,8.368]]){
        assert(Math.hypot(p.x-x,p.z-z)>.6,'pad or collector at '+t)
      }
    }
    assert(Math.hypot(now[0].x-now[1].x,now[0].z-now[1].z)>.9,'crew collision at '+t)
    last=now
  }
})

test('the pilot and commander shoot magazine S while the hood of the stereo camera reaches the soil',()=>{
  const m=new Mission('easy'),s=m.s=start(),a=s.astronaut
  const f=new Frame(new Map()),rigs:(Skeleton|undefined)[]=[]
  const photos:number[]=[],stops:number[]=[],pairs:number[]=[]
  const drawn:Matrix4[]=[]
  f.draw=(id,frame)=>{if(id==='closeupCamera')drawn.push(frame.clone())}
  for(let i=0;i<14000&&a.done<job.inspection;i++){
    if(s.hold){
      if(a.work===job.inspection&&!a.staging)stops.push(a.workAt)
      m.act()
    }
    if(i%30===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.inspection||a.staging||i%3)continue
    const t=a.workAt,c=lead(s),p=assistant(s)
    assert(p)
    drawn.length=0
    f.clock=s.age
    equipment(s,f,c,p)
    const gold=drawn[0]
    for(const [w,actor] of [c,p].entries()){
      const rig=rigs[w]=solvePose(actor.frame,actor.pose,s.age,rigs[w],.05) as Skeleton
      const shot=exposures.find(e=>e.pilot===!!w&&Math.abs(e.t-t)<=.025)
      if(shot&&!photos.includes(shot.frame)){
        photos.push(shot.frame)
        const camera=actor.pose.camera
        assert(camera&&actor.pose.reachRight===1,'missing grip on '+shot.frame)
        const lens=cameraFrame(camera,rig.chest,rig.limbs)
        const aim=V(0,0,1).transformDirection(lens)
        const goal=shot.target?place(s.descent,shot.target).add(V(0,shot.target.y,0)).sub(origin(lens)).normalize():
          V(0,0,1).transformDirection(actor.frame)
        assert(aim.dot(goal)>.996,'lens missed '+shot.frame)
      }
      if(w||t<49)continue
      assert.equal(drawn.length,1,'expected one stereo camera at '+t)
      const grip=V(...glove.anchor).applyMatrix4(rig.limbs[0].glove)
      assert(grip.distanceTo(pos(gold,0,.725,-.045))<.014,'loose handle at '+t)
      if(closeups.some(time=>Math.abs(time-t)<.025)){
        pairs.push(t)
        const base=origin(gold)
        assert(Math.abs(base.y-ground(base.x,base.z))<.012,'hood off the ground at '+t)
        let low=Infinity
        for(const x of [-.075,.075])for(const z of [-.075,.075]){
          const q=pos(gold,x,0,z)
          low=Math.min(low,q.y-ground(q.x,q.z))
        }
        assert(Math.abs(low)<1e-5,'hood not seated at '+t)
      }
    }
  }
  assert.deepEqual(stops,surveyStops)
  assert.deepEqual(photos,Array.from({length:30},(_,i)=>5897+i).filter(frame=>frame!==5904))
  assert.equal(pairs.length,closeups.length)
  assert.equal(a.done,job.inspection)
})

// GETs from Mobility and Photography and the Magazine S index. The
// 110:43:33 panorama link is the start of the walk with the camera,
// not a record of twelve shutter releases at once.
test('the inspection follows the recorded exchanges, shutter intervals and lines of sight',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  Object.assign(a,{done:job.bulk,work:job.inspection,staging:false})
  const at=(t:number)=>{a.workAt=t;return fieldClock(s)}
  const table=[
    [exchanges[0].offer[0],40,58],[exchanges[0].take[0],41,7],
    [29.2,42,14],[32.14,42,14],[43.9,43,33],[49,44,3],
    [88.1,47,18],[95.6,48,5],[108,50,26],[118,51,29],[exchanges[1].take[0],52,16]
  ]
  for(const [t,m,sec] of table)assert(Math.abs(at(t)-met(m,sec))<=30,'wrong GET at '+t)
  assert(Math.abs(at(closeups[1])-at(closeups[0])-25)<4,'first stereo pairs were about 25 s apart')
  // Flag and TV camera in 5905 and 5907. In 5916 the back of the
  // commander's suit is on the left and the collector on the right.
  const sight=(frame:number,target?:{x:number,z:number})=>{
    const t=exposures.find(e=>e.frame===frame)!.t,p=inspectionCrew(true,t)
    const c=target??inspectionCrew(false,t)
    return angle(Math.atan2(c.x-p.x,c.z-p.z)-p.heading)
  }
  assert(Math.abs(sight(5905,{x:6.52,z:8.47}))<.15)
  assert(Math.abs(sight(5907,{x:10.93,z:22}))<.16)
  assert(sight(5916)>0&&sight(5916)<.46,'commander missing from 5916')
  assert(sight(5916,{x:2.101,z:8.368})<0&&sight(5916,{x:2.101,z:8.368})>-.34)
})

test('seeking, scrubbing back and loading a save during the handoff preserve both tracks',()=>{
  const m=new Mission('easy'),s=m.s=start()
  const archive=new FlightArchive([start()])
  const to=(time:number)=>{
    const it=archive.seek(time,'easy','us',Infinity)
    let row=it.next()
    while(!row.done)row=it.next()
    return row.value
  }
  const play=(m:Mission)=>{
    const {s}=m,a=s.astronaut
    if(s.hold||Math.round(s.age*60)%60===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  let replay:Mission|undefined
  const samples:State[]=[]
  for(let i=0;i<10000&&s.astronaut.done<job.inspection;i++){
    play(m)
    if(replay)play(replay)
    const a=s.astronaut
    if(a.work!==job.inspection||a.staging)continue
    if(!replay&&a.workAt>=19){
      replay=new Mission('easy')
      replay.s=JSON.parse(JSON.stringify(s))
    }
    if(a.workAt>=[19.1,38,68,125.85][samples.length])samples.push(structuredClone(s))
  }
  assert.equal(samples.length,4)
  assert(replay)
  // Save files omit undefined properties. Compare the complete records as saved.
  assert.deepEqual(JSON.parse(JSON.stringify(replay.s)),JSON.parse(JSON.stringify(s)))
  for(const j of [0,2,1,3,0,3]){
    const expected=samples[j],got=to(expected.time)
    assert.deepEqual(dataCamera(got),dataCamera(expected))
    assert.deepEqual(got.astronaut,expected.astronaut)
  }
})
