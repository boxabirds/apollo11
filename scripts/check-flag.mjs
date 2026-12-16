// Replay the complete retrieval, carry and assembly with the packed
// GPU glove vertices and decoded cloth. All distances are in metres.
// Run with HZ=30, 60 or 120 to sample between display refreshes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V,M} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {flagDepth,kitGate,unpackDelay} from '../src/flight/flagProgram.ts'
import {carrier as c,staff} from '../src/data/flagKit.ts'
import {skin,boxMargin} from './contact-mesh.mjs'
import {loadFlagVideo,LunarFlag} from '../src/cloth/flag.ts'
import {SuitContact} from '../src/world/clothContact.ts'
import {FlagLiner} from '../src/cloth/flagLiner.ts'
import {gunzipSync} from 'node:zlib'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
loadFlagVideo(Uint8Array.from(gunzipSync(readFileSync('public/assets/models/nylon.gv'))).buffer)
const rate=Number(process.env.HZ||60)
assert.ok([30,60,120].includes(rate))
const dt=1/rate
let peakTransfer=0
const maxima={},gaps={},frames={s:0,w:0,p:0}
const m=Mission.field('station','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map()),last=[]
const cloth=new LunarFlag(),liner=new FlagLiner(),tmp=V()
const contacts=[new SuitContact(49,31),new SuitContact(9,37)]
const fmt=v=>v?.toArray().map(n=>Math.round(n*1000)).join(',')
function pin(q){
 return Math.min(
  boxMargin(q,0,0,.103,.005,.041,.0095),
  Math.sqrt(q.x*q.x+(Math.hypot(Math.max(0,Math.abs(q.y)-c.run),q.z-c.hub)-c.loop)**2)-.0039,
  Math.max(Math.hypot(q.x,q.y)-.009,Math.abs(q.z-.015)-.007))
}
const cyl=(q,x,y,z,h,r)=>Math.max(Math.abs(q.y-y)-h,Math.hypot(q.x-x,q.z-z)-r)
function shell(q){
 return Math.min(boxMargin(q,0,c.height*.5,.067,.0905,c.height*.5,.010),
  boxMargin(q,Math.sign(q.x)*.086,c.height*.5,.017,.0045,c.height*.5,.06))
}
function rail(q){
 return Math.min(boxMargin(q,0,.166,-.0375,.08,.164,.0105),boxMargin(q,0,(c.height+.812)*.5,-.0375,.08,(c.height-.812)*.5,.0105),boxMargin(q,.071,.571,-.097,.010,.254,.0065),
 boxMargin(q,0,.011,.006,.078,.0095,.047),
 boxMargin(q,0,.025,.006,.0725,.0045,.0395),
 boxMargin(q,0,c.height-.033,.006,.0725,.0125,.0395),
 boxMargin(q,0,c.height-.011,.006,.078,.0095,.047),
 boxMargin(q,c.pinX,c.pinY,.011,.0085,.0085,.0395),
 boxMargin(q,c.pinX,c.secondY,.011,.0085,.0085,.0395))
}
// Reject the bounding boxes of limb sections before computing
// segment distances. This runs over every vertex at every time step.
function section(name,a,b,r){
 const d=b.clone().sub(a),inverse=1/d.lengthSq()
 const lo=a.clone().min(b).addScalar(-r-.013)
 const hi=a.clone().max(b).addScalar(r+.013)
 const near=V()
 return (p,radius,key,mark)=>{
  if(p.x<lo.x||p.y<lo.y||p.z<lo.z||p.x>hi.x||p.y>hi.y||p.z>hi.z)return
  near.subVectors(p,a)
  const t=Math.min(1,Math.max(0,near.dot(d)*inverse))
  const overlap=near.addScaledVector(d,-t).length()-r-radius
  if(overlap<0)mark(key+name,overlap,p)
 }
}
function body(rig){
 const inv=rig.chest.clone().invert()
 const parts=rig.limbs.flatMap((limb,i)=>{
  const knee=origin(limb.leg.lower),elbow=origin(limb.arm.lower)
  return [section('leg'+i,limb.hip,knee,.107),section('leg'+i,knee,limb.ankle,.088),
   section('arm'+i,limb.shoulder,elbow,.078),section('arm'+i,elbow,origin(limb.wrist),.069)]
 })
 return (p,where,mark)=>{
  const q=tmp.copy(p).applyMatrix4(inv)
  const r=where.startsWith('pole')?.0126:.001
  if(Math.abs(q.x)<.18){
   const chest=boxMargin(q,0,.34,0,.159,.211,.158)-r
   if(chest<0)mark(where+'chest',chest,p)
   const rcu=boxMargin(q,0,.423,.246,.141,.092,.073)-r
   if(rcu<0)mark(where+'rcu',rcu,p)
   const helmet=.165*(Math.sqrt((q.x/.165)**2+((q.y-.796)/.193)**2+((q.z-.021)/.186)**2)-1)-r
   if(helmet<0)mark(where+'helmet',helmet,p)
  }
  for(const hit of parts)hit(p,r,where,mark)
 }
}
for(let i=0;i<rate*500&&a.done<3;i++){
 if(s.hold||i%(rate/2)===0&&!a.move&&!a.work)m.act()
 m.step(dt)
 if(a.done===3||a.done===1&&a.workAt<39)continue
 const job=a.work===2?'s':a.work===3&&!a.staging?'p':'w'
 const t=job==='w'?s.age:a.workAt
 frames[job]++
 const l=lead(s),b=assistant(s)
 f.reset();f.clock=s.age
 const {flag:g}=equipment(s,f,l,b)
 const {carrier:r,upper,lower,arm,span}=g
 const bed=r.bed.clone().invert()
 const list={}
 const mark=(name,val,p,bone=-1)=>{
  if(val>-.00003)return
  if(!list[name]||list[name].val>val)list[name]={val,loc:fmt(p),bone}
 }
 const targets=[
  ['f',lower,p=>cyl(p,0,staff.lower/2,0,staff.lower/2,staff.radius)],
  ['u',upper,p=>cyl(p,0,staff.height/2,0,staff.height/2,staff.upper)],
  ['a',arm,p=>Math.max(-p.x,p.x-span-staff.nose,Math.hypot(p.y,p.z)-(p.x<staff.reach?staff.sleeve:.0087))],
  ...(job==='s'?[['case',r.wrapper,shell],['rack',r.bed,rail],['pin1',r.pin,pin],['pin2',r.second,pin]]:[])
 ].map(([id,frame,test])=>[id,frame.clone().invert(),test])
 let assemblyGap=Infinity
 const bodies=[l,b].map((crew,n)=>{
  const rig=solvePose(crew.frame,crew.pose,s.age,last[n],dt)
  if(n===0&&last[n]&&job==='p'&&t>=11.3&&t<=14.38){
   peakTransfer=Math.max(peakTransfer,rate*origin(rig.limbs[0].wrist).distanceTo(origin(last[n].limbs[0].wrist)))
  }
  last[n]=rig
  for(const [j,limb] of rig.limbs.entries()){
   const key='g'+n+(j?'l':'r')
   const arm=pos(limb.glove,0,-.09,.052)
   const possible=targets.filter(([id,local,test])=>test(arm.clone().applyMatrix4(local))<.201)
   // An open air gap is a failure too. Check the folded bar and mast
   // independently through the draw, the handoff and the whole walk.
   const pickup=t-kitGate-unpackDelay
   const holding=key==='g0l'&&(job==='s'&&pickup>=5.873||job==='w')?'ua':
    key==='g0r'&&job==='s'&&pickup>=8.028&&pickup<=13.35?'f':
    key==='g1r'&&(job==='s'&&pickup>=13.262||job==='w'||job==='p'&&t<=17.166)?'f':
    key==='g1l'&&job==='p'&&t>=5.618&&t<=9.784?'a':
    key==='g0r'&&job==='p'&&t>=11.545&&t<=12.535?'u':
    key==='g0r'&&job==='p'&&t>=14.385&&t<=20.34?'f':
    key==='g0l'&&job==='p'&&(t>=3.444&&t<=11.545||t>=12.535&&t<=20.341)?'u':''
   if(!possible.length&&!holding)continue
   let u=Infinity,a=Infinity,f=Infinity
   skin(limb,M(),(p,bone)=>{
    for(const [id,local,test] of possible){
     const q=tmp.copy(p).applyMatrix4(local)
     const v=test(q)
     if(id==='u')u=Math.min(u,v)
     if(id==='a')a=Math.min(a,v)
     if(id==='f')f=Math.min(f,v)
     if(v<0)mark(key+id,v,q,bone)
    }
   })
   if(n===0)assemblyGap=Math.min(assemblyGap,u,a)
   for(const id of holding){
    const name=job+key+id
    const mm=1000*({u,a,f})[id]
    const record=gaps[name]??={mm:-Infinity,time:t,count:0}
    if(record.mm<mm){record.mm=mm;record.time=t}
    record.count++
   }
  }
  return body(rig)
 })
 // One commander glove must support the hinged assembly while the
 // other opens, changes height, or transfers to the lower staff.
 if(job==='p'&&t<=20.341){
  const rec=gaps.upperAssembly??={mm:-Infinity,time:t,count:0}
  rec.count++
  if(rec.mm<1000*assemblyGap){rec.mm=1000*assemblyGap;rec.time=t}
 }
 for(const [id,where,length,radius] of [['u',upper,staff.height,staff.upper],['f',lower,staff.lower,staff.radius],['a',arm,span+staff.nose,staff.sleeve]]){
  for(let j=0;j<=60;j++){
   const h=length*j/60
   const p=id==='a'?pos(where,h,0):pos(where,0,h)
   const q=p.clone().applyMatrix4(bed)
   mark(id+'rack',rail(q)-(id==='a'?radius:Math.min(h,length-h,radius)),q)
   if(id!=='a')mark(id+'floor',p.y-ground(p.x,p.z),p)
   for(const [n,hit] of bodies.entries())hit(p,'pole'+id+n,mark)
   if(id==='f'&&g.seat<.00001){
    const e=p.clone().applyMatrix4(targets[1][1])
    mark('masts',Math.max(Math.hypot(e.x,e.z)-radius-staff.upper,-e.y,e.y-staff.height),e)
   }
  }
 }
 {
  cloth.deploy(g.clock,g.hinge,span,g.extension)
  liner.update(r.elapsed,r.bed)
  for(const [shape,matrix,key] of [[cloth,g.pivot,'cloth'],[liner,r.bed,'liner']]){
   if(key==='liner'&&job!=='s')continue
   const out=contacts[+(shape===liner)].fit(shape,matrix,s.age,...last)
   for(let i=0;i<shape.p.length;i+=3){
    const p=V().fromArray(out.p,i).applyMatrix4(matrix)
    for(const [n,hit] of bodies.entries())hit(p,key+(i<shape.w*3||i%(shape.w*3)===0?'Pin':'')+n,mark)
    if(key==='cloth')mark('nylonrack',rail(p.clone().applyMatrix4(bed)),p)
   }
  }
  if(job==='s'&&r.elapsed>3.3&&r.elapsed<10){
   for(let y=0;y<c.height;y+=.032)for(const x of [-.09,.09])for(const z of [-.04,.077]){
    const p=pos(r.wrapper,x,y,z)
    for(const [n,hit] of bodies.entries())hit(p,'case'+n,mark)
   }
  }
 }
 for(const [k,{val,loc,bone}] of Object.entries(list)){
   const id=job+k
   const mm=-1000*val
   if(!maxima[id]||mm>maxima[id].mm)maxima[id]={mm,time:t,loc,bone}
 }
}

assert.equal(a.done,3)
assert.ok(frames.s>rate*20&&frames.w>rate&&frames.p>rate*24)
console.log({rate,frames})
// Intentional soil penetration is isolated. The flexible glove has
// local compliance around the release ring and rigid cylinder grips.
// Body shapes here are conservative capsules and a chest box.
const misses=[]
for(const [id,{mm,time,loc,bone}] of Object.entries(maxima).sort()){ 
  console.log(id,mm.toFixed(3),'mm at',time.toFixed(3),loc,bone)
  const limit=id==='pffloor'?1000*flagDepth+1:id.includes('pin')?.6:
    /pole.*arm/.test(id)?4:/g[01][lr]/.test(id)?1.4:1
  if(mm>=limit)misses.push(id+' exceeds '+limit+' mm')
}
for(const [id,{mm,time,count}] of Object.entries(gaps)){
  console.log('grip gap',id,mm.toFixed(3),'mm at',time.toFixed(3),'of',count)
  if(mm>1.5)misses.push(id+' grip gap exceeds 1.5 mm')
}
console.log('peak transfer wrist speed',peakTransfer.toFixed(3),'m/s')
assert.ok(peakTransfer>0&&peakTransfer<1.75)
assert.ok(gaps.upperAssembly.count>20*rate)
assert.equal(gaps.wg0la.count,frames.w)
assert.equal(gaps.wg0lu.count,frames.w)
assert.equal(gaps.wg1rf.count,frames.w)
assert.ok(maxima.pffloor.mm>1000*flagDepth-1)
assert.deepEqual(misses,[])
