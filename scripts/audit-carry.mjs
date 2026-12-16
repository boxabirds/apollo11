// HZ=60 node --import tsx scripts/audit-carry.mjs
// Replay the usual assisted passage. Sweep the two *lower* suits through
// pallet-local keep-out boxes. The pilot uses the bars deliberately, so
// scripts/audit-seq.mjs checks those gloves and their shaft contact.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {job} from '../src/flight/fieldwork.ts'
import {traverseSeconds,unloadSeconds} from '../src/flight/science.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {thermalPattern} from '../src/cloth/suitPattern.ts'
import {jointAngles} from '../src/world/handPose.ts'
import {geometry,skin} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const hz=Number(process.env.HZ||60),dt=1/hz
assert(hz>=15&&hz<=240)
const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
const f=new Frame(new Map()),pattern=thermalPattern()
const models=['reflector','seismic'],loaded=[],parts=[[],[]]
const covers=[new PressureCover(),new PressureCover()],last=[]
const scratch=V(),report={}
const box=name=>({name,lo:V(9,9,9),hi:V(-9,-9,-9)})
const fit=(bounds,q)=>{bounds.lo.min(q);bounds.hi.max(q)}
const margin=({lo,hi},q)=>Math.max(q.x-hi.x,lo.x-q.x,q.y-hi.y,lo.y-q.y,q.z-hi.z,lo.z-q.z)
let count=0,checked=0,clock=0,task='',end=false,record=-1
f.draw=(name,pose)=>{
  if(name==='seqCarrier')record++
  if(record===0||record===1)parts[record].push({name,pose})
}
function least(key,value,part=''){
  assert(Number.isFinite(value),key)
  if(report[key]===undefined||value<report[key].value)report[key]={value,task,clock,part}
}

// Both assemblies are rigid during the walk. Fit a conservative box to
// each draw. Split the sensor and retainers into groups of triangles
// to preserve their open spaces. Include every vertex of each face.
function packed(draws,frame){
  const inv=frame.clone().invert(),bounds=box('all'),boxes=[],sole=new Map()
  for(const {name,pose} of draws){
    const local=inv.clone().multiply(pose)
    const points=geometry(name).map(({p})=>p.clone().applyMatrix4(local))
    for(const p of points){
      fit(bounds,p)
      if(p.z<-.15){
        const cell=1000*Math.round(100*p.x)+Math.round(100*p.y)
        if(!sole.has(cell)||sole.get(cell).z>p.z)sole.set(cell,p)
      }
    }
    if(name!=='seismoStrap'&&name!=='seismic'){
      const b=box(name)
      for(const p of points)fit(b,p)
      boxes.push(b)
      continue
    }
    const bytes=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
    const bands=new Map(),base=16+24*points.length
    const scale=name==='seismic'?3:14
    function enclose(a,b,c){
      if(name==='seismoStrap'){
        // Split the diagonal wire before enclosing its surfaces. A
        // single axis-aligned box would fill the empty pull loop.
        for(const [u,v,w] of [[a,b,c],[b,c,a],[c,a,b]])if(u.distanceToSquared(v)>.034**2){
          const mid=u.clone().lerp(v,.5)
          enclose(w,u,mid)
          enclose(w,mid,v)
          return
        }
      }
      const bin=['x','y','z'].map(k=>Math.round((a[k]+b[k]+c[k])*scale)).join(',')
      if(!bands.has(bin))bands.set(bin,box(name))
      for(const p of [a,b,c])fit(bands.get(bin),p)
    }
    for(let i=0;i<bytes.readUInt32LE(8);i+=3){
      enclose(...[0,1,2].map(k=>points[bytes.readUInt32LE(base+4*(i+k))]))
    }
    boxes.push(...bands.values())
  }
  return {bounds,boxes,sole:[...sole.values()]}
}

function inspect(j,actor,frame,rig,owner,u){
  const unit=models[j],key=owner?'observer':'pilot'
  const inv=frame.clone().invert(),pack=loaded[j]
  function group(id,visit){
    let d=Infinity,part=''
    visit(p=>{
      checked++
      if(margin(pack.bounds,p)>=d)return
      for(const b of pack.boxes){
        // The two retainers and the boom depart before the pilot
        // steps forward to tip the seismometer. Only test the fixed
        // folded array and base assembly during that approach.
        if(j&&u>14.212&&b.name==='seismoStrap')continue
        if(j&&u>16.643&&(b.name==='scienceBoom'||b.name==='sciencePin'))continue
        const gap=margin(b,p)
        if(gap<d){d=gap;part=b.name}
      }
    })
    least(key+' '+id+' vs '+unit,d,part)
  }
  function hardware(name,pose,check){
    const local=inv.clone().multiply(pose)
    for(const {p} of geometry(name))check(scratch.copy(p).applyMatrix4(local))
  }
  group('boot',check=>{for(const l of rig.limbs)hardware('boot',l.sole,check)})
  group('cloth',check=>{
    const local=inv.clone().multiply(rig.chest),p=covers[owner].p
    for(let i=0;i<p.length;i+=3){
      const panel=pattern.uv[i/3].panel
      if(owner||panel!==1&&panel!==2)check(scratch.fromArray(p,i).applyMatrix4(local))
    }
  })
  if(owner){
    group('jacket and pack',check=>{
      for(const name of ['torso','lifeSupport','rcu'])hardware(name,rig.chest,check)
      if(actor.pose.pocketFrame)hardware('pocket',actor.pose.pocketFrame,check)
    })
    group('glove',check=>{for(const l of rig.limbs)skin(l,inv,check)})
    return
  }
  if(!u||u<(j?11.54:1.74)){
    let minimum=Infinity
    for(const p of pack.sole){
      const q=scratch.copy(p).applyMatrix4(frame)
      minimum=Math.min(minimum,q.y-ground(q.x,q.z))
    }
    least((task==='traverse'?'walking':'transfer')+' edge vs ground '+unit,minimum)
  }
  const l=rig.limbs[j]
  if(((j?actor.pose.reachLeft:actor.pose.reachRight)??0)<.9999||u>(j?11.43:1.68)||task==='pickup'&&clock<unloadSeconds-4.10)return
  const at=pos(l.glove,0,-.093,.066),goal=pos(frame,0,.146,.415)
  const alignment=Math.abs(V(1).transformDirection(l.glove).dot(V(1).transformDirection(frame)))
  least('bar centre '+unit,-at.distanceTo(goal))
  least('bar alignment '+unit,-Math.acos(clamp(alignment))/DEG)
  if(task!=='traverse')return
  const drop=origin(l.arm.upper).y-origin(l.arm.lower).y
  const elevation=jointAngles(rig.chest,l).elevation/DEG
  least('vertical elbow drop '+unit,drop)
  least('arm elevation '+unit,-elevation)
}

for(let tick=0;tick<150*hz;tick++){
  if(s.hold||!(tick%Math.round(hz/2))&&!a.move&&!a.work)m.act()
  m.step(dt)
  const u=a.work===job.reflector&&!a.staging?a.workAt:0
  if(u>20.66){end=true;break}
  if(a.done<job.fetch&&(a.work!==job.fetch||a.staging||a.workAt<32.5))continue
  task=a.done<job.fetch?'pickup':u?'placement':'traverse'
  clock=task==='traverse'?a.carryTime:a.workAt
  if(task==='traverse'&&clock<traverseSeconds)count++
  parts[0].length=parts[1].length=0
  record=-1
  const crew=[assistant(s),lead(s)]
  f.reset()
  f.clock=s.age
  equipment(s,f,crew[1],crew[0])
  seismicStation(s,f,crew[0])
  const frames=parts.map((list,j)=>list.find(({name})=>name===models[j]).pose)
  for(let j=0;j<2;j++)loaded[j]??=packed(parts[j],frames[j])
  for(const [owner,actor] of crew.entries()){
    const rig=last[owner]=solvePose(actor.frame,actor.pose,s.age,last[owner],dt)
    const near=Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)
    if(owner&&near>2.24)continue
    covers[owner].update(rig,true,dt,MOON_G)
    for(const [j,frame] of frames.entries()){
      if(owner&&u>1.67||!j&&u>2.26)continue
      inspect(j,actor,frame,rig,owner,u)
    }
  }
}
assert(end&&count>=traverseSeconds*hz-2)
assert.equal(Object.keys(report).length,24)
console.log({hz,count,checked})
for(const [key,{value,task,clock,part}] of Object.entries(report)){
  const degrees=key.includes('alignment')||key.includes('elevation')
  const distance=(degrees||key.includes('centre')?-1:1)*(degrees?1:1000)*value
  console.log(key,distance.toFixed(3),degrees?'deg':'mm',task,clock.toFixed(3),part)
}
for(const [key,{value,task,clock}] of Object.entries(report)){
  const limit=key.includes('elevation')?-70:key.includes('alignment')?-9:
    key.includes('centre')?-.0001:key.includes('elbow')?.08:0
  assert(value>=limit,key+' '+value+' at '+task+' '+clock)
}

