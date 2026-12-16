// Probe both pairs of gloves against the two experimental packages in scene
// coordinates. HZ=30, 60 or 120. STEP=1 SAMPLE=1 tests every glove vertex
// on every frame. Material clearances are distances to simplified solids.
import {Quaternion} from 'three'
import {readFileSync} from 'node:fs'
import {Frame,V,M,child} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {skin,geometry,boxMargin} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const mission=Mission.field('science','easy'),s=mission.s,a=s.astronaut
const env=process.env,hz=+(env.HZ||60),dt=1/hz,step=+(env.STEP||1),sample=+(env.SAMPLE||5)
const parts=new Map(),summary=new Map(),frame=new Frame(new Map())
const previous=[]
let vertices=0,hands=0,frames=0
frame.draw=(id,mat)=>{
  const list=parts.get(id)??[]
  list.push(mat)
  parts.set(id,list)
}
const part=(id,n=0)=>parts.get(id)[n]
function bound(key,margin){
  if(!Number.isFinite(margin))throw Error(key)
  const hit=summary.get(key)
  if(!hit||hit.margin>margin)summary.set(key,{margin,t:a.workAt})
}

function fixtures(pse){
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
  if(!pse){
    const lever=part('scienceLever'),trigger=part('laserTrigger'),crank=part('laserCrank')
    cylinder('alignment stem',lever,0,-.132,0,.264,.013)
    cylinder('alignment grip',lever,0,0,0,.224,.016,0)
    cylinder('alignment wrap',lever,0,0,0,.178,.018,0)
    cylinder('alignment collar',lever,0,-.022,0,.042,.018)
    cylinder('release trigger',trigger,0,0,0,.042,.0038,0)
    for(const k of [-1,1])cylinder('plunger',trigger,.017*k,.008,0,.016,.0023)
    cylinder('tilt lever',crank,0,0,0,.144,.016,0)
    cylinder('tilt grip',crank,0,0,0,.112,.017,0)
    cylinder('tilt stem',crank,0,0,-.0455,.091,.011,2)
    box('tilt slider',crank,0,0,-.035,.0105,.0145,.0115)
    box('cover',part('laserCover'),0,0,0,.2415,.0095,.239)
    box('array',part('laserPanel'),0,0,-.216,.24,.042,.24)
    const ring=part('laserRing')
    shapes.push({id:'cover ring',inv:ring.clone().invert(),p:origin(ring),r:.094,
      gap:({x,y,z})=>Math.hypot(Math.hypot(Math.max(Math.abs(x)-.051,0),y)-.038,z)-.005})
    return shapes
  }
  const pallet=part('seismic')
  box('base',pallet,0,.118,0,.287,.095,.322)
  for(const k of [-1,1]){
    const strap=part('seismoStrap',k<0?0:1)
    box('strap',strap,0,.036,0,.0145,.017,.2875)
    for(const s of [-1,1])box('jaw',strap,0,.024,.269*s,.048,.005,.0145)
    box('plate',pallet,.291*k,.121,0,.012,.106,.329)
    cylinder('stem',pallet,.13*k,.146,.371,.088,.013,2)
    cylinder('bail pin',strap,0,.054,.19,.194,.0045,0)
    cylinder('loop',strap,0,.122,.337,.192,.005,0)
    for(const d of [-1,1]){
      const a=V(d*.096,.054,.19),b=V(d*.096,.122,.337)
      const q=M().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize())).setPosition(a)
      cylinder('bail',strap.clone().multiply(q),0,a.distanceTo(b)/2,0,a.distanceTo(b),.0036)
    }
  }
  cylinder('grip',pallet,0,.146,.415,.284,.013,0)
  cylinder('pad',pallet,0,.146,.415,.192,.018,0)
  const boom=part('scienceBoom',1),pin=part('sciencePin',1)
  if(boom){
    cylinder('boom',boom,0,-.076,0,.147,.016)
    cylinder('boom stem',boom,0,-.054,0,.254,.013)
    cylinder('boom head',boom,0,.101,.125,.212,.013,2)
    box('boom cap',boom,0,.101,.212,.0245,.021,.0275)
    const keep=child(boom,0,-.179,.028)
    shapes.push({id:'boom loop',inv:keep.clone().invert(),p:origin(keep),r:.03,gap:({x,y,z})=>Math.hypot(Math.hypot(x,y)-.026,z)-.004})
  }
  if(pin){
    cylinder('dowel',pin,0,-.049,0,.058,.004)
    shapes.push({id:'pin',inv:pin.clone().invert(),p:origin(pin),r:.036,
       gap:({x,y,z})=>Math.hypot(Math.hypot(x,y)-.032,z)-.004})
  }
  const lever=part('scienceLever',1)
  cylinder('lever',lever,0,-.132,0,.264,.013)
  cylinder('lever T',lever,0,0,0,.224,.016,0)
  cylinder('lever wrap',lever,0,0,0,.178,.018,0)
  cylinder('lever collar',lever,0,-.022,0,.042,.018)
  cylinder('lever ferrule',lever,0,-.263,0,.05,.018)
  box('saddle',pallet,.025,.496,.189,.031,.02,.021)
  box('collar',pallet,.247,.094,.337,.0215,.0195,.005)
  cylinder('pin sleeve',pallet,.247,.095,.351,.018,.012,2)
  cylinder('sensor',pallet,0,.357,-.036,.249,.142)
  return shapes
}

function contact(limb,target,index,shapes){
  const centre=origin(limb.glove),point=V()
  const nearby=shapes.filter(q=>centre.distanceTo(q.p)<.232+q.r)
  if(!nearby.length)return
  for(const q of nearby)q.min=1
  skin(limb,M(),p=>{
    vertices++
    for(const q of nearby){
      const d=q.gap(point.copy(p).applyMatrix4(q.inv))
      if(d<q.min)q.min=d
    }
  },sample)
  for(const q of nearby){
    const held=target&&q.gap(point.copy(target).applyMatrix4(q.inv))<.013
    bound((index?'Left':'Right')+' / '+q.id+(held?' [grasp]':''),q.min)
  }
}

// Use actual retaining bracket vertices and conservative boxes for
// all three stacked leaves per bank. Hinge hardware is untested.
function withdrawal(){
  const inv=part('seismic').clone().invert(),p=V()
  for(const [index,k] of [-1,1].entries()){
    const rel=inv.clone().multiply(part('seismoStrap',index))
    let clearance=Infinity
    for(const {p:vertex} of geometry('seismoStrap')){
      p.copy(vertex).applyMatrix4(rel)
      clearance=Math.min(clearance,boxMargin(p,k*.258,.347,0,.038,.1655,.328))
    }
    bound('Bracket / folded array '+index,clearance)
  }
}

for(let i=0;i<180*hz&&s.phase==='eva'&&a.done<job.reflector;i++){
  if(s.hold||!(i%Math.round(hz/2))&&!a.move&&!a.work)mission.act()
  mission.step(dt)
  // Keep the same history as the bay audit through offload, crossing
  // and handover. A stopped wrist can approach from either side.
  const crossing=a.done===job.fetch&&(!a.work||a.staging)
  if(!crossing&&(![job.fetch,job.reflector].includes(a.work)||a.staging))continue
  parts.clear()
  const commander=lead(s),pilot=assistant(s)
  instruments(s,frame,commander,pilot)
  seismicStation(s,frame,pilot)
  for(const [index,actor] of [commander,pilot].entries()){
    const {pose}=actor
    const rig=previous[index]=solvePose(actor.frame,pose,s.age,previous[index],dt)
    const pse=index===1
    if(a.work!==job.reflector||a.staging||a.workAt<(pse?12.9:3.0)||!pse&&a.workAt>20.41)continue
    if(pse&&a.workAt<17.65)withdrawal()
    frames++
    const shapes=i%step===0?fixtures(pse):null
    for(const [j,l] of rig.limbs.entries()){
      const target=j?pose.left:pose.right
      const weight=(j?pose.reachLeft:pose.reachRight)??0
      if(target&&weight>=.9999){
        const ref=l.contactOffset?target.clone().add(l.contactOffset):target
        bound('Grip residual',-pos(l.glove,0,-.093,.066).distanceTo(ref))
        if(l.contactOffset)bound('Contact projection',-l.contactOffset.length())
        if(l.curl>.995)bound('Closed grip vs nominal axis',-pos(l.glove,0,-.093,.066).distanceTo(target))
        hands++
      }
      if(shapes)contact(l,weight>.7?target:null,j,shapes)
    }
  }
}
if(a.done<job.reflector||!hands||!vertices)throw Error('Incomplete experiment route')
console.log({hz,step,sample,vertices,hands,frames})
for(const [key,{margin,t}] of [...summary].sort((a,b)=>a[1].margin-b[1].margin)){
  console.log(key,(1000*margin).toFixed(3)+' mm at '+t.toFixed(4)+' s')
}

// The local inward margin is a numerical overlap. There is no measured
// pressure curve for these pads. Keep the solver tolerance separate from
// the allowed shift of a hand away from a nominal handle axis.
for(const key of ['Grip residual','Bracket / folded array 0','Bracket / folded array 1',
                  'Left / loop [grasp]','Right / loop [grasp]','Right / boom [grasp]']){
  if(!summary.has(key))throw Error('Missing contact coverage for '+key)
}
for(const [key,{margin,t}] of summary){
  const limit=key==='Contact projection'?.028:key==='Closed grip vs nominal axis'?.021:
    key==='Grip residual'?.0001:key.startsWith('Bracket /')?0:.002
  if(margin< -limit)throw Error(key+' outside tolerance at '+t+' s')
}
