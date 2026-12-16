import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion} from 'three'
import {Camera,V} from '../src/gpu/geometry.ts'
import {arc,capturePose,ExteriorMove,Handover,place} from '../src/world/cameraPath.ts'

function shot(x:number){
  const c=new Camera()
  c.eye.set(x,0,0)
  c.fov=x<0?24:70
  c.build(16/9)
  return c
}

test('a half orbit maintains clearance and keeps the subject inside the lens',()=>{
  const a=shot(-9),b=shot(15),c=new Camera()
  const from=capturePose(a),to=capturePose(b)
  let last=a.eye
  for(let i=0;i<=180;i++){
    const t=i/180
    place(c,arc(from,to,t),a.aspect)
    assert(c.eye.length()>=9-1e-12&&c.eye.length()<=15+1e-12)
    assert(c.eye.distanceTo(last)<.29)
    assert(Math.abs(c.forward.dot(c.up))<1e-10)
    assert(Math.abs(c.ndc(V()).x)<1e-10)
    last=c.eye.clone()
  }
  assert(c.eye.distanceTo(b.eye)<1e-9)
  assert(Math.abs(c.fov-b.fov)<1e-9)
})

test('reversing a live camera move starts at the current position and ends on the moving target',()=>{
  const path=new ExteriorMove()
  const c=shot(-9)
  path.begin(c)
  let prev=c.eye.clone()
  for(let i=0;i<360;i++){
    if(i===62)path.begin(c)
    const d=i<62?15:-9
    c.eye.set(d,i/100,0);c.target.set(0,i/100,0)
    c.build(c.aspect)
    path.update(c,1/60)
    assert(c.eye.distanceTo(prev)<.8)
    assert(c.eye.distanceTo(c.target)>8.99)
    prev=c.eye.clone()
  }
  assert(c.eye.distanceTo(V(-9,3.59,0))<1e-8)
})

test('a crossing stopped or rejoined partway hands the camera over without a step, at any frame rate',()=>{
  for(const hz of [30,60,120]){
    const move=new Handover()
    move.join(false)
    assert.equal(move.advance(true,1/hz),1)
    let last=1
    const run=(wanted:boolean,frames:number)=>{
      for(let i=0;i<frames;i++){
        const share=move.advance(wanted,1/hz)
        assert(Math.abs(share-last)<2/hz,[hz,i,last,share].join(' '))
        assert(wanted?share>last-1e-12:share<last+1e-12)
        last=share
      }
    }
    // Change the speed back while the camera is still on its way in.
    run(false,hz);assert(last>0&&last<1)
    run(true,hz*.5);run(false,hz*3);assert.equal(last,0)
    move.join(true)
    run(true,hz*3);assert.equal(last,1)
  }
})

test('a handover between opposite views does not change side while the ship rolls',()=>{
  const map=new Quaternion(),move=new Handover()
  move.join(true)
  let last:Quaternion|undefined
  // The tracking view sweeps through 180 degrees from the map.
  for(let i=0;i<=240;i++){
    const ship=new Quaternion().setFromAxisAngle(V(0,1,0),Math.PI*(.9+.2*i/240))
    const q=move.turn(ship,map,.5)
    if(last)assert(q.angleTo(last)<.02,[i,q.angleTo(last)].join(' '))
    last=q
  }
  const ship=new Quaternion().setFromAxisAngle(V(0,1,0),2)
  assert(move.turn(ship,map,0).angleTo(ship)<1e-6)
  assert(move.turn(ship,map,1).angleTo(map)<1e-6)
})
