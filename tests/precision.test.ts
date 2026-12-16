import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {unloadSeconds,unloadStops} from '../src/flight/science.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {solvePose} from '../src/world/body.ts'
import type {State} from '../src/flight/state.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function rig(s:State,ambient=false){
  const pilot=assistant(s)!
  const f=new Frame(new Map())
  instruments(s,f,lead(s),pilot)
  seismicStation(s,f,pilot)
  if(ambient)delete pilot.pose.taskSway
  return solvePose(pilot.frame,pilot.pose,s.age)
}

function compare(a:ReturnType<typeof rig>,b:ReturnType<typeof rig>,epsilon=2e-8){
  function same(left:Matrix4,right:Matrix4){
    const error=Math.max(...left.elements.map((x,i)=>Math.abs(x-right.elements[i])))
    assert(error<epsilon,'orientation or translation changed by '+error)
  }
  same(a.pelvis,b.pelvis)
  same(a.chest,b.chest)
  same(a.helmet,b.helmet)
  for(let i=0;i<2;i++){
    same(a.limbs[i].sole,b.limbs[i].sole)
    same(a.limbs[i].glove,b.limbs[i].glove)
  }
}

test('waiting at the SEQ bay preserves fine grips, with continuous sway into and out of a task',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  // Delay before starting and again at every decision. A pause cannot
  // move a rail, shift pilot support or advance mission elapsed time.
  for(let i=0;i<181;i++)m.step(1/60)
  const events=[1.811,3.189,4.8,10.622,10.706,22.819,25.173,26.46,26.81,32.108,37.07]
  let stops=0,started=false,ended=false
  for(let i=0;i<6300&&a.done<job.fetch;i++){
    if(s.hold){
      if(a.work===job.fetch&&!a.staging){
        const before=rig(s),clock=[s.time,s.age,a.workAt]
        m.step(7.493)
        assert.deepEqual([s.time,s.age,a.workAt],clock)
        compare(before,rig(s))
        stops++
      }
      m.act()
    }else if(!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging)continue
    if(!started||(!ended&&a.workAt>unloadSeconds-.032)){
      const copy=structuredClone(s)
      copy.astronaut.workAt=started?unloadSeconds:0
      compare(rig(copy),rig(copy,true))
      if(started)ended=true
      started=true
    }
    if(events.length&&a.workAt>=events[0]){
      // Reacquire the same local instant from a serialized checkpoint.
      // A different arrival time must not move a loaded hand.
      const copy:State=JSON.parse(JSON.stringify(s))
      copy.age+=113.427
      compare(rig(s),rig(copy))
      events.shift()
    }
  }
  assert.deepEqual(events,[])
  assert.equal(stops,unloadStops.length)
  assert(started&&ended)
  assert.equal(a.done,job.fetch)
})

