import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import type {Matrix4} from 'three'
import {Collector,collectorHeight} from '../src/cloth/collector.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {pos,origin,type Actor} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const spin=(a:Matrix4,b:Matrix4)=>{
  const m=a.clone().invert().multiply(b).elements
  return Math.acos(Math.min(1,(m[0]+m[5]+m[10]-1)*.5))
}
const local=(actor:Actor,object:Matrix4)=>actor.frame.clone().invert().multiply(object)

test('taking up slack in the collector preserves the paid length, hook and winding after a seek',()=>{
  const foil=new Collector()
  foil.unroll(1)
  const initial=foil.p.slice()
  for(const x of [1,.95,.23,0,.007,.7,1]){
    const height=x*collectorHeight
    foil.unroll(x,.092*x)
    const edge=foil.index(0,foil.h-1)*3
    const radius=-foil.p[edge]
    assert(Math.abs(foil.p[edge+1]+height)<1e-7)
    assert(Math.abs(foil.p[edge+2]+.15)<1e-7)
    assert(Math.abs(Math.hypot(foil.p[0],foil.p[1])-.013)<1e-8)
    const wound=Math.PI*(radius**2-.013**2)/15e-6
    // Independent arc estimate from the derivative of 16 u²(1-u)².
    let free=0
    for(let j=0;j<4096;j++){
      const u=(j+.5)/4096
      free+=Math.hypot(height,32*.092*x*u*(1-u)*(1-2*u))/4096
    }
    assert(Math.abs(free+wound-1.4)<.00002)
    if(x===1){
      assert(free>1.315&&free<1.316)
      const middle=foil.index(25,103)*3
      assert(foil.p[middle]<-.099)
    }
  }
  foil.unroll(1)
  assert.deepEqual(foil.p,initial)
})

test('the pilot takes the free slot, clears the spindle and shares its weight before changing hands',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
  let caught=0,shared=0,walking=0,grip=0,tip=0,angle=0,maxStep=0,maxArm=0
  let initial:Matrix4|undefined,last:Matrix4|undefined,prior:Skeleton|undefined
  for(let i=0;i<1720;i++){
    m.step(1/60)
    const t=a.foilTime
    if(t>23.79)break
    if(t<5.717)continue
    const actor=assistant(s)
    assert(actor)
    f.reset();f.clock=s.age
    const {wind}=equipment(s,f,lead(s),actor)
    const {pose}=actor
    const rig:Skeleton=solvePose(actor.frame,pose,s.age,prior,1/60)
    if(t>6.12&&prior){
      for(let j=0;j<2;j++)maxArm=Math.max(maxArm,spin(rig.limbs[j].glove,prior.limbs[j].glove))
    }
    prior=rig
    if(last)maxStep=Math.max(maxStep,origin(last).distanceTo(origin(wind.reel)))
    last=wind.reel
    if(t>=8.193&&t<9.79){
      assert(pose.left&&pose.right&&pose.shaftRight)
      assert.equal(pose.reachLeft,1)
      assert.equal(pose.reachRight,1)
      const onStaff=pose.left.clone().applyMatrix4(wind.pole.clone().invert())
      assert(Math.hypot(onStaff.x,onStaff.z)<1e-8)
      const onWire=pose.right.clone().applyMatrix4(wind.foot.clone().invert())
      assert(Math.hypot(onWire.x,onWire.y)<1e-8&&onWire.z<-.066&&onWire.z>-.089)
      assert(Math.abs(pose.shaftRight.r-.00145)<1e-9)
      assert(pose.left.distanceTo(pose.right)>.16)
      if(t<8.57){
        // The supporting hand tips the staff to put the slotted wire
        // ahead of the right shoulder, with the arms on opposite sides.
        const mast=local(actor,wind.pole)
        const right=pose.right.clone().applyMatrix4(actor.frame.clone().invert())
        const left=pose.left.clone().applyMatrix4(actor.frame.clone().invert())
        assert(mast.elements[4]>.28&&right.x<-.135&&left.x>.04)
        assert(right.z>.47&&left.z>.45)
      }
      caught++
    }
    if(t>=10.825&&t<16.372){
      assert(pose.right&&pose.right.distanceTo(pos(wind.reel,0,0,-.077))<1e-8)
      assert.equal(pose.reachRight,1)
      if(t>16.291){
        assert(pose.left&&pose.left.distanceTo(pos(wind.reel,0,0,.091))<1e-8)
        assert.equal(pose.reachLeft,1)
        assert(Math.abs(pose.left.distanceTo(pose.right)-.168)<1e-8)
        assert(local(actor,wind.reel).elements[14]>.63)
        shared++
      }
    }
    if(t>18.081&&t<20.438){
      assert(pose.left&&pose.left.distanceTo(pos(wind.reel,0,0,.091))<1e-8)
      assert.equal(pose.reachLeft,1)
      const reel=local(actor,wind.reel)
      initial??=reel
      grip=Math.max(grip,pos(initial,0,0,.091).distanceTo(pos(reel,0,0,.091)))
      tip=Math.max(tip,pos(initial,0,0,-.19).distanceTo(pos(reel,0,0,-.19)))
      angle=Math.max(angle,spin(initial,reel))
      walking++
    }
  }
  assert(caught>93&&shared>3&&walking>134)
  assert(grip>.024&&tip>.024&&angle>.025)
  assert(maxArm<17*DEG,'glove angular step '+maxArm/DEG)
  assert(maxStep<.074,'spindle step '+maxStep)
})
