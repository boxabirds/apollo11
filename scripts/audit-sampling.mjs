// Contact probes for the two sample boxes, shared extension and hand tools.
// Run from the project root. TASK=7,8 STEP=1 SAMPLE=1 HZ=60 scans each
// frame of both core sequences using all the shipped glove vertices.
import {readFileSync} from 'node:fs'
import {Frame,V,M,child} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {startBulk,returnAt,cycle} from '../src/flight/bulk.ts'
import {job} from '../src/flight/fieldwork.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {SampleBag} from '../src/cloth/sampleBag.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {skin,geometry} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const env=process.env,hz=+(env.HZ||60),dt=1/hz,step=+(env.STEP||3),sample=+(env.SAMPLE||19)
const selection=env.TASK?.split(',').map(Number)??[4,7,8,9,10,11]
const start=+(env.START||0),end=+(env.END||1000),detail=env.DETAIL?new RegExp(env.DETAIL):null
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const parts=new Map(),last=[],summary=new Map(),bag=new SampleBag(),bulkBag=new SampleBag()
let vertices=0,material=0,hands=0,frames=0,work,t
f.draw=(id,mat)=>{
  const list=parts.get(id)??[]
  list.push(mat)
  parts.set(id,list)
}
const part=(id,n=0)=>parts.get(id)?.[n]
const row=(name,d,point=V(),bone=-1)=>{
  const key=work+' '+name
  const item=summary.get(key)
  if(detail?.test(key)&&d<-.0005)console.log(key,t.toFixed(3),(d*1000).toFixed(2),point.toArray().map(x=>Math.round(x*1000)).join(','),bone)
  if(!item||item.d>d)summary.set(key,{d,t,point:point.clone(),bone})
}
function fixtures(){
  const shapes=[]
  const box=(id,p,x,y,z,w,h,d)=>{
    const matrix=child(p,x,y,z)
    shapes.push({id,inv:matrix.clone().invert(),p:origin(matrix),r:Math.hypot(w,h,d),
      gap:({x,y,z})=>Math.max(Math.abs(x)-w,Math.abs(y)-h,Math.abs(z)-d)})
  }
  const cylinder=(id,p,x,y,z,length,r,axis=1)=>{
    const matrix=child(p,x,y,z,axis===2?Math.PI/2:0,0,axis===0?Math.PI/2:0)
    shapes.push({id,inv:matrix.clone().invert(),p:origin(matrix),r:length/2+r,
      gap:({x,y,z})=>Math.max(Math.abs(y)-length/2,Math.sqrt(x*x+z*z)-r)})
  }
  for(const [i,key]of ['R','B'].entries()){
    const frame=part('rockBox',i),lid=part('rockLid',i)
    if(!frame||!lid)continue
    box(key+' door',lid,0,.193,0,.239,.008,.135)
    for(const k of [-1,1]){
      box(key+' edge',lid,0,.183,.13*k,.2395,.013,.006)
      box(key+' edge',lid,.233*k,.183,0,.006,.013,.125)
    }
    box(key+' handle',lid,0,.243,-.008,.079,.009,.009)
    for(let n=0;n<2;n++){
      const loop=part('srcBail',2*i+n)
      if(!loop)continue
      cylinder(key+' bail',loop,0,.104,0,.144,.0055,0)
      cylinder(key+' web',loop,0,.104,0,.102,.008,0)
      for(const k of [1,-1])cylinder(key+' post',loop,.081*k,.048,0,.092,.0055)
    }
    box(key+' floor',frame,0,.005,0,.24,.005,.135)
    for(const j of [1,-1]){
      box(key+' side',frame,j*.238,.085,0,.006,.085,.135)
      box(key+(j===1?' back':' front'),frame,0,.085,j*.135,.24,.085,.006)
      box(key+' seal',frame,j*.234,.164,0,.008,.005,.128)
      box(key+' seal',frame,0,.164,j*.131,.24,.005,.008)
    }
  }
  const extension=part('extension'),hammer=part('hammer'),pan=part('bulkPan'),tongs=part('tongs')
  const scale=part('mesaRack'),sw=part('swcRack')
  if(scale)for(const x of [.128,.3]){
    cylinder('rack finger',scale,x,.347,-.051,.366,.004,2)
    cylinder('rack stop',scale,x,.353,-.234,.02,.003)
  }
  if(sw){
    for(const y of [.439,.59]){
      box('rack shelf',sw,-.443,y,.002,.154,.019,.126)
      box('rack shelf',sw,-.443,y,-.128,.149,.0175,.004)
      box('rack clasp',sw,-.556,y,-.149,.0115,.0255,.0245)
    }
    box('rack channel',sw,-.434,.344,-.023,.037,.006,.152)
  }
  if(part('bulkHook')){
    const hook=part('bulkHook')
    cylinder('tether',hook,0,0,-.091,.116,.0078,0)
    box('tether hinge',hook,0,0,-.016,.059,.004,.004)
    box('tether snap',hook,.076,0,-.071,.011,.002,.014)
    for(const k of [1,-1])cylinder('tether arm',hook,k*.068,0,-.056,.074,.003,2)
  }
  if(extension){
    cylinder('extension T',extension,0,.567,0,.155,.0104,0)
    cylinder('shaft',extension,0,.312,0,.524,.01143)
    cylinder('sleeve',extension,0,.51,0,.094,.0159)
    cylinder('anvil',extension,0,.579,0,.06,.014)
    cylinder('anvil cap',extension,0,.604,0,.012,.0166)
    cylinder('anvil stop',extension,0,.558,0,.008,.017)
    cylinder('socket',extension,0,.025,0,.05,.019)
  }
  if(hammer){
    cylinder('hammer',hammer,0,.194,0,.348,.015)
    cylinder('head',hammer,.011,.391,0,.117,.017,0)
  }
  if(pan)box('pan',pan,0,.076,-.023,.0465,.076,.052)
  if(tongs){
    cylinder('tongs stem',tongs,0,.418,0,.482,.0041)
    cylinder('tongs slide link',tongs,.005,.372,0,.5,.0015)
    cylinder('tongs hub',tongs,0,.653,0,.011,.009)
    cylinder('tongs post',tongs,0,.636,0,.04,.005)
    if(part('tongSlide')){
      cylinder('slider crossbar',part('tongSlide'),0,0,0,.094,.005,2)
      cylinder('slider collar',part('tongSlide'),0,0,0,.029,.009)
    }
    cylinder('tongs top',tongs,0,.663,0,.10,.007,2)
  }
  for(const p of parts.get('coreTube')??[])cylinder('tube',p,0,.185,0,.326,.01336)
  for(const p of parts.get('coreBit')??[])cylinder('cutter',p,0,.012,0,.024,.014)
  for(const p of parts.get('corePlug')??[])cylinder('plug',p,0,.025,0,.021,.0151)
  for(const [id,side,bulk]of [['bulkRim',.114,true],['bagRim',.151,false]]){
    const frame=part(id)
    if(!frame)continue
    for(const k of [1,-1]){
      if(k===1||bulk)cylinder(id+' grab',frame,k*side,bulk?.008:.029,0,bulk?.082:.114,bulk?.006:.009,2)
      cylinder(id+' hoop',frame,k*.11,0,0,.15,.0038,2)
      cylinder(id+' hoop',frame,0,0,k*.075,.22,.0038,0)
    }
  }
  return shapes
}
function query(name,centre,radius,frame,shapes,visit,filter,target){
  // Classify pressure against the intended grasp separately from a
  // free hand clipping a parked tool. A clasp keeps moving for part
  // of the approach, so the radius test is in its current frame.
  const near=shapes.filter(body=>centre.distanceTo(body.p)<radius+body.r+.004&&(!filter||filter(body.id)))
    .map(({id,inv,gap})=>({id,m:inv.clone().multiply(frame),gap,min:1,at:V(),bone:-1}))
  if(!near.length)return
  const p=V()
  visit((point,bone)=>{
    for(const item of near){
      p.copy(point).applyMatrix4(item.m)
      const d=item.gap(p)
      if(d<item.min){item.min=d;item.at.copy(p);item.bone=bone}
    }
  })
  for(const q of near){
    const hold=target&&q.gap(p.copy(target).applyMatrix4(q.m))<.013
    row(name+' / '+q.id+(hold?' [held]':''),q.min,q.at,q.bone)
  }
}
function shapeCollision(shapes){
  const names=env.SCOOP?['bulkPan','extension']:work===job.bulk||work===job.station?['bulkRim','bulkBase','bulkHook','bulkPan','extension']:
    ['extension','hammer','coreTube','corePlug','coreCoupling','bagRim','bagBase','sample10072','tongs','tongJaw','foilSleeve','windReel']
  for(const key of names)for(const frame of parts.get(key)??[]){
    const p=origin(frame),boxOnly=/^[BR] /
    const check=id=>boxOnly.test(id)||id.startsWith('rack ')||
      (key==='extension'||key==='bulkPan')&&/tube|hammer|head|cutter|plug|tether|bulkRim/.test(id)||
      (key==='tongs'||key==='tongJaw')&&id.startsWith('bagRim')
    const verts=geometry(key)
    query(key,p,key==='sample10072'?.08:.65,frame,shapes,add=>{
      for(let i=0;i<verts.length;i+=Math.max(1,Math.floor(sample/4))){
        add(verts[i].p,-1)
        material++
      }
    },check)
  }
}
for(let i=0;i<1400*hz&&s.phase==='eva';i++){
  if(s.hold||i%Math.round(hz/2)===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  m.step(dt)
  t=a.workAt;work=a.work
  if(a.done>=Math.max(...selection))break
  if(!selection.includes(work)||a.staging||t<start||t>end)continue
  if(env.SCOOP&&work===job.bulk&&t>startBulk&&t<returnAt){
    const lap=(t-startBulk)%cycle
    if(lap>2.167&&lap<15.40)continue
    if(env.TIP&&(lap<15.85||lap>17.296))continue
  }
  if(!env.SCOOP&&!env.ALL&&work===job.bulk&&t>startBulk+cycle+.05&&t<returnAt-13.471)continue
  frames++
  const team=[lead(s),assistant(s)]
  parts.clear();f.clock=s.age
  equipment(s,f,...team,bag,undefined,bulkBag)
  const sampled=i%step===0
  const shapes=sampled?fixtures():[]
  for(const [id,actor] of team.entries()){
    if(!actor||env.NOARMS||env.WHO&&!(env.WHO.startsWith(id?'P':'C')))continue
    const {frame,pose}=actor
    const body=last[id]=solvePose(frame,pose,s.age,last[id],dt)
    for(const [j,l]of body.limbs.entries()){
      const key=(id?'P':'C')+(j?'L':'R')
      if(env.WHO&&env.WHO!==key)continue
      const target=j?pose.left:pose.right
      const w=(j?pose.reachLeft:pose.reachRight)??0
      if(target&&w>=.9999){
        const at=pos(l.glove,0,-.093,.066)
        row(key+' grip',-at.distanceTo(l.contactOffset?target.clone().add(l.contactOffset):target),at)
        if(l.contactOffset)row(key+' support',-l.contactOffset.length(),at)
        hands++
      }
      if(!sampled||env.NOSKIN)continue
      query(key,origin(l.glove),.228,M(),shapes,add=>skin(l,M(),(q,bone)=>{vertices++;add(q,bone)},sample),null,w>.7?target:null)
    }
  }
  if(sampled&&!env.NOPROP)shapeCollision(shapes)
}
console.log({hz,step,sample,vertices,material,hands,frames})
for(const [key,{d,t,point,bone}]of [...summary].sort((a,b)=>a[1].d-b[1].d)){
  const q=point.toArray().map(v=>Math.round(v*1000))
  console.log(key,(1000*d).toFixed(2)+' mm @'+t.toFixed(3)+' '+q.join(',')+' '+bone)
}

