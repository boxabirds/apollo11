import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Ray,Vector3} from 'three'
import {cmPorts,cmThrust,cmInertia,initFirings,minimumOn,rollPlus,rollMinus,rollChannel,dumps} from '../src/flight/cmControl.ts'
import {shellRadius} from '../src/data/cmJets.ts'
import {DEG} from '../src/flight/math.ts'
import {shieldLight,shockGap} from '../src/flight/shock.ts'
import {Frame} from '../src/gpu/geometry.ts'

test('the twelve documented steering axes go through real bores on both Sculta shells',()=>{
  for(const id of ['command','recovered']){
    const mesh=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
    const count=mesh.readUInt32LE(4),indices=mesh.readUInt32LE(8)
    const vertex=Array.from({length:count},(_,i)=>{
      const pt=16+24*i
      return new Vector3(mesh.readFloatLE(pt),mesh.readFloatLE(pt+4),mesh.readFloatLE(pt+8))
    })
    const order=Array.from({length:indices},(_,i)=>mesh.readUInt32LE(16+24*count+4*i))
    for(const j of cmPorts){
      const [x,y,z]=j.exit
      assert(Math.abs(Math.hypot(x,z)-shellRadius(y))<1e-6)
      const axis=new Vector3(...j.axis)
      assert(Math.abs(axis.length()-1)<1e-12)
      const start=new Vector3(...j.exit).addScaledVector(axis,.42)
      const ray=new Ray(start,axis.negate())
      const hit=new Vector3()
      let first=Infinity
      for(let i=0;i<indices;i+=3){
        if(ray.intersectTriangle(vertex[order[i]],vertex[order[i+1]],vertex[order[i+2]],false,hit))
          first=Math.min(first,hit.distanceTo(start)-.42)
      }
      // A cut should expose the recessed throat at 106 mm. The test
      // catches any port blocked by the side walls, welds or cladding.
      assert(Math.abs(first-.106)<.002,`${id} ${j.id} terminates at ${first}`)
    }
  }
})

test('body torques have the prescribed sign, using the actual centre of mass',()=>{
  assert.equal(cmPorts.length,12)
  for(const jet of cmPorts){
    const index=(jet.id%10-1)>>1
    const component=[1,0,2][index]
    const sign=(jet.id%2?1:-1)*(component===2?-1:1)
    const torque=jet.torque[component]
    assert(torque*sign>1.1*cmThrust)
    assert(Math.abs(jet.acceleration[component]*DEG*cmInertia[component]-torque)<1e-8)
  }
  assert.deepEqual(dumps.map(j=>j.id),[11,12,14,15,16,21,22,24,25,26])
})

test('each timed roll pulse delivers its angular impulse across 30, 60 and 120 Hz steps',()=>{
  function run(hz:number){
    const c=initFirings()
    let rate=0,bank=0,used=0
    for(let i=0;i<hz*54;i++){
      const a=rollChannel(c,rate,(i/hz<22?75:-42)-bank,1/hz,i/hz,120)
      bank+=a.angle;rate=a.rate;used+=a.used
      assert(Math.abs(rate)<=20.0000001)
      assert(Math.abs(rate-rollPlus*c.on[0]-rollMinus*c.on[1])<1e-7)
    }
    assert(Math.abs(c.on[0]+c.on[1]-used)<1e-7)
    assert(c.on[0]>minimumOn&&c.on[1]>minimumOn&&used<20)
    return [rate,bank,used]
  }
  const reference=run(60)
  for(const hz of [30,120])run(hz).forEach((x,i)=>assert(Math.abs(reference[i]-x)<1e-6))
})

test('shield standoff follows the effective-radius data and light follows surface temperature',()=>{
  const gap=shockGap(200000*.3048,35000*.3048,20)
  assert(Math.abs(gap-.17568)<.0003)
  assert(shockGap(60000,10400,25)<shockGap(60000,10400,19))
  assert(shockGap(60000,4550,20)>gap)
  const hot=shieldLight(2300,0)
  assert(Math.abs(hot[0]-90.62)<.03&&hot[0]>hot[1]&&hot[1]>hot[2])
  assert(shieldLight(900,1)[0]<.0001)
  const f=new Frame(new Map())
  f.source.set(16,8505,42);f.reset()
  assert.equal(f.source.lengthSq(),0)
})

import {commandJets,impulseTimes} from '../src/world/commandJets.ts'
import {returnPose,plasmaLayer} from '../src/world/reentry.ts'
import {Mission} from '../src/flight/mission.ts'
import {entryPropellant} from '../src/flight/entry.ts'
import {V} from '../src/gpu/geometry.ts'

test('the separation turn has balanced attitude jets with signed angular impulse',()=>{
  for(const dual of [false,true]){
    for(const x of [-39,0,39])for(const y of [-27,0,27])for(const z of [-15,0,15]){
      const h=V(x,y,z),duty=impulseTimes(h,dual)
      const answer=V()
      for(let j=0;j<12;j++){
        assert(duty[j]>=0)
        assert(duty[j]*duty[j^1]===0)
        if(j>=6)assert(dual?duty[j]===duty[j-6]:duty[j]===0)
        answer.addScaledVector(V(...cmPorts[j].torque),duty[j])
      }
      assert(answer.distanceTo(h)<1e-7)
    }
  }
})

test('all displayed entry jets follow the actual ports and wake follows the relative air stream',()=>{
  const m=Mission.start('orient','easy')
  m.act()
  const s=m.s,h=s.heat,f=new Frame(new Map())
  const active=new Set<number>()
  let plume=0,turning=0,rolling=0,dump=0
  for(let n=0;n<111000&&s.phase!=='splash'&&!s.failure;n++){
    if(s.phase==='orient'&&s.age>131){m.expedite();continue}
    m.step(1/60)
    if(n%6)continue
    const q=returnPose(s,h.nav.h)
    f.reset()
    commandJets(f,s,q.cm,1,q.approachPose)
    for(let i=0;i<f.jetCount;i++){
      const a=f.jets.subarray(i*16)
      const j=cmPorts.find(p=>p.id===a[13])!
      assert(j)
      assert(V(...j.exit).applyMatrix4(q.cm).distanceTo(V(a[0],a[1],a[2]))<2e-6)
      assert(V(...j.axis).transformDirection(q.cm).distanceTo(V(a[4],a[5],a[6]))<2e-6)
      if(s.phase==='orient'){
        turning++
        if(s.age>=69)assert(j.id<20)
      }else if(s.phase==='entry'){
        assert(j.id<20)
        if(j.id<13)rolling++
      }else{
        assert.equal(s.phase,'mains')
        assert(h.dumped>0&&h.dumped<entryPropellant-h.rollFuel-h.damperFuel)
        assert.equal(f.jetCount,10)
        assert(dumps.includes(j))
        dump++
      }
      active.add(j.id)
    }
    const prev=f.jetCount
    plasmaLayer(f,s,q.cm,q.v,q.lift)
    if(h.plasma<.001){assert.equal(f.jetCount,prev);continue}
    assert.equal(f.jetCount,prev+1)
    const a=f.jets.subarray(prev*16)
    assert.equal(a[11],5)
    assert(Math.abs(f.params[120]-h.elapsed)<.0001)
    assert(f.params[121]>.1&&f.params[121]<.34)
    assert(V(a[4],a[5],a[6]).dot(q.v)<-.999999)
    assert(Math.abs(V(a[8],a[9],a[10]).dot(q.lift))<.000001)
    plume++
  }
  assert.equal(s.phase,'splash')
  assert(rolling>1&&turning>1&&dump>5000&&plume>3000)
  assert(active.has(11)&&active.has(12)&&active.has(15)&&active.has(16))
})
