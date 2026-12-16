import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {firstDescent,assistant} from '../src/world/moonwalk.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {padAt,testAt,leftAt,offAt,lineAt,rightAt} from '../src/flight/firstStep.ts'
import {solvePose} from '../src/world/body.ts'
import {V} from '../src/gpu/geometry.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('the player controls both holds, first contact, call and second boot precede the pilot',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  for(const stop of [padAt,testAt]){
    for(let j=0;j<Math.ceil(stop*60)+2&&!s.hold;j++)m.step(1/60)
    assert(s.hold)
    m.step(2)
    assert.equal(a.exitTime,stop)
    assert.equal(a.prints.length,0)
    assert(!assistant(s))
    m.proceed()
  }
  for(let j=0;j<1800&&a.ladder<1;j++){
    m.step(1/60)
    assert.equal(a.prints.length,a.exitTime<leftAt?0:a.exitTime<rightAt?1:2)
    assert.equal(s.log.filter(r=>r.line==='smallStep').length,a.exitTime>=lineAt?1:0)
    assert(!assistant(s))
  }
  assert.deepEqual(a.prints.map(p=>[p.crew,p.foot]),[[0,1],[0,-1]])
  const line=s.log.find(r=>r.line==='smallStep')!
  assert(Math.abs(line.time-393863)<.025)
  assert(a.firstPrint&&a.ladder===1)
})
test('gloves stay on the rails and feet reach the pad and surface without stretching',()=>{
  const s=Mission.start('eva','easy').s
  for(let j=0;j<offAt*60;j++){
    const t=j/60,q=firstDescent(s,t)
    for(const phase of [t,t+3.81,t+8.769]){
      const b=solvePose(q.frame,q.pose,phase)
      for(const {arm,k,leg,ankle,glove} of b.limbs){
        const target=k>0?q.pose.left:q.pose.right
        const weight=k>0?q.pose.reachLeft:q.pose.reachRight
        if(target&&(weight??1)===1){
          assert(arm.end.distanceTo(target)<.001)
          assert(V(0,-.093,.066).applyMatrix4(glove).distanceTo(target)<.001)
        }
        assert(leg.end.distanceTo(ankle)<.001)
      }
    }
  }
})
