import {fieldClock} from '../src/flight/operations.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {earlyClock,descentPhotos,elapsedOutside,firstMinutes,walkOut,meetingEnd,outsideCrew} from '../src/flight/firstMinutes.ts'
import {cameraFrame} from '../src/world/dataCamera.ts'
import {solvePose} from '../src/world/body.ts'
import type {State} from '../src/flight/state.ts'
import {job} from '../src/flight/jobs.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {ladderTime} from '../src/flight/ladder.ts'
import {origin,place} from '../src/world/fieldKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const at=(m:number,s:number)=>109*3600+m*60+s

// ALSJ One Small Step, the caption times for AS11-40-5862–5871,
// the film after 109:44:28 and the thermal blanket at 109:47:52.
test('the commander photographs the descent, jumps three times and only then rolls the blanket',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
  let roll=Infinity,base=0,high=0,air=0,previous=0
  f.draw=(id,matrix)=>{
    if(id!=='mesaBar')return
    const h=origin(matrix).y
    if(!base)base=h
    if(h>base+.012)roll=Math.min(roll,s.time)
  }
  const exposures:number[]=[],jumps:{height:number,flight:number}[]=[]
  const dt=1/60
  let hops=0,moving=false
  for(let i=0;i<12000&&s.time<at(49,39)&&a.done<job.station;i++){
    if(s.hold||!a.work&&!a.move&&i%30===0)m.act()
    m.step(dt)
    if(a.h>0){high=Math.max(high,a.h);air+=dt}
    else if(air>0){jumps.push({height:high,flight:air});high=air=0}
    if((a.partnerJump?.h??0)>0){
      if(!moving)hops++
      moving=true
    }else moving=false
    if(i%3)continue
    const c=lead(s),p=assistant(s)
    f.clock=s.age
    equipment(s,f,c,p)
    const id=c.pose.camera?.exposure
    if(id&&id!==previous){
      assert(c.pose.camera?.other&&(c.pose.reachRight??0)>.999&&c.pose.camera.mount===0)
      const shot=descentPhotos[exposures.length]
      assert(shot&&shot.frame===id)
      const pose=solvePose(c.frame,c.pose,s.age),lens=cameraFrame(c.pose.camera,pose.chest,pose.limbs)
      const direction=place(s.descent,shot.target).add(V(0,shot.target.y,0)).sub(origin(lens)).normalize()
      assert(V(0,0,1).transformDirection(lens).dot(direction)>.995,'lens missed '+shot.frame)
      assert(p&&!p.pose.camera,'the commander has the one camera')
      exposures.push(s.time)
    }
    previous=id??0
    if(a.pilotAt>=0&&s.age-a.pilotAt<ladderTime)assert(!Number.isFinite(roll),'blanket opened while pilot on ladder')
  }
  const dates=[[39,57],[40,27],[40,45],[41,10],[41,56],[42,28],[42,42],[42,53],[46,25],[47,52]]
  assert.equal(exposures.length,dates.length,'expected ten exposures')
  for(const [i,[m,sec]] of dates.entries())assert(Math.abs(exposures[i]-at(m,sec))<=30,'frame '+(5862+i))
  assert.equal(jumps.length,3)
  assert.equal(hops,2)
  assert.equal(a.jumps,0,'the player has not jumped')
  assert(Math.abs(jumps[2].flight-1.6)<.04)
  assert(Math.abs(jumps[2].height-.52)<.04)
  assert(Math.abs(roll-at(47,52))<30,'blanket at '+roll)
  assert(roll>exposures.at(-1)!)
})

test('the early tracks are clear, continuous and within a suited walk',()=>{
  const dt=1/120
  let last=earlyClock(-walkOut,0)
  for(let i=1;i<=(meetingEnd+walkOut)/dt;i++){
    const t=i*dt-walkOut,time=earlyClock(t,0)
    assert(time>last&&time-last<.4,'clock at '+t)
    last=time
    const c=outsideCrew(false,t),p=outsideCrew(true,t)
    for(const [j,now] of [c,p].entries()){
      const before=outsideCrew(!!j,t-dt)
      assert(Math.hypot(before.x-now.x,before.z-now.z)/dt<=1.04,'walking speed at '+t)
      assert(Math.hypot(now.x-4.25,now.z)>.7,'front pad at '+t)
    }
    if(t>=ladderTime)assert(Math.hypot(c.x-p.x,c.z-p.z)>.9,'crew collision at '+t)
  }
})

test('a save during a high jump and a seek across the descent preserve the crew, feet and equipment',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const advance=(m:Mission)=>{
    const s=m.s,a=s.astronaut
    if(s.hold||Math.round(s.age*60)%60===0&&!a.work&&!a.move)m.act()
    m.step(1/60)
  }
  const archive=new FlightArchive([structuredClone(s)])
  const checkpoints:State[]=[]
  let resume:Mission|undefined
  for(let i=0;i<8000&&s.time<at(49,10);i++){
    advance(m)
    if(resume)advance(resume)
    if(firstMinutes(s)&&elapsedOutside(s)>=[5.7,24.2,50.88,69][checkpoints.length]){
      checkpoints.push(structuredClone(s))
      if(checkpoints.length===3){
        assert(a.h>.45)
        resume=new Mission('easy');resume.s=JSON.parse(JSON.stringify(s))
      }
    }
  }
  assert(resume)
  assert.equal(checkpoints.length,4)
  assert.deepEqual(JSON.parse(JSON.stringify(resume.s)),JSON.parse(JSON.stringify(s)))
  for(const i of [2,0,3,1,2]){
    const wanted=checkpoints[i]
    const it=archive.seek(wanted.time,'easy','us',Infinity)
    let result=it.next()
    while(!result.done)result=it.next()
    assert.deepEqual(result.value.astronaut,wanted.astronaut)
  }
})

test('an older save with the pilot already out keeps its plaque time',()=>{
  const s=new Mission('easy').s
  Object.assign(s.astronaut,{ladder:1,done:job.contingency,work:job.station,staging:false,
    pilotAt:40,joined:false,workAt:4.21,plaqueAt:.001})
  s.age=101
  assert(Math.abs(fieldClock(s)-at(43,16))<.01)
  s.astronaut.joined=true
  assert(Math.abs(fieldClock(s)-at(49,6))<.01)
})
