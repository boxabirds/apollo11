import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Camera,V} from '../src/gpu/geometry.ts'
import {arc,capturePose,ExteriorMove,place} from '../src/world/cameraPath.ts'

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
