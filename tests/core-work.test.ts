import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {coreTools,tubeDrive} from '../src/flight/coring.ts'
import {isCore,job,strokeCount,pullAt} from '../src/flight/fieldwork.ts'
import {smooth} from '../src/flight/math.ts'
import {M} from '../src/gpu/geometry.ts'
import {locate,block} from '../src/world/contactGeometry.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {LooseScene} from '../src/world/loose.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {caseHinges} from '../src/world/caseHinges.ts'
import {origin} from '../src/world/fieldKit.ts'
import {Overpass} from '../src/world/clearance.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {instance,Bench} from '../src/world/handling.ts'
import {coreWork,Corer} from '../src/world/coreWork.ts'
import {makeWalk} from './evaHands.ts'

const dt=1/60
test('the pilot drives two tubes and transfers each load to the commander across the actual camera',async()=>{
  await ready()
  const walk=makeWalk(),wide=makeWalk(),miss=makeWalk(),world=new LooseScene()
  const m=Mission.field('cores','easy'),s=m.s,a=s.astronaut
  world.begin(s);world.end([]);await world.loading
  let camera=0,passed=0,flights=0,both=0,turns=0,wideMiss=0,refused=0
  const completed=new Set<number>()
  const speeds=[[] as number[],[] as number[]]
  let after=0
  for(let i=0;i<18000&&after<90;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(dt)
    if(a.done<job.coreA-1)continue
    const t=isCore(a.work)&&!a.staging?a.workAt:0
    const id=Number(a.work===job.coreB)
    if(t>13.77&&t<15.83){
      const {field,bench,space,hands,f}=wide(s)
      // Move the striking hand, leaving the clock and the hole alone.
      const offset=.143*smooth(14.21,14.96,t)
      hands[1]!.limbs[0].glove.elements[12]+=offset
      coreWork(bench,s,f,field.core,field.station,hands,space)
      if(t>pullAt+.09){
        const bore=bench.get<Corer>('corer')!.hole
        assert.equal(bore.strikes,strokeCount-1,'a miss registered')
        assert.ok(bore.depth<tubeDrive(t,id).depth-.008)
        wideMiss++
      }
    }
    if(t>24.15&&t<27.1){
      const {field,bench,space,hands,f}=miss(s)
      // Never close the receiving hand. The pull cannot split the socket.
      hands[0]!.limbs[0].holding=false
      coreWork(bench,s,f,field.core,field.station,hands,space)
      if(t>26.3){
        const task=bench.get<Corer>('corer')!
        assert.ok(task.joined&&!task.split&&!bench.items.has('core'+id))
        refused++
      }
    }
    world.begin(s)
    const {field,bench,space,hands,f,crew}=walk(s)
    stationWork(bench,s,f,hands,space)
    cameraWork(bench,s,f,crew,hands,space)
    caseHinges(bench,s,f,hands,space)
    const q=field.core
    coreWork(bench,s,f,q,field.station,hands,space)
    world.end(hands.flatMap(h=>h?h.limbs.map(l=>l.sole):[undefined,undefined]))
    const task=bench.get<Corer>('corer')
    if(a.done>=job.coreB){
      const adapter=bench.items.get('adapter')
      assert.ok(adapter,'lost the loose coupling at the end of the job')
      const shown=instance(f,'coreCoupling',f.names.indexOf('coreCoupling')+1)!
      assert.ok(origin(shown).distanceTo(origin(adapter.frame))<.0001)
      for(let n=0;n<2;n++){
        const stored=bench.items.get('core'+n)
        assert.equal(stored?.stand?.key,'liner')
        const at=instance(f,'coreTube',n?f.names.indexOf('coreTube')+1:0)!
        assert.ok(stored!.frame.elements.every((x,j)=>Math.abs(x-at.elements[j])<.0001))
      }
      after++
    }
    if(!t||!q.active||!task)continue
    const {hole,tube}=task
    const tool=bench.items.get('extension')!
    const hammer=bench.items.get('hammer')!
    assert.ok(origin(instance(f,'hammer')!).distanceTo(origin(hammer.frame))<.0001)
    if(hole.strikes>speeds[id].length)speeds[id].push(hole.speed)
    if(t>8&&t<pullAt){
      assert.ok(hammer.joints[2].holding&&tool.joints[3].holding,'lost tool at '+t)
      assert.ok(hammer.maxError<.033&&tool.maxError<.033)
    }
    if(t>pullAt+.25&&t<17){
      assert.equal(hole.strikes,strokeCount)
      assert.ok(tool.body.mass>coreTools.extension+coreTools.tube+.03)
    }
    if(q.soil){
      const soil=M().fromArray(f.instances,q.soil.index*24)
      assert.ok(origin(soil).distanceTo(origin(q.tube!.clone().multiply(q.soil.local)))<.00002)
    }
    if(tool.active.length===2)both++
    if(t>25.39&&t<27.48){
      const housing=space.obstacles(n=>n.startsWith('camera '))
      assert.ok(housing.length)
      camera++
      for(const p of tool.material.parts)for(const ob of housing){
        const hit=rigidContact(locate(p,tool.frame),ob)
        assert.ok(!hit||hit.depth<.001)
      }
    }
    if(t>26.31&&t<26.6){
      assert.ok(task.split&&bench.items.get('core'+id)?.joints[0].holding)
      passed++
    }
    if(tube.screw.gripping)turns++
    if(t>31.97&&t<32.23){
      const load=bench.items.get('core'+id)!
      assert.ok(!load.stand&&!load.active.length&&load.body.velocity.y<-.12,'free descent into the case')
      flights++
    }
    if(t>33.15){
      assert.ok(tube.out&&tube.sealed&&tube.stowed&&tube.screw.turns>=2&&!tube.screw.gripping)
      assert.equal(bench.items.get('bit'+id)?.stand?.key,'tray')
      assert.equal(bench.items.get('core'+id)?.stand?.key,'liner')
      assert.equal(hammer.stand?.key,'clip')
      assert.equal(tool.stand?.key,'slot'+(1-id))
      completed.add(id)
    }
  }
  world.world?.free()
  assert.equal(after,90)
  assert.equal(completed.size,2)
  for(const hits of speeds){
    assert.equal(hits.length,strokeCount)
    assert.ok(hits[0]>.4&&hits.at(-1)!>4)
  }
  assert.ok(camera>100&&both>10&&passed>16&&turns>32&&flights>20&&wideMiss>20&&refused>60)
})

test('moving the chest camera changes the shared handover height only where it crosses the work',()=>{
  const space=new HandSpace(),bench=new Bench(),path=new Overpass(.55)
  bench.dt=dt
  const control={space,bench,hands:[]}
  function pass(x:number,y:number){
    space.replace({name:'camera',base:M(x,y,-.26),parts:[block(.09,.083,.113)]})
    let top=0
    for(let i=0;i<90;i++)top=path.height(control,M(),-.42,.56,-.26,.086)
    return top
  }
  const normal=pass(.02,.48),high=pass(.02,.58),clear=pass(.97,.58)
  assert.ok(Math.abs(normal-.649)<.001&&Math.abs(high-.749)<.001)
  assert.ok(clear<.552)
})
