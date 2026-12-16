import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {setTerrain} from '../src/flight/terrain.ts'
import {rockField} from '../src/flight/rocks.ts'
import {footing,soleFrame,supportLimit,overboot} from '../src/flight/soleSupport.ts'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {carryIn} from '../src/flight/operations.ts'
import {bayObserver} from '../src/flight/science.ts'
import {assistant} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {hull,SightMesh} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const boot=hull(SightMesh.read('boot'))
test('the banded boot volume contains the baked tread, upper, straps and rim',()=>{
  const within=(p:Vector3)=>assert(overboot.some(([lo,hi,start,end,r])=>
    p.y>=lo&&p.y<=hi&&Math.hypot(p.x,Math.max(0,p.z-end,start-p.z))<=r),p.toArray().join(','))
  boot.shape.points.forEach(within)
  const mid=new Vector3()
  boot.shape.forEachFace((a,b,c)=>{
    within(mid.addVectors(a,b).add(c).multiplyScalar(1/3))
    within(mid.addVectors(a,b).multiplyScalar(.5))
    within(mid.addVectors(b,c).multiplyScalar(.5))
    within(mid.addVectors(c,a).multiplyScalar(.5))
  })
})

test('toe, heel and tilted edge contacts clear all three baked shapes even away from the nominal site',()=>{
  const d={x:13.45,z:-.285}
  for(const kind of ['basalt','breccia','scoria']){
    const b=rockField().find(s=>s.kind===kind&&s.top-s.bed>.19&&Math.hypot(s.x,s.z)<40)!
    const mesh=SightMesh.read(kind)
    let touches=0,tips=0
    for(let i=0;i<10;i++)for(let j=-8;j<=8;j++){
      const yaw=i*2*Math.PI/10
      const u=j*.14*b.radius
      const p={x:b.x-d.x+u*Math.sin(yaw),z:b.z-d.z+u*Math.cos(yaw),yaw}
      const {height,roll,pitch,solidRise}=footing(d,p)
      const m=soleFrame(d.x+p.x,height,d.z+p.z,yaw,roll,pitch)
      const limit=supportLimit(m)
      assert(limit<=height+1e-9)
      if(Math.abs(limit-height)<1e-7&&solidRise>0)touches++
      if(Math.abs(pitch)>.24||Math.abs(roll)>.2)tips++
      boot.clear(mesh,m.invert().multiply(b.matrix))
    }
    assert(touches>95,kind+' touches '+touches)
    assert(tips>10,kind+' tilts '+tips)
  }
})

test('the loaded pilot raises a boot over the actual 13 cm fragment, lands on it and releases without clipping',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  s.age=800
  const b=rockField().find(s=>s.id===35)!,shape=SightMesh.read(b.kind)
  const {x,z,heading}=carryIn(6.5)
  Object.assign(a,{ladder:1,pilotAt:0,done:job.fetch,work:0,workAt:0,staging:false,carryTime:6.5,
    partnerX:x,partnerZ:z,partnerAngle:heading,partnerSpeed:0,partnerFeet:null,
    x:bayObserver.x,z:bayObserver.z,heading:bayObserver.heading,feet:null})
  s.hold=false;s.running=true
  let last:ReturnType<typeof solvePose>|undefined
  let planted=0,clear=0,peak=0
  for(let i=0;i<168;i++){
    m.step(1/60)
    const p=assistant(s)!
    const rig=solvePose(p.frame,p.pose,s.age,last,1/60)
    for(const {sole}of rig.limbs){
      const [x,y,z]=sole.elements.slice(12,15)
      if(Math.hypot(x-b.x,z-b.z)>b.radius+.3)continue
      const limit=supportLimit(sole)
      assert(limit<=y+1e-9)
      if(Math.abs(y-limit)<1e-7)planted++
      if(y>limit+.02&&Number.isFinite(limit))clear++
      peak=Math.max(peak,y-b.bed)
      boot.clear(shape,sole.clone().invert().multiply(b.matrix))
    }
    last=rig
  }
  const marks=a.prints.filter(p=>p.crew===1)
  assert(marks.length>=3,'check the regolith contacts adjacent to the hard support')
  for(const p of marks)assert.equal(footing(s.descent,p).solidRise,0)
  assert(planted>8&&clear>8&&peak>b.top-b.bed,'support '+planted+' clear '+clear+' peak '+peak)
})

