import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Matrix4,Vector3} from 'three'
import type {Frame} from '../src/gpu/geometry.ts'
import {detour,detours,ElbowRoom,passing,room} from '../src/world/elbowRoom.ts'
import {job} from '../src/flight/fieldwork.ts'
import type {State} from '../src/flight/state.ts'
import {SightMesh} from './sight-line.ts'

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const floats=24 // of a drawn thing
function drawn(name:string,pose:Matrix4){
  const instances=new Float32Array(floats)
  instances.set(pose.elements)
  return {count:1,names:[name],instances} as unknown as Frame
}
const every=Object.entries(passing).flatMap(([work,things])=>Object.entries(things).map(([name,p])=>({work:+work,name,...p})))
test('the bounds hold the real meshes',()=>{
  const slack=.005 // m: they are kept to the centimetre
  for(const {name,low,high} of every){
    const real=new Box3().setFromPoints(SightMesh.read(name).points)
    const kept=new Box3(V(...low),V(...high)).expandByScalar(slack)
    assert(kept.containsBox(real),name+' '+JSON.stringify(real))
  }
})
test('the lens gives way to each thing that goes by, gradually and on one side',()=>{
  const step=.01,far=.6 // m
  for(const {work,name,low,high,axis,side} of every){
    const elbows=new ElbowRoom(),pose=new Matrix4().makeRotationZ(.3).setPosition(2,0,1),i='xyz'.indexOf(axis)
    const face=side>0?high[i]:low[i]
    // Across it, just off the face it gives way on.
    for(const cross of [0,1,2].filter(k=>k!==i)){
      const middle=(low[cross]+high[cross])/2,half=(high[cross]-low[cross])/2
      let last:Vector3|undefined,most=0
      for(let u=-half-far;u<=half+far;u+=step){
        const at=low.map((v,k)=>k===i?face+side*.01:k===cross?middle+u:(v+high[k])/2)
        const eye=V(at[0],at[1],at[2]).applyMatrix4(pose),asked=eye.clone()
        elbows.note(drawn(name,pose),eye,work);elbows.clear(eye)
        const moved=eye.distanceTo(asked)
        most=Math.max(most,moved)
        if(Math.abs(u)<=half)assert(moved>=room-.011,name+' '+moved)
        if(Math.abs(u)>half+.3)assert.equal(moved,0,name)
        if(last)assert(eye.distanceTo(last)<1.35*step,name+' gradual at '+u.toFixed(2)+': '+eye.distanceTo(last))
        last=eye
      }
      assert(most<room+.02,name+' '+most)
    }
  }
})
test('a lens on the far side of a thing is left alone',()=>{
  for(const {work,name,low,high,axis,side} of every){
    const elbows=new ElbowRoom(),i='xyz'.indexOf(axis)
    const at=low.map((v,k)=>k===i?(side>0?v:high[k])-side*.12:(v+high[k])/2),eye=V(at[0],at[1],at[2])
    elbows.note(drawn(name,new Matrix4()),eye,work);elbows.clear(eye)
    assert(eye.distanceTo(V(at[0],at[1],at[2]))<1e-9,name)
  }
})
test('a lens under the shelf of the table stays in front of it',()=>{
  const elbows=new ElbowRoom(),table=new Matrix4()
  let last:Vector3|undefined
  const step=.004
  for(let z=-.4;z<.1;z+=step){
    const eye=V(.2,.8,z)
    elbows.note(drawn('mesa',table),eye,job.coreA);elbows.clear(eye)
    assert(eye.z<=-.149,'in front at '+z.toFixed(3)+': '+eye.z)
    if(last)assert(eye.distanceTo(last)<1.5*step)
    last=eye
  }
})
test('a jump to another moment forgets what stood there',()=>{
  const elbows=new ElbowRoom(),eye=V(.2,.8,0)
  elbows.note(drawn('mesa',new Matrix4()),eye,job.coreA);elbows.reset();elbows.clear(eye)
  assert(eye.equals(V(.2,.8,0)))
})

test('a detour leaves the lens where it was before and after, and never moves it with a jerk',()=>{
  const hz=60,hardest=3,most=.4 // m/s2, m
  for(const [work,list] of Object.entries(detours))for(const trueClock of [false,true]){
    const a={work:+work,workAt:0,staging:false,trueClock,plaqueAt:0,tvAt:0} as unknown as State['astronaut']
    const own=list.filter(d=>d.clock==='work'),end=Math.max(...own.map(d=>d.times[3]))
    let before=V(),last=V(),far=0
    for(let i=0;i<=end*hz;i++){
      const eye=V();a.workAt=i/hz
      detour(eye,a)
      const jerk=eye.clone().addScaledVector(last,-2).add(before).length()*hz*hz
      assert(jerk<hardest,`job ${work} at ${a.workAt.toFixed(2)}: ${jerk.toFixed(1)} m/s2`)
      before=last;last=eye;far=Math.max(far,eye.length())
    }
    assert(last.length()<1e-3,'back on its path after job '+work)
    assert(far<most)
    if(own.some(d=>!d.trueClock||trueClock))assert(far>room/4,'nothing done in job '+work)
  }
})
