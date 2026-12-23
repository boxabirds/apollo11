import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Matrix4,Vector3} from 'three'
import './cameraTrace.ts'
import {SightMesh} from './sight-line.ts'
import {Frame,M,V,child} from '../src/gpu/geometry.ts'
import {headInHelmet,helmetRoom,solvePose} from '../src/world/body.ts'
import {glass as glassForm,neckBase,nodOf} from '../src/world/neckRing.ts'
import {capMesh,headParts,type HeadName} from '../src/world/headMeshes.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {cabinView} from '../src/world/cabin.ts'
import {gantryWalk} from '../src/world/gantryWalk.ts'
import {Mission} from '../src/flight/mission.ts'
import type {State} from '../src/flight/state.ts'

// Heads, caps and microphones against the glass of the pressure helmet, measured on the meshes.
const crew:HeadName[]=['commander','lander','pilot'],glass=SightMesh.read('bubble'),shell=.003 // m, the wall of the real one: an estimate
const above=.022 // m over the base of the neck: under it are the ring and the neck in it
// The glass as rays from its middle: how far out it is in every direction.
const middle=V(...glassForm.middle),rows=90,round=180
const out=new Float32Array((rows+1)*round).fill(0)
glass.forEachFace((a,b,c)=>{for(let i=0;i<=12;i++)for(let j=0;j<=12-i;j++){
  const p=a.clone().multiplyScalar(1-(i+j)/12).addScaledVector(b,i/12).addScaledVector(c,j/12).sub(middle),l=p.length()
  const at=Math.round(Math.acos(p.y/l)/Math.PI*rows)*round+(Math.round(Math.atan2(p.x,p.z)/Math.PI*round/2)+round)%round
  out[at]=out[at]?Math.min(out[at],l):l
}})
const p=V()
/** The least room between these points and the inside of the glass, m. Negative: through it. */
function room(points:Vector3[],toRing:Matrix4){
  let least=1
  for(const q of points){
    p.copy(q).applyMatrix4(toRing)
    if(p.y<above)continue
    p.sub(middle)
    const l=p.length(),far=out[Math.round(Math.acos(p.y/l)/Math.PI*rows)*round+(Math.round(Math.atan2(p.x,p.z)/Math.PI*round/2)+round)%round]
    if(far)least=Math.min(least,far-shell-l)
  }
  return least
}
const worn=new Map(crew.map(name=>[name,[...SightMesh.read(capMesh(name)).points,...SightMesh.read(headParts.get(name)!.near).points,...SightMesh.read(headParts.get(name)!.far).points].filter(q=>q.y>.03)]))
const inRing=(chest:Matrix4,head:Matrix4)=>child(chest,0,neckBase,0).invert().multiply(head)
const mm=(x:number)=>(1000*x).toFixed(1)+' mm'

test('the dome has the size of the real one, deeper than wide',()=>{
  const size=(k:'x'|'y'|'z')=>Math.max(...glass.points.map(q=>q[k]))-Math.min(...glass.points.filter(q=>q.y>0).map(q=>q[k]))
  assert(Math.abs(size('x')-.27)<.004,'it is '+mm(size('x'))+' wide');assert(Math.abs(size('z')-.286)<.004,'it is '+mm(size('z'))+' deep')
  assert(Math.abs(Math.max(...glass.points.map(q=>q.y))-.304)<.004)
})
test('however a man would turn his head, nothing of it comes through the glass',()=>{
  // Every pose in the pressure helmet goes through headInHelmet, so its limits are those of the whole mission.
  const chest=M(.3,1,-.2),wild=[-1.4,-.5,-.15,0,.15,.5,1.4]
  let most=0
  for(const nod of wild)for(const turn of [-1.5,-.8,-.4,0,.4,.8,1.5])for(const tilt of [-.5,0,.5]){
    const head=headInHelmet(chest,child(chest,0,neckBase,0,nod,turn,tilt)),to=inRing(chest,head)
    most=Math.max(most,Math.abs(nodOf(chest,head)))
    for(const name of crew){const r=room(worn.get(name)!,to);assert(r>0,`${name}, nod ${nod}, turn ${turn}, tilt ${tilt}: ${mm(r)}`)}
  }
  assert(most<=helmetRoom.nod+.03)
})
test('in the couches, on the walkway and at the landing each drawn head stays under its dome',()=>{
  class Any extends Map{get(){return {} as never}}
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
  const men=(['commander','lander','pilot'] as const).map(name=>new CrewMember(device,undefined as never,name))
  let least=1,seen=0
  const look=(f:Frame)=>{
    for(let i=0;i<f.count;i++){
      if(f.names[i]!=='bubble')continue
      // His own head was drawn just before his dome.
      const cap=f.names.slice(0,i).findLastIndex(n=>/^carrier/.test(n!)),name=crew.find(n=>capMesh(n)===f.names[cap])!
      const at=(k:number)=>M().fromArray(f.instances,k*24)
      const r=room(worn.get(name)!,at(i).invert().multiply(at(cap)))
      seen++;least=Math.min(least,r)
      assert(r>0,name+': '+mm(r))
    }
  }
  let clock=10
  for(const [phase,time] of [['park',100],['park',2*3600],['outward',4.6*3600],['orbit',98.05*3600],['orbit',99.5*3600],['link',127.8*3600]] as const)for(let k=0;k<24;k++){
    const f=new Frame(new Any() as never);f.clock=clock+=.45
    cabinView(f,{...new Mission('easy').s,phase,time} as State,men,1.6,-1,0,1,false);look(f)
  }
  for(let d=0;d<16;d+=.25)for(const who of [0,1]){
    const f=new Frame(new Any() as never),{base,pose}=gantryWalk(d,.2,who)
    f.clock=clock+=.21;men[who].render(f,base,pose);look(f)
  }
  assert(seen>250,'only '+seen);console.log('least room',mm(least),'in',seen,'heads')
})
test('the eyes go on where the head cannot',()=>{
  const p=solvePose(M(),{step:0,move:0,eva:false,seated:true},3)
  const head=V(0,0,1).transformDirection(p.helmet),wanted=p.sight!.clone().sub(V(0,helmetRoom.pivot,0).applyMatrix4(p.helmet)).normalize()
  assert(Math.acos(head.dot(wanted))>.12,'they have nothing to do')
  assert(!solvePose(M(),{step:0,move:0,eva:false,seated:true,clothing:'open'},3).sight)
})
test('a head leaves the pad of the headrest without a jump',()=>{
  const at=(weight:number)=>solvePose(M(),{step:0,move:0,eva:false,seated:true,clothing:'coveralls',headrest:true,
    drift:{weight,at:V(0,1.1,.2),up:V(0,0,1),ahead:V(0,1),wander:0,look:[.3,.1]}},3)
  const crown=(p:ReturnType<typeof at>)=>V(0,.3,0).applyMatrix4(p.helmet)
  let was=crown(at(0))
  for(let weight=.01;weight<=1;weight+=.01){const now=crown(at(weight));assert(now.distanceTo(was)<.05,mm(now.distanceTo(was))+' at '+weight.toFixed(2));was=now}
  assert(crown(at(.001)).distanceTo(crown(at(0)))<.002)
})
test('the man in the player’s seat looks like the others until the camera is in his head',()=>{
  class Any extends Map{get(){return {} as never}}
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
  const man=new CrewMember(device,undefined as never,'commander'),pose={step:0,move:0,eva:false,seated:true,direct:true} as const
  const drawn=(away:number)=>{
    const f=new Frame(new Any() as never),head=solvePose(M(),pose,3).helmet
    f.clock=3;f.cam.eye.set(0,.162+away,.021).applyMatrix4(head);man.render(f,M(),pose)
    return f.names.slice(0,f.count)
  }
  const outside=drawn(.7),inside=drawn(.02)
  assert(!outside.includes('collarCap'),'his neck is closed with cloth');assert(outside.includes('suitPatch'),'no patches')
  assert(inside.includes('collarCap'))
})
