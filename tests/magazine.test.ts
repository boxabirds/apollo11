import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {ready} from '../src/world/looseWorld.ts'
import {LooseScene} from '../src/world/loose.ts'
import {M} from '../src/gpu/geometry.ts'
import {magazineWork,droppedBack} from '../src/world/magazine.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {instance} from '../src/world/handling.ts'
import {origin,phase,pos} from '../src/world/fieldKit.ts'
import {job} from '../src/flight/jobs.ts'
import {lockFilm,magazineOff,recoverFilm} from '../src/flight/closeout.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {ground} from '../src/flight/terrain.ts'
import {makeWalk} from './evaHands.ts'

test('one loaded film back from the MESA rail to the two cases, with a free Rapier fall and a braced pickup',async()=>{
  await ready()
  const walk=makeWalk(),miss=makeWalk(),world=new LooseScene()
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  world.begin(s)
  world.end([])
  await world.loading
  const stands:string[]=[]
  let prior:ReturnType<typeof magazineWork>,lastY=0,lastV=0
  let fall=0,dust=0,lifted=0,misses=0,locked=false,settled=false
  for(let i=0;i<60*340;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    const t=phase(s,job.seal),haul=phase(s,job.board)
    if(t<7.9)continue
    if(haul>lockFilm+2)break
    if(t<12.76){
      const {bench,f,field,hands,crew,space}=miss(s)
      stationWork(bench,s,f,hands,space)
      cameraWork(bench,s,f,crew,hands,space)
      // Leave every cue and movement intact but prevent the grip.
      if(t>=9.85)hands[0]!.limbs[0].holding=false
      const film=magazineWork(bench,f,field.station,hands,space)
      if(film){
        assert.equal(film.stand?.key,'back','phantom removal')
        assert.equal(film.active.length,0)
        misses++
      }
    }
    world.begin(s)
    const {bench,f,field,hands,crew,space}=walk(s)
    stationWork(bench,s,f,hands,space)
    const camera=cameraWork(bench,s,f,crew,hands,space)
    const film=magazineWork(bench,f,field.station,hands,space)
    world.end(hands.flatMap(h=>h?h.limbs.map(l=>l.sole):[undefined,undefined]))
    if(!film)continue
    assert.ok(camera)
    assert.equal(camera.load.stand?.key,'rail')
    const support=film.stand?.key
    if(prior)assert.equal(film,prior)
    prior=film
    assert.equal(f.names.slice(0,f.count).filter(k=>k==='filmBack').length,1)
    const frame=instance(f,'filmBack')!,p=origin(frame)
    assert.ok(origin(film.frame).distanceTo(p)<.00001)
    const state=support??(film.active.length?'grip':'free')
    if(stands.at(-1)!==state)stands.push(state)
    const mech=bench.get<{supported:boolean,locked:boolean,gate:number}>('magazine')!
    if(support==='first'||support==='second'){
      const box=support==='first'?field.station.bulkBox:field.station.box
      assert.ok(pos(box,-.0985,.207,-.197).distanceTo(pos(frame,0,-.0105,-.046))<.00001,'hook left the bar')
      if(support==='first')assert.ok(!mech.locked)
      if(mech.locked){assert.equal(mech.gate,0);locked=true}
    }
    if(haul>magazineOff+.15&&haul<magazineOff+.9){
      assert.equal(state,'free')
      assert.ok(world.world!.stats().live>0)
      if(fall>0)assert.ok(Math.abs((film.body.velocity.y-lastV)*60+MOON_G)<.045,'free fall')
      lastV=film.body.velocity.y
      fall++
    }
    if(haul>=magazineOff&&field.station.film!.hit>0&&instance(f,'scoria'))dust++
    if(haul>=recoverFilm-.21&&haul<recoverFilm+.21){
      assert.equal(state,'free')
      const height=p.y-ground(p.x,p.z)
      assert.ok(height>.021&&height<.085,'ground contact '+height)
      if(lastY)assert.ok(Math.abs(p.y-lastY)<.001)
      lastY=p.y
      settled=true
    }
    if(haul>recoverFilm&&state==='grip'){
      if(!lifted)assert.ok(mech.supported,'lift without bracing on ladder')
      assert.ok(film.joints[0].holding)
      lifted++
    }
  }
  assert.deepEqual(stands,['back','grip','first','free','grip','second'])
  assert.ok(misses>100&&dust>3&&settled&&fall>36&&lifted>200&&locked,
    JSON.stringify({misses,dust,settled,fall,lifted,locked}))
  world.world?.free()
})

test('a surface time link restores the moving case velocity and lets the film land on the local terrain',async()=>{
  const scene=new LooseScene(),s=Mission.field('contingency','easy').s
  await scene.prepare()
  scene.begin(s)
  try{
    const {x,z}=s.descent
    const y=ground(x+6.5,z+3.2)+1.4
    const box=(t:number)=>M(x+6.5+t*.138,y+t*.114,z+3.2)
    const a=droppedBack(s,.5,box)!,b=droppedBack(s,1,box)!
    assert.ok(Math.abs(a.velocity.x-.138)<.002)
    assert.ok(Math.abs(a.velocity.y-.114+.5*MOON_G)<.01)
    assert.ok(Math.abs(b.velocity.y-a.velocity.y+.5*MOON_G)<.01)
    assert.equal(a.hit,-1)
    const landed=droppedBack(s,3,box)!,p=origin(landed.frame)
    assert.ok(landed.hit>0)
    assert.ok(p.y-ground(p.x,p.z)<.106)
    assert.ok(p.x>origin(a.frame).x)
    assert.equal(scene.world!.stats().steps,0,'replaying a fall advanced other equipment')
  }finally{scene.end([]);scene.world?.free()}
})
