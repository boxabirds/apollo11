import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import type {Run} from './cameraTrace.ts'
import {shove,snap,watch} from './walkFlow.ts'
import {Operator} from '../src/world/operator.ts'
import type {State} from '../src/flight/state.ts'

for(const [name,run,halts] of [
  ['the bulk sample on one clock',{start:'bulk',trueClock:true,seconds:100},4],
  ['the bulk sample',{start:'bulk',seconds:60},4],
  ['the landing',{start:'final',until:(s:State)=>s.phase==='eva'},1],
] as [string,Run,number][])test(name+': every move flows, with no cut and no snap',()=>{
  const r=watch(run)
  assert(r.twist<snap,'turn changes at '+r.twist.toFixed(1)+' rad/s² at '+r.where)
  assert(r.push<shove,'travel changes at '+r.push.toFixed(1)+'/s²')
  assert(r.halts<=halts,r.halts+' halts')
})

const state=(phase='eva')=>({phase,time:0,age:9,astronaut:{ladder:1,work:0,prints:[],exitTime:99},docking:{},descent:{}}) as unknown as State
test('a seek or a new view lands on the shot at once, and a step in the shot never overshoots, at any frame rate',()=>{
  const ends:number[]=[]
  for(const rate of [30,60,144]){
    const o=new Operator(),ride=new Vector3(),s=state()
    const shot=(x:number,t:number,view=0)=>{
      const at=new Vector3(x,0,0),eye=new Vector3(x,1,5)
      o.follow(at,eye,50,ride,s,view,t)
      return at.x
    }
    assert.equal(shot(3,0),3)
    let last=0
    assert.equal(shot(0,1),0,'a gap is a seek')
    for(let i=1;i<=rate/2;i++){
      const x=shot(1,1+i/rate)
      assert(x>=last&&x<=1,'no overshoot');last=x
    }
    ends.push(last)
    assert.equal(shot(9,1.5+1/rate,1),9,'another view')
  }
  assert(Math.max(...ends)-Math.min(...ends)<.03,ends.join(' '))
})
test('paused, the camera holds still, and a change of reference between phases moves nothing',()=>{
  const o=new Operator(),ride=new Vector3(),s=state()
  const shot=(x:number,t:number)=>{const at=new Vector3(x,0,0);o.follow(at,new Vector3(x,1,5),50,ride,s,0,t);return at.x}
  shot(0,0);const a=shot(1,.05)
  assert.equal(shot(1,.05),a)
  s.phase='return'
  const b=shot(1001,.0667)
  assert(b-1000>=a-1e-9&&b-1000<1,'stays beside the craft: '+b)
})
