// After each picture the pilot puts the camera back on his chest. He opened his hand by the
// clock, whether it had clipped on or not. It caught .03 s earlier, and a glove that turned a
// little later dropped the camera: it flew off, and the commander reached for it in vain.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {exposures} from '../src/flight/inspection.ts'
import {assistant} from '../src/world/moonwalk.ts'
import {inspectionPhoto} from '../src/world/pilotCamera.ts'
import type {Actor} from '../src/world/fieldKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const alone=2 // s between two pictures after which he lets go
const lettingGo=.75 // s after a picture
const pilotRight=2 // the number of his right hand among the four
const mine=exposures.filter(e=>e.pilot)
const last=mine.find((e,i)=>(mine[i+1]?.t??Infinity)-e.t>alone)!
function reach(stand:object|undefined,holding:boolean){
  const m=Mission.field('bulk','easy'),a=m.s.astronaut
  Object.assign(a,{work:job.inspection,staging:false,done:job.bulk,workAt:last.t+lettingGo})
  const pilot=assistant(m.s)!
  const joints=[0,1,2,3].map(i=>({holding:i===pilotRight&&holding}))
  pilot.control={bench:{items:new Map([['camera',{stand,joints}]])}} as unknown as Actor['control']
  inspectionPhoto(m.s,pilot,true)
  return pilot.pose.reachRight
}
test('the pilot keeps his hand on the camera until it has clipped onto his chest',()=>{
  assert.equal(reach(undefined,true),1,'not clipped on yet: he holds it')
  assert(reach({key:'chest1'},true)!<1,'clipped on: he lets go')
  assert(reach(undefined,false)!<1,'he does not hold it: nothing to wait for')
})
