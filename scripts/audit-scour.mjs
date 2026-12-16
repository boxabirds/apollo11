// node --import tsx scripts/audit-scour.mjs
// Sensitivity of the recorded descent footprint to physics step and a
// player translation. One 60 Hz run is the in-game reference trajectory.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {bulkDensity} from '../src/flight/regolith.ts'
import {bedView,newProfile,returnProfile,ringWidth,settlingTime} from '../src/flight/scour.ts'
import {ScourTable} from '../src/gpu/scour.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const initial=Mission.start('final','easy').s
const round=v=>Number(v.toFixed(6))

function footprint(hz,translate){
  const m=new Mission('easy')
  m.s=structuredClone(initial)
  if(m.s.hold)m.act()
  const s=m.s,d=s.descent,table=new ScourTable()
  const work=[]
  let first
  for(let i=0;i<300*hz&&s.phase==='final'&&!s.failure;i++){
    const input=translate&&d.h<26&&d.h>18?{...neutral(),x:.7,z:-.45}:neutral()
    m.step(1/hz,input)
    const view=bedView(s,0)
    if(!view)continue
    first??=s.time
    const t=performance.now()
    if(table.update(view))work.push(performance.now()-t)
  }
  assert.equal(s.phase,'landed',s.failure)
  work.sort((a,b)=>a-b)
  const history=d.scour
  const profiles=age=>{
    const coeff=newProfile()
    const q={moved:0,landed:0,aloft:0,far:0}
    for(const p of history.pulses){
      const a=returnProfile(p,history.elapsed-p[5]+age)
      q.moved+=p[4];q.aloft+=a.aloft;q.landed+=a.landed;q.far+=a.far
      for(let j=0;j<coeff.length;j++)coeff[j]+=a.out[j]
    }
    assert(Math.abs(q.landed+q.aloft+q.far-q.moved)<1e-6)
    return {coeff,...q}
  }
  const cut=profiles(0),tail=profiles(settlingTime),bed=profiles(180)
  assert(Math.abs(tail.landed-bed.landed)<.00001)
  table.update(bedView(s,5))
  const rows=table.params[4]
  let gross=0,back=0
  // Integrate every packed row with its own annular cell areas. Radii
  // here are distances from the emitting axis, never from a fixed pad.
  for(let i=0;i<rows;i++){
    for(let j=0;j<bed.coeff.length;j+=2){
      const cell=i*bed.coeff.length+j,area=Math.PI*ringWidth**2*(j+1)
      gross+=area*table.profiles[cell]
      back+=area*table.profiles[cell+1]
    }
  }
  assert(Math.abs(gross-bed.moved)<.002&&Math.abs(back-bed.landed)<.002)
  const probes=history.probes.map(path=>path.lines.reduce((m,[x,z,x1,z1])=>m+Math.hypot(x1-x,z1-z),0))
  console.log(JSON.stringify({hz,translate,x:d.x,z:d.z,sink:d.impact.sink,probes,
    seconds:s.time-first,moved:bed.moved,returnedAtContact:cut.landed,returnedLocally:bed.landed,
    beyond:bed.far,stillFlyingAtLocalSettle:tail.aloft,gross,back,
    impulses:history.pulses.length,bytes:JSON.stringify(history).length,
    uploads:work.length,rows,p95UploadPrepMs:work[Math.floor(.95*work.length)],maxUploadPrepMs:work.at(-1)
  },(_,v)=>typeof v==='number'?round(v):v))
  if(hz!==60||translate)return
  const profile=[]
  for(let j=0;j<bed.coeff.length;j+=2){
    const e=bed.coeff[j],d=bed.coeff[j+1]
    profile.push([ringWidth*(j+1)/2,e,d,1000*(e-d)/bulkDensity])
  }
  const high=profile.reduce((a,b)=>a[3]>b[3]?a:b)
  const low=profile.reduce((a,b)=>a[3]<b[3]?a:b)
  console.log('r (m), eroded (kg/m2), returned (kg/m2), equivalent net cut (mm)')
  for(const p of [high,low,...[.5,2,4,8,12,20,40,80,100].map(r=>profile[Math.floor(r/ringWidth)])]){
    console.log(...p.map(round))
  }
}
for(const hz of [60,30,120])footprint(hz,false)
footprint(60,true)

