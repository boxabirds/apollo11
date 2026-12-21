import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Pouch} from '../src/cloth/pouch.ts'
import {pocketDimensions as p,pocketX} from '../src/data/pocket.ts'
import {job} from '../src/flight/fieldwork.ts'
import {ground} from '../src/flight/terrain.ts'
import {V} from '../src/gpu/geometry.ts'
import {installSamples} from '../src/sampling/trace.ts'
import {buried,shaftTip} from '../src/world/contingency.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {sampleWork} from '../src/world/sampleWork.ts'
import {makeWalk,walkUntil} from './evaHands.ts'

installSamples(Uint8Array.from(gunzipSync(readFileSync('public/assets/world/samples.bin'))).buffer)

test('the actual T clears the binding, five passes load the bag and the hoop leaves the glove in flight',async()=>{
  const walk=makeWalk(),film=new Pouch()
  let caught=false,transferred=false,released=false,rested=false,closed=false
  const grips=new Set<string>()
  await walkUntil(138,s=>{
    const a=s.astronaut
    if(a.work!==job.contingency||a.staging)return
    const {f,field,bench,hands,space}=walk(s)
    const plan=field.early,{t}=plan
    const {load,tool,hoop,bay,pouch}=sampleWork(bench,s,f,plan,hands,space,film)!
    const tag=' at '+t.toFixed(3)
    if(tool.exposed&&!caught){
      assert.ok(bay.angle>1.47&&tool.rail.q>.338,tag)
      assert.equal(tool.body?.active[0].id,1)
      caught=true
    }
    if(tool.body?.active.length===2)transferred=true
    if(t>4.31&&t<16.6){
      assert.ok(tool.body?.active.some(g=>g.id===0),tag)
      assert.equal(plan.unfold,1)
    }
    if(t>17.5){
      assert.equal(tool.cuts.size,5)
      assert.ok(plan.fill>4.99)
      assert.equal(f.tracks!.cuts!.length,5)
    }
    if(t>20.4){
      assert.ok(tool.planted)
      const tip=pos(tool.planted,0,-shaftTip,0)
      assert.ok(Math.abs(ground(tip.x,tip.z)-tip.y-buried)<.004)
    }
    if(t>21.58){
      assert.ok(hoop.flight)
      assert.ok(Math.abs(hoop.speed.length()-2.9)<.19)
      if(t>29)assert.ok(Math.abs(origin(plan.ring).distanceTo(origin(plan.release))-5.5)<.66)
    }
    if(pouch&&!pouch.stand){
      const g=pouch.active.map(g=>g.id).join('')
      if(t>18&&t<31.2)assert.ok(g,'unsupported bag'+tag)
      grips.add(g)
      if(!g&&load.inside&&pouch.body.velocity.y<-.14)released=true
    }
    if(!load.inside)return
    const toPocket=bay.pocket.clone().invert().multiply(plan.pouch)
    const v=V()
    for(let i=0;i<film.p.length;i+=3){
      v.fromArray(film.p,i).applyMatrix4(toPocket)
      if(v.y>p.mouth){assert.ok(!load.seat,tag);continue}
      assert.ok(v.y>=p.floor&&Math.abs(v.z)<=p.z,tag)
      assert.ok(v.x>=-p.x&&v.x<=pocketX(p.x,v.y,bay.settled),tag)
    }
    if(load.seat){
      assert.ok(released)
      rested=true
      if(!bay.angle&&bay.settled>.9)closed=true
    }
  })
  assert.deepEqual([...grips],['1','01','0',''])
  assert.ok(caught&&transferred&&released&&rested&&closed)
})

test('missing the pull leaves the folded tool on the thigh and all five sites undisturbed',async()=>{
  const walk=makeWalk()
  let late=false
  await walkUntil(138,s=>{
    const a=s.astronaut
    if(a.work!==job.contingency||a.staging)return
    const {f,field,bench,hands,space}=walk(s)
    if(a.workAt<1.7)hands[0]!.limbs[1].holding=false
    const plan=field.early
    const {tool,pouch,hoop}=sampleWork(bench,s,f,plan,hands,space)!
    assert.ok(!tool.exposed&&!pouch&&!hoop.flight)
    assert.equal(tool.cuts.size,0)
    assert.equal(plan.fill,0)
    assert.ok(!f.tracks!.cuts?.length)
    late||=plan.t>34
  },12)
  assert.ok(late)
})

test('a missed peel before insertion leaves a real obstruction, and a dropped bag stays out',async()=>{
  const walk=makeWalk()
  let blocked=false,fell=false
  await walkUntil(138,s=>{
    const a=s.astronaut
    if(a.work!==job.contingency&&a.done!==job.contingency||a.staging||!a.done&&a.workAt<22.62)return
    const {f,field,bench,hands,space}=walk(s)
    const plan=field.early,t=plan.t
    if(t>23&&t<26.63)hands[0]!.limbs[1].holding=false
    const {bay,load,pouch}=sampleWork(bench,s,f,plan,hands,space)!
    assert.ok(!load.inside&&!load.seat)
    if(t>29&&t<32){
      assert.equal(bay.angle,0)
      blocked=true
    }
    const c=pouch!.body.center
    if(t>34.5&&Math.abs(c.y-ground(c.x,c.z))<.078)fell=true
  })
  assert.ok(blocked&&fell)
})
