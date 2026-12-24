import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Matrix4} from 'three'
import {Frame,M} from '../src/gpu/geometry.ts'
import {ladderBracket,ladderLeg,lowerStage} from '../src/world/lander.ts'
import {rackFrame} from '../src/world/flagCarrier.ts'
import {shipped} from './drawnContact.ts'

// AS11-40-5863 and 5866: the flag kit is held straight on the left rail of the ladder.
test('the stowed flag kit is tight on the ladder rail and clear of the leg behind it',()=>{
  const drawn:[string,Matrix4][]=[],f=new Frame(new Map())
  f.draw=(id,m)=>{drawn.push([String(id),m.clone()])}
  f.mode=3
  lowerStage(f,M(),2,0,true)
  const bed=rackFrame(ladderBracket(ladderLeg(M())))
  const within=(kit:string,part:string,most:number)=>drawn.filter(([id])=>id===part)
    .some(([id,m])=>shipped(kit)!.surface.meets(bed.elements,shipped(id)!.surface,m.elements,most))
  assert(within('flagWrap','stair',.01),'the case is on the rail')
  assert(!within('flagWrap','stair',.001),'and not in it')
  assert(within('flagBracket','stair',.001),'its clamps hold the rail')
  for(const part of ['strut','piston','strutPair'])for(const kit of ['flagWrap','flagBracket'])
    assert(!within(kit,part,.001),kit+' is in the '+part)
})
