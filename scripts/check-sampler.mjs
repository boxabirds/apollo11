// node --import tsx scripts/check-sampler.mjs [60 30 20 15 12 10]
// Full skinned Sculta glove against folded clevis pins, tubes, collar,
// hoop and T-grip. Keep flat rod ends flat, including under the palm.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V,M} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {skin} from './contact-mesh.mjs'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

const norm=(x,z)=>Math.sqrt(x*x+z*z)
const grip=(x,y,z)=>{
  const a=Math.abs(x)
  const radius=y>=.022&&y<=.072?.009:.008
  return Math.min(Math.max(a-.05,norm(y-.193,z)-(a>.042?.0069:.006)),Math.max(Math.abs(y-.097)-.097,norm(x,z)-radius))
}
const clevis=(x,y,z)=>Math.min(Math.max(Math.abs(x)-.0109,norm(y,z)-.0056),
  Math.max(Math.abs(Math.abs(x)-.0067)-.0018,Math.abs(y-.005)-.008,Math.abs(z+.005)-.0085))
const tube=(x,y,z)=>{
  const r=y<=.064?.0085:y>=.17?.0084:.0074
  return Math.max(Math.abs(y-.104)-.104,norm(x,z)-r)
}
const ring=(x,y,z)=>Math.min(norm(z,norm(x,y)-.05)-.0035,
    Math.max(Math.abs(y-.071)-.009,norm(x,z)-.009),
    Math.max(Math.abs(x)-.0115,Math.abs(y-.058)-.0095,Math.abs(z)-.008))
const sdf={fieldGrip:grip,clevis,fieldStem:tube,fieldRing:ring}

class Kit extends Frame{
  tools=[]
  draw(id,frame){
    if(Object.hasOwn(sdf,id))this.tools.push({id,local:frame.clone().invert()})
  }
}

const f=new Kit(new Map()),q=V(),goal=M()
const start=Mission.field('contingency','easy')
function inspect(hz){
  const m=new Mission('easy','us')
  m.s=structuredClone(start.s)
  const {s}=m,a=s.astronaut
  let last,frames=0,overlap=0
  const peaks={}
  function record(key,value,t,part){
    if(!peaks[key]||peaks[key].mm<value*1000)peaks[key]={mm:1000*value,t,part}
  }
  m.act()
  for(let i=0;i<4000;i++){
    if(s.hold)m.act()
    m.step(1/60)
    if(a.staging||i%(60/hz))continue
    const t=a.workAt
    if(t>25.64)break
    const actor=lead(s)
    f.reset();f.tools.length=0;f.clock=s.age
    equipment(s,f,actor,assistant(s))
    const rig=solvePose(actor.frame,actor.pose,s.age,last,1/hz)
    last=rig
    if(t<1.92)continue
    let supporting=0
    for(const [j,hand] of rig.limbs.entries()){
      if(j?t>6.32:t<5.02)continue
      const hoop=!j&&t>24.36
      const loaded=j?t>=2.145&&t<=5.83:hoop?t>=24.767&&t<=25.385:t>=5.747&&t<=23.8
      // Reject whole parts outside the glove's bounding sphere.
      const active=f.tools.filter(({local,id})=>{
        const p=q.setFromMatrixPosition(hand.glove).applyMatrix4(local)
        const y=id==='fieldStem'||id==='fieldGrip'?.104:0
        return p.setY(p.y-y).lengthSq()<(.258+(y||.083))**2
      })
      let gap=1,contact=''
      skin(hand,goal,(p,bone)=>{
        for(const {id,local} of active){
          q.copy(p).applyMatrix4(local)
          if(Math.abs(q.x)>.064||Math.abs(q.z)>.032)continue
          const d=sdf[id](q.x,q.y,q.z)
          if(d<gap){contact=id+'/'+bone;gap=d}
        }
      })
      frames++
      const key=j?'left':hoop?'hoop':'right'
      if(loaded){record(key+'Gap',gap,t,contact);supporting++}
      record(key+'Depth',-gap,t,contact)
    }
    if(supporting===2)overlap++
    if(t>=2.145&&t<=23.8)assert(supporting>0)
  }
  for(const r of Object.values(peaks)){r.t=+r.t.toFixed(4);r.mm=+r.mm.toFixed(3)}
  console.log(JSON.stringify({hz,frames,overlap,peaks}))
  return peaks
}
const runs=process.argv.length>2?process.argv.slice(2).map(Number):[60,30]
for(const peaks of runs.map(inspect)){
  for(const side of ['left','right','hoop']){
    assert(peaks[side+'Depth'].mm<3.5,side+' outer glove compression')
    assert(peaks[side+'Gap'].mm<6,side+' missed the collector')
  }
}
