import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {closeups} from '../src/flight/inspection.ts'
import {job} from '../src/flight/jobs.ts'
import {ground} from '../src/flight/terrain.ts'
import {V} from '../src/gpu/geometry.ts'
import {ready} from '../src/world/looseWorld.ts'
import {instance} from '../src/world/handling.ts'
import {phase,origin} from '../src/world/fieldKit.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {stereoWork} from '../src/world/stereoWork.ts'
import {seated} from '../src/world/stereoParts.ts'
import {bare,closed,spool} from '../src/world/stereoBody.ts'
import {utilityWork} from '../src/world/utilityWork.ts'
import {Shutter} from '../src/world/stereoTrigger.ts'
import {makeWalk,walkUntil} from './evaHands.ts'

type Visit=ReturnType<ReturnType<typeof makeWalk>>

function operate({f,s,bench,hands,crew,space}:Visit){
  stationWork(bench,s,f,hands,space)
  cameraWork(bench,s,f,crew,hands,space)
  const result=stereoWork(bench,s,f,hands,space)
  assert.ok(result)
  return result
}

test('the camera stays on the rack without a grip and the switch requires a hand and a seated hood',async()=>{
  const walk=makeWalk(),miss=makeWalk(),sequence=new Set<string>()
  const inAir=new Shutter(),empty=new Shutter()
  let shots=0
  await walkUntil(1327,s=>{
    if(s.age<1224)return
    const frame=walk(s)
    const {load,shutter}=operate(frame)
    const {hands,space,f}=frame
    const t=phase(s,job.inspection)
    if(t<51){
      const absent=miss(s)
      absent.hands[0]!.limbs[0].holding=false
      assert.equal(operate(absent).load.stand?.key,'rack')
    }
    sequence.add(load.stand?.key??load.active.map(g=>g.id).join(''))
    if(load.active.length)assert.ok(load.maxError<.043,'lost the handle at '+s.age)
    if(shutter.exposed.size!==shots){
      assert.equal(shutter.exposed.size,++shots)
      assert.ok(load.joints[0].holding)
      assert.ok(shutter.travel>.009)
      const camera=origin(load.frame)
      assert.ok(Math.abs(ground(camera.x,camera.z)-camera.y)<.012)
      assert.ok(Math.abs(t-closeups[shots-1])<.32)
      for(let i=0;i<12;i++)empty.update(1/60,t,load,[],space,f)
      load.body.center.y+=.1
      for(let i=0;i<12;i++)inAir.update(1/60,t,load,hands,space,f)
      load.body.center.y-=.1
    }
  },60)
  assert.equal(empty.exposed.size,0)
  assert.equal(inAir.exposed.size,0)
  assert.deepEqual([...sequence],['rack','0','01','1'])
  assert.equal(shots,closeups.length)
})

test('the pilot must pull both tabs, lift the sleeve and operate both levers to extract film',async()=>{
  await ready()
  const watch=makeWalk(),miss=makeWalk()
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  const stages=new Set<string>(),holds=new Set<string>()
  let high=0,fall=0,misses=0
  for(let i=0;i<60*210;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    const t=a.filmAt
    if(t==null||t<7)continue
    if(t>=44)break
    if(t<33){
      const frame=watch(s),{f,hands,crew,space,bench}=frame
      const {load,task}=operate(frame)
      const piece=utilityWork(bench,s,f,crew,hands,space)
      holds.add(load.stand?.key??load.active.map(g=>g.id).join(''))
      if(!task)continue
      stages.add(task.stage)
      const lid=origin(instance(f,'goldCover')!)
      if(!task.unseated){
        assert.equal(load.body.mass,closed.mass)
        assert.equal(bench.items.has(spool.name),false)
      }
      if(task.stage==='carry')assert.ok(bench.items.get('stereo cover')!.joints[3].holding)
      if(task.stage==='cut'){
        if(!high)high=lid.y
        fall=Math.max(fall,high-lid.y)
      }
      if(task.offered&&t>30){
        assert.equal(load.body.mass,bare.mass)
        assert.ok(piece?.film?.joints[3].holding,'lost the film at '+t)
      }
      if(i%31===0){
        const before=[...load.frame.elements,...lid.toArray(),task.slide.q,task.catch.q,task.knife.q,task.stage]
        const paused=watch(s)
        const again=operate(paused)
        utilityWork(paused.bench,s,paused.f,paused.crew,paused.hands,paused.space)
        assert.deepEqual([...again.load.frame.elements,...origin(instance(paused.f,'goldCover')!).toArray(),
          task.slide.q,task.catch.q,task.knife.q,task.stage],before)
      }
    }
    if(t>20.42){
      const failed=miss(s),{bench,f,hands,crew,space}=failed
      hands[1]!.limbs[1].holding=false
      const {task,load}=operate(failed)
      utilityWork(bench,s,f,crew,hands,space)
      assert.equal(task?.stage,'first')
      assert.equal(task?.slide.q,0)
      assert.equal(task?.knife.q,0)
      assert.equal(bench.items.has(spool.name),false)
      assert.equal(crew[1]!.pose.stereoFilm,false)
      const at=instance(f,'goldCassette')
      assert.ok(at&&V().setFromMatrixPosition(at).distanceTo(origin(seated(load.frame).cassette))<.0001)
      misses++
    }
  }
  assert.deepEqual([...stages],['first','second','lift','carry','discard','cut','unlock','extract','offer'])
  assert.deepEqual([...holds],['under MESA','2','shadow'])
  assert.ok(fall>.09)
  assert.ok(misses>1200)
})
