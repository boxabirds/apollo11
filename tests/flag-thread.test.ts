import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LunarFlag,type FlagSweep} from '../src/cloth/flag.ts'
import {staff} from '../src/data/flagKit.ts'
import {M,X,Z} from '../src/gpu/geometry.ts'

test('both Verlet samples follow this frame’s pole with a separate solver or a failed worker',async()=>{
  const inline=new LunarFlag(),parallel=new LunarFlag(),worker=new LunarFlag()
  let requests=0
  const run=async(input:FlagSweep)=>{
    requests++
    // A lost response must re-run the same step on the calling thread.
    if(requests===38)return
    return structuredClone(worker.sweep(structuredClone(input)))
  }
  for(let i=0;i<143;i++){
    const t=i/60
    const pivot=M(t*.51,.22*Math.cos(t*3),.17*t).multiply(Z(.3*Math.sin(t))).multiply(X(.28*t))
    const angle=Math.min(.04,-Math.PI/2+.886*t),span=staff.reach+.002*t
    inline.carried(2.4+t,pivot,angle,span,t)
    await parallel.carried(2.4+t,pivot,angle,span,t,run)
    assert.deepEqual(parallel.p,inline.p)
    assert.deepEqual(parallel.prev,inline.prev)
    assert.equal(parallel.clock,inline.clock)
    if(i===71){
      const stopped=parallel.p.slice()
      await parallel.carried(2.4+t,pivot,angle,span,t,run)
      assert.deepEqual(parallel.p,stopped)
      assert.equal(requests,71)
    }
  }
  assert.equal(requests,142)
  await parallel.carried(0,M(),-Math.PI/2,staff.reach,0,run)
  inline.carried(0,M(),-Math.PI/2,staff.reach,0)
  assert.deepEqual(parallel.p,inline.p)
  assert.deepEqual(parallel.prev,inline.prev)
  assert.equal(parallel.clock,0)
  assert.equal(requests,142)
})
