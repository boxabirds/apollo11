import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Vector3} from 'three'
import {play} from './cameraTrace.ts'
import {job} from '../src/flight/fieldwork.ts'

// The guards round the lens know what stands near from the picture before. After a jump there is none,
// and the lens moved by up to 2.27 m from the first picture to the second.
const hz=60,every=1.5 // s of play from one jump to the next
const most=.02 // m
for(const [at,until] of [['station',job.station],['inspection',job.inspection],['science',job.fetch],['cores',job.coreB],['basalt',job.seal]] as const)
  test('after a jump in time the first picture is as the second, from '+at,()=>{
    let since=0,jumped=false,first:{eye:Vector3,label:string}|undefined,seen=0
    const leaps:string[]=[]
    for(const s of play({start:'eva',at,hz,seconds:300,until:s=>s.astronaut.done>=until,jump:()=>jumped=++since%(every*hz)===0})){
      if(first&&!s.inside&&!s.map){
        const far=s.eye.distanceTo(first.eye);seen++
        if(far>most)leaps.push(first.label+': '+far.toFixed(2)+' m')
      }
      first=jumped&&!s.inside&&!s.map?s:undefined
    }
    assert(seen>30);assert.deepEqual(leaps,[])
  })
