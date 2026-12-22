import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {M,V} from '../src/gpu/geometry.ts'
import {FlagWork} from '../src/world/flagWork.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {instance} from '../src/world/handling.ts'
import {LooseScene} from '../src/world/loose.ts'
import {ready} from '../src/world/looseWorld.ts'
import {surfaceWork} from '../src/world/surfaceWork.ts'
import {makeWalk} from './evaHands.ts'

const dt=1/60
test('leaving the glove open at the reflector ring keeps the cover in place',async()=>{
  await ready()
  const walk=makeWalk(),scene=new LooseScene(),staffWork=new FlagWork()
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  await scene.prepare()
  let checked=0
  for(let i=0;i<18000;i++){
    if(s.hold||i%30===0&&!a.move&&!a.work)m.act()
    m.step(dt)
    if(a.work!==job.reflector||a.staging||a.workAt<6.51)continue
    if(a.workAt>10.04)break
    scene.begin(s)
    const {f,bench,space,field,crew,hands}=walk(s)
    hands[0]!.limbs[0].holding=false
    surfaceWork({equipment:bench,hands:space,staffWork},s,f,field,crew[0],hands,scene.contact)
    scene.end(hands.flatMap(h=>h?.limbs.map(l=>l.sole)??[]))
    const at=(name:string)=>instance(f,name)!
    const gap=pos(at('laserPanel'),0,.061,-.216).distanceTo(origin(at('laserCover')))
    assert(gap<.0001,'ungripped dust cover moved '+gap+' m')
    checked++
  }
  assert(checked>145)
})
