import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix3,Quaternion,Triangle} from 'three'
import {Frame,gridIndices,M,V} from '../src/gpu/geometry.ts'
import {film,skinOffset,sampleBounds,SpecimenDrop} from '../src/flight/specimen.ts'
import {releasePose,collect} from '../src/world/rockSample.ts'
import {lead} from '../src/world/moonwalk.ts'
import {SampleBag} from '../src/cloth/sampleBag.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {job,dropAt,rockMass} from '../src/flight/fieldwork.ts'
import {Mission} from '../src/flight/mission.ts'
import solid from '../src/data/specimen.json' with {type:'json'}

const q=(pose:ReturnType<typeof M>)=>new Quaternion().setFromRotationMatrix(pose)
const com=(pose:ReturnType<typeof M>)=>V().fromArray(solid.center).applyMatrix4(pose)
const near=(value:number,expected:number,tol:number)=>assert(Math.abs(value-expected)<=tol,[value,expected,tol].join(' '))

test('the tongs release the rock from rest and its first contact depends on its lowest vertex',()=>{
  const start=releasePose(),initial=com(start),sim=new SpecimenDrop(start)
  const height=sampleBounds(start).min.y
  near(sim.contact,Math.sqrt(2*height/MOON_G),1e-12)
  for(let i=0;i<=100;i++){
    const t=sim.contact*i/100,{pose,compression}=sim.at(t)
    const current=com(pose)
    near(q(pose).angleTo(q(start)),0,1e-7)
    near(current.x,initial.x,1e-10)
    near(current.z,initial.z,1e-10)
    near(current.y,initial.y-MOON_G*t*t/2,1e-10)
    near(sampleBounds(pose).min.y,height-MOON_G*t*t/2,1e-10)
    near(compression,0,1e-10)
  }
})

test('angular impulse, gravity, film energy and settling agree under step refinement and seeks',()=>{
  const start=releasePose(),sim=new SpecimenDrop(start),fine=new SpecimenDrop(start,sim.hz*2)
  const last=sim.at(4),landing=sim.at(sim.contact)
  assert(q(last.pose).angleTo(q(landing.pose))>.2)
  near(last.compression*film.stiffness,rockMass*MOON_G,.0002)
  const initial=rockMass*MOON_G*com(start).y
  const inertia=new Matrix3().fromArray(solid.inertia).multiplyScalar(rockMass)
  let previous=landing,peak=0,maxEnergy=0,deviation=0
  for(let i=1;i<=1.5*sim.hz;i++){
    const time=sim.contact+i/sim.hz
    const now=sim.at(time),other=fine.at(time)
    const c=com(now.pose)
    const v=c.clone().sub(com(previous.pose)).multiplyScalar(sim.hz)
    const delta=q(previous.pose).invert().multiply(q(now.pose))
    const w=V(delta.x,delta.y,delta.z).multiplyScalar(2*sim.hz)
    const d=(now.compression-previous.compression)*sim.hz
    const energy=rockMass*(MOON_G*c.y+.5*v.lengthSq())+.5*w.dot(w.clone().applyMatrix3(inertia))
      +.5*film.mass*d*d+.5*film.stiffness*now.compression**2
    maxEnergy=Math.max(energy,maxEnergy)
    const min=sampleBounds(now.pose).min.y
    assert(min+now.compression>=-1e-5)
    peak=Math.max(peak,now.compression)
    deviation=Math.max(deviation,c.distanceTo(com(other.pose)))
    near(now.compression,other.compression,.0006)
    previous=now
  }
  assert(peak>.007&&peak<.010)
  assert(maxEnergy<initial&&maxEnergy>initial*.5)
  assert(deviation<.001)
  const late=new SpecimenDrop(start).at(200)
  assert.deepEqual(late,last)
  assert.deepEqual(sim.at(0),new SpecimenDrop(start).at(0))
})

test('individual changes of 20 percent in the contact assumptions keep the sample inside the lower hoop',()=>{
  for(const key of Object.keys(film) as (keyof typeof film)[])for(const factor of [.8,1.2]){
    const material={...film,[key]:film[key]*factor}
    const sim=new SpecimenDrop(releasePose(),720,material)
    let peak=0
    for(let i=0;i<=1.5*sim.hz;i++){
      const now=sim.at(sim.contact+i/sim.hz),{min,max}=sampleBounds(now.pose)
      assert(min.x>-.107&&min.z>-.072&&max.x<.107&&max.z<.072,key)
      assert(min.y+now.compression>-.00001,key)
      peak=Math.max(peak,now.compression)
    }
    assert(peak>.006&&peak<.012,key)
    near(sim.at(4).compression*material.stiffness,rockMass*MOON_G,.0004)
  }
})

test('the rendered bag panels stay outside the rock through release, contact and pickup at three frame rates',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut,f=new Frame(new Map())
  f.draw=()=>{}
  Object.assign(a,{work:job.basalt,done:job.basalt-1,workAt:0,staging:false,exitTime:40,ladder:1})
  const triangle=new Triangle()
  for(const hz of [30,60,120]){
    const bag=new SampleBag()
    const stride=bag.w+1
    const indices=gridIndices(stride,bag.h,true).map(i=>3*(Math.floor(i/stride)*bag.w+(i%stride)%bag.w))
    for(let i=-Math.ceil(hz*4.6);i<3.7*hz;i++){
      a.workAt=dropAt+i/hz
      s.age=f.clock=900+a.workAt
      const {rim,rock,base,fall}=collect(s,f,M(),M(),lead(s),bag)
      if(i<0)continue
      const bounds=sampleBounds(rim.clone().invert().multiply(rock))
      // Shrink by the tolerance so the loaded face can touch the film.
      bounds.expandByScalar(-.00005)
      for(let j=0;j<indices.length;j+=3){
        triangle.a.fromArray(bag.p,indices[j])
        triangle.b.fromArray(bag.p,indices[j+1])
        triangle.c.fromArray(bag.p,indices[j+2])
        if(bounds.intersectsTriangle(triangle))assert.fail('film across sample at '+[hz,i,j/3])
      }
      if(fall>.55)near(sampleBounds(base.clone().invert().multiply(rock)).min.y,-skinOffset,.00005)
    }
  }
})
