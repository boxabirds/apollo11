import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshGame} from '../src/flight/state.ts'
import {pictureKey,presentOnLoad,PresentationTime,presentationStart,presentationLink} from '../src/ui/present.ts'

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

test('Present only keeps the multiplier on screen during accelerated playback',()=>{
  const time=new PresentationTime(),s=freshGame('easy','us')
  s.phase='outward'
  assert.deepEqual(time.update(s,0,1),{clock:true,speed:''})
  assert.deepEqual(time.update(s,5,2430),{clock:false,speed:'2,430×'})
  assert.deepEqual(time.update(s,1,1.02),{clock:false,speed:'1.02×'})
  assert.equal(time.update(s,.5,1.001).speed,'>1×')
  for(const rate of [1,.5,0])assert.deepEqual(time.update(s,1,rate),{clock:false,speed:''})
  s.phase='eva'
  assert.deepEqual(time.update(s,.1,1,'11.3×'),{clock:true,speed:'11.3×'})
  assert.deepEqual(time.update(s,5,1),{clock:false,speed:''})
})
test('Present shows GET for a few viewing seconds at director events and surface milestones',()=>{
  const time=new PresentationTime(),s=freshGame('easy','us')
  const visible=(seconds=0)=>time.update(s,seconds,1).clock
  assert.ok(visible())
  assert.ok(!visible(5))
  s.phase='count';s.time=-9
  assert.ok(visible(6))
  s.phase='sic';s.time=.8
  assert.ok(visible())
  s.time=124
  assert.ok(visible(3))
  assert.ok(!visible(2))
  s.phase='transpose';s.docking.contactAge=-1
  assert.ok(!visible())
  s.docking.contactAge=0
  assert.ok(visible())
  s.docking.contactAge=5
  assert.ok(!visible(5))
  for(const phase of ['landed','eva','rise','splash','complete'] as const){
    s.phase=phase
    assert.ok(visible())
    assert.ok(!visible(5))
    if(phase==='eva'){
      s.astronaut.firstPrint=true
      assert.ok(visible())
      assert.ok(!visible(5))
      s.astronaut.flag=true
      assert.ok(visible())
      assert.ok(!visible(5))
    }
  }
})

test('Present can open a mission time and make a clean link to the paused instant',()=>{
  assert.equal(presentationStart('?present'),undefined)
  assert.equal(presentationStart('?present&chapter=final'),undefined)
  assert.equal(presentationStart('?present&t=T+102:43:22'),369802)
  assert.equal(presentationStart('?present&t=000:00:00&chapter=orbit'),0)
  assert.equal(presentationStart('?present&time=T%E2%88%92002:35:00'),-9300)
  for(const raw of ['','soon','102:61:00','196:00:00','-002:35:01'])assert.equal(presentationStart('?present&t='+raw),null)
  const page='https://example.com/flight/?diagnostics&chapter=outward&level=hard#menu'
  for(const t of [-9300,-.5,0,.63,369922.127,703575]){
    const link=presentationLink(page,t)
    assert.ok(link.startsWith('https://example.com/flight/?present&t='))
    assert.equal(presentationStart(new URL(link).search),t)
    assert(!/[#]|diagnostics|chapter|level/.test(link))
  }
})
