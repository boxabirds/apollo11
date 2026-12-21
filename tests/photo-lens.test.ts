import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Camera,V} from '../src/gpu/geometry.ts'
import {PhotoLens,type Aim} from '../src/world/photoLens.ts'

function setup(aspect:number){
  const c=new Camera()
  c.eye.set(-12,9,4)
  c.target.set(6,3,2)
  c.vertical.set(.3,.9,.1)
  c.fov=57;c.shift=.17;c.near=.023
  c.build(aspect)
  return c
}
function ray(c:Camera,p:Aim){
  const v=V(2*p.x-1,1-2*p.y,.6).applyMatrix4(c.vp.clone().invert())
  return v.sub(c.eye).normalize()
}
test('Photo mode holds the point under a moving pinch for shifted cockpit and portrait projections',()=>{
  for(const aspect of [1.62,.46]){
    const base=setup(aspect),lens=new PhotoLens(base)
    const from={x:.36,y:.6},to={x:.7,y:.35}
    const subject=ray(base,from)
    lens.move(from,to,aspect,2.6)
    const framed=lens.build(aspect)
    assert(subject.distanceTo(ray(framed,to))<1e-10)
    assert.equal(framed.shift,base.shift)
    assert.equal(framed.near,base.near)
    assert.deepEqual(framed.eye,base.eye)
    lens.magnify(.85,aspect,to)
    assert(subject.distanceTo(ray(lens.build(aspect),to))<1e-10)
  }
})
test('Photo tilt and zoom leave the flight lens untouched and reset after resize',()=>{
  const c=setup(1.6),matrix=c.vp.clone(),lens=new PhotoLens(c)
  assert.notEqual(lens.camera,c)
  lens.roll(12)
  lens.magnify(100,1.6)
  assert.equal(lens.zoom,lens.closest)
  assert(lens.build(.5).fov<c.fov)
  lens.magnify(.0001,.5)
  assert.equal(lens.zoom,lens.widest)
  assert(lens.build(.5).fov<=112.0001)
  assert.deepEqual(c.vp,matrix)
  lens.reset()
  assert.equal(lens.zoom,1)
  const after=lens.build(c.aspect)
  assert(after.vp.elements.every((x,i)=>Math.abs(x-matrix.elements[i])<1e-10))
})
