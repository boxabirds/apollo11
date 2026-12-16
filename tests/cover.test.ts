import test from 'node:test'
import assert from 'node:assert/strict'
import {thighPocket} from '../src/world/thighPocket.ts'
import {PocketBinding} from '../src/cloth/pocketBinding.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {thermalPattern,seat,armRows,legRows,columns,arches} from '../src/cloth/suitPattern.ts'
import {type CoverRig} from '../src/cloth/coverShape.ts'
import {Frame,M,V,X,child} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {body} from '../src/flight/locomotion.ts'

const pattern=thermalPattern()
function reaching(t:number):CoverRig{
  const r=.5-.5*Math.cos(t*Math.PI)
  const chest=M(.3*t,.304,-.241).multiply(X(.21*r))
  const pelvis=chest.clone().multiply(X(.34*r))
  const limbs=[-1,1].map(k=>({
    arm:{upper:child(chest,k*.211,.469,-.012,-r*.68,0,k*.32),flex:-.54-1.53*r},
    leg:{upper:child(pelvis,k*body.hip,0,0,-(.63+.44*k)*r,0,k*.15),flex:.16+1.46*r}
  }))
  return {chest,pelvis,limbs}
}

test('one connected, consistently wound surface has only neck, two ankles and two wrist openings',()=>{
  const {indices:f,uv,edge,limb,coat}=pattern
  const links=Array.from(uv,()=>new Set<number>())
  for(let j=0;j<f.length;j+=3)for(let k=0;k<3;k++){
    const a=f[j+k],b=f[j+(k+1)%3]
    assert.notEqual(a,b)
    assert(!links[a].has(b),'same oriented edge used twice')
    links[a].add(b)
  }
  const graph=new Set([0])
  for(const id of graph)for(const neighbor of links[id])graph.add(neighbor)
  assert.equal(graph.size,uv.length)
  const rim=new Map<number,number>()
  let edges=0
  for(const [a,list] of links.entries())for(const b of list){
    if(!links[b].has(a)){
      assert(!rim.has(a),'branching boundary')
      rim.set(a,b)
    }
    if(!links[b].has(a)||a<b)edges++
  }
  assert.equal(edges,edge.length/2)
  assert.equal(uv.length-edges+f.length/3,2-5)
  const loops=[coat[0],...limb.flatMap(({arm,leg})=>[arm[armRows],leg[legRows]])]
  for(const boundary of loops){
    const open=new Set(boundary)
    let a=boundary[0]
    do{
      assert(open.delete(a))
      const b=rim.get(a)!
      assert(rim.delete(a))
      a=b
    }while(a!==boundary[0])
    assert.equal(open.size,0)
  }
  assert.equal(rim.size,0)
})

test('both sleeves, both hip gores and both sides of the fork are actually sewn into the cloth graph',()=>{
  const {coat,limb,saddle}=pattern
  const trunk=new Set(coat.flat())
  const hem=new Set(coat[seat])
  assert.equal(hem.size,columns)
  assert.equal(saddle.length,arches+1)
  for(const {arm,leg} of limb){
    assert.equal(new Set(arm[0]).size,36)
    assert(arm[0].every(a=>a>=0&&trunk.has(a)))
    assert(saddle.every(a=>leg[0].includes(a)))
    assert.equal(leg[0].filter(a=>hem.has(a)).length,columns/2+1)
  }
  assert.deepEqual(new Set(limb[0].leg[0].filter(a=>limb[1].leg[0].includes(a))),new Set(saddle))
})

test('every GPU seam copy has the original vertex address and the same four normal samples including IDs above 4095',()=>{
  const shell=new PressureCover(),{vertices:v,triangles}=shell.atlas()
  const {indices,neighbors}=shell.pattern
  assert.equal(indices.length,triangles.length)
  assert(shell.w>4096&&shell.w<8192)
  let panel=-1
  const count=new Set<number>()
  for(const [j,index] of triangles.entries()){
    const a=v.f[6*index],b=v.f[6*index+1],c=v.f[6*index+2],id=c>>8
    assert.equal(id,indices[j])
    assert.equal(v.bytes[index*24+19],17)
    const taps=[(a&4095)|((c&1)<<12),(a>>12)|((c&2)<<11),(b&4095)|((c&4)<<10),(b>>12)|((c&8)<<9)]
    for(let i=0;i<4;i++)assert.equal(taps[i],neighbors[4*id+i])
    if(j%3===0)panel=(c>>4)&15
    assert.equal((c>>4)&15,panel)
    assert(panel>=0&&panel<5)
    count.add(id)
  }
  assert.equal(count.size,shell.w)
  assert(v.bytes.length/24>count.size)
})

test('pressure collar, both glove bearings and both ankles retain the same binding in a deep bend',()=>{
  const shell=new PressureCover(),point=V()
  for(let j=0;j<=12;j++){
    const pose=reaching(j/12)
    shell.update(pose,true,1/60,MOON_G)
    for(const id of pattern.coat[0]){
      point.fromArray(shell.p,3*id)
      assert(point.y<.5975&&point.y>.588&&Math.hypot(point.x,point.z)<.151)
    }
    pattern.limb.forEach(({arm,leg},i)=>{
      const elbow=pose.limbs[i].arm
      const wrist=elbow.upper.clone().multiply(M(0,-body.humerus,0)).multiply(X(elbow.flex)).multiply(M(0,-body.forearm,0))
      const local=wrist.invert().multiply(pose.chest)
      for(const id of arm[armRows]){
        point.fromArray(shell.p,3*id).applyMatrix4(local)
        assert(Math.abs(point.y)<1e-6)
        assert(Math.abs(Math.hypot(point.x,point.z)-.0545)<1e-6)
      }
      for(const id of [...arm[armRows],...leg[legRows]])for(let k=3*id;k<3*id+3;k++)assert.equal(shell.p[k],shell.support[k])
    })
  }
})

test('the cover advances at 60 Hz between solver ticks, stays fixed on pause and sheds stale motion on seeking',()=>{
  const a=new PressureCover(),b=new PressureCover()
  let drift=0,spacing=0
  for(let i=0;i<=60;i++){
    const r=reaching(i/60)
    a.update(r,true,1/60,MOON_G)
    if(i)b.update(reaching((i-.5)/60),true,1/120,MOON_G)
    b.update(r,true,i?1/120:1/60,MOON_G)
    for(let j=0;j<a.p.length;j+=3){
      for(let k=j;k<j+3;k++)drift=Math.max(drift,Math.abs(a.p[k]-b.p[k]))
      const x=a.p[j]-a.support[j],y=a.p[j+1]-a.support[j+1],z=a.p[j+2]-a.support[j+2]
      spacing=Math.max(spacing,Math.hypot(x,y,z))
    }
    const shown=a.p.slice()
    a.update(r,true,0,MOON_G)
    assert.deepEqual(a.p,shown)
  }
  assert(drift<1e-6,String(drift))
  assert(spacing>.002&&spacing<.014,String(spacing))
  const c=new PressureCover(),pose=reaching(.25)
  a.update(pose,true,-.2,MOON_G)
  c.update(pose,true,0,MOON_G)
  assert.deepEqual(a.p,c.p)
})

test('gravity and acceleration change the cloth, while a rigid world translation leaves all material neighbours unchanged',()=>{
  const a=new PressureCover(),b=new PressureCover(),c=new PressureCover()
  const offset=M(-19,2.03,-16)
  let delta=0,maxShift=0
  for(let i=0;i<10;i++){
    const pose=reaching(i/20)
    a.update(pose,true,1/60,0)
    b.update(pose,true,1/60,MOON_G)
    for(const part of [pose.chest,pose.pelvis,...pose.limbs.flatMap(v=>[v.arm.upper,v.leg.upper])])part.premultiply(offset)
    c.update(pose,true,1/60,MOON_G)
    for(let k=0;k<a.p.length;k++){
      delta=Math.max(delta,Math.abs(a.p[k]-b.p[k]))
      maxShift=Math.max(maxShift,Math.abs(b.p[k]-c.p[k]))
    }
  }
  assert(delta>.00017&&delta<.01,String(delta))
  assert(maxShift<.000001,String(maxShift))
})


test('the folded gusset joins the actual cargo tapes and moving thigh without entering the pocket',()=>{
  const frame=new Frame(new Map()),cover=new PressureCover(),bridge=new PocketBinding()
  const q=V(),v=V()
  for(let n=0;n<=46;n++){
    const rig=reaching(n/46)
    const {pocket}=thighPocket(frame,rig.limbs[1].leg.upper,2,false)
    cover.update(rig,true,1/60,MOON_G)
    bridge.update(cover.p,rig.chest,pocket,1/60,MOON_G)
    assert(bridge.p.every(Number.isFinite))
    for(const [i,{id,x,y,z}] of bridge.path.entries()){
      q.fromArray(bridge.p,3*i).applyMatrix4(pocket)
      v.fromArray(cover.p,3*id).applyMatrix4(rig.chest)
      assert(q.distanceTo(v)<1e-6)
      q.fromArray(bridge.p,3*(bridge.n-bridge.w+i))
      assert(q.distanceTo(v.set(x,y,z))<1e-6)
    }
    for(let i=bridge.w;i<bridge.n-bridge.w;i++)assert(bridge.p[3*i]<=-.06599)
    const local=pocket.clone().invert().multiply(rig.chest)
    for(const ring of pattern.limb[1].leg)for(const id of ring){
      q.fromArray(cover.p,3*id).applyMatrix4(local)
      if(Math.abs(q.y)<.128&&Math.abs(q.z)<.096)assert(q.x<=-.06599,q.toArray().join(','))
    }
  }
})

test('a settled cabin suit wakes when either leg or elbow moves',()=>{
  const cover=new PressureCover(),rig=reaching(.17)
  for(let i=0;i<64;i++)cover.update(rig,false,1/60,0)
  const prior=cover.p.slice()
  cover.update(rig,false,1/60,0)
  assert.deepEqual(cover.p,prior)
  rig.limbs[0].leg.flex+=.33
  rig.limbs[1].arm.flex-=.19
  cover.update(rig,false,1/60,0)
  for(const id of [pattern.limb[0].leg[legRows][0],pattern.limb[1].arm[armRows][0]]){
    assert(V().fromArray(cover.p,3*id).distanceTo(V().fromArray(prior,3*id))>.03)
  }
})
