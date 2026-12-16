import {test} from 'node:test'
import assert from 'node:assert/strict'
import {V} from '../src/gpu/geometry.ts'
import {flagLean,flagFall,flagRest} from '../src/world/flagFall.ts'
import {freshGame} from '../src/flight/state.ts'

// M79. Aldrin: "I looked up long enough to see the flag fall over"
// (Apollo Expeditions to the Moon, SP-350, chapter 11.6).
test('the flag stands until the ascent engine lights, then falls and stays down',()=>{
  assert.equal(flagLean(-1),0)
  assert.equal(flagLean(0),0)
  let last=0,down=Infinity
  for(let i=1;i<=600;i++){
    const t=i/60,lean=flagLean(t)
    assert(lean>=last-1e-12,'the staff rises again at '+t+' s')
    assert(lean<=flagRest+1e-12)
    if(lean>=flagRest&&down===Infinity)down=t
    last=lean
  }
  assert(flagLean(.25)>0&&flagLean(.25)<.2,'it does not snap over')
  assert(down>1.5&&down<8,'down at '+down+' s')
  assert.equal(flagLean(500),flagRest)
})
test('the flag falls away from Eagle about its foot, only during the ascent',()=>{
  const s=freshGame('easy','us')
  const a=s.astronaut
  a.flag=true;a.flagX=3.1;a.flagZ=7.4
  s.phase='eva';s.age=30
  assert.deepEqual(flagFall(s).elements,flagFall({...s,phase:'landed'}).elements)
  assert(flagFall(s).elements.every((v,i)=>Math.abs(v-(i%5?0:1))<1e-12),'upright on the moonwalk')
  s.phase='rise';s.age=60
  const m=flagFall(s),foot=V(0,0,0).applyMatrix4(m),top=V(0,2,0).applyMatrix4(m)
  assert(foot.length()<1e-12)
  const out=Math.hypot(a.flagX,a.flagZ)
  const along=(top.x*a.flagX+top.z*a.flagZ)/out,across=(top.x*a.flagZ-top.z*a.flagX)/out
  assert(along>1.9,'top lies '+along+' m outward')
  assert(Math.abs(across)<1e-9)
  assert(top.y>0&&top.y<.3)
})
