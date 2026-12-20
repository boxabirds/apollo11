import {surveyActive,surveyTime} from '../src/flight/scienceSurvey.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {V,M,Frame} from '../src/gpu/geometry.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {World} from '../src/world/world.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {sightLine,SightMesh} from './sight-line.ts'
import {skin} from '../scripts/contact-mesh.mjs'
import {PressureCover} from '../src/cloth/cover.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import type {Skeleton} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

// Check the arm opposite the active contact. The hand actually gripping
// a handle is expected to cover the handle centre for part of each shot.
class FreeArm{
  cloth=new PressureCover()
  ids:number[]
  sleeve:SightMesh
  glove=SightMesh.read('glove')
  world=M()
  upper=M()
  constructor(readonly side:number){
    const {indices,limb}=this.cloth.pattern
    this.ids=limb.find(l=>l.side===side)!.arm.flat()
    const rank=new Map(this.ids.map((id,j)=>[id,j])),triangles:number[]=[]
    for(let i=0;i<indices.length;i+=3){
      const a=rank.get(indices[i]),b=rank.get(indices[i+1]),c=rank.get(indices[i+2])
      if(a!==undefined&&b!==undefined&&c!==undefined)triangles.push(a,b,c)
    }
    this.sleeve=new SightMesh('sleeve',this.ids.length,triangles)
  }
  update(rig:Skeleton,dt:number){
    const limb=rig.limbs.find(a=>a.k===this.side)!
    this.upper=rig.chest
    this.cloth.update(rig,true,dt,MOON_G)
    this.sleeve.points.forEach((v,i)=>v.fromArray(this.cloth.p,3*this.ids[i]))
    this.sleeve.refit()
    let i=0
    skin(limb,this.world,p=>this.glove.points[i++].copy(p))
    this.glove.refit()
  }
}

test('both pallet rings, releases, the pip pin and loaded bars stay visible past the suit and SEQ doors',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  const bay=['seqSeal','seqSide','seqUpper','seqLower','seqBlanket']
  const clear=new Map([...bay,'helmet','torso','lifeSupport','rcu'].map(name=>[name,sightLine(name)]))
  const obstacles=new Map<string,Matrix4>()
  let seismic:Matrix4|undefined
  f.draw=(name,pose)=>{
    if(name==='seismic')seismic=pose
    else if(typeof name==='string'&&clear.has(name))obstacles.set(name,pose)
  }
  // Check each uninterrupted grasp at render rate. The hands and the
  // moving instrument itself are supposed to meet at the target.
  const shots=[
    [7.934,9.232,'seismometer ring'],[9.85,10.54,'seismometer release'],[12.08,15.62,'seismometer bar'],
    [20.225,21.545,'reflector ring'],[22.18,22.914,'reflector release'],[23.302,24.28,'reflector pin'],[25,28.4,'reflector bar']
  ] as const
  const checks=shots.map(()=>0)
  const left=new FreeArm(1),right=new FreeArm(-1)
  let prior:Skeleton|undefined,last=-1
  for(let i=0;i<12000;i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging)continue
    const t=a.workAt
    if(t>28.4)break
    const step=shots.findIndex(([start,end])=>t>=start&&t<=end)
    if(step<0)continue
    f.reset();f.clock=s.age;obstacles.clear();seismic=undefined
    const actor=lead(s),pilot=assistant(s)
    assert(pilot)
    const field=equipment(s,f,actor,pilot),sc=field.science
    assert(sc)
    for(const name of bay)assert(obstacles.has(name),name)
    seismicStation(s,f,pilot)
    assert(seismic)
    const dt=Math.min(.06,t-last)
    const rig:Skeleton=solvePose(pilot.frame,pilot.pose,f.clock,t-last<.28?prior:undefined,dt)
    prior=rig;last=t
    const {helmet,chest}=rig
    const other=step===2||step===6?right:left
    other.update(rig,dt)
    obstacles.set('helmet',helmet)
    for(const name of ['torso','lifeSupport','rcu'])obstacles.set(name,chest)
    const target=[
      origin(sc.seism.ring),origin(sc.seism.pull),pos(seismic,-.083,.146,.415),
      origin(sc.freight.ring),origin(sc.freight.pull),origin(sc.freight.thumb),pos(sc.pallet,-.083,.146,.415)
    ][step]
    for(const aspect of [390/844,1472/848,844/390]){
      const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      const point=f.cam.ndc(target),where='t '+t.toFixed(3)+' aspect '+aspect.toFixed(2)+' '+shots[step][2]
      assert(Math.abs(point.x)<.88&&Math.abs(point.y)<.7&&point.z>0&&point.z<1,where+' outside '+point.toArray())
      for(const [name,pose] of obstacles){
        const obstruction=clear.get(name)!(pose,f.cam.eye,target)
        assert(!obstruction,where+' '+obstruction)
      }
      const arm=other.sleeve.obstruction(other.upper,f.cam.eye,target)||other.glove.obstruction(other.world,f.cam.eye,target)
      assert(!arm,where+' '+arm)
      checks[step]++
    }
  }
  assert(checks.every(n=>n>=117),checks.join(', '))
})

// The pilot's trunk and head sway with the mission clock and his stride
// (moonwalk.ts look, body.ts rhythm, legPhase), so the age at which the
// bay job is reached must not decide whether his helmet hides the bar.
test('the seismometer bar stays clear of the pilot at every phase of his sway and stride',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),scratch=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  const body=['helmet','torso','lifeSupport','rcu'],clear=new Map(body.map(name=>[name,sightLine(name)]))
  let seismic:Matrix4|undefined
  f.draw=(name,pose)=>{if(name==='seismic')seismic=pose}
  scratch.draw=()=>{}
  // Two periods of the slowest sway (moonwalk.ts look, .61 rad/s) and
  // one full stride (legPhase: 2π of step).
  const [start,end]=[12.08,15.62],swayRate=.61,periods=2,ageSteps=15,strideSteps=6
  const span=periods*2*Math.PI/swayRate
  const ages=Array.from({length:ageSteps},(_,i)=>i*span/(ageSteps-1))
  const strides=Array.from({length:strideSteps},(_,i)=>i*2*Math.PI/strideSteps)
  let frames=0
  for(let i=0;i<12000;i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging)continue
    const t=a.workAt
    if(t>end)break
    if(t<start)continue
    f.reset();f.clock=s.age;seismic=undefined
    const actor=lead(s),pilot=assistant(s)
    assert(pilot)
    const field=equipment(s,f,actor,pilot)
    seismicStation(s,f,pilot)
    assert(seismic)
    const target=pos(seismic,-.083,.146,.415),eyes:{aspect:number,eye:Vector3}[]=[]
    for(const aspect of [390/844,844/390]){
      const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      const point=f.cam.ndc(target)
      assert(Math.abs(point.x)<.88&&Math.abs(point.y)<.7&&point.z>0&&point.z<1,'t '+t.toFixed(3)+' outside')
      eyes.push({aspect,eye:f.cam.eye.clone()})
    }
    const age=s.age
    for(const late of ages){
      // The same work, reached `late` seconds later in the mission.
      s.age=age+late
      const other=assistant(s)
      assert(other)
      scratch.reset();scratch.clock=s.age
      equipment(s,scratch,lead(s),other)
      seismicStation(s,scratch,other)
      s.age=age
      for(const stride of strides){
        const rig=solvePose(other.frame,{...other.pose,step:other.pose.step+stride},age+late)
        for(const {aspect,eye} of eyes)for(const name of body){
          const hidden=clear.get(name)!(name==='helmet'?rig.helmet:rig.chest,eye,target)
          assert(!hidden,'t '+t.toFixed(3)+' aspect '+aspect.toFixed(2)+' later '+late.toFixed(2)+' stride '+stride.toFixed(2)+' '+hidden)
        }
      }
    }
    frames++
  }
  assert(frames>=200,'frames '+frames)
})

test('the director keeps both suits on screen during the bay survey, panorama and loaded carry',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  f.draw=f.cloth=()=>{}
  const times=[13.74,30.8,70.87]
  for(let i=0;i<8000&&times.length;i++){
    if(s.hold||i%30===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.staging||!surveyActive(a)||surveyTime(a)<times[0])continue
    assert.equal(a.work,job.fetch)
    const at=times.shift()!
    f.reset();f.clock=s.age
    const actor=lead(s),pilot=assistant(s)
    assert(pilot)
    const field=equipment(s,f,actor,pilot)
    for(const aspect of [390/844,1224/756,16/9]){
      const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      for(const member of [actor,pilot])for(const y of [0,.95,1.95]){
        const p=f.cam.ndc(pos(member.frame,0,y,0))
        const label=at+' s at '+aspect+' '+p.toArray()
        assert(p.z>0&&p.z<1&&Math.abs(p.y)<.73&&Math.abs(p.x)<.86,label)
        if(aspect>1)assert(p.x>-.47,label+' behind the readouts')
      }
    }
  }
  assert.deepEqual(times,[])
})
