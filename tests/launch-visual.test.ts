import {earlyClimb} from '../src/world/launchCloud.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V,Y,Z} from '../src/gpu/geometry.ts'
import {discardPose,discarded} from '../src/world/discard.ts'
import {serviceAngle} from '../src/world/launcher.ts'
import {frameLaunch} from '../src/world/launchFrame.ts'
import {DEG} from '../src/flight/math.ts'

test('discarded components separate continuously and freeze identically on replay',()=>{
  const base=M(9,34.6,-3.5).multiply(Z(.43)).multiply(Y(Math.PI/2))
  for(const key of Object.keys(discarded) as Array<keyof typeof discarded>){
    const {pivot,visible}=discarded[key]
    const centre=V(0,pivot,0),inverse=base.clone().invert()
    const gap=(t:number)=>centre.clone().applyMatrix4(discardPose(base,key,t)).applyMatrix4(inverse).sub(centre)
    const atOne=gap(1)
    assert(discardPose(base,key,0).equals(base))
    assert(Math.abs(discardPose(base,key,.763).determinant()-1)<1e-10)
    const signed=key==='escape'?atOne.y:-atOne.y
    assert(key==='skirt'?signed>2&&signed<3.5:signed>4&&signed<14)
    assert(gap(.1).length()<.15)
    assert(gap(visible).length()>1500)
    let prev=gap(0)
    for(let n=1;n<=visible*60;n++){
      const v=gap(n/60)
      assert(v.distanceTo(prev)<5)
      if(key==='escape'){
        if(n<=240)assert(v.y>prev.y)
        if(n>450)assert(v.x>20)
      }else assert(v.y<prev.y)
      prev=v
    }
    assert(atOne.distanceTo(gap(1))===0)
  }
})
test('portrait tracking keeps both ends of the S-IVB inside the lens and leaves the wide shot alone',()=>{
  for(const aspect of [.42,.54,.78,.9,1.11,1.7]){
    const at=V(),eye=V(-.48,.444,.757).normalize().multiplyScalar(46)
    const base=Z(-87.265*DEG).multiply(Y(Math.PI/2)).multiply(M(0,-88.6,0))
    const before=eye.clone()
    frameLaunch(at,eye,base,699.54,48,aspect)
    if(aspect>1.45)assert(eye.equals(before)&&at.length()===0)
    const f=at.clone().sub(eye).normalize(),r=V().crossVectors(f,V(0,1,0)).normalize()
    const k=Math.tan(24*DEG)*Math.max(.78,aspect)
    for(const [y,radius] of [[68.81,1.02],[72.8,3.32],[86,3.32],[98.28,1.96],[101.74,.29]]){
      for(let i=0;i<36;i++){
        const a=i*Math.PI/18
        const p=V(radius*Math.cos(a),y,radius*Math.sin(a)).applyMatrix4(base).sub(eye)
        assert(Math.abs(p.dot(r)/(p.dot(f)*k))<.9)
      }
    }
  }
})


test('three launch service arms are already parked at T−10 and five follow first motion',()=>{
  const count=(t:number)=>Array.from({length:8},(_,i)=>serviceAngle(i,t)).filter(a=>a===0).length
  assert.equal(count(-9300),8)
  assert.equal(count(-31),7)
  assert.equal(count(-20),6)
  assert.equal(count(-10),5)
  assert.equal(count(.30),5)
  assert.equal(count(.63),0)
  for(let i=0;i<8;i++)assert.equal(serviceAngle(i,10),-84*DEG)
  assert(serviceAngle(3,4)<serviceAngle(7,4))
  // KSC-69PC-442: no arm reaches toward the rocket after about 20 m of climb.
  let clear=0
  while(earlyClimb(clear)<20)clear+=.01
  assert(clear>4.5&&clear<5,String(clear))
  for(let i=0;i<8;i++)assert.equal(serviceAngle(i,clear),-84*DEG,String(i))
  // Half way there every flight arm is already most of the way round.
  for(let i=3;i<8;i++)assert(serviceAngle(i,3)<-45*DEG,String(i))
})

