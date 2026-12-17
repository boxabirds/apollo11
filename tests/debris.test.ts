import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {separationDebris,liftoffDebris,debrisCount} from '../src/world/debris.ts'

function frame(){
  const f=new Frame(new Map())
  f.cam.eye.set(0,90,25);f.cam.target.set(0,90,0);f.cam.fov=46;f.cam.build(1.6)
  f.sun.set(.3,.5,.8).normalize();f.light=1;f.params[65]=900
  return f
}
test('nothing is thrown off before the panels go or the ascent engine lights',()=>{
  for(const [draw,t] of [[separationDebris,-1],[liftoffDebris,-.5],[liftoffDebris,60]] as const){
    const f=frame();draw(f,M(),t);assert.equal(f.particles,0)
  }
})
test('the trash around the stage stays a sparse, slow cloud',()=>{
  const f=frame();separationDebris(f,M(),20)
  assert(f.particles>debrisCount.separation*.5&&f.particles<=debrisCount.separation)
  // Positions of the drawn sprites: within tens of metres of the adapter after 20 s.
  for(let i=0;i<f.particles;i++){
    const p=V(f.effects[i*20],f.effects[i*20+1],f.effects[i*20+2])
    assert(p.distanceTo(V(0,90,0))<30,'piece '+i)
  }
})
test('liftoff scraps fly out and fall back to the ground within seconds',()=>{
  const early=frame();liftoffDebris(early,M(),1.5)
  const late=frame();liftoffDebris(late,M(),30)
  assert(early.particles>debrisCount.liftoff*.5)
  assert(late.particles<early.particles*.2)
})
test('a piece smaller than a pixel keeps its light',()=>{
  const f=frame();separationDebris(f,M(),.5)
  for(let i=0;i<f.particles;i++){
    const alpha=f.effects[i*20+3],w=Math.hypot(f.effects[i*20+4],f.effects[i*20+5],f.effects[i*20+6])
    assert(alpha>0&&alpha<=1&&w>0)
  }
})
