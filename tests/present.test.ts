import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pictureKey,presentOnLoad} from '../src/ui/present.ts'

// Tab hides the controls and the flight stays playable. A presentation is a
// separate run that ignores every key but Esc.
const flying={presenting:false,hidden:false,flying:true}
test('Tab hides and shows the controls, and Esc shows them again. Every other key still plays',()=>{
  assert.equal(pictureKey('Tab',false,flying),'toggle')
  assert.equal(pictureKey('Tab',false,{...flying,hidden:true}),'toggle')
  assert.equal(pictureKey('Escape',false,{...flying,hidden:true}),'show')
  // With the controls shown, Esc is the game's own: hand over, or the menu.
  assert.equal(pictureKey('Escape',false,flying),'pass')
  for(const key of ['w','a','s','d','q','e','Enter',' ','Shift','k','v'])assert.equal(pictureKey(key,false,{...flying,hidden:true}),'pass',key)
  // Shift-Tab and Tab outside a flight keep moving the focus.
  assert.equal(pictureKey('Tab',true,flying),'pass')
  assert.equal(pictureKey('Tab',false,{...flying,flying:false}),'pass')
})
test('Esc pauses a presentation and other keys cannot change the flight',()=>{
  const on={presenting:true,hidden:false,flying:true}
  assert.equal(pictureKey('Escape',false,on),'pause')
  for(const key of ['Tab','w','a','Enter',' ','p','n','k','v','c','?','ArrowLeft'])assert.equal(pictureKey(key,false,on),'swallow',key)
})
test('the presentation menu accepts button navigation and Esc without passing flight shortcuts',()=>{
  const menu={presenting:true,hidden:false,flying:false,menu:true}
  assert.equal(pictureKey('Escape',false,menu),'pause')
  assert.equal(pictureKey('Tab',true,menu),'pass')
  for(const key of ['Tab','Enter',' '])assert.equal(pictureKey(key,false,menu),'pass',key)
  for(const key of ['p','w','n','k','v','c','b','?','ArrowRight'])assert.equal(pictureKey(key,false,menu),'swallow',key)
})
test('?present starts a presentation, from a chapter when one is given',()=>{
  assert(presentOnLoad('?present'))
  assert(presentOnLoad('?present&chapter=ready'))
  assert(presentOnLoad('?chapter=ready&present='))
  assert(!presentOnLoad('?chapter=ready'))
  assert(!presentOnLoad(''))
})
