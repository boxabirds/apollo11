import test from 'node:test'
import assert from 'node:assert/strict'
import {StaticSurface} from '../src/flight/staticSurface.ts'
import {discContact,sweepDisc} from '../src/flight/surfaceSweep.ts'
import {M,V,Y} from '../src/gpu/geometry.ts'

const near=(a:number,b:number,e=.000002)=>assert(Math.abs(a-b)<e,a+' vs '+b)
const slab={vertices:[V(-1,0,-1),V(-1,0,1),V(1,0,1),V(1,0,-1)],index:[0,1,2,0,2,3]}
const all=()=>true

test('a long sweep catches a thin wall and preserves tangential travel',()=>{
  const site=new StaticSurface(()=>0)
  const wall=site.add({matrix:M(3,.61,0).scale(V(.0001,1,2))},slab)
  site.add({matrix:M(7,.05,0)},slab)
  const d=sweepDisc(site,-5,-1,12,2,.25,all)
  near(d.x,8-.0001-.25);near(d.z,2)
  assert(d.blocked)
  near(discContact(wall,-5+d.x,-1+d.z,.25).gap,0)
  const clear=sweepDisc(site,-5,-1,12,2,.25,s=>s.top>.8)
  assert.deepEqual(clear,{x:12,z:2,blocked:false})
  const end=sweepDisc(site,-5,-1,12,2,.25,all,false)
  near(end.x,d.x);near(end.z,2*end.x/12)
})

test('capsule ends are rounded and independent of object orientation',()=>{
  const site=new StaticSurface(()=>0)
  const block=site.add({matrix:Y(.791)},slab)
  const p=V(2,0,2).applyMatrix4(block.matrix)
  const d=sweepDisc(site,p.x,p.z,-p.x,-p.z,.33,all)
  near(discContact(block,p.x+d.x,p.z+d.z,.33).gap,0)
  near(Math.hypot(p.x+d.x,p.z+d.z),Math.SQRT2+.33)
  const flat=new StaticSurface(()=>0)
  flat.add({matrix:M()},slab)
  // The path enters the *square* expanded bounds without touching
  // the true rounded corner.
  assert.equal(sweepDisc(flat,1.24,1.25,.009,-.031,.25,all).blocked,false)
})

test('at a corner the walker can stop, turn and leave without chatter',()=>{
  const site=new StaticSurface(()=>0)
  site.add({matrix:M(1,0,0).scale(V(.03,1,3))},slab)
  site.add({matrix:M(0,0,1).scale(V(3,1,.03))},slab)
  const d=sweepDisc(site,-1,-.4,4,3,.31,all)
  const x=-1+d.x,z=-.4+d.z
  near(x,.66);near(z,.66)
  for(let i=0;i<111;i++){
    const q=sweepDisc(site,x,z,.02,.02,.31,all)
    near(Math.hypot(q.x,q.z),0,.000003)
  }
  const away=sweepDisc(site,x,z,-.07,-.06,.31,all)
  assert.deepEqual(away,{x:-.07,z:-.06,blocked:false})
})

test('a saved overlap may move out or sideways, never into a deeper overlap',()=>{
  const site=new StaticSurface(()=>0)
  const wall=site.add({matrix:M()},slab)
  for(const x of [.93,1,1.08]){
    near(discContact(wall,x,0,.21).gap,x-1.21)
    const inward=sweepDisc(site,x,0,-.03,.04,.21,all)
    near(inward.x,0);near(inward.z,.04)
    const escape=sweepDisc(site,x,0,.35,.04,.21,all)
    near(escape.x,.35);near(escape.z,.04)
  }
})


test('oblique approaches against a rotated projection agree with an independent distance test',()=>{
  const site=new StaticSurface(()=>0)
  for(const angle of [0,.178,.7921,1.571]){
    const m=M(13,.34,-21).multiply(Y(angle)).scale(V(1,1,.5))
    const block=site.add({matrix:m},slab)
    const cs=Math.cos(angle),sn=Math.sin(angle)
    const gap=(x:number,z:number)=>{
      const a=Math.max(0,Math.abs(cs*x-sn*z)-1),b=Math.max(0,Math.abs(sn*x+cs*z)-.5)
      return Math.hypot(a,b)-.217
    }
    for(let j=0;j<166;j++){
      const x=1.71*Math.sin(j),z=1.71*Math.cos(j)
      const dx=-1.4*x+2.5*Math.sin(2.91*j),dz=-1.4*z+2.5*Math.cos(1.756*j)
      const d=sweepDisc(site,13+x,-21+z,dx,dz,.217,s=>s===block)
      assert(gap(x+d.x,z+d.z)>=-1e-7)
      const line=sweepDisc(site,13+x,-21+z,dx,dz,.217,s=>s===block,false)
      if(line.blocked)near(gap(x+line.x,z+line.z),0)
      for(let k=0;k<=64;k++)assert(gap(x+line.x*k/64,z+line.z*k/64)>=-1e-7)
    }
  }
})

