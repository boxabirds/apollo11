import {FlightArchive} from '../src/flight/seek.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import type {State} from '../src/flight/state.ts'
import {eyes,gaze} from '../src/world/crewCamera.ts'
import {fieldGuide} from '../src/flight/fieldwork.ts'
import {atTable,atRack,bagOut,atSite,markWind,homeBy} from '../src/flight/windTimes.ts'
import {tvHold} from '../src/flight/tvTimes.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {collectorPlanted,collectorReleased,windSite} from '../src/flight/mesa.ts'
import {deployingTv,tvTime,tv} from '../src/flight/tvTimes.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {lastRig} from '../src/world/tvDeploy.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(m:number,s:number)=>110*3600+m*60+s

test('during the panorama the pilot raises the table, hangs the bag and takes the foil out alone',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map())
  let t0=s.time,gate=0,pole=0,table=0,release=0,carried=0
  const times:number[]=[]
  for(let i=0;i<60*440&&a.done<job.station;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0){
      if(a.work===job.station&&a.workAt===8.18){
        gate++
        assert(deployingTv(a),'the TV camera is already finished at Deploy collector')
      }
      m.act()
    }
    const x=a.x,z=a.z,px=a.partnerX,pz=a.partnerZ
    m.step(1/60)
    assert(s.time>=t0)
    t0=s.time
    if(a.work!==job.station||a.staging||a.workAt<=4.21)continue
    const t=a.workAt
    const speed=Math.max(Math.hypot(x-a.x,z-a.z),Math.hypot(px-a.partnerX,pz-a.partnerZ))*60
    assert(speed<=1.04001,'walk at '+speed+' m/s at '+t)
    if(!pole&&t>=collectorPlanted)pole=s.time
    if(!release&&t>=collectorReleased)release=s.time
    if(t>38.31)break
    if(i%3)continue
    const c=lead(s),p=assistant(s)!
    f.clock=s.age
    const {wind,station}=equipment(s,f,c,p)
    const distance=Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)
    if(a.windAt)assert(distance>1.03,'crowding at '+a.windAt)
    if(tvTime(a)>=tv.pan[0]&&tvTime(a)<=tv.final[1]){
      const {down}=gaze(s,c,eyes(c,s.age),false)
      assert(Math.abs(down)<.32,'the commander needs to see the horizon during the pan, down '+down)
    }
    if(t>8.61&&t<11.31){
      assert(deployingTv(a)&&distance>17)
      assert(p.pose.left&&p.pose.right)
      assert(tvTime(a)>=tv.aim[0]&&tvTime(a)<tv.pan[1])
      table++
    }
    if(t>18.35&&t<25.41){
      assert(deployingTv(a))
      assert(origin(wind.pole).distanceTo(origin(station.table))>.3)
      assert(lastRig(s)!.camera.elements[13]>0)
      carried++
    }
    if(c.pose.camera?.other&&c.pose.camera.mount<.04){
      const {other}=c.pose.camera
      const ray=V(0,0,1).transformDirection(other)
      const look=pos(p.frame,0,1.08,0).sub(origin(other))
      assert(look.angleTo(ray)<.17)
      assert(Math.hypot(a.partnerX-windSite.x,a.partnerZ-windSite.z)<.72)
      assert(Math.hypot(a.x-8,a.z-15.4)<1)
      if(!times.length||s.time-times.at(-1)!>1)times.push(s.time)
    }
  }
  assert.equal(gate,1)
  assert(table>40&&carried>100)
  assert(Math.abs(pole-met(3,20))<.2,'mark '+pole)
  assert(Math.abs(release-met(3,36))<.25,'release '+release)
  assert.equal(times.length,2)
  assert(times.every(t=>Math.abs(t-met(3,24))<8))
})

test('the TV, bag and staff keep their places through a save, the hold and scrubbing in both directions',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const milestones=[.43,atTable,atRack+2.61,bagOut,23,atSite,markWind,markWind+4.24,homeBy-.06]
  const q:State[]=[]
  const run=(m:Mission)=>{
    const a=m.s.astronaut
    if(m.s.hold||!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  for(let i=0;i<60*440&&q.length<milestones.length;i++){
    run(m)
    if(a.windAt!=null&&a.windAt>=milestones[q.length])q.push(structuredClone(s))
  }
  assert.equal(q.length,milestones.length)
  assert.equal(q[1].hold,true)
  assert.match(fieldGuide(q[1])[0],/Deploy collector/)
  assert(Math.abs(q[3].time-met(1,26))<.25,'bag at '+q[3].time)
  assert.match(fieldGuide(q[3])[1],/weigh bag/i)
  assert.match(fieldGuide(q[6])[1],/collector|foil/i)
  assert.match(fieldGuide(q[7])[1],/photograph/i)
  const archive=new FlightArchive([q[0]])
  const state=(s:State)=>{
    const {windAt,workAt,tvAt,x,z,heading,partnerX,partnerZ,partnerAngle}=s.astronaut
    return {windAt,workAt,tvAt,x,z,heading,partnerX,partnerZ,partnerAngle}
  }
  for(const n of [5,2,3,8,4,7,6]){
    const g=archive.seek(q[n].time,'easy','us',Infinity)
    let r=g.next()
    while(!r.done)r=g.next()
    assert.deepEqual(state(r.value),state(q[n]))
  }
  const plain=(s:State)=>JSON.parse(JSON.stringify(s))
  for(const n of [1,2,6]){
    const save=unpackSave(JSON.parse(JSON.stringify(packSave({s:q[n],checkpoint:q[0]}))))
    const replay=new Mission('easy')
    replay.s=save.s
    for(let i=0;i<60*100&&replay.s.time<s.time;i++)run(replay)
    assert.equal(replay.s.time,s.time)
    assert.deepEqual(plain(replay.s),plain(s))
  }
  const old=new Mission('easy')
  old.s=structuredClone(q[0])
  const was=old.s.astronaut
  was.windAt=undefined
  was.workAt=tvHold
  for(let i=0;i<60*100&&was.workAt<8.18;i++)run(old)
  assert.equal(was.workAt,8.18)
  assert.equal(old.s.hold,true)
  assert(!deployingTv(was))
})
