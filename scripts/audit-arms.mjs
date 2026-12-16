// Exercise the same garment and tool markers as the assisted surface
// route. Set HZ=30, 60 or 120. DETAIL=4-0R traces the commander's right
// arm through the bulk collection. COLD=1 discards inter-frame history.
// BY_TASK=1 emits per-limb ranges with the time of each peak. Times are
// work elapsed seconds for tasks, absolute s.age for walks.
// CUTS=1 measures changes across the handoffs between those states.
// HOSES=1 probes all seven hose jackets. SLEEVES=3-0L,8-1L compares
// outer garment vertices with the jacket before and after compression.
import {auditHose,reportHose} from './hose-contact.mjs'
import {auditSleeve} from './sleeve-contact.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Frame,V} from '../src/gpu/geometry.ts'
import {job,ladderTime,padApproach,secondExit} from '../src/flight/fieldwork.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {trunkAngles} from '../src/world/trunk.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const hz=Number(process.env.HZ||60),dt=1/hz
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const last=[],cold=!!process.env.COLD,values={},peaks={},bad={},detail=process.env.DETAIL
const paths=process.env.BY_TASK?{}:null
const previousTask=[]
const hoses=!!process.env.HOSES,sleeves=new Set((process.env.SLEEVES??'').split(','))
const local=(m,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(m)
const turn=(a,b)=>{
  const d=a.clone().invert().multiply(b).elements
  return Math.acos(clamp(.5*(d[0]+d[5]+d[10]-1),-1,1))/DEG
}
let failures=0,trunkLimits=0,bends=0,grips=0,frames=0,unmet=0,within=0
function record(name,v,key,t){
  if(!Number.isFinite(v))throw Error([name,v,key,t].join(' '))
  ;(values[name]??=[]).push(v)
  if(paths){
    const row=paths[key]??={}
    const entry=row[name]??=[v,v,t]
    entry[0]=Math.min(v,entry[0])
    if(v>entry[1]){entry[1]=v;entry[2]=t}
  }
  if(!(name in peaks)||v>peaks[name][0])peaks[name]=[v,key,t]
}
function volume(p,x,y,z,w,h,d,r){
  const a=Math.abs(p.x-x)-w+r,b=Math.abs(p.y-y)-h+r,c=Math.abs(p.z-z)-d+r
  return Math.min(Math.max(a,b,c),0)+Math.hypot(Math.max(0,a),Math.max(0,b),Math.max(0,c))-r
}
function overlap(p){
  // Independent current-frame distance to the torso, new remote unit,
  // visor envelope and pack. Excludes straps, hoses, corners of the
  // camera, garments and the intentional seam at the shoulder.
  return Math.min(
    volume(p,0,.331,-.003,.237,.271,.171,.119),
    volume(p,0,.424,.244,.109,.094,.071,.018),
    volume(p,0,.784,.023,.154,.179,.179,.114),
    volume(p,0,.503,-.281,.234,.438,.142,.038))
}
for(let i=0;i<hz*1500&&s.phase==='eva';i++){
  if(s.hold||!(i%Math.round(hz/2))&&a.ladder>=1&&!a.move&&!a.work)m.act()
  m.step(dt)
  if(s.phase!=='eva')break
  const t=a.work&&!a.staging?a.workAt:s.age,task=a.work&&!a.staging?a.work:'free'+a.done
  const actors=[lead(s),assistant(s)]
  f.clock=s.age
  equipment(s,f,...actors)
  seismicStation(s,f,actors[1])
  for(const [id,actor] of actors.entries()){
    if(!actor){last[id]=undefined;continue}
    const {frame,pose}=actor
    const prev=last[id]
    const rig=last[id]=solvePose(frame,pose,s.age,cold?undefined:prev,dt)
    if(process.env.CUTS){
      const action=!id&&a.ladder<1?'egress':id&&s.age-a.pilotAt<ladderTime?'pilot exit':
        task===job.board&&!id&&a.workAt>=secondExit-padApproach?'climb':task
      if(prev&&previousTask[id]!==action){
        const gap=(a,b)=>Math.round(local(a).distanceTo(local(b))*1e6)/1000
        const parts=rig.limbs.map((l,i)=>{
          const old=prev.limbs[i]
          return {sole:gap(l.sole,old.sole),knee:gap(l.leg.lower,old.leg.lower),
            wrist:gap(l.glove,old.glove),gloveDegrees:+turn(l.glove,old.glove).toFixed(4)}
        })
        console.log(JSON.stringify({hz,age:s.age,id,from:previousTask[id],to:action,
          mm:{chest:gap(rig.chest,prev.chest),pelvis:gap(rig.pelvis,prev.pelvis),parts}}))
      }
      previousTask[id]=action
    }
    const trunk=trunkAngles(rig.pelvis,rig.chest)
    const torso=task+'-'+id+'T'
    for(const [name,v] of Object.entries(trunk))record('trunk_'+name,v/DEG,torso,t)
    if(Math.max(trunk.flex-95*DEG,-trunk.flex-5*DEG,Math.abs(trunk.lateral)-5*DEG,Math.abs(trunk.twist)-5*DEG)>1e-6)trunkLimits++
    if(prev)record('pelvicTurn',turn(prev.pelvis,rig.pelvis),torso,t)
    const inv=rig.chest.clone().invert()
    for(const [j,l] of rig.limbs.entries()){
      const key=task+'-'+id+(j?'L':'R')
      const {upper,lower}=l.arm
      const angles=jointAngles(rig.chest,l)
      bends++
      const {elevation,forward,outward}=angles
      for(const [name,v] of Object.entries({elevation,forward,outward}))record(name,v/DEG,key,t)
      let excess=Math.max(elevation-Math.acos(shoulderLimit(Math.sin(forward))),-47*DEG-forward,-35*DEG-outward)
      for(const [name,[lo,hi]] of Object.entries(stops)){
        const angle=angles[name]
        record(name,angle/DEG,key,t)
        excess=Math.max(excess,angle-hi,lo-angle)
      }
      if(excess>1e-6){
        failures++
        bad[key]=(bad[key]||0)+1
      }
      const point=local(l.glove,...glove.anchor)
      const target=j?pose.left:pose.right,axis=j?pose.leftAxis:pose.rightAxis
      const weight=target?(j?pose.reachLeft:pose.reachRight)??1:0
      const goal=target&&l.contactOffset?target.clone().add(l.contactOffset):target
      if(l.contactOffset)record('panelMovementMM',l.contactOffset.length()*1000,key,t)
      const anchor=goal&&weight>=.9999?point.distanceTo(goal)*1000:0
      record('anchorMM',anchor,key,t)
      if(anchor>1)unmet++
      const closed=axis&&weight>=.999&&l.curl>.995
      let error=0
      if(closed){
        const dot=V(1).transformDirection(l.glove).dot(axis.clone().normalize())
        const signed=j?pose.signedLeft:pose.signedRight
        error=Math.acos(clamp(signed?dot:Math.abs(dot),-1,1))/DEG
        record('shaft',error,key,t)
        if(error<3)within++
        grips++
      }
      const u=inv.clone().multiply(upper),e=inv.clone().multiply(lower),w=inv.clone().multiply(l.glove)
      const elbow=local(e),wrist=local(w)
      const shell=1000*Math.max(0,
        .088-overlap(local(u).lerp(elbow,.65)),.085-overlap(elbow),
        .079-overlap(elbow.clone().lerp(wrist,.333)),.074-overlap(elbow.clone().lerp(wrist,.667)),
        .063-overlap(wrist),.055-overlap(local(w,0,-.078,.015)),.047-overlap(local(w,0,-.15,.063)))
      record('shellMM',shell,key,t)
      if(hoses)auditHose(key,t,local(u),elbow,wrist,w)
      if(sleeves.has(key))auditSleeve(key,t,dt,rig,j,u,record)
      const old=prev?.limbs[j]
      const motion={}
      if(old){
        const q=jointAngles(prev.chest,old)
        motion.glove=turn(l.glove,old.glove)
        motion.humerus=turn(upper,old.arm.upper)
        motion.forearm=turn(lower,old.arm.lower)
        motion.gloveDPS=motion.glove*hz
        motion.humerusDPS=motion.humerus*hz
        motion.forearmDPS=motion.forearm*hz
        for(const name of Object.keys(stops)){
          motion[name+'Step']=Math.abs(angles[name]-q[name])/DEG
        }
        motion.wristMPS=hz*local(l.wrist).distanceTo(local(old.wrist))
        for(const [n,v] of Object.entries(motion))record(n,v,key,t)
        if(closed)record('closedTurn',motion.glove,key,t)
      }
      if(detail===key)console.log(JSON.stringify({key,t,weight,anchor,error,shell,
        angles:Object.fromEntries(Object.entries(angles).map(([n,v])=>[n,v/DEG])),...motion}))
    }
  }
  frames++
}
if(paths){
  for(const [key,row] of Object.entries(paths)){
    const range=Object.fromEntries(Object.entries(row).map(([name,v])=>[name,v.map(x=>+x.toFixed(5))]))
    console.log(JSON.stringify({key,fields:['min','max','peak seconds'],range}))
  }
}
if(hoses)reportHose()
const stats={}
for(const [name,v] of Object.entries(values)){
  v.sort((a,b)=>a-b)
  const [,key,t]=peaks[name]
  stats[name]=[v[0],v[Math.floor(v.length*.95)],v[Math.floor(v.length*.999)],v.at(-1)].map(x=>+x.toFixed(5)).concat(key,+t.toFixed(4))
}
console.log(JSON.stringify({hz,cold,phase:s.phase,frames,bends,grips,within,unmet,failures,trunkLimits,bad,
  fields:['min','p95','p99.9','max','peak frame','seconds'],stats}))
assert.equal(s.phase,'return')
assert.equal(failures,0,'joint limit violations')
assert.equal(trunkLimits,0,'relative trunk stop violations')
assert.equal(unmet,0,'hand misses over 1 mm')
