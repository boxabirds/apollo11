import test from 'node:test'
import assert from 'node:assert/strict'
import {M,V,X,Y,Z,child} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'
import {body} from '../src/flight/locomotion.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,[a,b].join(' '))
const position=(m:ReturnType<typeof M>)=>V().setFromMatrixPosition(m)
function valid(b:Skeleton){
  for(const l of b.limbs){
    const e=position(l.arm.lower),w=position(l.wrist),g=l.glove
    near(l.shoulder.distanceTo(e),body.humerus)
    near(e.distanceTo(w),body.forearm)
    near(position(g).distanceTo(w),0)
    near(g.determinant(),1)
    near(V(...glove.anchor).applyMatrix4(g).distanceTo(l.arm.end),0)
    const a=jointAngles(b.chest,l)
    assert(Math.cos(a.elevation)>=shoulderLimit(Math.sin(a.forward))-1e-7)
    assert(a.forward>=-47*DEG-1e-7&&a.outward>=-35*DEG-1e-7)
    for(const key of Object.keys(stops) as (keyof typeof stops)[]){
      const [lo,hi]=stops[key]
      assert(a[key]>=lo-1e-7&&a[key]<=hi+1e-7,[key,a[key]/DEG].join(' '))
    }
  }
}

test('signed anatomical angles survive chest roll, direction and reflection',()=>{
  const chest=Y(.781).multiply(Z(-.45)).multiply(X(.267)).setPosition(1,4,2)
  for(const k of [-1,1]){
    const upper=child(chest,k*.2,.531,0,0,-k*.687)
    const lower=child(upper,0,-body.humerus,0,-1.23)
    for(const roll of [-90,-63,0,48,75]){
      const g=child(lower,0,-body.forearm,0,-.395,-k*(90+roll)*DEG,k*.324)
      const a=jointAngles(chest,{k,arm:{upper,lower},glove:g})
      near(a.roll,roll*DEG)
      near(a.elbow,1.23)
      near(a.medial,.687)
      near(a.flexion,.395)
      near(a.radial,.324)
    }
  }
})

test('independent reaches around the shoulder stay bounded, including impossible markers',()=>{
  const root=M()
  for(let n=0;n<384;n++){
    const k=n%2?1:-1
    const phi=n*2.3777,alt=Math.asin(Math.sin(n*5.133)),d=.09+.657*(.5+.5*Math.cos(n*7.87))
    const dir=V(Math.cos(phi)*Math.cos(alt),Math.sin(alt),Math.sin(phi)*Math.cos(alt))
    const target=V(.21*k,1.371,.118).addScaledVector(dir,d)
    const axis=V(Math.sin(phi-.27),Math.cos(phi+.63),Math.cos(3*alt)).normalize()
    const aim=k<0?{right:target,rightAxis:axis}:{left:target,leftAxis:axis}
    valid(solvePose(root,{eva:true,move:0,step:0,...aim},n*.012))
  }
})

test('a moving pair of directed handles retains its two contact centres',()=>{
  let last:Skeleton|undefined
  for(let i=0;i<=180;i++){
    const t=i/60
    const h=1.15+.121*Math.sin(t*1.62)
    const right=V(-.263,h,.4),left=V(.263,h,.4)
    const rig=solvePose(M(),{eva:true,step:0,move:0,right,left,
      signedLeft:true,signedRight:true,leftAxis:V(-1),rightAxis:V(-1)},t,last,1/60)
    valid(rig)
    for(const [j,l] of rig.limbs.entries()){
      near(l.arm.end.distanceTo(j?left:right),0)
      assert(V(1).transformDirection(l.glove).x<-.71)
      if(last)assert(V(1).transformDirection(last.limbs[j].glove).dot(V(1).transformDirection(l.glove))>.96)
    }
    last=rig
  }
})

test('either hand can take an oblique bar overhand without rolling to the stop',()=>{
  for(const k of [-1,1])for(const y of [1.056,1.217,1.343]){
    let prior:Skeleton|undefined
    const q=V(k*.281,y,.391),axis=V(1,0,k*.35).normalize()
    for(let i=0;i<=114;i++){
      const w=Math.min(1,i/58)
      const aim=k<0?{right:q,rightAxis:axis,reachRight:w}:{left:q,leftAxis:axis,reachLeft:w}
      prior=solvePose(M(),{eva:true,move:0,step:0,...aim},i/60,prior,1/60)
      valid(prior)
      if(i<90)continue
      const limb=prior.limbs[k===-1?0:1]
      const up=V(0,0,1).transformDirection(limb.glove).y
      assert.ok(up<0,'palm up '+[k,y,up])
      near(limb.arm.end.distanceTo(q),0)
      assert.ok(Math.abs(V(1).transformDirection(limb.glove).dot(axis))>.96)
      assert.ok(jointAngles(prior.chest,limb).roll> -55*DEG)
    }
  }
})
