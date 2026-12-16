import test from 'node:test'
import assert from 'node:assert/strict'
import {Frame,M,V,Y,child} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {Garment} from '../src/cloth/garment.ts'
import {shapeSleeve,fitArmpit} from '../src/cloth/sleeve.ts'
import {fitSleeve} from '../src/world/glove.ts'

// Representative contact with the pilot's elbow bent during a deep
// strike. Reflect the same orientation and translation for either arm.
const reach=(k:number)=>child(M(),k*.225,.509,.083,-.25,-.32*k,.40*k)
const posed=(k:number)=>{
  const arm=new Garment('arm',k)
  arm.update(-.995,1/60,MOON_G,0)
  return arm
}

test('a loaded sleeve yields at the torso while the sewn cap and wrist bearing stay attached',()=>{
  const q=V()
  for(const k of [-1,1]){
    const upper=reach(k),arm=posed(k),view=arm.p.slice()
    fitSleeve({fabrics:view,texels:arm.w*arm.h} as Frame,arm,-.995)
    const original=view.slice()
    const overlap=()=>{
      let peak=0
      for(let i=arm.w*8*3;i<arm.w*15*3;i+=3){
        q.fromArray(view,i).applyMatrix4(upper)
        // Axial section through the actual rounded torso block.
        const x=Math.abs(q.x)-.118,z=Math.abs(q.z+.003)-.0515
        const outside=Math.hypot(Math.max(x,0),Math.max(z,0))
        peak=Math.max(peak,.119-Math.min(Math.max(x,z),0)-outside)
      }
      return peak
    }
    assert(overlap()>.019)
    const deepest=shapeSleeve(view,0,arm.w,arm.h,upper)
    assert(deepest>.03&&deepest<.061)
    assert(overlap()<.001,String(overlap()))
    for(let i=0;i<view.length;i++){
      assert(Number.isFinite(view[i]))
      if(i<arm.w*3*3||i>=arm.w*24*3)assert.equal(view[i],original[i])
    }
    const free=arm.p.slice()
    assert.equal(shapeSleeve(free,0,arm.w,arm.h,M(.535,.475,0)),0)
    assert.deepEqual(free,arm.p)
  }
})

test('the shadow and surface liner share a rigid local frame without feeding the correction into the solver',()=>{
  const arm=posed(1),rest=arm.p.slice(),f=new Frame(new Map())
  const chest=Y(.718).setPosition(8.434,-.834,5.382)
  const upper=chest.clone().multiply(reach(1))
  const first=4,start=14
  f.names[first]='arm'
  f.texels=start+arm.w*arm.h
  f.fabrics.fill(-555)
  f.fabrics.set(arm.p,start*3)
  const before=f.texels
  fitArmpit(f,first,arm,upper,chest)
  assert.equal(f.texels,before+4)
  assert.equal(f.instances[first*24+20],before+1)
  assert.equal(f.instances[first*24+21],0)
  assert.equal(f.fabrics[start*3-1],-555)
  assert.equal(f.fabrics[f.texels*3],-555)
  assert.deepEqual(arm.p,rest)
  const relative=reach(1).elements
  for(let col=0;col<4;col++)for(let row=0;row<3;row++)
    assert(Math.abs(relative[col*4+row]-f.fabrics[(before+col)*3+row])<1e-6)
})

test('moving through the contact boundary does not pop a sleeve vertex',()=>{
  const arm=posed(-1),m=reach(-1)
  let prev:Float32Array|undefined
  for(let j=0;j<100;j++){
    const p=arm.p.slice()
    m.elements[12]=-.31+j*.001
    shapeSleeve(p,0,arm.w,arm.h,m)
    if(prev)for(let i=0;i<p.length;i++)assert(Math.abs(p[i]-prev[i])<.0016)
    prev=p
  }
})
