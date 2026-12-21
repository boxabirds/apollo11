import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {cdrStation,tableYaw} from '../src/flight/mesa.ts'
import {bulkCrew,openDelay,packDelay,returnAt} from '../src/flight/bulk.ts'
import {lastSetDown} from '../src/flight/dataCamera.ts'
import {sealCrew} from '../src/flight/closeout.ts'
import {job,pilotRoute} from '../src/flight/fieldwork.ts'
import {collectFoilTime,setupCrew} from '../src/flight/operations.ts'
import {clamp,DEG} from '../src/flight/math.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {skin} from '../scripts/contact-mesh.mjs'
import {jointAngles} from '../src/world/handPose.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import dimensions from '../src/data/glove.json' with {type:'json'}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function bench(work:number,hz:number){
  const s=Mission.start('eva','easy').s,a=s.astronaut
  const f=new Frame(new Map()),draws=new Map<string,Matrix4>()
  Object.assign(a,{work,done:work-1,ladder:1,flag:work>job.flag,foilTime:work===job.seal?collectFoilTime:0})
  f.draw=(name,m)=>{if(typeof name==='string')draws.set(name,m)}
  let last:Skeleton|undefined
  return (t:number)=>{
    const at=work===job.station?setupCrew(false,t):work===job.bulk?bulkCrew(t):work===job.seal?sealCrew(t):{...cdrStation,heading:tableYaw}
    Object.assign(a,at,{workAt:t})
    s.age=f.clock=370+t
    const actor=lead(s)
    const field=equipment(s,f,actor)
    const old=last
    const rig=last=solvePose(actor.frame,actor.pose,s.age,old,1/hz)
    const anchor=(j:number)=>V(...dimensions.anchor).applyMatrix4(rig.limbs[j].glove)
    return {old,actor,field,rig,draws,anchor}
  }
}

test('the free glove clears the closed case while turning away from the workbench',()=>{
  const shot=bench(job.station,60)
  for(let i=0;i<256;i++){
    const t=27+i/60
    const {field,anchor}=shot(t)
    const p=anchor(1).applyMatrix4(field.station.box.clone().invert())
    const gap=Math.max(Math.abs(p.x)-.243,Math.abs(p.y-.101)-.101,Math.abs(p.z)-.139)
    assert(gap>.081,'distance to case at '+t+' was '+gap)
  }
})

test('the lifted bag pivots on the hook, with a continuous turn of the loaded arm',()=>{
  for(const hz of [30,60,120]){
    const shot=bench(job.bulk,hz)
    let turn=0
    for(let i=0;i<3.8*hz;i++){
      const u=5+i/hz
      const {old,rig,anchor,draws}=shot(returnAt+packDelay+u)
      if(u>5.16&&u<8.155){
        const hook=draws.get('bulkHook')!
        const rim=draws.get('bulkRim')!
        assert(anchor(0).distanceTo(pos(hook,0,0,-.091))<.001)
        assert(origin(hook).distanceTo(pos(rim,0,0,-.075))<1e-6)
      }
      if(u>8.16&&old){
        const prior=jointAngles(old.chest,old.limbs[0])
        const now=jointAngles(rig.chest,rig.limbs[0])
        turn=Math.max(turn,Math.abs(now.medial-prior.medial)/DEG)
      }
    }
    assert(turn<25,[hz,turn].join(' '))
  }
})

test('both wrists move smoothly from closing the lever through setting down the camera',()=>{
  const shot=bench(job.seal,60)
  let speed=0,turn=0
  for(let i=0;i<=Math.ceil((lastSetDown[1]-7)*60);i++){
    const t=7+i/60
    const {old,rig}=shot(t)
    if(!old||t<7.87)continue
    for(const [j,l] of rig.limbs.entries()){
      const prev=old.limbs[j]
      const r=l.glove.clone().invert().multiply(prev.glove).elements
      turn=Math.max(turn,Math.acos(clamp((r[0]+r[5]+r[10]-1)*.5,-1,1))/DEG)
      speed=Math.max(speed,60*origin(l.wrist).distanceTo(origin(prev.wrist)))
    }
  }
  assert(speed<4.1&&turn<20,[speed,turn].join(' '))
})

test('the bag rides the rotating work table, unfolds and lifts over its hook before withdrawal',()=>{
  const hook=(m:Map<string,Matrix4>)=>pos(m.get('bagRim')!,-.11,0,.066)
    .applyMatrix4(m.get('sampleTable')!.clone().invert())
  const shot=bench(job.station,60)
  for(const t of [0,8.74,9.96,10.71,11.06,12.44]){
    const {draws}=shot(t)
    // Seat a wrapped 4.8 mm hoop on the 14 mm wire hook at the lip.
    const p=hook(draws)
    assert(Math.abs(p.x-.765)<.001&&Math.abs(p.y-.302-.0127)<.001)
    assert(p.z<-.163&&p.z>-.204)
    const depth=origin(draws.get('bagRim')!).distanceTo(origin(draws.get('bagBase')!))
    if(t<10.8)assert(depth<.11)
    if(t>12)assert(depth>.414)
  }
  const pick=bench(job.tools,60)
  for(const t of [2.85,2.97,3.05,3.2]){
    const {draws,anchor}=pick(t)
    const p=hook(draws)
    assert(Math.abs(p.x-.765)<.001&&Math.abs(p.z+.1787)<.001)
    assert(anchor(1).distanceTo(pos(draws.get('bagRim')!,.151,.029,0))<.001)
    if(t>3.18)assert(p.y>.333+.014)
  }
})

test('both case lids and the seal tabs stay within the available elbow travel through release',()=>{
  for(const [work,start,stop]of [[job.coreA,.03,5.38],[job.bulk,returnAt+openDelay+2.15,returnAt+openDelay+4.05],[job.seal,4.4,7.18]]){
    const shot=bench(work,60)
    let peak=0,twist=0
    for(let i=0;i<60*(stop-start);i++){
      const {old,rig}=shot(start+i/60)
      if(!old)continue
      for(const [j,l]of rig.limbs.entries()){
        const now=jointAngles(rig.chest,l)
        const then=jointAngles(old.chest,old.limbs[j])
        assert(now.elbow<=137*DEG+1e-6)
        peak=Math.max(peak,60*origin(l.wrist).distanceTo(origin(old.limbs[j].wrist)))
        twist=Math.max(twist,Math.abs(now.medial-then.medial)/DEG)
      }
    }
    assert(peak<4&&twist<21,[work,peak,twist].join(' '))
  }
})


test('the pilot wraps the shaft under the T and opens before withdrawing the thumb',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut
  const f=new Frame(new Map())
  let extension:Matrix4
  f.draw=(name,m)=>{if(name==='extension')extension=m}
  Object.assign(a,cdrStation,{heading:tableYaw,ladder:1,pilotAt:42,exitTime:40,flag:true})
  for(const work of [job.coreA,job.coreB]){
    let prior:Skeleton|undefined,handOff=false
    let crossbar=Infinity,shaft=Infinity,opening=Infinity
    for(let i=0;i<=31*60;i++){
      const t=i/60,p=pilotRoute(work===job.coreB,t)
      Object.assign(a,{work,done:work-1,workAt:t,partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading})
      s.age=f.clock=830+t
      const pilot=assistant(s)!
      equipment(s,f,lead(s),pilot)
      const rig=prior=solvePose(pilot.frame,pilot.pose,s.age,prior,1/60)
      const left=rig.limbs[1]
      if(t>1.075&&t<29.78){
        const at=V(...dimensions.anchor).applyMatrix4(left.glove)
        if('contactOffset' in left&&left.contactOffset)at.sub(left.contactOffset)
        at.applyMatrix4(extension!.clone().invert())
        assert(Math.hypot(at.x,at.z)<.001&&at.y>.45&&at.y<.464,'grip slipped at '+t)
      }
      if(t>=29.8&&t<=30.1&&left.curl<.16)handOff=true
      // Vertex probes on the actual compiled glove. The rigid T and
      // collar terminate at +.0775 m and .557 m in extension space.
      if(i%7===0||Math.abs(t-14.92)<.1||Math.abs(t-15.95)<.1||t>.61&&t<1.08||t>29.68&&t<30.32)
        skin(left,extension!.clone().invert(),p=>{
          const axial=Math.hypot(p.x,p.z)
          const stem=Math.max(Math.abs(p.y-.305)-.277,axial-.01143)
          const ferrule=Math.max(Math.abs(p.y-.51)-.047,axial-.0159)
          const side=Math.max(Math.abs(p.x)-.0775,Math.hypot(p.y-.567,p.z)-.0106)
          const boss=Math.max(Math.abs(p.y-.579)-.03,axial-.014)
          crossbar=Math.min(crossbar,side,boss)
          shaft=Math.min(shaft,stem,ferrule)
          if(t>30.13)opening=Math.min(opening,side,boss,stem,ferrule)
        },7)
    }
    assert(handOff&&crossbar>0&&shaft>-.003&&opening>.012,
      JSON.stringify({work,handOff,crossbar,shaft,opening}))
  }
})

