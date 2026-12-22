import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion} from 'three'
import {M,V,Z} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {HandLoad,gripOn,assemble,rodMass,type Hold} from '../src/world/handLoad.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const centre=V(...glove.anchor)
const rod=rodMass(.48,.96,V(0,.48,0))
const at=M(0,1,0)
const grip=(height:number,curl:number,x=0)=>{
  const wrist=M(x,1+height,0).multiply(Z(Math.PI/2)).multiply(M(...centre.clone().negate().toArray()))
  return {glove:wrist,wrist,k:-1,curl,radius:.011}
}
const tool={point:V(0,.32,0),axis:V(0,1,0),radius:.011}
const hold=(y:number):Hold=>({local:V(0,y,0),target:V(0,1+y,0),weight:1})
const eps=1e-5
test('a glove must enclose the handle to take its weight',()=>{
  assert(!gripOn(grip(.32,0),at,tool))
  assert(!gripOn(grip(.32,1,.11),at,tool))
  const across=grip(.32,1)
  across.glove=M().setPosition(V(0,1.32,0).sub(centre))
  assert(!gripOn(across,at,tool),'the outside of a closed fist cannot hold the shaft')
  const touch=gripOn(grip(.32,1),at,tool)
  assert(touch&&touch.weight>.92)
  assert(touch.local.distanceTo(tool.point)<.002)
  assert(touch.target.distanceTo(V(0,1.32,0))<.002)
})

test('a tool leaves the rack with its actual grasp, transmits weight and keeps release velocity',()=>{
  for(const hz of [30,60,120]){
    const body=new HandLoad(rod,at)
    const g=hold(.48)
    assert(body.mass===rod.mass)
    for(let i=1;i<=hz;i++){
      g.target.x=.46*i/hz
      body.advance(1/hz,[g])
    }
    assert(body.center.distanceTo(g.target)<.003)
    assert(Math.abs(body.support-rod.mass*MOON_G)<.025)
    const from=body.center.clone()
    const v=body.velocity.clone()
    assert(Math.abs(v.x-.46)<.012)
    for(let i=0;i<hz/2;i++)body.advance(1/hz,[])
    const goal=from.addScaledVector(v,.5)
    goal.y-=.125*MOON_G
    assert(body.center.distanceTo(goal)<eps)
    assert.equal(body.support,0)
  }
})

test('one hand is a pivot, a second hand arrests the turn and both may let go',()=>{
  const body=new HandLoad(rod,at.clone().multiply(Z(.36)))
  const a=hold(.11),b=hold(.82)
  for(const g of [a,b])g.target.copy(g.local).applyMatrix4(body.frame())
  for(let i=0;i<90;i++)body.advance(1/90,[a,b])
  assert(body.rotation.angleTo(new Quaternion().setFromAxisAngle(V(0,0,1),.36))<.009)
  const q=body.rotation.clone()
  for(let i=0;i<45;i++)body.advance(1/90,[a])
  assert(body.rotation.angleTo(q)>.043,'gravity must exert a moment about the low grip')
  assert(a.local.clone().applyMatrix4(body.frame()).distanceTo(a.target)<.003)
  const spin=body.spin.length()
  assert(spin>.07)
  body.advance(.05,[])
  assert(Math.abs(body.spin.length()-spin)<1e-4)
})

test('an off-centre impact changes angular velocity and cannot pull a separating tool back',()=>{
  const body=new HandLoad(rod,at)
  body.velocity.set(-.7,0,0)
  const p=V(0,1.94,0),n=V(1,0,0)
  body.impact(p,n,.008,.15)
  assert(body.spin.z<-.2&&body.velocity.x>-.69)
  const v=body.velocity.clone()
  body.impact(p,n,0,.15)
  assert(body.velocity.distanceTo(v)<eps)
})

test('fitting a weight changes the balance about the handle without moving the base',()=>{
  const body=new HandLoad(rod,at)
  body.spin.set(0,0,2)
  body.velocity.set(1,.3,2)
  const tip=V(0,1.96)
  const speed=body.at(tip)
  const load=assemble(rod,rodMass(rod.mass,.2,V(0,.96)))
  body.mount(load)
  assert.equal(body.mass,2*rod.mass)
  assert(Math.abs(body.center.y-1.72)<eps)
  assert(load.inertia.z>rod.inertia.z)
  assert(V().applyMatrix4(body.frame()).distanceTo(V(0,1))<eps)
  assert(body.at(tip).distanceTo(speed)<eps)
})

test('a yielding glove transfers finite momentum and still clears the entire overlap',()=>{
  const body=new HandLoad(rod,at)
  const p=body.center.clone()
  body.impact(p,V(1),.015,0,V(1),1/rod.mass)
  assert.ok(Math.abs(body.velocity.x-.5)<eps)
  assert.ok(Math.abs(body.center.x-.015)<eps)
  assert.ok(body.spin.length()<eps)
})
