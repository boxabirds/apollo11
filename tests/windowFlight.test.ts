import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Ray,type Matrix4} from 'three'
import {freshGame} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Camera,Frame,M,V,child,type Mesh} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {portals,sight,crossWindow,type Port} from '../src/world/windowFlight.ts'
import {SightMesh} from './sight-line.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const ports=Object.keys(portals) as Port[]
const almost=(x:number,y:number,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y)
/** Armstrong's and Aldrin's windows in Eagle; the others are Columbia's. */
const inLander=(port:string)=>port==='eagle'||port==='pilot'
const moving=child(M(),9,5,-27,.96,.438,-.89)

// Use the triangles in the packed models, not the nominal hole boundaries.
// With the boost cover present the side window is genuinely blocked.
test('the camera axis clears the live hull and intersects both faces of every pane',()=>{
  for(const port of ports){
    const {point,outward,depth}=portals[port]
    const eye=point.clone().addScaledVector(outward,-depth)
    function hits(name:string,model:Matrix4=M()){
      const ray=new Ray(eye.clone(),outward.clone()).applyMatrix4(model.clone().invert())
      const p=V(),distances:number[]=[]
      SightMesh.read(name).forEachFace((a,b,c)=>{
        if(!ray.intersectTriangle(a,b,c,false,p))return
        const t=p.distanceTo(ray.origin)
        if(!distances.some(x=>Math.abs(t-x)<.00001))distances.push(t)
      })
      return distances.sort((a,b)=>a-b)
    }
    if(inLander(port)){
      const deck=child(M(),0,5.318,1.324,0,Math.PI)
      for(const id of ['lmFront','consoleLM','cabinLM','lpd'])assert.deepEqual(hits(id,deck),[],id)
      assert.deepEqual(hits('upper'),[])
      const panes=hits('lmPanes',deck)
      assert.equal(panes.length,4)
      almost(panes[0],depth,2e-6)
    }else{
      const bpc=child(M(),0,98.28,0,0,Math.PI/2).invert()
      for(const id of ['command','recovered','coverLiner','cabinHull','portFrames'])assert.deepEqual(hits(id),[],port+' '+id)
      assert.equal(hits('boostMasks').length,port==='left'?2:0)
      assert.equal(hits('escape',bpc).length,port==='left'?2:0)
      const panes=hits('commandPanes')
      assert.equal(panes.length,6)
      almost(panes[0],depth,2e-6)
    }
  }
})

test('smooth dolly through actual glass follows an arbitrary moving reference frame in either direction',()=>{
  for(const port of ports){
    const {point,outward,depth,up}=portals[port]
    const entry=new Camera(),seat=new Camera()
    entry.eye.set(-23,10,-32);entry.build(1.84)
    seat.eye.copy(point).addScaledVector(outward,-depth)
    seat.target.copy(point);seat.vertical.copy(up);seat.build(1.84)
    const far=sight(entry),near=sight(seat)
    const center=crossWindow(port,far,near,.62)
    almost(center.eye.distanceTo(point),0)
    almost(crossWindow(port,far,near,.48).eye.distanceTo(point),.85)
    for(const h of [.48,.62,.862]){
      const step=.000003
      const a=crossWindow(port,far,near,h-step).eye
      const b=crossWindow(port,far,near,h).eye
      const c=crossWindow(port,far,near,h+step).eye
      assert.ok(a.add(c).addScaledVector(b,-2).length()/step<.001)
    }
    // Recover the same spacecraft-space route after a rotated world pose.
    entry.eye.applyMatrix4(moving);entry.target.applyMatrix4(moving)
    entry.vertical.transformDirection(moving);entry.build(.45)
    const repositioned=sight(entry,moving.clone().invert())
    let previous=far
    for(let i=1;i<=240;i++){
      const a=crossWindow(port,far,near,i/240)
      const b=crossWindow(port,repositioned,near,1-(240-i)/240)
      almost(a.eye.distanceTo(b.eye),0)
      almost(a.orientation.angleTo(b.orientation),0)
      assert.ok(a.orientation.angleTo(previous.orientation)<.112,port+' '+i)
      assert.ok(a.range>0&&a.near>0)
      previous=a
    }
    almost(previous.eye.distanceTo(seat.eye),0)
  }
})

test('reversible V views keep pan, pass both live meshes together and reset on seek',()=>{
  const keys=['third','command','instrumentPanel','commandPanes','upper','lmPanes','lmFront']
  for(const port of ports){
    const lm=inLander(port)
    const s=freshGame('easy','us')
    s.phase=lm?'brake':port==='forward'?'sic':'park'
    s.time=lm?369160:port==='forward'?34:741
    const w=new World({} as GPUDevice)
    for(const member of w.crew)member.render=()=>{}
    const f=new Frame(new Map(keys.map(id=>[id,{} as Mesh])))
    w.shake=false
    const tick=()=>{
      f.reset();f.clock+=.04
      w.draw(f,s,.48,1)
      w.frameCamera(f,s)
      const cam=f.outside?.cam??f.cam
      return sight(cam)
    }
    w.panX=.037
    const initial=tick()
    // Only the Director's visit to Armstrong goes in by Aldrin's window.
    w.windows.visit=port==='pilot'
    w.mode=2;w.panX=.011
    for(let i=0;i<17;i++)tick()
    assert.equal(w.windows.port,port)
    const a=tick()
    const both=f.names.slice(0,f.count)
    assert.ok(both.includes(lm?'upper':'third'))
    assert.ok(both.includes(lm?'lmPanes':'commandPanes'))
    tick()
    w.mode=0;w.panX=.037
    const b=tick()
    almost(a.eye.distanceTo(b.eye),0,.00002)
    almost(a.orientation.angleTo(b.orientation),0,.00002)
    for(let i=0;i<19;i++)tick()
    assert.equal(w.windows.progress,undefined)
    almost(initial.eye.distanceTo(tick().eye),0,.00002)
    // The visit is over once the camera is outside: the next way in is the ordinary one.
    w.mode=2;tick()
    assert.equal(w.windows.port,port==='pilot'?'eagle':port)
    w.windows.reset();tick()
    assert.equal(w.windows.progress,undefined)
  }
})
