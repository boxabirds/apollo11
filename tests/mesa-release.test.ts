import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Matrix4,Vector3} from 'three'
import {Frame,M,V,X,Y,Z,type Mesh} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {migrateLadder} from '../src/flight/eva.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {topRung,firstPad,exitCrawl} from '../src/flight/ladder.ts'
import {mesaPause,pullAt,deployedAt,resumeAt,initialClock,padAt,offAt,testAt} from '../src/flight/firstStep.ts'
import {surfaceFrame} from '../src/world/lander.ts'
import {lead,equipment,storedPayload} from '../src/world/moonwalk.ts'
import {station} from '../src/world/fieldKit.ts'
import {carrier,ringAt} from '../src/world/mesaRelease.ts'
import {solvePose} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const site=()=>{
  const s=Mission.start('eva','easy').s
  const a=s.astronaut,d=s.descent
  return {s,a,base:surfaceFrame(d.x,d.floor,d.z)}
}
class SampleMeshes extends Map<string,Mesh>{
  override get(){return {} as Mesh}
}
const f=new Frame(new SampleMeshes())
const transform=(key:string)=>{
  const id=f.names.slice(0,f.count).indexOf(key)
  assert(id>=0,key)
  return M().fromArray(f.instances,id*24)
}
const near=(x:number,y:number,e=1e-6)=>assert(Math.abs(x-y)<e,[x,y,e].join(' '))
const same=(a:Matrix4,b:Matrix4,e=1e-6)=>a.elements.forEach((x,i)=>near(x,b.elements[i],e))

test('the release has two distinct journal cues and only retimes the first egress',()=>{
  const {s,a}=site()
  for(const [t,get] of [[exitCrawl,393556],[pullAt,393669],[deployedAt,393678],[resumeAt,393768],[testAt,393852]])
    near(initialClock(t),get)
  for(let j=0;j<offAt*120;j++)assert(initialClock((j+1)/120)>initialClock(j/120))
  for(const t of [0,exitCrawl,topRung-.13,topRung+.21,firstPad,firstPad+6.4]){
    Object.assign(a,{ladderVersion:1,ladder:t/(offAt-mesaPause),exitTime:t})
    migrateLadder(s)
    near(a.exitTime,t<=topRung?t:t+mesaPause)
    near(a.ladder,a.exitTime/offAt)
    if(t===firstPad)assert.equal(a.exitTime,padAt)
    const saved=structuredClone(a)
    migrateLadder(s)
    assert.deepEqual(a,saved)
  }
})

test('the release loads one glove, both top treads and the opposite rail, including cold seeks',()=>{
  const {s,a,base}=site()
  a.exitTime=topRung
  const support=lead(s).pose
  let rig:ReturnType<typeof solvePose>|undefined
  for(let i=0;i<mesaPause*60;i++){
    const t=s.age=a.exitTime=topRung+i/60
    const {frame,pose}=lead(s)
    same(pose.treads![0],support.treads![0])
    same(pose.treads![1],support.treads![1])
    near(pose.right!.distanceTo(support.right!),0)
    near(pose.gripRight!,1)
    rig=solvePose(frame,pose,t,rig,1/60)
    if(t<pullAt||t>pullAt+.79)continue
    const ring=V().setFromMatrixPosition(ringAt(base,t))
    for(const q of [rig,solvePose(frame,pose,t)]){
      const limb=q.limbs.find(l=>l.k>0)!
      const palm=V(0,-.093,.066).applyMatrix4(limb.glove)
      near(palm.distanceTo(ring),0,.001)
    }
  }
})

test('a flying payload follows the vehicle through attitude changes and is in the same clips at touchdown',()=>{
  const {s,base}=site()
  const equipmentOn=(root:Matrix4,air:boolean)=>{
    f.count=0
    if(air)storedPayload(s,f,root)
    else equipment(s,f,undefined,undefined,undefined,undefined,undefined,root)
    const inverse=root.clone().invert()
    return ['mesa','rockLid','rockBox','hammer','windPole','coreTube','bagRim','sampleTable','bulkPan']
      .map(name=>transform(name).premultiply(inverse))
  }
  const old=equipmentOn(base,false)
  for(const pose of [base,M(13,19,-.75).multiply(X(-.13)).multiply(Z(1.42)).multiply(Y(1.63))]){
    const next=equipmentOn(pose,true)
    next.forEach((part,i)=>same(part,old[i],.000006))
    const names=f.names.slice(0,f.count)
    assert(!names.includes('flagpole')&&!names.includes('seqUpper')&&!names.includes('seismic'))
  }
})

function vertices(name:string){
  const file=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  const unique=new Map<string,Vector3>()
  for(let i=0;i<file.readUInt32LE(4);i++){
    const offset=16+24*i
    const v=V(file.readFloatLE(offset),file.readFloatLE(offset+4),file.readFloatLE(offset+8))
    unique.set(v.toArray().map(x=>x.toFixed(5)).join(','),v)
  }
  return [...unique.values()]
}
test('the complete rigid load clears the recessed wall and upper sill and reaches the original bench datum',()=>{
  const {s,a,base}=site()
  const target=station(s)
  const inverse=Y(Math.PI/4).multiply(base.clone().invert())
  const vertex=V()
  const mesh=new Map<string,Vector3[]>()
  let inner=Infinity,above=Infinity,side=Infinity
  let anchor:Matrix4|undefined
  for(let j=0;j<=64;j++){
    const t=a.exitTime=pullAt+(deployedAt-pullAt)*j/64
    f.count=0
    equipment(s,f,lead(s))
    const frame=carrier(base,target,t)
    const relative=frame.clone().invert()
    const rock=transform('sample10072')
    if(anchor)same(rock,anchor)
    else anchor=rock
    same(transform('mesa'),frame)
    for(let k=f.names.indexOf('mesaCase');k<f.count;++k){
      const name=f.names[k]
      if(name==='flagBracket')break
      if(['cable','mesaApron','mesaPull','sample10072','basalt','breccia','scoria','pocket','fieldGrip','fieldRing','fieldStem','pocketLip'].includes(name))continue
      const frame=M().fromArray(f.instances,24*k)
      if(Math.hypot(...V().applyMatrix4(frame).applyMatrix4(relative).toArray())>1.9)continue
      const asset=mesh.get(name)??vertices(name)
      mesh.set(name,asset)
      frame.premultiply(inverse)
      for(const p of asset){
        const {x,y,z}=vertex.copy(p).applyMatrix4(frame)
        inner=Math.min(inner,z-1.463)
        if(z<2.265)above=Math.min(above,3.066-y)
        if(z<2.779)side=Math.min(side,1.042-Math.abs(x))
      }
    }
  }
  assert(mesh.has('mesa')&&mesh.has('bulkPan')&&mesh.has('windPole'))
  assert(inner>.008&&above>.01&&side>.015,[inner,above,side].join(' '))
  same(transform('mesa'),target)
})
