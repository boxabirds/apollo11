import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Frame,M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {launchAir} from '../src/flight/launchAir.ts'
import {stageVfx,kerosene,hydrogen,plumeLight} from '../src/world/plumes.ts'
import {exhaust} from '../src/flight/launchExhaust.ts'
import {f1Exit,CECO1,OECO1} from '../src/flight/launchPropulsion.ts'

const root=M(14.21,56.3,12.6).multiply(X(.87)).multiply(Y(.51)).multiply(Z(-1.37))
const frame=new Frame(new Map())
function fire(t:number,p:number=101325){
  frame.reset()
  stageVfx(frame,root,t,p)
  return frame
}

test('booster density is registered to the same five outlets as the thrust history in any attitude',()=>{
  const f=fire(22)
  const u=f.params,axis=V().fromArray(f.jets,4)
  const x=V().fromArray(u,144),y=V().crossVectors(axis,x),centre=V().fromArray(u,140)
  const exits=[V(),x,y.clone().negate(),x.clone().negate(),y]
  assert.equal(f.jetCount,5)
  assert.equal(f.volumeCount,1)
  assert.equal(f.particles,0)
  assert(centre.distanceTo(V().applyMatrix4(root))<.00001)
  assert(Math.abs(u[152]**2*Math.PI-f1Exit)<.00001)
  assert(Math.abs(x.dot(axis))<.00001)
  for(let i=0;i<f.jetCount;i++){
    const k=i*16
    assert.equal(f.jets[k+11],kerosene)
    assert(V().fromArray(f.jets,k).distanceTo(centre.clone().addScaledVector(exits[4-i],u[143]))<.00001)
    assert.equal(f.jets[k+12],u[147+4-i])
  }
})

test('light follows staggered ignition, centre decay and outer cutoff, including low-power frames',()=>{
  const counts=new Set()
  for(const [a,b] of [[-4,-.2],[CECO1-.1,CECO1+1],[OECO1-.1,OECO1+.65]]){
    for(let t=a;t<b;t+=.005){
      const p=t<0?101325:310
      const f=fire(t,p),power=exhaust(t,p).power
      const count=power.filter(x=>x>=.002).length
      assert.equal(f.jetCount,count)
      assert.equal(f.volumeCount,Number(count>0))
      counts.add(count)
      if(!count){
        assert.equal(f.params[143],0)
        assert.equal(f.fire,0)
        continue
      }
      for(let i=0;i<5;i++)assert.equal(f.params[147+i],Math.fround(power[i]))
    }
  }
  assert.deepEqual(counts,new Set([0,1,2,3,4,5]))
  assert.equal(fire(138,330).params[147],0)
  assert.equal(frame.jetCount,4)
})

test('ambient attenuation and wake clear with altitude and with the change of stage',()=>{
  let slope=0,wake=2
  for(const p of [101325,50100,21700,4300,48,0]){
    const f=fire(73,p)
    assert(f.params[154]>slope&&(f.params[155]<wake||wake===0&&f.params[155]===0))
    slope=f.params[154]
    wake=f.params[155]
  }
  assert.equal(wake,0)
  const f=fire(258,0)
  assert(f.params.slice(140).every(x=>x===0))
  assert.equal(f.volumeCount,5)
  assert.equal(f.jets[11],hydrogen)
})

test('the stage still produces full thrust when its incandescent plume greys out',()=>{
  let last=Infinity
  for(let h=0;h<=60e3;h+=100){
    const p=launchAir(h).p
    const visible=plumeLight(p)
    assert(visible>=0&&visible<=1&&visible<=last)
    if(h<=27e3)assert.equal(visible,1)
    if(h>=40e3)assert.equal(visible,0)
    if(h>27e3&&h<40e3)assert(visible>0&&visible<1)
    last=visible
  }
  const p=launchAir(45e3).p
  const f=fire(138,p)
  assert.equal(f.params[156],0)
  assert(f.params[148]>.93&&f.fire<3)
  assert(exhaust(138,p).force.reduce((a,b)=>a+b,0)>30e6)
})
test('the base stays inside the pad trench then the camera can see a long free jet',()=>{
  const f=fire(.3)
  assert(Math.abs(f.params[158]-8.1)<1e-5)
  for(const h of [7,381,4096,10000,27300,36000,62000]){
    f.reset()
    f.altitude=h
    stageVfx(f,root,56,launchAir(h).p)
    const u=f.params
    assert(u[158]<=h+8.101)
    if(h>350)assert(u[158]>200)
    for(let z=0;z<=u[158];z+=1.23){
      const w=z*u[154]
      const occupied=u[143]+u[152]+Math.max(w/Math.hypot(1,w/u[157]),Math.min(.169*z,18*u[155]))
      assert(occupied<=u[159]+.0001)
      // The flame cone is now narrower than the smoke at the pad: the hull keeps the wider of the two.
      assert(occupied<=u[143]+u[152]+z*Math.max(u[154],.169)+.0001)
    }
  }
})
