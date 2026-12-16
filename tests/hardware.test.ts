import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {ports,suitHoses} from '../src/data/umbilicals.ts'
import {controller,needleAngle} from '../src/data/rcu.ts'
import {Frame,M,V,Y} from '../src/gpu/geometry.ts'
import {drawController} from '../src/world/astronaut.ts'
import {evaStart,evaStop,packsAt,oxygenFraction} from '../src/flight/lifeSupport.ts'
import {Hardware} from '../src/learn/hardware.ts'
import {pickedPlace,topic} from '../src/learn/library.ts'
import type {Hit} from '../src/gpu/picker.ts'
import {Mission} from '../src/flight/mission.ts'
import type {Matrix4} from 'three'

const near=(a:number,b:number,tolerance=1e-7)=>assert(Math.abs(a-b)<tolerance,[a,b].join())
const {dial}=controller
test('the two pointers read the individual usable supplies in the moving chest frame',()=>{
  near(needleAngle(-.1),dial.start)
  near(needleAngle(1.5),dial.end)
  near(needleAngle(.5),(dial.start+dial.end)/2)
  const f=new Frame(new Map())
  const chest=M(3.33,1.4,-7.3).multiply(Y(.73))
  const readings=[1,1]
  for(let time=evaStart;time<=evaStop;time+=60){
    const packs=packsAt(time)
    for(const [i,pack] of packs.crew.entries()){
      let pointer:Matrix4|undefined
      f.draw=(id,t,shade,variant,shadow,extra,exterior)=>{
        if(id==='rcu')assert.equal(variant,i)
        if(id==='rcuNeedle')pointer=t
        assert.equal(exterior,i===1)
      }
      drawController(f,chest,i===1,pack,i===1)
      assert(pointer)
      const at=V(dial.r,0,0).applyMatrix4(pointer).applyMatrix4(chest.clone().invert())
      near(at.y,controller.needle)
      near(Math.hypot(at.x-dial.x,at.z-dial.z),dial.r)
      const fraction=(Math.atan2(at.z-dial.z,at.x-dial.x)-dial.start)/(dial.end-dial.start)
      near(fraction,oxygenFraction(pack))
      assert(fraction<=readings[i])
      readings[i]=fraction
    }
  }
  assert(Math.abs(readings[0]-readings[1])>.05)
})
test('A7L ports and independent runs keep the open purge fitting free',()=>{
  const paths=suitHoses()
  assert.equal(paths.length,7)
  const samples=paths.map(u=>u.path.getSpacedPoints(180))
  for(const [i,points] of samples.entries()){
    for(const [j,other] of samples.slice(0,i).entries()){
      // Communications lead terminates at the electrical harness.
      if(i===4&&j===1)continue
      const limit=1.05*(paths[i].radius+paths[j].radius)
      for(const p of points)for(const q of other)if(p.distanceTo(q)<limit)
        assert.fail(i+' to '+j+' at '+p.toArray())
    }
    for(const p of points)assert(p.distanceTo(V(...ports.purge))>paths[i].radius+.032)
  }
  const plumbed=['emergency','electrical','inlet','return',null,null,'water'] as const
  plumbed.forEach((id,i)=>{
    if(!id)return
    const [x,y,z]=ports[id]
    near(samples[i][0].x,x);near(samples[i][0].y,y)
    assert(samples[i][0].z-z>.035&&samples[i][0].z-z<.046)
  })
})
test('individual parts select the right guide entry, with local descriptions',()=>{
  const f=new Frame(new Map())
  const hit=(id:string,local:number[])=>({id,local,position:local,kind:0,variant:0} as Hit)
  for(const [key,p] of Object.entries(ports)){
    const h=hit('torso',[...p])
    assert.equal(topic(h,f),'suit-hoses',key)
    assert(pickedPlace(h,f),key)
  }
  for(const [p,article,label] of [
    [[-.056,.5,.256],'suit-radio','Radio mode selector'],[[.051,.495,.266],'rcu','Suit pressure flag'],
    [[-.096,.41,.25],'portable-oxygen','Emergency oxygen actuator'],[[0,.496,.257],'oxygen-dial','Primary oxygen'],
    [[.055,.32,.269],'suit-radio','Push to talk'],[[.053,.322,.233],'rcu','Cooling water pump']
  ] as const){
    assert.equal(topic(hit('rcu',[...p]),f),article)
    assert.equal(pickedPlace(hit('rcu',[...p]),f),label)
  }
  assert.equal(topic(hit('lifeSupport',[0,.817,-.405]),f),'portable-oxygen')
})
test('isolated study cameras preserve the mission and frame the six ports on desktop and phone',()=>{
  const m=Mission.field('station','easy'),before=JSON.stringify(m.s)
  const inspector=new Hardware('pack',3,m.s),f=new Frame(new Map())
  const parts:string[]=[]
  f.draw=id=>{if(typeof id==='string')parts.push(id)}
  for(const aspect of [.64,1,1.311,1.84]){
    inspector.draw(f,aspect)
    for(const p of Object.values(ports)){
      const {x,y}=f.cam.ndc(V(...p))
      assert(Math.abs(x)<.91&&Math.abs(y)<.67)
    }
  }
  assert.deepEqual(parts,Array(4).fill('torso'))
  inspector.setView(2,false)
  inspector.draw(f,1)
  assert(parts.includes('rcu')&&parts.includes('lifeSupport'))
  assert.equal(JSON.stringify(m.s),before)
})

test('the printed controller plates clear the cover in the shipped WebGPU mesh',()=>{
  const mesh=gunzipSync(readFileSync('public/assets/models/rcu.mesh'))
  function height(kind:number){
    let low=Infinity,high=-Infinity
    for(let i=0;i<mesh.readUInt32LE(4);i++){
      const offset=16+i*24
      if(mesh[offset+19]!==kind)continue
      const y=mesh.readFloatLE(offset+4)
      low=Math.min(low,y);high=Math.max(high,y)
    }
    assert(Number.isFinite(low))
    return {low,high}
  }
  const cover=height(67)
  assert(height(73).high>cover.high+.0008)
  assert(height(76).low<cover.low-.0008)
})
