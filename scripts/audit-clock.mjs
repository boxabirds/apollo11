// node --import tsx scripts/audit-clock.mjs
// Exercise the exact cached path used by the browser worker with measured
// topography. Plain Node timing omits worker startup and WebGPU rendering.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {FlightArchive} from '../src/flight/seek.ts'
import {firstTime,lastTime,landmarks,signedGET} from '../src/flight/missionTime.ts'
import {Mission,flightStep} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {GET} from '../src/flight/transfer.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer)
const archive=new FlightArchive()
function seek(time,level='easy'){
  const job=archive.seek(time,level,'au')
  let r=job.next()
  while(!r.done)r=job.next()
  const s=r.value
  assert.equal(s.time,time)
  assert.equal(s.level,level)
  assert.equal(s.flag,'au')
  assert(!s.failure&&Number.isFinite(s.age+s.orbit.r+s.telemetry.mass+s.power.oxygen))
  if(s.phase==='eva')assert.equal(s.astronaut.support.time,time)
  return s
}
let seed=4039
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
const times=(n,x,y)=>Array.from({length:n},()=>Math.round((x+(y-x)*random())*1000)/1000)
const digest=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex')
const start=performance.now(),end=seek(lastTime)
console.log('Cold reconstruction through recovery',Math.round(performance.now()-start),'ms')
console.table([
  ['Touchdown',end.stats.touchdown,369939.9],
  ['Water contact',end.stats.waterAt,GET.splash],
  ['Upright',end.stats.waterAt+end.sea.stableAt,lastTime]
].map(([event,actual,record])=>({event,record:signedGET(record),model:signedGET(actual),deltaSeconds:+(actual-record).toFixed(3)})))
const initial=landmarks.map(e=>[e.time,digest(seek(e.time))])
const points=[
  ...landmarks.flatMap(({time:t})=>[t-.001,t,t+.001]),
  ...times(250,firstTime,lastTime),
  ...times(280,393394,401964),
  ...times(90,703110,lastTime)
].filter(t=>t>=firstTime&&t<=lastTime)
const starts={easy:0,medium:0,hard:0}
const costs=[]
for(const time of points){
  const level=['easy','medium','hard'][Math.floor(3*random())]
  starts[level]++
  const m=new Mission(level,'au')
  const tic=performance.now()
  m.s=seek(time,level)
  costs.push(performance.now()-tic)
  // The user can take no action for the first few frames after resuming.
  // A missed event or stale deadline can make this state unrecoverable.
  for(let j=0;j<20;j++){
    m.step(flightStep(m.s))
    assert(!m.s.failure&&m.s.time>=time-.00001,signedGET(time)+' '+level+' '+m.s.phase+' '+m.s.failure)
  }
}
for(const [time,hash] of initial.reverse())assert.equal(digest(seek(time)),hash,signedGET(time))
costs.sort((a,b)=>a-b)
console.log(points.length,'seeks',starts,'p95',Math.round(costs[Math.floor(.95*costs.length)]),'ms')
console.log('Reverse order',initial.length,'unchanged states')
