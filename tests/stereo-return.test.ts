import type {State} from '../src/flight/state.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {eyes,gaze} from '../src/world/crewCamera.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {trip,posing,runEnd,panSeconds} from '../src/flight/crater.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {onBoulder} from '../src/world/closeupCamera.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
test('one stereo camera from the reflector boulder to Little West, the return photograph and the bay',()=>{
  const m=Mission.field('crater','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map())
  let camera:Matrix4|undefined,draws=0,held=0,out=0,back=0,pan=0,home=0,previous=s.time
  let atRim,under
  const exposures=new Set<number>()
  f.draw=(name,frame)=>{if(name==='closeupCamera'){camera=frame;draws++}}
  const rock=origin(onBoulder(s))
  for(let i=0;i<60*260&&a.done<job.coreA;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    assert(s.time>=previous)
    previous=s.time
    if(i%4)continue
    const c=lead(s),p=assistant(s)
    f.clock=s.age
    draws=0
    const field=equipment(s,f,c,p)
    assert.equal(draws,1,'stereo cameras at '+s.time)
    assert(camera)
    const hood=origin(camera),hand=c.pose.left
    if(hand&&c.pose.reachLeft===1&&!posing(s)&&a.done===job.reflector&&!a.work){
      assert(hood.distanceTo(rock)>.1)
      assert(hand.distanceTo(pos(camera,0,.725,-.045))<.012)
      const arm=solvePose(c.frame,c.pose,s.age).limbs[1]
      assert(pos(arm.glove,0,-.093,.066).distanceTo(hand)<.024,'left glove at '+s.time)
      if(Math.hypot(a.dx,a.dz)>.51)assert(gaze(s,c,eyes(c,s.age),false).down<.445,'gaze into glove')
      held++
      if(a.trip===trip.out)out++
      if(a.trip===trip.back)back++
    }
    if(posing(s)&&a.tripAt>0&&a.tripAt<panSeconds){
      atRim??=hood
      assert(hood.distanceTo(atRim)<.0001,'hood walked during the pan')
      if(a.tripAt>2.5&&a.tripAt<3){
        const local=hood.clone().applyMatrix4(c.frame.clone().invert())
        assert(local.x>.14&&local.z>.29)
      }
      pan++
    }
    if(c.pose.camera?.held&&c.pose.camera.other&&c.pose.camera.mount<.1&&a.done===job.reflector){
      const shot=c.pose.camera.other
      const direction=V(0,0,1).transformDirection(shot)
      if(!a.work){
        assert(Math.hypot(a.dx,a.dz)<.03)
        const base=V(s.descent.x,s.descent.floor+3,s.descent.z)
        assert(direction.angleTo(base.sub(origin(shot)))<.07)
        exposures.add(5962)
      }else if(a.workAt<17&&p){
        assert(direction.angleTo(pos(p.frame,0,1.13,0).sub(origin(shot)))<.145)
        exposures.add(a.workAt<13?5963:5964)
      }
    }
    if(a.work===job.coreA&&a.workAt>3){
      under??=hood
      assert(hood.distanceTo(under)<.001)
      assert(hood.distanceTo(origin(field.station.table))<1.35)
      home++
    }
  }
  assert.equal(a.done,job.coreA)
  assert(s.time>=runEnd)
  assert(held>800&&out>520&&back>520&&pan>250&&home>340,[held,out,back,pan,home].join(' '))
  assert.deepEqual([...exposures],[5962,5963,5964])
})

test('scrubbing and reloading preserve both jobs, the camera and the pocket',()=>{
  const m=Mission.field('crater','easy'),s=m.s,a=s.astronaut
  const archive=new FlightArchive([structuredClone(s)])
  const checkpoints:State[]=[]
  const play=(m:Mission)=>{
    const {s}=m,a=s.astronaut
    if(s.hold||Math.round(s.age*60)%60===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  const plain=(s:State)=>JSON.parse(JSON.stringify(s))
  for(let i=0;i<60*420&&a.done<job.seal;i++){
    play(m)
    const t=[a.boxPrep,posing(s)?a.tripAt:undefined,a.gold?.frame,a.filmAt,a.filmAt,a.filmAt][checkpoints.length]
    if(t!=null&&t>=[3,3,.85,26,42,48][checkpoints.length])checkpoints.push(structuredClone(s))
  }
  assert.equal(a.done,job.seal)
  assert.equal(checkpoints.length,6)
  const saved=packSave({s:checkpoints[4],checkpoint:checkpoints[0]})
  const restored=unpackSave(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(restored.checkpoint,plain(checkpoints[0]))
  const copy=new Mission('easy')
  copy.s=restored.s
  for(let i=0;i<60*70&&copy.s.astronaut.done<job.seal;i++)play(copy)
  assert.deepEqual(plain(copy.s),plain(s))
  for(const i of [1,0,3,5,2,4,5]){
    const q=checkpoints[i]
    const replay=archive.seek(q.time,'easy','us',Infinity)
    let r=replay.next()
    while(!r.done)r=replay.next()
    assert.deepEqual(r.value.astronaut,q.astronaut)
  }
})
