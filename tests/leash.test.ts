import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import type {Phase} from '../src/flight/state.ts'
import {Leash,neutral,offsetOf,type Held,type View} from '../src/world/leash.ts'
import {keyLead,linger,quietLinger,returnSeconds,taskLook} from '../src/world/tension.ts'

const pushed=():View=>({yaw:1.5,pitch:-.6,zoom:4,panX:1.2,panY:-.8})
function scene(phase:Phase,target=0){
  const s=new Mission('easy').s
  Object.assign(s,{phase,target,time:1000})
  return s
}
const held=(view:View):Held[]=>[{view,rest:neutral}]
const moved=(v:View)=>offsetOf({view:v,rest:neutral})

test('the glide back is critically damped, never overshoots, and is the same at any frame rate and mission speed',()=>{
  const curves:number[][]=[]
  for(const hz of [24,60,144])for(const rate of [1,6000]){
    const s=scene('count'),view=pushed(),leash=new Leash(),dt=1/hz
    leash.update(held(view),s,dt,rate,true)
    const curve:number[]=[]
    let last={...view}
    for(let i=1;i<=3*hz;i++){
      s.time+=dt*rate
      leash.update(held(view),s,dt,rate,false)
      for(const k of ['yaw','pitch','panX','panY'] as const){
        assert(Math.abs(view[k])<=Math.abs(last[k])+1e-12,'only towards the picture')
        assert(view[k]*pushed()[k]>=0,'no overshoot in '+k)
      }
      assert(view.zoom>=1&&view.zoom<=last.zoom)
      if(i%(hz/4)===0)curve.push(moved(view))
      last={...view}
    }
    curves.push(curve)
    assert.deepEqual(view,neutral,'back exactly')
  }
  for(const c of curves)c.forEach((x,i)=>assert(Math.abs(x-curves[0][i])<.002*moved(pushed()),'same curve at '+i))
  // Most of the way back within the stated time, all of it soon after.
  assert(curves[0][Math.round(returnSeconds*4)-1]<.01*moved(pushed()))
})

test('the director never pulls while the player holds the camera, however long',()=>{
  for(const phase of ['count','sic','park'] as Phase[]){
    const s=scene(phase),view=pushed(),leash=new Leash()
    for(let i=0;i<60*30;i++){
      leash.update(held(view),s,1/60,1,true)
      assert.deepEqual(view,pushed())
    }
  }
})

test('each tension waits its own time after release, then glides back',()=>{
  const states=[['count',linger.key],['sic',taskLook],['park',quietLinger]] as const
  for(const [phase,wait] of states){
    const s=scene(phase),view=pushed(),leash=new Leash(),dt=1/60
    leash.update(held(view),s,dt,1,true)
    let t=0,start=-1,back=-1
    while(t<wait+4){
      leash.update(held(view),s,dt,1,false);t+=dt
      if(start<0&&moved(view)<moved(pushed()))start=t
      if(back<0&&!moved(view))back=t
    }
    assert(Math.abs(start-wait)<=dt+1e-9,phase+' started back after '+start)
    assert(back>0&&back-start<2*returnSeconds,phase+' back after '+back)
  }
})

test('a quiet linger ends in time for the next key moment, at any mission speed',()=>{
  for(const rate of [1,40,3000])for(const ahead of [3,6,20]){
    // The next key moment is this many wall-clock seconds away.
    const s=scene('rendezvous'),view=pushed(),leash=new Leash(),dt=1/60
    s.target=s.time+ahead*rate
    leash.update(held(view),s,dt,rate,true)
    while(s.time<s.target){
      s.time+=dt*rate
      leash.update(held(view),s,dt,rate,false)
    }
    assert.equal(moved(view),0,'back before the moment '+ahead+' s ahead at '+rate+'×')
  }
})

test('an offset is never carried into the next scene, and the next key moment draws it back at once',()=>{
  const s=scene('park'),view=pushed(),leash=new Leash(),dt=1/60
  leash.update(held(view),s,dt,1,true)
  for(let i=0;i<30;i++)leash.update(held(view),s,dt,1,false)
  assert.deepEqual(view,pushed(),'lingering in a quiet stretch')
  s.phase='tli'
  for(let i=0;i<2*returnSeconds*60;i++)leash.update(held(view),s,dt,1,false)
  assert.equal(moved(view),0)
  assert(leash.key,'engine start is a key moment')
})

test('held through a scene change, the view stays until the player lets go, then returns at once',()=>{
  const s=scene('park'),view=pushed(),leash=new Leash(),dt=1/60
  for(let i=0;i<60;i++)leash.update(held(view),s,dt,1,true)
  s.phase='tli'
  for(let i=0;i<120;i++)leash.update(held(view),s,dt,1,true)
  assert.deepEqual(view,pushed())
  assert(leash.key)
  s.phase='separate'
  for(let i=0;i<2*returnSeconds*60;i++)leash.update(held(view),s,dt,1,false)
  assert.equal(moved(view),0)
})

test('paused or in Learn the view stays where the player left it, and the wait starts again on return',()=>{
  const s=scene('park'),view=pushed(),leash=new Leash(),dt=1/60
  leash.update(held(view),s,dt,1,true)
  for(let i=0;i<60*60;i++)leash.hold()
  assert.deepEqual(view,pushed())
  for(let t=0;t<quietLinger-.1;t+=dt)leash.update(held(view),s,dt,1,false)
  assert.deepEqual(view,pushed())
})

test('the lead before a key moment leaves the glide time to finish',()=>{
  assert(keyLead>=2*returnSeconds)
})
