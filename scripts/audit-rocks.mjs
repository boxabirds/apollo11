// node --import tsx scripts/audit-rocks.mjs
// HZ=30 node --import tsx scripts/audit-rocks.mjs --wide
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {rockField,lunarSurface} from '../src/flight/rocks.ts'
import {barrier,suitRadius} from '../src/flight/surfaceWalk.ts'
import {discContact} from '../src/flight/surfaceSweep.ts'
import {footing,supportLimit} from '../src/flight/soleSupport.ts'
import {objective,walk,ladderTime} from '../src/flight/eva.ts'
import {job,tasks} from '../src/flight/fieldwork.ts'
import {stance} from '../src/flight/steps.ts'
import {freshGame,neutral} from '../src/flight/state.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {hull,SightMesh} from '../tests/sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const hz=Number(process.env.HZ??60),dt=1/hz
const boot=hull(SightMesh.read('boot'))
const meshes=new Map(['basalt','breccia','scoria'].map(k=>[k,SightMesh.read(k)]))
const start=performance.now()
const surface=lunarSurface(),population=rockField()
console.log('Field',population.length,'indexed in',Math.round((performance.now()-start)*10)/10,'ms')

// Count real query widths in a full flight. Keep verification probes,
// mesh intersection tests and the detached route stress test separate.
const query=surface.nearby.bind(surface)
const ray=surface.height.bind(surface)
const histogram={ray:[],local:[],wide:[]}
let checking=false,casting=false
surface.height=(x,z)=>{
  casting=true
  const y=ray(x,z)
  casting=false
  return y
}
surface.nearby=(x,z,reach)=>{
  const out=query(x,z,reach)
  if(!checking){
    const bucket=casting?histogram.ray:reach>.89?histogram.wide:histogram.local
    bucket[out.length]=(bucket[out.length]??0)+1
  }
  return out
}
function percentiles(row){
  const n=row.reduce((s,m)=>s+m,0)
  const q=f=>{
    let total=0
    return row.findIndex(k=>(total+=k??0)>=f*n)
  }
  return {queries:n,mean:+(row.reduce((s,m,i)=>s+m*i,0)/n).toFixed(3),p50:q(.5),p95:q(.95),max:row.length-1}
}

const summary=Array.from({length:2},()=>({closeFrames:0,meshTests:0,supported:0,peakAnkleMM:0}))
function verify(actor,j,time,dt){
  if(!actor?.pose.treads)return
  const stats=summary[j]
  function close(m){
    const x=m.elements[12],z=m.elements[14]
    return query(x,z).filter(b=>(x-b.x)**2+(z-b.z)**2<(b.radius+.30)**2)
  }
  const [x,,z]=actor.frame.elements.slice(12,15)
  for(const b of query(x,z))if(barrier(b))
    assert(discContact(b,x,z,suitRadius).gap>=-1e-7,'body '+j+' inside barrier '+b.id+' at '+time)
  if(!actor.pose.treads.some(m=>close(m).length))return
  stats.closeFrames++
  const rig=solvePose(actor.frame,actor.pose,time,undefined,dt)
  for(const {sole,leg,ankle} of rig.limbs){
    const limit=supportLimit(sole)
    assert(limit<=sole.elements[13]+1e-8,'intrusion at '+time)
    if(Math.abs(sole.elements[13]-limit)<1e-5)stats.supported++
    stats.peakAnkleMM=Math.max(stats.peakAnkleMM,leg.end.distanceTo(ankle)*1000)
    for(const b of close(sole)){
      boot.clear(meshes.get(b.kind),sole.clone().invert().multiply(b.matrix))
      stats.meshTests++
    }
  }
}

const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
let ticks=0
const times=[]
for(;ticks<hz*1320&&s.phase==='eva';ticks++){
  checking=false
  if(s.hold||a.ladder>=1&&!a.move&&!a.work)m.act()
  const t=performance.now()
  m.step(dt)
  if(a.ladder<1||s.phase!=='eva'||a.work===job.board&&!a.staging)continue
  const c=lead(s),p=a.pilotAt>=0&&s.age>=a.pilotAt+ladderTime?assistant(s):undefined
  times.push(performance.now()-t)
  checking=true
  verify(c,0,s.age,dt)
  verify(p,1,s.age,dt)
}
checking=true
assert.equal(s.phase,'return')
for(const p of a.prints)assert.equal(footing(s.descent,p).solidRise,0)
times.sort((a,b)=>a-b)
console.log('Easy EVA',{hz,ticks,stepDurationS:ticks*dt,prints:a.prints.length})
console.table(summary)
console.table(Object.fromEntries(Object.entries(histogram).map(([k,row])=>[k,percentiles(row)])))
console.log('Mission and boot poses excluding independent checks, ms',
  Object.fromEntries([.50,.95,.99,1].map(f=>[f,times[Math.floor((times.length-1)*f)]])))

if(process.argv.includes('--wide')){
  // Each case starts 2.15 m beyond a different obstructing silhouette
  // on the line to the first field task. Initial overlaps are excluded.
  let starts=0,rejected=0
  const goal=tasks[0]
  for(const b of population){
    if(!barrier(b)||Math.hypot(b.x,b.z)>=269)continue
    const theta=Math.atan2(b.x-goal.x,b.z-goal.z)
    const x=b.x+(b.radius+2.15)*Math.sin(theta),z=b.z+(b.radius+2.15)*Math.cos(theta)
    if(query(x,z).some(s=>barrier(s)&&discContact(s,x,z,suitRadius).gap<0)){rejected++;continue}
    const state=freshGame('easy','us'),actor=state.astronaut
    Object.assign(state,{age:420,phase:'eva',running:true})
    Object.assign(state.descent,{x:0,z:0})
    Object.assign(actor,{x,z,heading:theta+Math.PI,ladder:1,move:true})
    actor.feet=stance({x,z,yaw:actor.heading})
    for(let j=0;j<hz*257&&actor.move;j++){
      state.age+=dt
      walk(state,neutral(),dt,()=>{})
      for(const s of query(actor.x,actor.z))if(barrier(s)){
        assert(discContact(s,actor.x,actor.z,suitRadius).gap>=-1e-7,
          'start '+b.id+' obstructed by '+s.id+' at '+state.age)
      }
    }
    assert(objective(state).ready,'guide stalled beyond '+b.id)
    starts++
  }
  console.log('Successful guided routes',{starts,rejected})
}
