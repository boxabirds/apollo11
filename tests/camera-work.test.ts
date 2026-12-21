import test from 'node:test'
import assert from 'node:assert/strict'
import {DEG} from '../src/flight/math.ts'
import {job} from '../src/flight/jobs.ts'
import {bulkLegs,cameraLegs,printPatch} from '../src/flight/errands.ts'
import {V} from '../src/gpu/geometry.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {origin,place} from '../src/world/fieldKit.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {makeWalk,walkUntil} from './evaHands.ts'

test('the trigger stays in the pilot’s glove from the MESA through the soil and boot photographs to the chest slide',async()=>{
  const walk=makeWalk(),exposed=new Set<number>()
  let prior:ReturnType<typeof cameraWork>,grasped=false,mounted=false,worst=0,frames=0
  await walkUntil(900,s=>{
    const a=s.astronaut,e=a.errand
    if(a.work!==job.bulk||a.staging||!e||e.spot||e.leg<cameraLegs.take||e.leg>cameraLegs.boot)return
    const {f,bench,hands,crew,space}=walk(s)
    stationWork(bench,s,f,hands,space)
    const cam=cameraWork(bench,s,f,crew,hands,space)
    assert.ok(cam)
    const {load}=cam
    if(prior)assert.equal(prior.load,load)
    else assert.equal(load.stand?.key,'rail')
    prior=cam
    if(!load.stand){
      grasped=true
      assert.deepEqual(load.active.map(h=>h.id),[2],'lost the camera at '+s.age)
      worst=Math.max(worst,load.maxError)
      frames++
    }else if(grasped){
      assert.equal(load.stand.key,'chest1')
      mounted=true
    }
    const shot=bulkLegs[e.leg],boot=shot.camera==='boot'
    if(!boot&&shot.camera!=='shoot'||e.t<(boot?3:shot.stay/2)||exposed.has(e.leg))return
    const lens=crew[1]?.pose.camera?.physical
    assert.ok(lens&&!load.stand)
    const ahead=V(0,0,1).transformDirection(lens)
    const target=place(s.descent,{x:printPatch.x+(boot?.22:0),z:printPatch.z})
    const off=ahead.angleTo(target.sub(origin(lens)))/DEG
    assert.ok(off<15,'lens points '+off+' degrees off the patch')
    exposed.add(e.leg)
  },60)
  assert.equal(exposed.size,3)
  assert.ok(frames>1800&&mounted,'missing mount after '+frames+' frames')
  assert.ok(worst<.015,'trigger slip in metres '+worst)
})
