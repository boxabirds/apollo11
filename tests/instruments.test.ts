import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {migrateScience} from '../src/flight/eva.ts'
import {job} from '../src/flight/fieldwork.ts'
import {plantedFeet} from '../src/flight/experimentSteps.ts'
import {neutral} from '../src/flight/state.ts'
import {collectFoilTime} from '../src/flight/operations.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {laserElevation,levelAt,setLaser,traverseSeconds,unturned} from '../src/flight/science.ts'
import {V,Frame} from '../src/gpu/geometry.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {solarWind} from '../src/world/solarWind.ts'
import {Collector} from '../src/cloth/collector.ts'
import {workBox} from '../src/world/fieldKit.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const close=(a:number,b:number,epsilon=.00001)=>assert(Math.abs(a-b)<epsilon,a+' vs '+b)
function rig(){
  const f=new Frame(new Map())
  const parts=new Map<string,Matrix4[]>()
  f.draw=(id,m)=>{
    const key=String(id),list=parts.get(key)??[]
    list.push(m);parts.set(key,list)
  }
  const all=(id:string)=>parts.get(id)??[]
  const only=(id:string,index=0)=>{
    const m=all(id)[index]
    assert(m,id+' missing')
    return m
  }
  return {f,parts,all,only}
}
test('science chapter, laser controls on hold and old checkpoint migration',()=>{
  const m=Mission.field('science','hard','nz'),s=m.s,a=s.astronaut
  assert.equal(a.done,job.inspection);assert(a.flag)
  a.done=job.fetch;a.work=job.reflector;a.workAt=levelAt;s.hold=true
  setLaser(s)
  const clock=s.time
  m.act()
  assert(s.hold)
  for(let j=0;j<16;j++)m.advance(1/20,{...neutral(),x:1,z:-1})
  assert(Math.abs(a.reflectorYaw)<5*DEG&&Math.abs(a.laserSlope)<5*DEG)
  close(s.time,clock)
  m.act()
  assert(!s.hold)
  migrateScience(s)
  assert.equal(a.work,job.idle)
  assert.equal(a.carryTime,traverseSeconds)
  a.done=job.reflector;a.laser=true;a.seismic=false
  migrateScience(s)
  assert(a.seismic&&a.laser)
  assert.equal(Mission.field('cores','easy').s.astronaut.done,job.reflector)
  assert.equal(Mission.field('basalt','easy').s.astronaut.done,job.coreB)
})
test('SEQ hand carry, ballistic cover, corner cubes, staged wings and retained ground hardware',()=>{
  const m=Mission.field('science','easy','ie'),s=m.s,a=s.astronaut
  const {f,parts,all,only}=rig()
  let inHand=0,thrown=0,stuck=0,grasped=0,closest=Infinity
  const previous=new Map<string,Matrix4>()
  const path:number[]=[]
  const draw=()=>{
    parts.clear()
    const actor=lead(s),pilot=assistant(s)
    instruments(s,f,actor,pilot)
    seismicStation(s,f,pilot)
    return {actor,pilot}
  }
  // The guided walk includes both photographic excursions.
  for(let i=0;i<240*60&&a.done<job.reflector;i++){
    if(s.hold||i%30===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(!a.workAt&&a.done<job.fetch)continue
    const {actor,pilot}=draw()
    assert(pilot)
    for(const crew of [false,true]){
      const pads=plantedFeet(a,crew)
      if(!pads)continue
      // The straight section between rounded end caps is 177.8 mm.
      // Compare both ends of each centreline to the opposite segment.
      for(const [p,q] of [pads,[pads[1],pads[0]]]){
        for(const tip of [-.0889,.0889]){
          const dx=p.x+tip*Math.sin(p.yaw)-q.x,dz=p.z+tip*Math.cos(p.yaw)-q.z
          const u=Math.max(-.0889,Math.min(.0889,dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw)))
          closest=Math.min(closest,Math.hypot(dx-u*Math.sin(q.yaw),dz-u*Math.cos(q.yaw)))
        }
      }
    }
    for(const id of ['reflector','seismic','laserPanel','laserCover','seismoAntenna']){
      assert.equal(all(id).length,1,id)
      const before=previous.get(id),current=only(id)
      if(before){
        const speed=origin(before).distanceTo(origin(current))*60
        assert(speed<3.5,id+' moved at '+speed+' m/s at '+a.workAt)
      }
      previous.set(id,current)
    }
    assert.equal(all('solarWing').length,6)
    assert.equal(all('scienceBoom').length,2)
    assert.equal(all('seismoStrap').length,2)
    if(!a.work&&a.done===job.fetch){
      close(pos(only('seismic'),0,.146,.415).distanceTo(pilot.pose.left!),0)
      close(pos(only('reflector'),0,.146,.415).distanceTo(pilot.pose.right!),0)
      inHand++
    }
    if(a.work!==job.reflector)continue
    // The ring lifts and folds independently, but the short webbing
    // stays connected when the grip opens and the cover falls.
    const eye=pos(only('laserCover'),-.088,.026,.21)
    close(eye.distanceTo(pos(only('laserRing'),0,-.038,0)),.061)
    if(a.workAt>7.98&&a.workAt<9.54){
      close(pos(only('laserRing'),0,.038,0).distanceTo(actor.pose.right!),0)
      grasped++
    }
    if(a.workAt>9.666&&a.workAt<10.716){
      const y=origin(only('laserCover')).y
      if(path.length>1){close((y-2*path.at(-1)!+path.at(-2)!)*3600,-MOON_G,.00001);thrown++}
      path.push(y)
    }
    if(a.workAt>27.421&&a.workAt<28.41){
      // AS11-40-5947 looks north from beyond the package. The
      // deployed bank is west, with the pilot at the north edge. Read
      // both in the frame the deployment was built in, before it was
      // turned onto the Sun compass with Eagle's true heading.
      const site=origin(only('seismic'))
      const built=(m:Matrix4)=>{const p=origin(m);return unturned(p.x-site.x,p.z-site.z)}
      const span=all('solarWing').filter(p=>Math.abs(built(p).z)>.53)
      assert.equal(span.length,2)
      assert(span.every(p=>built(p).x>.7))
      assert(built(pilot.frame).z>0)
      stuck++
    }
  }
  assert(inHand>600&&grasped>66&&thrown>56&&stuck>40)
  assert(closest>=.1524&&Number.isFinite(closest),'overshoe spacing '+closest)
  assert(a.done===job.reflector&&a.laser&&a.seismic)
  assert.equal(all('laserCube').length,100)
  close(V(0,1,0).transformDirection(only('laserPanel')).angleTo(V(0,1,0)),laserElevation)
  for(const id of ['seismic','reflector','laserCover']){
    const p=origin(only(id))
    assert(Math.abs(p.y-ground(p.x,p.z))<.04)
  }
  assert(V(0,1,0).transformDirection(only('seismoAntenna')).x>.29)
  for(const m of all('scienceBoom')){
    const q=origin(m)
    assert(Math.abs(q.y-ground(q.x,q.z))<.067)
    assert(Math.abs(V(1,0,0).transformDirection(m).y)>.94)
  }
  for(const wing of all('solarWing')){
    const low=pos(wing,0,-.165,0)
    assert(low.y>ground(low.x,low.z))
  }
  for(const [p,q] of [[1,2],[4,5]])close(origin(only('solarWing',p)).distanceTo(origin(only('solarWing',q))),1.262)
  const later=origin(only('laserCover'))
  for(const phase of ['return','rise'] as const){
    s.phase=phase;draw()
    close(origin(only('laserCover')).distanceTo(later),0)
    assert.equal(all('solarWing').length,6)
  }
})
test('solar wind reel goes into its sleeve and returns in the same sample box',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  const {f,parts,all,only}=rig()
  let wrapped=0
  for(let j=0;j<2100&&a.foilTime<collectFoilTime;j++){
    m.step(1/60)
    const {box}=workBox(s)
    parts.clear()
    solarWind(f,s,box,assistant(s))
    assert.equal(all('foilSleeve').length,1)
    if(a.foilTime>24.48){
      close(origin(only('windReel')).distanceTo(pos(only('foilSleeve'),0,.191,0)),.005)
      wrapped++
    }
  }
  assert(wrapped>100)
  const {box}=workBox(s),seal=origin(only('windReel')).applyMatrix4(box.invert())
  assert(Math.abs(seal.z)<.1&&seal.y<.112)
})

test('collector exposes 130 of 140 cm and keeps the remaining foil on its reel',()=>{
  const foil=new Collector()
  for(const q of [0,.08,.25,.5,.73,1,.44,.02,0]){
    foil.unroll(q)
    const edge=foil.index(0,foil.h-1)*3
    const radius=Math.sqrt(.013**2+(1.40-1.30*q)*15e-6/Math.PI)
    close(Math.hypot(foil.p[0],foil.p[1]),.013,1e-8)
    close(foil.p[edge],-radius,1e-8)
    close(foil.p[edge+1],-1.30*q,1e-7)
    close(foil.p[edge+2],-.15,1e-7)
    close(foil.p[foil.p.length-1],.15,1e-7)
  }
  const {f,only}=rig(),s=Mission.field('science','hard','us').s
  const wind=solarWind(f,s,workBox(s).box)
  const pole=origin(wind.pole),reel=origin(only('windReel')),rail=origin(only('windFoot'))
  const groundY=ground(pole.x,pole.z)
  close(reel.y-groundY,1.512,.003)
  close(reel.y-rail.y,1.30)
})

test('E55: once let go, the reflector aiming handle lies low, as in AS11-40-5952',()=>{
  // AS11-40-5952: the rod lies low to one side, its tip about as high as
  // the array (audit E55). Read the T-grip against the pivot and the soil.
  const s=Mission.field('cores','easy').s
  const {f,only}=rig()
  instruments(s,f)
  const tip=origin(only('scienceLever')),pivot=origin(only('sciencePivot'))
  const rise=tip.y-pivot.y,run=Math.hypot(tip.x-pivot.x,tip.z-pivot.z)
  const elevation=Math.atan2(rise,run)/DEG
  assert(elevation>6&&elevation<18,'handle elevation '+elevation)
  const height=tip.y-ground(tip.x,tip.z)
  assert(height>.15&&height<.45,'tip height '+height)
  // In AS11-40-5952 it leads away from the array on the Earth side, the
  // side the mirrors are tilted towards (the pallet's +z), not the Sun's.
  const earth=V(0,0,1).transformDirection(only('reflector')),run2=V(tip.x-pivot.x,0,tip.z-pivot.z).normalize()
  assert(run2.dot(earth)>Math.cos(20*DEG),'the handle leads '+(Math.acos(run2.dot(earth))/DEG).toFixed(0)+'° off the Earth side')
})
