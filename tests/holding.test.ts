import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {collectFoilTime} from '../src/flight/operations.ts'
import {holding} from '../src/flight/holding.ts'
import {DEG} from '../src/flight/math.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {staff} from '../src/data/flagKit.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import {trunkAngles} from '../src/world/trunk.ts'
import {gesture,holdingOn} from '../src/world/holding.ts'

// The pilot used to stand frozen in two waits: the lower flag staff in
// his right glove until the commander joined him at the flag site, and
// his left glove on the sample table until the box was sealed.
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
const marks=(rig:Skeleton)=>[...rig.limbs.map(l=>V(...glove.anchor).applyMatrix4(l.glove)),...rig.limbs.map(l=>origin(l.arm.lower)),
  V(0,.3,.25).applyMatrix4(rig.helmet),V(0,.3,.3).applyMatrix4(rig.chest),origin(rig.pelvis),...rig.limbs.map(l=>origin(l.leg.lower))]
const dt=1/30
const visible=.08 // m some point must cover in every window, as in idle.test.ts
const within=4 // s
const settle=3 // s after the clock starts, for him to come to rest
const wait=40 // s
const gentle=2.2,steady=1 // m/s for gloves and elbows, and for the rest
const contact=1 // mm: glove anchor to its target, as the arm audit counts it
const lidTop=.252 // m: the resting glove above the bulk box frame (boxContact.ts)

function waiting(what:'staff'|'table'){
  const m=Mission.field('flag','easy'),s=m.s,a=s.astronaut
  m.setAutoPlay(true)
  const there=what==='staff'?()=>a.done>=job.station:()=>a.done>=job.tools&&a.foilTime>=collectFoilTime
  for(let i=0;i<400000&&!there();i++){if(s.hold)m.proceed();m.advance(1/60,{x:0,y:0,z:0,jump:false,yaw:0})}
  m.setAutoPlay(false)
  return {m,s,a}
}
function watch(what:'staff'|'table',alive=true){
  const {m,s,a}=waiting(what),f=new Frame(meshes as never)
  holdingOn.alive=alive
  const past:number[][][]=[],problems:string[]=[]
  let last:Skeleton|undefined,before:ReturnType<typeof marks>|undefined,frozen=0,onTable=0,counted=0,lowest=Infinity
  try{
    for(let i=0;i<(settle+wait)/dt;i++){
      if(s.hold)m.proceed()
      m.step(dt)
      f.reset();f.clock=s.age
      const p=assistant(s)!
      const field=equipment(s,f,lead(s),p)
      const rig=last=solvePose(p.frame,p.pose,s.age,last,dt) as Skeleton
      if(i*dt<settle||holding(a)!==what)continue
      counted++
      const now=marks(rig)
      if(before){
        const rate=now.map((q,j)=>q.distanceTo(before![j])/dt)
        if(Math.max(...rate.slice(0,4))>=gentle||Math.max(...rate.slice(4))>=steady)problems.push('snap at '+s.age.toFixed(2))
      }
      before=now
      past.push(now.map(q=>q.toArray()))
      if(past.length>within/dt)past.shift()
      if(past.length>=within/dt){
        let range=0
        for(let j=0;j<now.length;j++)range=Math.max(range,Math.hypot(...[0,1,2].map(c=>{
          let lo=Infinity,hi=-Infinity
          for(const h of past){lo=Math.min(lo,h[j][c]);hi=Math.max(hi,h[j][c])}
          return hi-lo
        })))
        if(range<visible)frozen++
      }
      const trunk=trunkAngles(rig.pelvis,rig.chest)
      if(Math.max(trunk.flex-95*DEG,-trunk.flex-5*DEG,Math.abs(trunk.lateral)-5*DEG,Math.abs(trunk.twist)-5*DEG)>1e-6)problems.push('trunk at '+s.age.toFixed(2))
      for(const [j,l] of rig.limbs.entries()){
        const q=jointAngles(rig.chest,l)
        let excess=Math.max(q.elevation-Math.acos(shoulderLimit(Math.sin(q.forward))),-47*DEG-q.forward,-35*DEG-q.outward)
        for(const [name,[lo,hi]] of Object.entries(stops))excess=Math.max(excess,q[name as keyof typeof stops]-hi,lo-q[name as keyof typeof stops])
        if(excess>1e-6)problems.push((j?'left':'right')+' arm past its stop at '+s.age.toFixed(2))
        const target=j?p.pose.left:p.pose.right,weight=target?(j?p.pose.reachLeft:p.pose.reachRight)??1:0
        const offset=(l as {contactOffset?:ReturnType<typeof V>}).contactOffset,goal=target&&offset?target.clone().add(offset):target
        if(goal&&weight>=.9999&&V(...glove.anchor).applyMatrix4(l.glove).distanceTo(goal)*1000>contact)problems.push((j?'left':'right')+' glove off its target at '+s.age.toFixed(2))
      }
      if(what==='staff'){
        // The right glove stays on the staff, and its point never goes into the soil.
        const lower=field.flag.lower,axis=V(0,1,0).transformDirection(lower),r=p.pose.right
        if(!r||(p.pose.reachRight??0)<.9999)problems.push('let go of the staff at '+s.age.toFixed(2))
        else{
          const d=r.clone().sub(origin(lower)),off=d.clone().addScaledVector(axis,-d.dot(axis)).length()
          if(off>staff.radius+.03)problems.push('right glove '+(off*1000).toFixed(0)+' mm off the staff at '+s.age.toFixed(2))
        }
        const tip=pos(lower,0,0,0)
        lowest=Math.min(lowest,tip.y-ground(tip.x,tip.z))
      }else if(p.pose.left){
        // On the lid of the closed bulk box (boxContact.ts).
        const lid=p.pose.left.clone().applyMatrix4(field.station.bulkBox.clone().invert())
        if(Math.abs(lid.y-lidTop)<.01&&Math.abs(lid.x)<=.201&&Math.abs(lid.z)<=.111)onTable++
      }
    }
  }finally{holdingOn.alive=true}
  return {problems,frozen,counted,onTable,lowest}
}

test('without anything of his own the pilot stands frozen in both waits',()=>{
  for(const what of ['staff','table'] as const){
    const {frozen,counted}=watch(what,false)
    assert(counted>wait/dt*.9,what+': he was not waiting')
    assert(frozen>counted*.5,what+': he was not frozen before: '+frozen+' of '+counted)
  }
})
test('the staff comes to rest regularly regardless of when the previous job finished',()=>{
  const s=Mission.field('flag','easy').s
  let last=0
  for(let i=0;i<3600;i++){
    s.age=i
    const g=gesture(s,'staff')
    if(g.kind===0&&g.e===1)last=i
    assert(i-last<30,'no rest for '+(i-last)+' seconds at '+i)
  }
})
test('waiting with the lower flag staff, he keeps hold of it and is never still for long',()=>{
  const {problems,frozen,counted,lowest}=watch('staff')
  assert(counted>wait/dt*.9,'he was not waiting')
  assert.equal(frozen,0,'still for '+(frozen*dt).toFixed(1)+' s')
  assert.deepEqual(problems,[])
  assert(lowest>0,'the point went into the soil by '+(-lowest*1000).toFixed(0)+' mm')
  assert(lowest<.02,'the point never comes down to the soil: '+(lowest*1000).toFixed(0)+' mm')
})
test('waiting at the table, his glove rests on it most of the time and he is never still for long',()=>{
  const {problems,frozen,counted,onTable}=watch('table')
  assert(counted>wait/dt*.9,'he was not waiting')
  assert.equal(frozen,0,'still for '+(frozen*dt).toFixed(1)+' s')
  assert.deepEqual(problems,[])
  assert(onTable>counted*.6,'the glove was on the table '+onTable+' of '+counted)
})
