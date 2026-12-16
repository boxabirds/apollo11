// Re-run with node --import tsx scripts/sample-cache.mjs --write
// Both lifted and rejected material come out of the same initial bed.
// An audit without --write reproduces the shipped files in memory.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {MOON_G} from '../src/flight/dynamics.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {staticDrop} from '../src/sampling/bagSupport.ts'
import {bulkCut,total} from '../src/sampling/simulation.ts'
import {pouchCuts} from '../src/sampling/pouch.ts'
import {shear,shedGrains} from '../src/sampling/dispersal.ts'
import {PriorLoad} from '../src/sampling/granular.ts'
import {magic,unit,header,keyBytes,bulkBegin,pouchBegin,readSamples} from '../src/sampling/trace.ts'
import {bulkCount} from '../src/flight/bulk.ts'
import {bites} from '../src/flight/fieldwork.ts'

const bulkHz=240,earlyHz=180
const write=process.argv.includes('--write')
const world='public/assets/world/',file=world+'samples.bin',manifest='src/data/collection.json'
const source=Uint8Array.from(readFileSync(world+'tranquility.bin'))
setTerrain(source.buffer)
const s=Mission.field('bulk','easy').s,pile=new PriorLoad()
// Vary the numerical time step separately from physical parameters.
// Isolate acquisition from later transport and deposition in the pan.
// Use different material at the two extremes of the cutting stroke.
if(process.argv.includes('--sensitivity')){
  const pans=[]
  for(const n of [0,5,19]){
    for(const [hz,mu] of [[120,.45],[240,.45],[480,.45],[240,.35],[240,.55]]){
      const run=bulkCut(s,n,new PriorLoad(),undefined,{until:10.25,hz,mu})
      pans.push({cut:n+1,hz,mu,loose:+run.loose.toFixed(5),lifted:+run.carry.toFixed(5),peak:+run.peak.toFixed(3)})
    }
  }
  const hoops=[]
  for(const [hz,density] of [[90,1500],[180,1500],[360,1500],[180,1350],[180,1650]]){
    const run=pouchCuts(s,undefined,{hz,density})
    hoops.push({hz,density,loose:+run.loose.toFixed(5),retained:+run.weighed.toFixed(5),rocks:run.retained.filter(p=>p.material).length})
  }
  console.table(pans)
  console.table(hoops)
  process.exit(0)
}
const xyz=()=>new Vector3(),quat=()=>new Quaternion()
const q4=(data,o,q)=>{
  for(const [j,value] of q.toArray().entries())data.writeInt8(Math.round(value*127),o+j)
}
const v3=(data,o,p)=>{
  for(const [j,value] of p.toArray().entries())data.writeInt16LE(Math.round(value*unit),o+2*j)
}
const f=t=>Math.round(t*1e6)/1e6
const stats={bodies:0,keys:0,visits:0,arcs:0,tilt:0,drift:0,fracture:0,rests:0,residual:0,chipSpeed:0}
const bytes=[Buffer.alloc(20)]
const keys=new Uint16Array(32768),cuts=new Uint16Array(32768)
const stack=new Uint16Array(65536)
const qa=quat(),qb=quat(),qt=quat(),u0=xyz(),u1=xyz(),ut=xyz()
// Split a segment only when it misses a solved position or angular
// tolerance. Mark long collision-free intervals and encode them as
// exact gravity arcs. A contact changes the velocity at the end of
// the incoming arc, never the path of a subsequent flight.
function simplify(track,free,start,end,hz,spinRadius){
  const mask=keys
  mask.fill(0,start,end+1)
  mask[start]=mask[end]=1
  let head=0
  stack[head++]=start;stack[head++]=end
  while(head){
    const hi=stack[--head],lo=stack[--head]
    if(hi-lo<2)continue
    const air=free&&cuts[lo+1]>=hi
    let worst=1,at=0,drift=0,tilt=0
    u0.fromArray(track,lo*7)
    u1.fromArray(track,hi*7)
    qa.fromArray(track,lo*7+3)
    qb.fromArray(track,hi*7+3)
    for(let j=lo+1;j<hi;j++){
      const r=(j-lo)/(hi-lo),o=j*7
      ut.lerpVectors(u0,u1,r)
      if(air)ut.y+=.5*MOON_G*(j-lo)*(hi-j)/(hz*hz)
      const gap=(ut.x-track[o])**2+(ut.y-track[o+1])**2+(ut.z-track[o+2])**2
      qt.slerpQuaternions(qa,qb,r)
      const dot=qt.x*track[o+3]+qt.y*track[o+4]+qt.z*track[o+5]+qt.w*track[o+6]
      const rotation=4*spinRadius*spinRadius*Math.max(0,1-dot*dot)
      const err=Math.max(gap/(.00048**2),rotation/(.00114**2))
      if(err>worst){at=j;worst=err}
      drift=Math.max(drift,gap);tilt=Math.max(tilt,rotation)
    }
    if(at){
      mask[at]=1
      stack[head++]=lo;stack[head++]=at
      stack[head++]=at;stack[head++]=hi
    }else{
      if(air){mask[lo]=32769;stats.arcs++}
      stats.drift=Math.max(stats.drift,Math.sqrt(drift));stats.tilt=Math.max(stats.tilt,Math.sqrt(tilt))
    }
  }
  let count=0
  for(let i=start;i<=end;i++)if(mask[i])count++
  const data=Buffer.alloc(count*keyBytes)
  for(let i=start,j=0;i<=end;i++){
    if(!mask[i])continue
    data.writeUInt16LE(i|(mask[i]&32768),j)
    v3(data,j+2,u0.fromArray(track,i*7))
    q4(data,j+8,qa.fromArray(track,i*7+3))
    j+=keyBytes
  }
  return data
}
// Keep actual turning points of the compliant floor to within 15 µm.
// No dependence on display frame rate or previous playback history.
function response(values,hz){
  const knots=[]
  const span=(a,b)=>{
    let e=.000015,split=0
    for(let k=a+1;k<b;k++){
      const y=values[a]+(values[b]-values[a])*(k-a)/(b-a)
      const diff=Math.abs(values[k]-y)
      if(diff>e){e=diff;split=k}
    }
    if(split){span(a,split);span(split,b)}
    else knots.push([f(bulkBegin+b/hz),f(values[b])])
  }
  // The lower hoop remains undisturbed until the first collision.
  // Retain the last sample at rest to avoid pre-impact interpolation.
  const start=values.findIndex(v=>Math.abs(v-values[0])>1e-10)-1
  if(start<0)throw Error('No measurable support response')
  knots.push([f(bulkBegin+start/hz),f(values[start])])
  span(start,values.length-1)
  for(let i=start,j=1;i<values.length;i++){
    const t=bulkBegin+i/hz
    while(t>knots[j][0]&&j<knots.length-1)j++
    const [a,x]=knots[j-1],[b,y]=knots[j]
    const reconstructed=x+(y-x)*(t-a)/(b-a)
    if(Math.abs(reconstructed-values[i])>.000016)throw Error('Floor trajectory lost precision')
  }
  return knots
}
const record=(early,index)=>{
  const hz=early?earlyHz:bulkHz
  const frames=[],logs=[],shifts=[],rates=[]
  const preload=early?0:bulk.reduce((s,q)=>s+q.received,0)
  let k=0,receiver
  const old=new PriorLoad()
  old.add(pile.bodies)
  const observe=d=>{
    if(!early){shifts.push(d.support.drop);rates.push(d.support.speed)}
    receiver=d.rim
    frames.push(d.tray.inverse.clone())
    if(!k)for(const p of d.particles){
      const anchor=early?d.sites[p.station].inv:d.local
      logs.push({p,anchor,start:-1,end:0,motion:new Float32Array(6*9200),points:new Float32Array(7*9200),touch:new Uint8Array(9200),
        rest:p.p.clone().applyMatrix4(anchor),rotation:quat().setFromRotationMatrix(anchor).multiply(p.rotation)})
    }
    for(const r of logs){
      const {p,points}=r
      if(!p.stage)continue
      if(r.start<0)r.start=k
      if(!p.active&&r.end)continue
      if(!p.active)r.end=k
      p.p.toArray(points,k*7);p.rotation.toArray(points,k*7+3)
      p.v.toArray(r.motion,k*6);p.spin.toArray(r.motion,k*6+3)
      if(p.panHits)r.hitFrom??=k
      r.touch[k]=+!!p.touches
    }
    k++
  }
  const run=early?pouchCuts(s,observe,{hz}):bulkCut(s,index,pile,observe,{hz,preload,until:25.5})
  const {retained,particles,loose}=run
  const shifted=shear(logs,frames,receiver,index,hz)
  for(const t of shifted)if(early||t.end){
    logs.push({...t,rest:xyz(),rotation:quat()})
    particles.push(t.p)
    if(early&&t.p.stage===2)retained.push(t.p)
  }
  const live=shifted.filter(t=>!t.end)
  console.log('shear',shifted.length,live.length)
  if(!early){
    const micro=shedGrains(logs.filter(r=>retained.includes(r.p)),frames,receiver,old,hz,live,shifts,rates)
    pile.add(micro.retained)
    for(const t of micro.traces)logs.push({...t,anchor:logs[0].anchor,rest:xyz(),rotation:quat()})
    retained.push(...micro.retained)
    particles.push(...micro.traces.map(t=>t.p))
    for(const item of micro.traces){
      stats.fracture+=item.p.mass
      if(item.p.parked!==Infinity)stats.rests++
      else stats.chipSpeed=Math.max(stats.chipSpeed,item.p.v.length())
    }
    if(retained.some(p=>!Number.isFinite(p.parked))||micro.traces.some(t=>!t.end))throw Error('Increase the integration horizon for unsettled grains in cut '+index)
    const energy=retained.reduce((sum,p)=>sum+.5*p.mass*p.finalSpeed2,0)
    stats.residual=Math.max(stats.residual,energy)
    console.log('fines',micro.traces.length,micro.retained.length,micro.peak.toFixed(4),energy.toExponential(3))
  }
  if(Math.abs(total(particles)-loose)>1e-8)throw Error('mass balance '+index)
  for(const r of logs){
    const {p,points,anchor,start}=r
    const last=r.end||k-1,carried=retained.includes(p)
    const site=early?p.station:index
    const split=carried&&!early?Math.floor((17.41-bulkBegin)*hz):last
    if(start<0||last<start||split>last||!carried&&!Number.isFinite(p.parked))throw Error('Particle not settled '+[index,site,p.mass,p.stage,last,...p.p.toArray(),...p.v.toArray()])
    let next=last
    for(let j=last;j>=start;j--){
      if(r.touch[j])next=j-1
      cuts[j]=next
    }
    const transform=matrix=>{
      if(!matrix)return
      u0.fromArray(points,j*7).applyMatrix4(matrix).toArray(points,j*7)
      qa.fromArray(points,j*7+3).premultiply(qb.setFromRotationMatrix(matrix)).normalize().toArray(points,j*7+3)
    }
    const segments=[]
    let j=start
    // Use tool coordinates for held grains and the local survey frame
    // for returned ones. Duplicate the hand-off key in both frames.
    if(p.material===3&&carried&&!early&&start>=split){
      segments.push(Buffer.alloc(0),simplify(points,true,start,last,hz,.0004))
    }else{
      if(split!==last)segments.push(simplify(points,true,split,last,hz,p.r))
      for(;j<=split;j++)transform(carried?frames[j]:anchor)
      segments.unshift(simplify(points,!carried,start,split,hz,p.material===3?.0004:p.r))
    }
    const count=segments.reduce((n,q)=>n+q.length/keyBytes,0)
    const data=Buffer.alloc(header)
    data.writeUInt8(p.material|(carried?4:0)|(early?8:0),0)
    data.writeUInt8(site,1)
    data.writeUInt16LE(count,2)
    data.writeFloatLE(p.mass,4)
    data.writeUInt16LE(segments[0].length/keyBytes,8)
    v3(data,10,r.rest);q4(data,16,r.rotation)
    data.writeUInt16LE(Number.isFinite(p.caught)?Math.round((p.caught-(early?pouchBegin:bulkBegin))*hz):65535,20)
    data.writeUInt16LE(r.splitOff??65535,22)
    bytes.push(data,...segments)
    stats.bodies++;stats.keys+=count;stats.visits+=last-start+1
  }
  const rocks=total(retained.filter(p=>p.material===1||p.material===2))
  const ledger={disturbed:f(loose),received:f(total(retained)),rocks:f(rocks)}
  const entries=retained.map(p=>p.caught)
  if(entries.some(t=>!Number.isFinite(t))||particles.some(p=>p.material>0&&p.material<3&&!retained.includes(p)))throw Error('Unsettled cargo '+index)
  if(early){
    ledger.bites=bites
  }else{
    ledger.height=f(pile.height+.42)
    const rest=staticDrop(preload+ledger.received)
    if(Math.abs(shifts.at(-1)-rest)>1e-6||Math.abs(rates.at(-1))>1e-5)throw Error('Unsettled frame at cut '+index)
    console.log('support',index,'peak and resting drop (mm)',f(Math.max(...shifts)*1000),f(rest*1000))
    shifts[shifts.length-1]=rest
    ledger.response=response(shifts,hz)
    // Accumulate arrivals in 20 ms windows, retaining the exact times of
    // the first and last passage wholly through the rim.
    ledger.hit=ledger.response[0][0]
    ledger.last=f(Math.max(...entries))
    const rows=[]
    let sum=0
    for(const p of [...retained].sort((a,b)=>a.caught-b.caught)){
      sum+=p.mass
      if(rows.length&&p.caught-rows.at(-1)[0]<.02)rows.at(-1)[1]=f(sum)
      else rows.push([f(p.caught),f(sum)])
    }
    rows.at(-1)[0]=ledger.last
    ledger.arrivals=rows
  }
  const misses=particles.filter(p=>p.material!==3&&!p.panHits)
  const edge=particles.filter(p=>p.rimHits)
  console.log(early?'hoop':index,particles.length,retained.length,ledger.disturbed,ledger.received,ledger.rocks,
    ledger.last??'-',ledger.height??'-',misses.length,edge.length,run.peak.toFixed(3),stats.keys)
  return ledger
}
const early=record(true,0),bulk=[]
for(let i=0;i<bulkCount;i++)bulk.push(record(false,i))
const hdr=bytes[0]
hdr.writeUInt32LE(magic);hdr.writeUInt32LE(stats.bodies,4)
hdr.writeUInt16LE(bulkHz,8);hdr.writeUInt16LE(earlyHz,10)
hdr.writeFloatLE(s.descent.x,12);hdr.writeFloatLE(s.descent.z,16)
const raw=Buffer.concat(bytes),packed=gzipSync(raw,{level:9})
readSamples(Uint8Array.from(raw).buffer)
const json=JSON.stringify({early,bulk})+'\n'
console.log('bodies, knots, integrated states, arcs, max edge and centre errors',stats)
console.log('raw/compressed',raw.length,packed.length)
const sum=k=>f(bulk.reduce((a,b)=>a+b[k],0))
console.log('balance',sum('disturbed'),sum('received'),sum('rocks'),bulk.at(-1).height)
if(write){
  writeFileSync(file,packed)
  writeFileSync(manifest,json)
}else{
  if(gunzipSync(readFileSync(file)).compare(raw)!==0||json!==readFileSync(manifest,'utf8'))throw Error('Contact cache changed. Inspect results, then regenerate.')
  console.log('Recorded contacts match source.')
}
