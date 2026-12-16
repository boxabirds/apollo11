import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AdaptiveScale} from '../src/gpu/adaptive.ts'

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
