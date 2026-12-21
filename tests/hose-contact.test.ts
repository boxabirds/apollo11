import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suitHoses} from '../src/data/umbilicals.ts'
import {M,V} from '../src/gpu/geometry.ts'
import {solvePose} from '../src/world/body.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {block,pill} from '../src/world/contactGeometry.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {job} from '../src/flight/fieldwork.ts'
import {sampleWork} from '../src/world/sampleWork.ts'
import {pos} from '../src/world/fieldKit.ts'
import {makeWalk,walkUntil} from './evaHands.ts'

test('each jacket from the chest connections to the pack is solid on both suits',async()=>{
  await ready()
  const suits=[0,2].map(x=>solvePose(M(x),{eva:true,move:0,step:0},0))
  const space=new HandSpace()
  space.begin(0,suits,[],rigidContact)
  const tip=[pill(.001,0)]
  for(const [i,rig] of suits.entries())for(const {path,radius} of suitHoses()){
    for(const point of path.getSpacedPoints(64)){
      const at=M().setPosition(point.applyMatrix4(rig.chest))
      const prefix=i?'pilot hose ':'commander hose '
      const depth=space.depth(at,tip,1,[],key=>!key.startsWith(prefix))
      assert.ok(depth>=radius-.0005,String(point.toArray()))
    }
  }
})

test('the upper fold stops against a bar even when the fingers continue to pull',async()=>{
  const walk=makeWalk()
  let touched=false
  await walkUntil(87,s=>{
    const a=s.astronaut
    if(a.work!==job.contingency||a.staging)return
    const {f,field,bench,hands,space}=walk(s)
    const base=field.early.pocket
    const at=pos(base,.015,.22,0)
    space.add({name:'bar',base:M().setPosition(at),parts:[block(.012,.012,.1,base.clone().setPosition(0,0,0))]})
    const {flap,bay,tool}=sampleWork(bench,s,f,field.early,hands,space)!
    touched||=flap.pull.stopped
    assert.ok(bay.angle<.895)
    assert.equal(tool.exposed,false)
  },60)
  assert.ok(touched)
})
