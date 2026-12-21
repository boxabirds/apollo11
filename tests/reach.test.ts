import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {jointAngles} from '../src/world/handPose.ts'
import {DEG} from '../src/flight/math.ts'
import {job} from '../src/flight/fieldwork.ts'
import {bulkCrew,cycle,startBulk} from '../src/flight/bulk.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('the pilot picks up the upright collector with a grip that still works across the body',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map())
  let last:Skeleton|undefined,n=0
  for(let i=0;i<60*440;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    if(!a.windAt||a.workAt<15.1)continue
    if(a.workAt>26.4)break
    f.reset();f.clock=s.age
    const pilot=assistant(s)!
    equipment(s,f,lead(s),pilot)
    const rig:Skeleton=solvePose(pilot.frame,pilot.pose,s.age,last,1/60)
    last=rig
    if(a.workAt<17)continue
    const l=rig.limbs[1]
    const palm=V(0,0,1).transformDirection(l.glove)
    const roll=jointAngles(rig.chest,l).roll
    assert.ok(palm.y<.18,'inward or down during the lift')
    assert.ok(roll> -55*DEG&&roll<=75*DEG+1e-8)
    assert.ok(l.arm.end.distanceTo(pilot.pose.left!)<.002)
    if(a.workAt>19.6&&a.workAt<24.6){
      assert.ok(palm.y<-.65,'overhand while extending the staff')
      assert.ok(Math.abs(V(1).transformDirection(l.glove).dot(pilot.pose.leftAxis!))>.95)
    }
    n++
  }
  assert.ok(n>350)
})

test('the steadying glove closes from above the transverse scoop handle at different cut sites',()=>{
  const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map())
  Object.assign(a,{work:job.bulk,staging:false,feet:null,partnerFeet:null})
  for(const cut of [0,10,21]){
    let last:Skeleton|undefined,n=0
    for(let i=0;i<=180;i++){
      const t=startBulk+15.6+i/60+cut*cycle
      s.age=300+t
      Object.assign(a,bulkCrew(t),{workAt:t})
      f.reset();f.clock=s.age
      const actor=lead(s)
      const {local}=equipment(s,f,actor,assistant(s)).bulk!
      const rig:Skeleton=solvePose(actor.frame,actor.pose,s.age,last,1/60)
      last=rig
      if(local<17.61||local>18.3)continue
      const l=rig.limbs[1],palm=V(0,0,1).transformDirection(l.glove)
      assert.ok(palm.y<-.6,'underhand on cut '+cut)
      assert.ok(Math.abs(jointAngles(rig.chest,l).roll)<50*DEG)
      assert.ok(l.arm.end.distanceTo(actor.pose.left!)<.002)
      assert.ok(Math.abs(V(1).transformDirection(l.glove).dot(actor.pose.leftAxis!))>.96)
      n++
    }
    assert.ok(n>32)
  }
})
