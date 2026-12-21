import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V} from '../src/gpu/geometry.ts'
import {block} from '../src/world/contactGeometry.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {Cord} from '../src/world/cord.ts'
import {MOON_G} from '../src/flight/dynamics.ts'

const floor=()=>0

test('a loose length of lead falls away under lunar gravity and the middle can rest on a rail',()=>{
  for(const fps of [12,30,60]){
    const cord=new Cord(V(-.42,.96),V(.42,.96),24,.005,1.26)
    const space=new HandSpace()
    space.begin(0,[],[])
    space.add({name:'rail',base:M(0,.55),parts:[block(.117,.016,.062)]})
    const middle=cord.p[12]
    const y=middle.y
    for(let i=0;i<fps/3;i++)cord.step(1/fps,V(-.42,.96),V(.42,.96),space,undefined,floor)
    assert(Math.abs(y-middle.y-MOON_G/18)<.012,'centre in free fall')
    for(let i=0;i<2*fps;i++){
      cord.step(1/fps,V(-.42,.96),V(.42,.96),space,undefined,floor)
      assert(middle.y>=.57)
    }
    assert(middle.y<.59)
    assert(cord.p.every(p=>p.y>.0049))
  }
})

test('drawing more line through the outlet leaves the existing material in place',()=>{
  const cord=new Cord(V(0,1),V(0,0),20,.005,1)
  const link=cord.p[3],pin={index:0,where:V(.26,1)}
  cord.feed(pin,true)
  assert.equal(pin.index,6)
  assert.equal(cord.p[3+pin.index],link)
  assert.equal(link.y,.85)
  assert.equal(cord.p[pin.index].distanceTo(cord.p[0]),0)
  cord.step(1/30,V(0,1),V(),new HandSpace(),pin,floor)
  const grip=cord.p[pin.index]
  pin.where.x=.39
  cord.feed(pin,false)
  assert.equal(grip,cord.p[pin.index])
  assert.equal(cord.p[3+pin.index],link)
})

test('a pin on a flexible lead holds one material point and a released loop keeps its velocity',()=>{
  const cord=new Cord(V(-.36,.7),V(.36,.7),20,.005,1.35)
  const space=new HandSpace()
  for(let i=0;i<=30;i++){
    const where=V(0,.7+.3*i/30)
    cord.step(1/60,V(-.36,.7),V(.36,.7),space,{index:10,where},floor)
    assert(cord.p[10].distanceTo(where)<1e-6)
  }
  cord.step(1/60,V(-.36,.7),V(.36,.7),space,undefined,floor)
  assert(cord.p[10].y>1.001)
  for(let i=0;i<90;i++)cord.step(1/60,V(-.36,.7),V(.36,.7),space,undefined,floor)
  assert(cord.p[10].y<.59)
})
