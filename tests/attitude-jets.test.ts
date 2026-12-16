import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import type {Vector3,Matrix4} from 'three'
import {Frame,M,V,X,Y,Z,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {DEG} from '../src/flight/math.ts'
import {burnPitch} from '../src/flight/guidance.ts'
import {landingYaw} from '../src/flight/eagle.ts'
import {turnEnd,captureTime,retractStart,retractTime,retract} from '../src/flight/docking.ts'
import {turning} from '../src/flight/rendezvous.ts'
import {ships} from '../src/world/vehicles.ts'
import {angularImpulse,orbitalJets,descentJets} from '../src/world/rcs.ts'

const near=(a:number,b:number,tol=1e-5)=>assert(Math.abs(a-b)<tol,`${a} differs from ${b}`)

test('angular impulse follows the derivative of momentum, including a torque-free spin',()=>{
  const I=V(3200,4670,2900)
  const alpha=.042
  const pulse=angularImpulse(t=>X(.5*alpha*t*t),I,0,1)
  near(pulse.x,I.x*alpha,.0001)
  near(pulse.y,0);near(pulse.z,0)
  const free=angularImpulse(t=>Z(1.2).multiply(Y(t*.022)),I,0,15)
  near(free.length(),0)
})

function vertices(name:string){
  const raw=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  const count=raw.readUInt32LE(4)
  return Array.from({length:count},(_,i)=>{
    const start=16+VERTEX_BYTES*i
    return V(...[0,4,8].map(n=>raw.readFloatLE(start+n)))
  })
}

const hardware={upper:vertices('upper'),service:vertices('service')}
const checked=new Set<string>()
const f=new Frame(new Map())
function command(frame:Matrix4,id:keyof typeof hardware){
  const thrust=V(),torque=V(),inverse=frame.clone().invert()
  for(let j=0;j<f.jetCount;j++){
    const offset=16*j
    const p=V().fromArray(f.jets,offset)
    const direction=V().fromArray(f.jets,offset+4)
    near(direction.length(),1)
    const point=p.clone().applyMatrix4(inverse)
    const axis=direction.clone().transformDirection(inverse)
    const radius=f.jets[offset+3]
    const key=id+' '+point.toArray().map(x=>x.toFixed(3)).join('/')
    if(!checked.has(key)){
      // The rendered stream must meet the open end of an actual
      // Sculta nozzle. Look for the coplanar ring around its bore.
      const rim=hardware[id].filter(v=>{
        const d=v.clone().sub(point)
        return Math.abs(d.dot(axis))<.002&&Math.abs(d.length()-radius)<.002
      })
      assert(rim.length>=12,key+' misses nozzle rim, found only '+rim.length+' vertices')
      checked.add(key)
    }
    const force=direction.multiplyScalar(-f.jets[offset+12])
    thrust.add(force)
    torque.add(V().crossVectors(p,force))
  }
  return {thrust,torque}
}

test('ascent pitch and braking roll have opposing start and stop couples without linear acceleration',()=>{
  for(const phase of ['rise','brake'] as const){
    const m=Mission.start(phase,'easy'),s=m.s
    const start=s.time
    const rising=phase==='rise'
    const first=rising?9:213,last=rising?24:264
    const rate=rising?4.6:22
    let opening=0,braking=0,quiet=0
    for(let t=first;t<=last;t+=rate/60){
      s.age=t;s.time=start+t
      const pose=rising?Z((burnPitch(s.burn!,t)-90)*DEG).multiply(Y(landingYaw)):M()
      f.reset();descentJets(f,s,pose,rate)
      if(!f.jetCount){quiet++;continue}
      assert.equal(f.jetCount,4)
      const {thrust,torque}=command(pose,'upper')
      near(thrust.length(),0)
      const signed=rising?-torque.z:torque.y
      if(t<(first+last)/2&&signed>.1)opening++
      if(t>(first+last)/2&&signed<-.1)braking++
    }
    assert(opening>=3&&braking>=3&&quiet>opening+braking,phase+' '+[opening,braking,quiet])
  }
})

test('all nine rendezvous manoeuvres have visible steering, then two correctly directed translation jets',()=>{
  const m=Mission.start('rendezvous','easy'),s=m.s
  const origin=s.time
  for(const pulse of s.encounter!.pulses){
    let frames=0
    for(let t=pulse.begin-116;t<pulse.begin;t+=.5){
      s.time=t;s.age=t-origin
      if(s.encounter!.pulses.some(p=>p.begin<=t&&t<=p.end))continue
      const {cm,lm}=ships(s)
      f.reset();orbitalJets(f,s,cm,lm,30)
      if(f.jetCount){
        const q=command(lm,'upper')
        near(q.thrust.length(),0)
        assert(q.torque.length()>.001)
        frames++
      }
    }
    assert(frames>=4,'steering invisible before '+pulse.begin)
    for(const u of [.03,.38,.73,.97]){
      s.time=pulse.begin+(pulse.end-pulse.begin)*u;s.age=s.time-origin
      const {cm,lm}=ships(s)
      f.reset();orbitalJets(f,s,cm,lm,15)
      assert.equal(f.jetCount,2)
      const {thrust}=command(lm,'upper')
      near(thrust.angleTo(V(Math.cos(pulse.heading),Math.sin(pulse.heading),0)),0)
    }
  }
})

test('both docking vehicles fire the right quads for closing, braking and lateral translation',()=>{
  for(const phase of ['transpose','dock'] as const){
    const m=Mission.start(phase,'easy'),s=m.s
    s.docking.roll=0;s.age=turnEnd+.43
    // Eagle's own attitude pulses have a separate test. Choose a quiet moment.
    if(phase==='dock')s.time=turning.settled+2
    const {cm,lm,root}=ships(s)
    for(const sign of [-1,1])for(const key of ['ax','ay','az'] as const){
      Object.assign(s.docking,{ax:0,ay:0,az:0,[key]:.41*sign})
      f.reset();orbitalJets(f,s,cm,lm,1)
      const {thrust}=command(cm,'service')
      const aim=(key==='ax'?V(1):key==='ay'?V(0,1):V(0,0,-1)).transformDirection(root)
      aim.multiplyScalar(sign)
      assert(thrust.length()>1)
      assert(thrust.angleTo(aim)<2.1*DEG,key+' '+phase+' '+thrust.angleTo(aim))
    }
  }
  assert(retractTime>=6&&retractTime<=8)
  for(const p of ['transpose','dock'] as const){
    near(retract(retractStart(p),p),0);near(retract(retractStart(p)+retractTime,p),1)
    assert(captureTime(p)>retractTime)
  }
})

test('no propulsion on free Eagle after separation. Only Columbia turns for clearance and the return burn',()=>{
  const m=Mission.start('tei','easy'),s=m.s
  const start=s.time
  const sample=(t:number)=>{
    s.time=t;s.age=t-start
    const {cm,lm}=ships(s)
    f.reset();orbitalJets(f,s,cm,lm,388)
    if(!f.jetCount)return
    const {thrust,torque}=command(cm,'service')
    near(thrust.length(),0)
    return torque.z
  }
  for(let k=1;k<51;k++)assert.equal(sample(start+k),undefined)
  for(const [first,last] of [[GET.finalSep-803,GET.finalSep-90],[GET.tei-450,GET.tei-27]]){
    s.leg=first<GET.finalSep?1:3
    if(s.leg===3)s.burn=Mission.start('depart','easy').s.burn
    const sign=s.leg===1?1:-1
    let pos=0,neg=0
    for(let t=first;t<last;t+=388/30){
      const z=sample(t)
      if(z!=null&&(z*sign)>.02)pos++
      if(z!=null&&(z*sign)<-.02)neg++
    }
    assert(pos>=2&&neg>=2,'expected start and stop jets, received '+[pos,neg])
  }
})

