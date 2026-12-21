import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Frame,M,V,Y} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {plannedContact,jumpLanding,pushOff,touchdown} from '../src/flight/bootSoil.ts'
import {advanceSoil,atHeight,areaPerKg,bins,cleanSoil,cloud,inventory,parcels,particles,release,scuff} from '../src/flight/regolith.ts'
import {dust,equipmentDust,sunColumns} from '../src/world/soil.ts'
import {Mission} from '../src/flight/mission.ts'
import type {Print} from '../src/flight/state.ts'
import {setTerrain,footprint} from '../src/flight/terrain.ts'
import {footprints,padHit} from '../src/flight/footpads.ts'
import {padContact,surfaceFrame} from '../src/world/lander.ts'
import {landingYaw} from '../src/flight/eagle.ts'
import g from '../src/data/spacecraft.json'
import {arc,opticalDepth} from '../src/learn/grains.ts'
import {topic} from '../src/learn/library.ts'
import type {Hit} from '../src/gpu/picker.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x))
const flat=()=>0
const near=(a:number,b:number,delta=1e-9)=>assert.ok(Math.abs(a-b)<delta,[a,b,delta].join(' '))
const stamp=(t=2,foot=1,crew=0):Print=>({x:9,z:15,time:t,yaw:.073,foot,crew,impact:1,
  contact:plannedContact({x:9,z:14.51},{x:9,z:15},.096,.611,t)})
const sum=(m:number[])=>m.reduce((a,b)=>a+b,0)

test('the sample sieve and aggregate populations conserve mass and projected area',()=>{
  near(sum(bins.map(b=>b[1])),1)
  near(sum(particles.map(b=>b.fraction)),1)
  near(areaPerKg,8.3722,.0001)
  for(const c of [stamp().contact!,jumpLanding(2,-.003,1.3,.011,1.42),pushOff(2,2,1,.18)]){
    const m={...stamp(),contact:c},f=release(m,0,0,flat)!
    assert(f.mass>0)
    const p=cloud(f,flat),limit=scuff(c)
    assert.equal(p.length,parcels)
    near(sum(p.map(r=>r.mass)),f.mass,1e-15)
    near(sum(p.map(r=>r.area)),areaPerKg*f.mass,1e-15)
    const impulse=sum(p.map(r=>r.mass*Math.hypot(r.vx,r.vy,r.vz)))
    const energy=sum(p.map(r=>r.mass*(r.vx*r.vx+r.vy*r.vy+r.vz*r.vz)/2))
    assert(impulse<=limit.impulse+1e-14&&energy<=limit.work+1e-14&&f.mass<=limit.available)
    near(f.impulse,impulse)
    near(f.kinetic,energy)
    assert.deepEqual(cloud(copy(f),flat),p)
  }
  assert.equal(release({...stamp(),contact:undefined},0,0),undefined)
  assert.equal(release({...stamp(),contact:touchdown({x:0,z:0},2,undefined)},0,0),undefined)
})
test('gravity and the teaching instrument agree with a vacuum parabola for every diameter',()=>{
  const f=release(stamp(),0,0,flat)!
  for(const p of cloud(f,flat)){
    const apex=p.vy/MOON_G
    near(atHeight(p,apex)-p.y,p.vy*p.vy/(2*MOON_G))
    near(atHeight(p,2*apex),p.y)
    const v=Math.hypot(p.vx,p.vz)
    const q=arc(Math.hypot(v,p.vy),Math.atan2(p.vy,v)*180/Math.PI)
    near(q.peak,atHeight(p,apex)-p.y)
    near(q.range,v*apex*2)
    near(q.seconds,2*apex)
  }
  const example=arc(.9,30)
  near(example.peak,.062,.001)
  near(example.range,.432,.002)
  near(example.seconds,.554,.002)
})
test('individual boots and historical impressions survive reload beyond the old footprint limit',()=>{
  const s=Mission.start('eva','easy').s
  const a=s.astronaut
  a.prints=[{...stamp(),contact:undefined}]
  s.age=2;advanceSoil(s)
  assert.equal(a.soil?.active.length,0)
  for(let i=0;i<393;i++){
    a.prints.push(stamp(s.age,1,1))
    advanceSoil(s)
    s.age+=.67
  }
  const d=a.soil!
  assert.equal(d.events,394)
  assert.equal(a.prints.length,d.events)
  assert.equal(d.boot[0]+d.boot[1]+d.boot[2],0)
  assert(d.boot[3]>.001&&d.leg[3]>0)
  const restored=copy(s)
  for(let k=0;k<=24;k++){
    s.age+=1/60
    restored.age=s.age
    advanceSoil(s);advanceSoil(restored)
    near(inventory(d).error,0,1e-11)
  }
  assert.deepEqual(d,restored.astronaut.soil)
  assert.equal(d.active.length,0)
  assert.equal(inventory(d).air,0)
})
test('a partially released fan resumes with no double dose across overlapping contacts',()=>{
  const s=Mission.start('eva','easy').s
  const a=s.astronaut
  a.prints=[stamp(2),stamp(2,-1,1)]
  a.prints[1].x+=3
  for(const m of a.prints)m.contact!.touch=1.92
  s.age=1.94;advanceSoil(s)
  const d=a.soil!
  assert(inventory(d).queued>0&&inventory(d).air>0)
  const restored=copy(s)
  for(let i=0;i<=60;i++){
    s.age=1.94+i/60;restored.age=s.age
    advanceSoil(s);advanceSoil(restored)
    assert.deepEqual(restored.astronaut.soil,d)
    near(inventory(d).error,0,1e-12)
    if(i===8){
      const f=new Frame(new Map())
      f.sun.set(-.907,.18,.38).normalize();dust(f,s)
      assert(f.grainCount>0&&f.params[136]>0&&f.params[137]>0)
      f.reset()
      assert.equal(f.grainCount,0)
      assert.equal(f.params[136]+f.params[137],0)
    }
  }
  assert.equal(d.active.length,0)
})
test('the four dust receivers coincide with independently tilted Sculta pad centres',()=>{
  const d=Mission.start('eva','easy').s.descent
  for(const [x,z] of [[0,0],[-3,15],[11.31,19.56],[2.639,-7.18]]){
    d.x=x;d.z=z;d.floor=footprint(x,z).height-.026
    const seats=footprints(d)
    const base=surfaceFrame(x,d.floor,z)
    seats.forEach((p,k)=>{
      const leg=base.clone().multiply(Y(k*Math.PI/2))
      const q=padContact(leg,landingYaw+k*Math.PI/2,d.impact).shoe
      const c=V(0,0,g.socket[1]).applyMatrix4(q)
      const n=V(0,1,0).transformDirection(q)
      near(c.distanceTo(V(p.x,p.y,p.z)),0)
      near(n.distanceTo(V(p.nx,p.ny,p.nz)),0)
      assert(padHit(p,c.x+.05*n.x,c.y+.05*n.y,c.z+.05*n.z))
      assert(!padHit(p,c.x,c.y+.31,c.z))
    })
  }
  const f=new Frame(new Map([['shoe',{}],['coreTube',{}],['coreBit',{}]]) as never)
  const residue=cleanSoil()
  residue.pads[1]=residue.tools[4]=.001
  for(const id of ['shoe','shoe','shoe','shoe','coreTube','coreBit','coreTube','coreBit'])f.draw(id,M())
  equipmentDust(f,residue)
  assert.deepEqual(Array.from({length:8},(_,i)=>Math.floor(f.instances[i*24+19])),[0,5,0,0,0,0,4,4])
})
test('the integrated solar shadow retains projected area across changes in scale and orientation',()=>{
  for(const n of [.003,.026,.071]){
    const f=new Frame(new Map())
    f.grains.set([1,-.1,2,n,.001,1,0,0,1,-.08,1.997,n,.004,1,0,0])
    f.grainCount=2
    f.sun.set(1,.21,-.058).normalize()
    sunColumns(f)
    let area=0
    const at=f.params[136]-1
    for(let j=0;j<144*104;j++)area+=f.fabrics[at+4+2*j]*f.fabrics[at+3]**2
    near(area,.005,.00006)
    assert(f.texels*3<=f.fabrics.length)
  }
})
test('the learning pointer samples dust in front of a terrain hit and ignores buried grains',()=>{
  const f=new Frame(new Map())
  const hit:Hit={index:0,id:'terrain',variant:0,kind:19,local:[0,0,0],position:[0,0,-2],u:.5,v:.5}
  f.cam.eye.set(0,0,0);f.cam.target.set(0,0,-2);f.cam.build(1)
  f.grainCount=1
  f.grains.set([0,0,-1,.02,.0002,1,0,0])
  near(opticalDepth(f,hit),5/(2*Math.PI)*.0002/.02**2,1e-6)
  assert.equal(topic(hit,f),'dust')
  f.grains[2]=-2
  near(opticalDepth(f,hit),5/(4*Math.PI)*.0002/.02**2,1e-6)
  f.grains[2]=-3
  assert.equal(topic(hit,f),'regolith')
  assert.equal(opticalDepth(f,hit),0)
})

test('a kicked grain meets the taut footpad cover before it could reach the bowl',()=>{
  const pad={x:0,y:0,z:0,nx:0,ny:1,nz:0}
  for(const r of [.12,.28,.41]){
    assert(padHit(pad,r,.148,0))
    assert(!padHit(pad,r,.21,0))
  }
  assert(!padHit(pad,.44,.053,0))
  assert(!padHit(pad,.486,.153,0))
})
