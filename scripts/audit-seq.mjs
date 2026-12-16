// Quad II hardware and glove sweep. Run from the project root with
// node --import tsx scripts/audit-seq.mjs. HZ=120 doubles the pose rate.
// STEP=1 and SAMPLE=1 check every hand vertex at each time step.
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {doorContact} from './door-contact.mjs'
import {boxMargin,geometry,skin} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.field('science','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const hz=+(process.env.HZ||60),step=+(process.env.STEP||1),sample=+(process.env.SAMPLE||5)
const dt=1/hz,parts=new Map(),prev=[],report={}
f.draw=(id,m)=>{
  const list=parts.get(id)??[]
  list.push(m)
  parts.set(id,list)
}
const part=(id,j=0)=>parts.get(id)[j]
let checked=0,hands=0,grips=0,carrying=false,carried=0
function bound(name,d){
  if(!Number.isFinite(d))throw Error(name)
  if(report[name]===undefined||d<report[name].value)report[name]={value:d,task:carrying?'carry':a.work,t:carrying?a.carryTime:a.workAt}
}

// During translation all body coordinates except bay z are fixed.
// Intersect the full interval swept by each packed mesh vertex with
// the occupied interval of each fixed jamb, edge runner and brake shoe.
function sweep(bay){
  const inv=bay.clone().invert(),travel=.785
  for(const [id,list] of parts){
    if(id.startsWith('seq')&&id!=='seqCarrier'||id==='scienceTube')continue
    for(const frame of list){
      const rel=inv.clone().multiply(frame)
      for(const vertex of geometry(id)){
        const {x,y,z}=vertex.p.clone().applyMatrix4(rel),r=Math.abs(x)
        checked++
        bound('divider',r-.0135)
        bound('side walls',.748-r)
        bound('rear wall',z-2.137)
        bound('floor',y-1.316)
        bound('closed leaf',2.931-z)
        if(z<2.8775&&z+travel>2.8365){
          bound('side stop',Math.max(.733-r,Math.abs(y-1.372)-.064))
        }
        const leg=Math.max(z-2.843,2.843-z-travel,0)
        bound('jamb post',Math.hypot(r-.753,leg)-.019)
      }
    }
  }
}
function contact(member,id,rig,bay){
  for(const [j,l] of rig.limbs.entries()){
    const weight=(j?member.pose.reachLeft:member.pose.reachRight)??0
    const target=j?member.pose.left:member.pose.right
    if(target&&weight>=.9999){
      const anchor=pos(l.glove,0,-.093,.066)
      // A crossfade between two moving fixtures retains full reach with
      // partly open fingers. Check the projected wrist solution and the
      // difference from the nominal handle centre independently.
      const ref=l.contactOffset?target.clone().add(l.contactOffset):target
      bound('peak grip error',-anchor.distanceTo(ref))
      if(l.contactOffset)bound('surface adjustment',-l.contactOffset.length())
      if(l.curl>.995)bound('closed vs centre',-anchor.distanceTo(target))
      grips++
    }
    if(id!==1||a.work!==job.fetch&&!carrying)continue
    const inv=bay.clone().invert(),q=V()
    const loop=doorContact(part,name=>parts.get(name)?.length??0,bay,l.glove,bound)
    const doors=[['seqSide',.126,0,.126,.513,.022],['seqUpper',0,-.255,.67,.255,.012],
      ['seqLower',0,-.255,.67,.255,.012]].map(([key,...dims])=>[part(key).clone().invert().multiply(bay),...dims])
    const near=[]
    for(const pse of [true,false]){
      const key=pse?'seismic':'reflector',frame=part(key)
      if(origin(frame).distanceTo(origin(l.glove))<.885)near.push({
        rel:frame.clone().invert().multiply(bay),pse,
        body:pse?[0,.118,0,.287,.095,.322]:[0,.0555,0,.325,.0325,.318]})
    }
    skin(l,inv,p=>{
      hands++
      if(carrying)carried++
      loop?.(p)
      if(p.z<3.67&&p.y>1.01){
        for(const [to,x,y,w,h,d] of doors){
          q.copy(p).applyMatrix4(to)
          bound('glove vs door plates',boxMargin(q,x,y,0,w,h,d))
        }
      }
      for(const {rel,body} of near){
        q.copy(p).applyMatrix4(rel)
        bound('glove vs pallet cores',boxMargin(q,...body))
        const d=Math.max(Math.abs(q.x)-.096,Math.hypot(q.y-.146,q.z-.415)-.018)
        bound(weight>=.9999?'loaded glove vs carry bar':'free glove vs carry bar',d)
      }
    },sample)
  }
}
for(let i=0;i<180*hz&&s.phase==='eva'&&a.done<job.reflector;i++){
  if(s.hold||!(i%Math.round(hz/2))&&!a.move&&!a.work)m.act()
  m.step(dt)
  // Keep elbow and wrist history through the entire crossing. The
  // observer can reach the reflector before the carrier does.
  carrying=a.done===job.fetch&&(!a.work||a.staging)
  if(!carrying&&(![job.fetch,job.reflector].includes(a.work)||a.staging))continue
  parts.clear()
  const crew=[lead(s),assistant(s)]
  const {bay}=instruments(s,f,...crew)
  seismicStation(s,f,crew[1])
  if(!checked)sweep(bay)
  for(const [j,actor] of crew.entries()){
    const rig=prev[j]=solvePose(actor.frame,actor.pose,s.age,prev[j],dt)
    if(!(i%step))contact(actor,j,rig,bay)
  }
  if(a.work===job.reflector&&a.workAt>24.5){
    for(const wing of parts.get('solarWing'))for(const x of [-.0105,.0135])for(const z of [-.312,-.156,0,.156,.312]){
      const p=pos(wing,x,-.1655,z)
      bound('wing vs soil',p.y-ground(p.x,p.z))
    }
  }
}
if(a.done<job.reflector||!carried)throw Error('Incomplete science route')
console.log({hz,step,sample,checked,hands,carried,grips})
for(const [key,{value,task,t}] of Object.entries(report)){
  const mm=(key==='peak grip error'?-1000:1000)*value
  console.log(key,mm.toFixed(2)+' mm, job '+task+' at '+t.toFixed(3)+' s')
}

// Regression thresholds in metres. The carry bars grip the flexible
// finger pads. Door plates and pallet cores must stay outside the glove.
const limits={
  'divider':.005,'side walls':.005,'rear wall':.005,'floor':.005,
  'closed leaf':.018,'side stop':.005,'jamb post':.003,
  'glove vs door plates':0,
  'glove vs cover':0,
  'glove vs cover bar':-.002,
  'glove vs cover ties':-.002,
  'glove vs sewn pull':-.002,
  'glove vs sewn cuff':-.0015,
  'glove vs white tape':-.001,
  'glove vs striped tape':-.002,
  'glove vs pallet cores':0,
  'free glove vs carry bar':-.00275,
  'loaded glove vs carry bar':-.002,
  'peak grip error':-.0001,
  'surface adjustment':-.028,
  'closed vs centre':-.021,
  'wing vs soil':.005
}
for(const [key,limit] of Object.entries(limits)){
  const hit=report[key]
  if(!hit||hit.value<limit)throw Error(key+' outside tolerance at '+(hit?.t??'unknown'))
}
