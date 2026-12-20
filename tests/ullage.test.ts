import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Matrix4} from 'three'
import {Frame,M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {SEP1,SEP2,PERFORMANCE} from '../src/flight/saturn.ts'
import {launchPropulsion} from '../src/flight/launchPropulsion.ts'
import {settlingMotors} from '../src/world/settling.ts'
import {stageVfx,solid,kerosene} from '../src/world/plumes.ts'
import {launchTopic,launchReadings} from '../src/learn/launch.ts'
import {Mission} from '../src/flight/mission.ts'
import type {Hit} from '../src/gpu/picker.ts'
import {SightMesh} from './sight-line.ts'

const base=M(2.1,14,-8).multiply(Z(-1.2)).multiply(Y(.55)).multiply(X(.31))
const f=new Frame(new Map())
const pods:Matrix4[]=[]
f.draw=(id,pose)=>{if(id==='ullageCase')pods.push(pose)}
function sample(t:number){
  pods.length=0
  f.reset()
  settlingMotors(f,base,t)
  stageVfx(f,base,t,0)
}
test('the six settling volumes start at open Sculta outlets and clear the incoming stage',()=>{
  for(const first of [true,false]){
    sample((first?SEP1:SEP2)+.31)
    const mesh=SightMesh.read(first?'interstage':'ullageCase')
    const neighbour=SightMesh.read(first?'first':'second')
    const count=first?4:2
    assert.equal(f.jetCount,count)
    for(let i=0;i<count;i++){
      const inverse=(first?base:pods[i]).clone().invert()
      const origin=V().fromArray(f.jets,16*i),axis=V().fromArray(f.jets,16*i+4)
      const point=origin.clone().applyMatrix4(inverse),dir=axis.clone().transformDirection(inverse)
      const rim=mesh.points.filter(v=>{
        const r=v.clone().sub(point)
        return Math.abs(r.dot(dir))<.001&&Math.abs(r.length()-f.jets[i*16+3])<.001
      })
      assert(rim.length>=20,mesh.name+' rim vertices '+rim.length)
      const tip=origin.clone().addScaledVector(axis,10)
      assert.equal(mesh.obstruction(first?base:pods[i],origin,tip),'')
      assert.equal(neighbour.obstruction(base,origin,tip),'')
      const hit={id:mesh.name,local:point.toArray()} as Hit
      assert.equal(launchTopic(hit,f),'ullage')
    }
  }
})
test('the booster and independent jets can burn together without losing a force or a pick target',()=>{
  const m=new Mission('easy'),s=m.s
  for(const begin of [162,548]){
    const count=begin<500?4:2,force=begin<500?336000:32000
    let overlap=0,burn=0
    for(let k=0;k<=650;k++){
      const t=begin+k/100
      sample(t)
      const v=launchPropulsion(t,0,PERFORMANCE)
      const n=v.aux>=.002*force?count:0
      if(n)burn++
      const impulse=V()
      for(let i=0;i<f.jetCount;i++){
        assert.equal(f.jets[i*16+11]===solid,i<n)
        if(i<n){
          const dir=V().fromArray(f.jets,i*16+4).transformDirection(base.clone().invert())
          impulse.addScaledVector(dir,-force*f.jets[i*16+12]/count/Math.cos((count===4?10:30)*Math.PI/180))
        }
      }
      assert(Math.abs(impulse.y-v.aux)<.1)
      assert(Math.hypot(impulse.x,impulse.z)<.02)
      if(n&&f.jetCount>n)overlap++
      const clustered=f.jetCount>n&&f.jets[n*16+11]===kerosene
      assert.equal(f.volumeCount,clustered?n+1:f.jetCount)
      s.time=t
      const text=launchReadings('ullage',s)
      assert.equal(text[1][1],(v.aux/1000).toFixed(1)+' kN')
    }
    assert(overlap>5&&burn>370)
  }
  assert.equal(launchTopic({kind:-107,local:[0,0,0]} as Hit,f),'ullage')
})
test('two cases leave at the recorded mass step, moving outward as axial separation opens',()=>{
  const origin=V(0,73.16,3.44)
  const positions=(dt:number)=>{
    sample(561+dt)
    return pods.map(p=>origin.clone().applyMatrix4(p).applyMatrix4(base.clone().invert()))
  }
  assert(Math.abs(launchPropulsion(561-1e-7,0,PERFORMANCE).mass-launchPropulsion(561,0,PERFORMANCE).mass-61)<.001)
  let last=positions(-.01)
  assert.equal(last.length,2)
  assert.deepEqual(positions(0),last)
  for(let i=1;i<=120;i++){
    const points=positions(i/60)
    for(const [j,p] of points.entries()){
      assert(p.distanceTo(last[j])<.3)
      assert(Math.hypot(p.x,p.z)>Math.hypot(last[j].x,last[j].z))
      assert(p.y<last[j].y)
    }
    last=points
  }
  assert.deepEqual(positions(2),last)
  assert.equal(positions(26).length,0)
})

test('only the combined booster volume can share rays during an adaptive launch',()=>{
  sample(5)
  assert.equal(f.sharedVolume(false),false)
  assert.equal(f.sharedVolume(true),true)
  sample(205)
  assert.equal(f.sharedVolume(true),false)
  f.reset()
  assert.equal(f.sharedVolume(true),false)
  f.jetCount=1
  f.jets[11]=5
  assert.equal(f.sharedVolume(false),true)
})
