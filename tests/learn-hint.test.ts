import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LearnHint,learnHintDelay,learnHintSeconds,learnHintText,type HintScene} from '../src/ui/learnHint.ts'
import {keyActions} from '../src/keyActions.ts'
import {readFileSync} from 'node:fs'

// Learn is easy to miss. One short pointer at the Learn button, once, a few
// seconds into the first flight, when nothing else is on the screen. It never
// nags: once seen it never comes back, unless Settings asks for the hints again.
const quiet:HintScene={presenting:false,bare:false,busy:false}
const frame=1/10
function run(h:LearnHint,seconds:number,scene=quiet){
  for(let t=0;t<seconds-1e-9;t+=frame)h.update(frame,scene)
}
function hint(seen=false){
  const saved:boolean[]=[]
  return {h:new LearnHint(seen,()=>saved.push(true)),saved}
}
test('it appears a few seconds into the flight and saves that it has been seen',()=>{
  const {h,saved}=hint()
  run(h,learnHintDelay-.5)
  assert(!h.showing)
  run(h,1)
  assert(h.showing)
  assert.equal(saved.length,1)
})
test('it waits while something else is on the screen',()=>{
  const {h}=hint()
  run(h,learnHintDelay+5,{...quiet,busy:true})
  assert(!h.showing)
  h.update(frame,quiet)
  assert(h.showing,'shows at the first quiet moment once the delay is past')
})
test('never in a presentation or with the controls hidden, and that time does not count',()=>{
  for(const scene of [{...quiet,presenting:true},{...quiet,bare:true}]){
    const {h,saved}=hint()
    run(h,60,scene)
    assert(!h.showing);assert.equal(saved.length,0)
    run(h,learnHintDelay-.5)
    assert(!h.showing,'the delay starts when the picture has its controls')
  }
})
test('it goes after about twelve seconds, at a click anywhere, or when Learn opens',()=>{
  const {h}=hint()
  run(h,learnHintDelay+frame)
  run(h,learnHintSeconds-1)
  assert(h.showing)
  run(h,1.2)
  assert(!h.showing)
  const clicked=hint().h
  run(clicked,learnHintDelay+frame)
  clicked.click()
  assert(!clicked.showing)
  const learnt=hint().h
  run(learnt,learnHintDelay+frame)
  learnt.learnOpened()
  assert(!learnt.showing)
})
test('once seen it never comes back, not even in the next flight',()=>{
  const {h}=hint()
  run(h,learnHintDelay+frame);h.click()
  run(h,120);h.restart();run(h,120)
  assert(!h.showing)
  assert(!h.active,'nothing left to check each frame')
  const later=hint(true).h
  run(later,120)
  assert(!later.showing)
})
test('something covering it ends it, and it stays seen',()=>{
  for(const scene of [{...quiet,busy:true},{...quiet,bare:true},{...quiet,presenting:true}]){
    const {h}=hint()
    run(h,learnHintDelay+frame)
    h.update(frame,scene)
    assert(!h.showing)
    run(h,30)
    assert(!h.showing)
  }
})
test('opening Learn before it appears counts: the player has found it',()=>{
  const {h,saved}=hint()
  run(h,1);h.learnOpened()
  assert.equal(saved.length,1)
  run(h,60)
  assert(!h.showing)
  // A click before it appears does not use it up.
  const early=hint()
  run(early.h,1);early.h.click();run(early.h,learnHintDelay)
  assert(early.h.showing)
})
test('Show hints again brings it back in the next quiet moment',()=>{
  const {h}=hint(true)
  h.again()
  run(h,learnHintDelay+frame)
  assert(h.showing)
})
test('the words name the key that really opens Learn, and are short',()=>{
  // K opens Learn in controls.ts. It is not a key action of its own.
  const source=readFileSync('src/controls.ts','utf8')
  assert.match(source,/k==='k'&&canFrame\(\)\)\{[^}]*act\('learn'\)/)
  assert.equal(keyActions.k,undefined)
  assert.match(learnHintText.keys,/Press K/)
  assert.doesNotMatch(learnHintText.touch,/\bK\b/,'a touchscreen has no K')
  for(const t of Object.values(learnHintText))assert(t.split(' ').length<=12,t)
})
