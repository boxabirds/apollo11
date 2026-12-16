import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {objective} from '../src/flight/eva.ts'
import {job} from '../src/flight/fieldwork.ts'
import {bowl,craterInReach,framesTaken,headingOut,posing,rimSite,runEnd,runStart,trip} from '../src/flight/crater.ts'
import {EVA_LOPE} from '../src/flight/locomotion.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const overrun=15
test('the rim overlooks the surveyed bowl, about 60 m east of Eagle',()=>{
  const s=Mission.field('crater','easy').s,p=rimSite(s),d=s.descent
  const height=(x:number,z:number)=>ground(d.x+x,d.z+z)
  assert(Math.hypot(p.x,p.z)>50&&Math.hypot(p.x,p.z)<65)
  assert(height(p.x,p.z)-ground(bowl.x,bowl.z)>2.5)
  assert(craterInReach(s))
})
test('the guided run goes out, takes eight pictures and returns on the recorded clock',()=>{
  for(const hz of [30,60]){
    const m=Mission.field('crater','easy'),s=m.s,a=s.astronaut
    assert(headingOut(s)&&objective(s).crater)
    const before=s.time
    let fastest=0,closest=Infinity,frames=0,out=0,stop=0,flight=0,nearPilot=Infinity,last=s.time
    for(let i=0;i<300*hz&&a.work!==job.coreA;i++){
      if(!a.move&&!a.work&&i%15===0)m.act()
      m.step(1/hz)
      assert(s.time>=last-1e-9,'clock ran back at '+last);last=s.time
      fastest=Math.max(fastest,Math.hypot(a.dx,a.dz))
      closest=Math.min(closest,Math.hypot(a.x,a.z))
      nearPilot=Math.min(nearPilot,Math.hypot(a.x-a.partnerX,a.z-a.partnerZ))
      if(a.trip===trip.out)out+=1/hz
      if(posing(s)){
        stop+=1/hz;frames=Math.max(frames,framesTaken(a.tripAt))
        assert(Math.hypot(a.dx,a.dz)<.2||a.tripAt<1.5)
      }
      if(a.feet?.pads.every(p=>p.moving))flight++
      // Time also passes while standing, so allow a few seconds over.
      if(a.trip===trip.back&&!a.work&&stop)assert(s.time<=runEnd+overrun)
    }
    const label=[hz,'out',out.toFixed(1),'stop',stop.toFixed(1),'fastest',fastest.toFixed(2),'closest',closest.toFixed(2),'end',s.time-runStart].join(' ')
    if(process.env.REPORT)console.log(label)
    assert.equal(a.work,job.coreA,label)
    assert.equal(frames,8,label)
    assert(Math.abs(fastest-EVA_LOPE)<.1&&flight>10*hz,label)
    assert(closest>4&&nearPilot>.85,label+' pilot '+nearPilot)
    assert(s.time>before&&s.time>runStart+150&&s.time<=runEnd+overrun,label)
  }
})
test('the player can leave the run out by starting the cores, and time still moves forward',()=>{
  const m=Mission.field('crater','medium'),s=m.s,a=s.astronaut
  const table=Mission.field('cores','easy').s.astronaut
  Object.assign(a,{x:table.x,z:table.z,dx:0,dz:0,feet:null})
  const before=s.time
  assert.equal(objective(s).crater,false)
  m.act();m.step(1/60)
  assert.equal(a.work,job.coreA)
  for(let i=0;i<120;i++){const t=s.time;m.step(1/60,neutral());assert(s.time>=t)}
  assert(s.time>=before)
})
test('a saved run resumes in the middle of the pictures',()=>{
  const m=Mission.field('crater','easy'),s=m.s,a=s.astronaut
  for(let i=0;i<120*60&&!(posing(s)&&a.tripAt>8);i++){if(!a.move&&!a.work&&i%15===0)m.act();m.step(1/60)}
  assert(posing(s))
  const other=new Mission('easy');other.s=JSON.parse(JSON.stringify(s))
  for(let i=0;i<30*60;i++){m.step(1/60);other.step(1/60)}
  assert.equal(other.s.astronaut.trip,trip.back)
  assert.equal(other.s.time,s.time)
  assert.equal(other.s.astronaut.heading,a.heading)
})
