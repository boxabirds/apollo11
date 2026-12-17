import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PointerHide,dragHide,drivesFlight} from '../src/ui/pointer.ts'

// The pointer gets out of the way of the picture: after a key that flies or
// walks, until the mouse really moves, and for the length of a drag that
// turns the camera, as 3D tools do. A touchscreen has no pointer.
test('a key that drives the flight hides the pointer until the mouse moves',()=>{
  const p=new PointerHide()
  assert(!p.hidden)
  p.key('w')
  assert(p.hidden)
  // Chrome sends a mousemove with no movement when the page changes under a still pointer.
  p.move('mouse',0,0)
  assert(p.hidden,'a synthetic move with no movement keeps it hidden')
  p.move('touch',3,4)
  assert(p.hidden,'a touch does not bring a pointer back')
  p.move('mouse',1,0)
  assert(!p.hidden)
})
test('only the keys that fly, walk or step the flight hide it, not those that open a panel',()=>{
  for(const k of ['w','a','s','d','q','e','j',' ','enter','n','p','v','c'])assert(drivesFlight(k),k)
  for(const k of ['k','i',',','?','b','m','f','r','h','tab','escape','shift','control'])assert(!drivesFlight(k),k)
  const p=new PointerHide()
  p.key('k');p.key('shift')
  assert(!p.hidden)
})
test('a mouse drag over the picture hides the pointer for the drag and shows it at release',()=>{
  const p=new PointerHide()
  // A press that barely moves is a click: the pointer stays.
  p.drag('mouse',0,0);p.drag('mouse',2,1)
  assert(!p.hidden)
  p.drag('mouse',2,-1)
  assert(p.hidden,'hidden once the drag has gone '+dragHide+' px')
  // Its own movement during the drag does not bring it back.
  p.move('mouse',4,-2)
  assert(p.hidden)
  p.release()
  assert(!p.hidden)
})
test('a drag after typing shows the pointer again at release, and a touch drag does nothing',()=>{
  const p=new PointerHide()
  p.key('w');p.drag('mouse',3,4);p.release()
  assert(!p.hidden,'the mouse is in use again')
  p.drag('touch',30,0)
  assert(!p.hidden)
  p.drag('pen',30,0)
  assert(!p.hidden)
})
test('reset shows the pointer, as when a panel opens or the window loses focus',()=>{
  const p=new PointerHide()
  p.key('d');p.reset()
  assert(!p.hidden)
  p.drag('mouse',3,4);p.reset(false)
  assert(p.hidden,'a drag survives a change of scene')
  p.reset()
  assert(!p.hidden)
})
test('the hide rule applies to the picture only while the attribute is set, and outranks the open hand',()=>{
  const css=readFileSync('src/ui/hud.css','utf8')
  const rule=css.match(/([^{}]*)\{cursor:none!important\}/g)?.find(r=>r.includes('data-hide-pointer'))
  assert(rule,'a cursor:none rule keyed on data-hide-pointer')
  assert.match(rule,/:root\[data-hide-pointer\] #viewport\{/)
  // The grab hand of a quiet stretch is still there for when the pointer shows.
  assert.match(css,/body:has\(\.hud\[data-mode=quiet\]\) #viewport\{cursor:grab\}/)
})
