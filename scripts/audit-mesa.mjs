// Reproduce contact residuals over the complete Equipment bay manipulation.
// Run from the project root with node --import tsx scripts/audit-mesa.mjs.
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {station,pos,origin} from '../src/world/fieldKit.ts'
import {Triangle} from 'three'
import {Collector,collectorHeight,collectorSlot} from '../src/cloth/collector.ts'
import {skin,boxMargin,geometry} from './contact-mesh.mjs'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const dt=1/60,parts=new Map(),last=[]
f.draw=(id,m)=>{const list=parts.get(id)??[];list.push(m);parts.set(id,list)}
const part=(id,k=0)=>parts.get(id)[k]
const stats={}
let nHands=0,nFrames=0,nVertex=0
// Use the same crease positions, cell diagonal and aperture edges as
// the renderer. Limit the query to cells within 6 mm in the UV plane.
// Exclude the 25 mm winding zone and the rolled layers on the spindle.
const foil=new Collector(),tri=new Triangle(),near=V()
function foilDistance(p,sheet){
  if(p.y>=-.025||Math.abs(p.x+.013)>.024||Math.abs(p.z)>.156)return Infinity
  const u=Math.floor((p.z+.15)/.006),v=191-Math.floor((p.y+collectorHeight*sheet)/(1.4/192))
  let d=Infinity
  for(let j=Math.max(0,v-1);j<=Math.min(v+1,191);j++){
    for(let i=Math.max(0,u-1);i<=Math.min(u+1,49);i++){
      if(collectorSlot(i,j))continue
      const a=3*(j*51+i)
      tri.a.fromArray(foil.p,a)
      tri.b.fromArray(foil.p,a+153)
      tri.c.fromArray(foil.p,a+3)
      d=Math.min(d,p.distanceToSquared(tri.closestPointToPoint(p,near)))
      tri.a.fromArray(foil.p,a+156)
      d=Math.min(d,p.distanceToSquared(tri.closestPointToPoint(p,near)))
    }
  }
  return Math.sqrt(d)
}
const sub=Number(process.env.STEP||5),start=Number(process.env.START||.14),end=Number(process.env.END||30.85)
const fmt=v=>v.toArray().map(x=>Math.round(1000*x)).join(',')
function worst(id,distance,p){
  const val=distance*1e3
  if(!(id in stats)||stats[id].val>val)stats[id]={val,t:a.workAt,point:fmt(p)}
  if(val<Number(process.env.LIMIT||-3)&&process.env.FOCUS&&new RegExp(process.env.FOCUS).test(id))
    console.log(id,a.workAt.toFixed(3),val.toFixed(1),fmt(p))
}
for(let i=0;i<32000&&s.phase==='eva'&&a.done<2;i++){
  if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  m.step(dt)
  const t=a.workAt
  if(a.work!==2||a.staging||t<start)continue
  if(t>end)break
  const team=[lead(s),assistant(s)],bench=station(s),inv=bench.clone().invert()
  f.clock=s.age
  parts.clear()
  const {wind,bulk}=equipment(s,f,...team)
  const bag=bulk.rim.clone().invert().multiply(bench)
  const span=origin(bulk.base).distanceTo(origin(bulk.rim))
  const tool=wind.pole
  foil.unroll(wind.sheet)
  const lid=part('rockLid').clone().invert().multiply(bench)
  const curtain=origin(part('mesaBar')).applyMatrix4(inv)
  nFrames++
  // Read the physical racks, both tubes, controls and heel stops in
  // their drawn frames. A rotated T-handle is wider than its stem.
  const controls=parts.get('mesaLoop').map(m=>m.clone().invert().multiply(bench))
  const rack=[]
  const stem=(id,lo,hi,r,bar=null)=>{
    for(const m of parts.get(id))rack.push({to:m.clone().invert().multiply(bench),lo,hi,r,bar})
  }
  stem('extension',0,.61,.0206,p=>Math.hypot(Math.max(0,Math.abs(p.x)-.0775),p.y-.567,p.z)-.0106)
  stem('coreTube',.021,.349,.014)
  stem('hammer',0,.375,.0172,p=>boxMargin(p,-.009,.391,0,.08,.019,.019))
  stem('tongs',.095,.664,.017,p=>Math.hypot(Math.max(0,Math.abs(p.z)-.05),p.y-.663,p.x)-.0072)
  const v=V()
  if(curtain.y<.825){
    const hook=inv.clone().multiply(part('bulkHook'))
    for(const {p} of geometry('bulkHook')){
      v.copy(p).applyMatrix4(hook)
      if(v.x>-.016&&v.x<.48&&v.y>curtain.y&&v.y<.825)worst('hook vs blanket',v.z-curtain.z,v)
    }
  }
  const length=origin(wind.pole).distanceTo(origin(wind.head))
  const hw=tool.clone().invert()
  const dims=wind.reel.clone().invert()
  // A section can slide inside its predecessor. Test the outside of
  // every sleeve including the short retaining collars at each stop.
  const tops=parts.get('windSection').map(m=>origin(m).applyMatrix4(hw).y)
  const sectionAt=y=>{
    if(y<0||y>length+.006)return 0
    let r=y<.028?.0007+.0193*y/.028:y<.364?.020:0
    if(Math.abs(y-.119)<.0055||Math.abs(y-.048)<.0055||Math.abs(y-.355)<.0055)r=.02094
    for(let j=0;j<4;j++){
      const below=tops[j]-y
      if(below<0||below>.3395)continue
      const collar=.02022+Math.sqrt(Math.max(0,.00069**2-(below-.00375)**2))
      r=Math.max(r,(1-.04*j)*(below<.0075?collar:.01928))
    }
    if(y>=length-.006)r=Math.max(r,.0183)
    return r
  }
  for(let j=0;j<=80;j++){
    const p=pos(tool,0,length*j/80,0),q=p.clone().applyMatrix4(inv)
    worst('pole vs case',boxMargin(q,-.267,.148,-.081,.243,.102,.142)-.02,q)
    if(t<19.6){
      for(const {to,lo,hi,r,bar} of rack){
        v.copy(q).applyMatrix4(to)
        const stem=Math.hypot(v.x,v.z,Math.max(0,v.y-hi,lo-v.y))-r
        worst('pole vs tool rack',Math.min(stem,bar?bar(v):Infinity)-.02094,q)
      }
      worst('pole vs camera',boxMargin(q,-.617,.109,-.117,.096,.091,.108)-.02,q)
      worst('pole vs bracket',boxMargin(q,-.434,.515,.001,.162,.093,.125)-.02,q)
    }
    if(t>16.49&&t<30.08)worst('pole vs soil',p.y-ground(p.x,p.z),p)
  }
  for(const [id,actor] of team.entries()){
    if(!actor||id===1&&t<7.9||id===0&&t>14.2)continue
    const {frame,pose}=actor
    const body=solvePose(frame,pose,s.age,last[id],dt)
    last[id]=body
    const above=body.chest.clone().invert().multiply(tool)
    const prefix=id?'P':'C'
    for(let i=0;i<=70;i++){
      const q=pos(above,0,length*i/70,0)
      worst('staff vs '+prefix+' RCU',boxMargin(q,0,.423,.246,.152,.104,.086)-.021,q)
      worst('staff vs '+prefix+' visor',boxMargin(q,0,.784,.023,.154,.179,.179)-.021,q)
    }
    for(const [j,limb] of body.limbs.entries()){
      const target=j?pose.left:pose.right,weight=j?pose.reachLeft:pose.reachRight
      const key=prefix+(j?'L':'R')
      if(target&&weight>=.9999)worst(key+' grip',-pos(limb.glove,0,-.093,.066).distanceTo(target),target)
      nHands++
      nVertex+=Math.ceil(geometry('glove').length/sub)
      const min={}
      const sample=(tag,val,p)=>{if(!(tag in min)||val<min[tag].val)min[tag]={val,p:p.clone()}}
      const z=V()
      if(t<=19.61)skin(limb,inv,(p,bone)=>{
        sample(' closed case',boxMargin(p,-.267,.148,-.081,.239,.098,.135),p)
        sample(' SRC',boxMargin(p,.232,.132,-.081,.239,.083,.135),p)
        if(p.y<.56&&p.z<.01)for(const to of controls){
          z.copy(p).applyMatrix4(to)
          sample(' case loop',Math.hypot(z.y,z.z+.079,Math.max(0,Math.abs(z.x)-.055))-.0074,p)
        }
        z.copy(p).applyMatrix4(lid)
        sample(' lid',boxMargin(z,0,.184,0,.234,.013,.135),p)
        if(p.x>-.016&&p.x<.48&&p.y>curtain.y&&p.y<.825&&p.z<-.155)sample(' blanket',curtain.z-p.z,p)
        z.copy(p).applyMatrix4(bag)
        sample(' weigh bag',boxMargin(z,0,-span/2,0,.11,span/2,.075),p)
        sample(' camera',boxMargin(p,-.617,.087,-.121,.092,.067,.073),p)
        for(const y of [.439,.59])sample(' cradle',boxMargin(p,-.443,y,.002,.154,.019,.126),p)
        if(p.y<.439)sample(' shaft rack',Math.hypot(p.x+.79,p.z+.206)-.019,p)
      },sub)
      if(t>15.68&&id===1){
        skin(limb,hw,p=>{
          const radius=sectionAt(p.y)
          if(radius)sample(' staff',Math.hypot(p.x,p.z)-radius,p)
        },sub)
        if(wind.sheet>.004)skin(limb,dims,p=>{
          if(p.z>=-.15&&p.z<=-.022)sample(' rail',Math.hypot(p.x+.014,p.y+wind.sheet*collectorHeight)-.00145,p)
          const clearance=foilDistance(p,wind.sheet)
          if(clearance<.006)sample(' foil',clearance,p)
        },sub)
      }
      for(const [tag,{val,p}] of Object.entries(min))worst(key+tag,val,p)
    }
  }
}
console.log({nFrames,nHands,nVertex,sub})
for(const [k,{val,t,point}] of Object.entries(stats))console.log(val.toFixed(2),k,t.toFixed(3),point)
