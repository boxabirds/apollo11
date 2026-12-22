import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {makeWalk} from './evaHands.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {stereoWork} from '../src/world/stereoWork.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V,Z,child} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {FabricFlap} from '../src/cloth/utilityFlap.ts'
import {utility} from '../src/world/stereoParts.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {locate,pill,tubeBetween} from '../src/world/contactGeometry.ts'
import {UtilityLoad,utilityWork} from '../src/world/utilityWork.ts'

test('the sewn pocket opens medially and a film cartridge touching the outside cannot be captured',()=>{
  const bay=utility(M(),0)
  assert.ok(V(0,1).transformDirection(bay.mouth).x<-.91)
  assert.ok(V(1).transformDirection(bay.mouth).y>.88)
  const load=new UtilityLoad(),body=(x:number,y:number,z:number)=>child(bay.mouth,x,y,z)
  load.observe(bay,body(-.072,.051,.043),1,true)
  assert.ok(!load.inside&&!load.seat)
  load.observe(bay,body(-.072,-.109,.043),0,true)
  assert.ok(!load.inside&&!load.seat,'closed flap')
  load.observe(bay,body(0,0,.043),1,false)
  assert.ok(load.inside&&!load.seat)
  load.observe(bay,body(-.073,-.11,.043),1,false)
  assert.ok(!load.seat,'still held')
  load.observe(bay,body(-.073,-.11,.043),1,true)
  assert.ok(load.inside&&load.seat)
})
test('a moving obstacle displaces the cloth, leaving the hinge sewn to the thigh',()=>{
  const flap=new FabricFlap(),bay=utility(Z(.4),1)
  const dt=1/60
  const drive=(blocks:ReturnType<typeof locate>[])=>flap.update(bay,dt,MOON_G,1,false,blocks)
  for(let i=0;i<24;i++)drive([])
  const base=flap.p.slice()
  const at=flap.index(Math.floor(flap.w/2),8)*3
  const centre=V().fromArray(base,at),normal=V(0,1).transformDirection(bay.flap)
  for(let frame=0;frame<24;frame++){
    const push=centre.clone().applyMatrix4(bay.mouth).addScaledVector(normal,.042-.029*frame/23)
    drive([locate(pill(.036,0,M().setPosition(push)))])
    push.applyMatrix4(bay.mouth.clone().invert())
    for(let j=0;j<flap.n;j++)assert.ok(push.distanceTo(V().fromArray(flap.p,3*j))>.0359)
  }
  assert.ok(centre.distanceTo(V().fromArray(flap.p,at))>.021)
  for(let i=0;i<flap.w*3;i++)assert.ok(Math.abs(flap.p[i]-base[i])<.0001)
  for(let i=0;i<70;i++)drive([])
  assert.ok(centre.distanceTo(V().fromArray(flap.p,at))<.006)
})

test('the live transfer requires a second grip, a clear path through the seam and a fall under lunar gravity',async()=>{
  await ready()
  const walk=makeWalk(),miss=makeWalk(),lens=new SurveyLens()
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  const perform=(frame:ReturnType<typeof walk>,missed=false)=>{
    const {f,bench,hands,crew,space}=frame
    stationWork(bench,s,f,hands,space)
    cameraWork(bench,s,f,crew,hands,space)
    stereoWork(bench,s,f,hands,space)
    if(missed)hands[0]!.limbs[1].holding=false
    const result=utilityWork(bench,s,f,crew,hands,space)
    assert.ok(result?.film&&result.previous)
    return result
  }
  let held='',frames=0,drop=0,closed=false,gripped=false
  let prior=0
  const marks=new Set<string>()
  for(let i=0;i<60*210;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    const t=a.filmAt
    if(t==null||t<28.16)continue
    if(t>=47.5)break
    const frame=walk(s),result=perform(frame)
    const {space,crew}=frame
    const {bay,film,pull,previous}=result
    const state=film!.stand?.key??film!.active.map(g=>g.id).join('')
    if(t<34)continue
    frames++
    if(state!==held){
      held=state
      marks.add(state)
    }
    if(t>=36.55&&t<39.21){
      const shot={eye:V(0,2,1),at:V(0,1),fov:45}
      fieldCamera(frame.f,s,shot,1160/812,crew[0]!,frame.field,lens)
      // The glove is supposed to be on the subject. Protect the line
      // of sight up to a glove length before the focal point.
      const from=shot.at.clone().lerp(shot.eye,.138/shot.eye.distanceTo(shot.at))
      const ray=locate(tubeBetween(from,shot.eye,.025))
      for(const sleeve of space.obstacles(n=>n.startsWith('pilot left arm '))){
        assert.ok(!rigidContact(ray,sleeve),'pilot sleeve hides the exchange at '+t)
      }
    }
    const cloth=crew[1]!.pose.utilityCloth!
    const skin=space.obstacles(name=>/hose|coupling|camera /.test(name))
    const goods=space.obstacles(name=>/utility |stereo film/.test(name))
    for(const x of skin)for(const y of goods){
      if(x.center.distanceToSquared(y.center)>(x.reach+y.reach)**2)continue
      const depth=rigidContact(x,y)?.depth??0
      assert.ok(depth<.0005,'struck a hose, coupling or chest camera at '+t+' by '+depth)
    }
    const body=bay.mouth.clone().invert().multiply(film!.frame)
    const h=body.elements[12]
    if(previous!.inside&&!previous!.seat){
      assert.ok(pull.q>.85)
      if(!state)drop+=Math.max(0,prior-h)
    }
    prior=h
    if(state==='13')gripped=true
    if(previous!.seat){
      assert.equal(state,'utility')
      assert.ok(h<-.06,'must reach the lower seam')
      assert.ok(V(0,.066).applyMatrix4(body).y<0,'loop inside the hem')
      closed=pull.q<.01
    }
    if(i%41===0){
      // Taking photos cannot alter a grip, advance a hinge or age the cloth.
      const before=[pull.q,cloth.clock,...film!.frame.elements]
      const after=perform(walk(s))
      assert.deepEqual([after.pull.q,cloth.clock,...after.film!.frame.elements],before)
    }
    if(t>=34&&t<43.55){
      const missed=perform(miss(s),true)
      assert.ok(!missed.previous!.inside&&!missed.previous!.seat)
      assert.deepEqual(missed.film!.active.map(g=>g.id),[3],'giver let go without a receiving hand at '+t)
    }
  }
  assert.ok(frames>785)
  assert.ok(gripped)
  assert.deepEqual([...marks],['3','13','1','','utility'])
  assert.ok(drop>.052,'vertical drop in the open pocket was '+drop+' m')
  assert.ok(closed)
})

test('a delayed display still exposes every intervening mission step to the hands',()=>{
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  m.rate=1
  const visits:number[]=[]
  m.onSurfaceStep=s=>visits.push(s.age)
  for(let j=0;j<240&&m.s.hold;j++)m.act()
  const start=m.s.age
  m.advance(4/60,neutral())
  assert.equal(visits.length,3)
  for(const [i,t] of [...visits,m.s.age].entries())assert.ok(Math.abs(t-start-(i+1)/60)<1e-7)
  m.advance(0,neutral())
  assert.equal(visits.length,3)
})
