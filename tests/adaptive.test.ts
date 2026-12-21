import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AdaptiveScale,panelScale} from '../src/gpu/adaptive.ts'

test('retain panel lettering on small screens without enlarging a large render target',()=>{
  assert.equal(panelScale(.58,390,844),1)
  assert.equal(panelScale(.58,844,390),1)
  assert.equal(panelScale(.58,780,1688),.58)
  assert.equal(panelScale(1,3840,2160),1)
  assert.equal(panelScale(.58,1000,900),Math.sqrt(.4))
})

// A machine whose frame time follows the number of pixels.
const run=(a:AdaptiveScale,seconds:number,capacity:number)=>{
  const seen:number[]=[]
  for(let i=0;i<seconds;i++)seen.push(a.update(Math.min(60,capacity/a.scale**2),1))
  return seen
}
const changes=(x:number[])=>x.filter((v,i)=>i&&v!==x[i-1]).length
test('a machine that cannot hold full size settles instead of going up and down',()=>{
  const a=new AdaptiveScale()
  run(a,300,38)
  const later=run(a,600,38)
  assert(changes(later)<=4,changes(later)+' changes in ten minutes')
  assert(Math.max(...later)-Math.min(...later)<.09)
})
test('a fast machine stays at full size, and a short hitch is made good',()=>{
  const a=new AdaptiveScale()
  assert.equal(changes(run(a,60,200)),0)
  run(a,3,20)
  assert(a.scale<1)
  run(a,60,200)
  assert.equal(a.scale,1)
})

test('launch uses the smaller sky before sacrificing scene resolution, then restores it',()=>{
  const a=new AdaptiveScale()
  a.update(54,1)
  assert.equal(a.compactSky,false)
  a.update(54,1,true)
  assert.equal(a.compactSky,true)
  assert.equal(a.scale,1)
  a.update(54,1,true)
  assert(a.scale<1)
  for(let i=0;i<10;i++)a.update(60,1,true)
  assert.equal(a.compactSky,true)
  a.update(60,1,false)
  assert.equal(a.compactSky,false)
  a.update(35,1,true)
  a.reset()
  assert.equal(a.compactSky,false)
  assert.equal(a.scale,1)
})

test('a smooth launch keeps the full sky and a long slow climb respects the scale floor',()=>{
  const a=new AdaptiveScale()
  for(let i=0;i<10;i++)a.update(60,1,true)
  assert.equal(a.compactSky,false)
  for(let i=0;i<10;i++)a.update(42,1,true)
  assert.equal(a.scale,.58)
})

test('near-target launch rates cannot drive the scene down to minimum resolution',()=>{
  const a=new AdaptiveScale()
  for(let i=0;i<30;i++)a.update(54,1,true)
  assert(Math.abs(a.scale-.84)<1e-6)
  a.update(45,1,true)
  assert(a.scale<.84)
})
