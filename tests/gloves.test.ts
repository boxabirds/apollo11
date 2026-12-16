import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {M,V,X,Y} from '../src/gpu/geometry.ts'
import dimensions from '../src/data/glove.json' with {type:'json'}
import {handMatrices,handBones,closeFingers} from '../src/world/glove.ts'
import {cuffChecklist} from '../src/world/cuffChecklist.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {limits} from '../src/flight/locomotion.ts'

function gloveMesh(name:string){
  const bytes=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  const verts=bytes.readUInt32LE(4),p=V(),q=V()
  return (curl:number,radius:number,shaftAxis?:ReturnType<typeof V>,k=1)=>{
    const marker=V(...dimensions.anchor)
    const shaft=shaftAxis&&{a:marker.clone().addScaledVector(shaftAxis,-.32),b:marker.clone().addScaledVector(shaftAxis,.26),r:radius}
    const transforms=handMatrices({k,glove:M(),wrist:M(),radius,curl,shaft})
    const hi=V(-1,-1,-1),lo=V(1,1,1),gap=Array<number>(5).fill(Infinity)
    for(let i=0;i<verts;i++){
      const start=16+24*i
      const code=bytes.readUInt16LE(start+20),bone=code>>11,w=(code&2047)/2048
      p.set(bytes.readFloatLE(start),bytes.readFloatLE(start+4),bytes.readFloatLE(start+8))
      q.copy(p)
      p.applyMatrix4(transforms[bone])
      if(w)p.lerp(q.applyMatrix4(transforms[bone+1]),w)
      hi.max(p)
      lo.min(p)
      if(bone<2)continue
      const id=(bone-2)>>2
      p.x*=-k
      p.sub(marker)
      const d=shaftAxis?p.addScaledVector(shaftAxis,-shaftAxis.dot(p)).length():Math.hypot(p.y,p.z)
      gap[id]=Math.min(gap[id],d-radius)
    }
    return {size:hi.sub(lo),gap}
  }
}

test('the five digits bracket the same physical handle on both compiled glove meshes',()=>{
  for(const name of ['glove','gripGlove']){
    const mesh=gloveMesh(name)
    for(const mm of [4,6,9,10.4,12,13.36,15.2,16,18,19,21]){
      // Test each digit's closest vertex in the shaft-normal plane.
      // This is the undeformed tool radius, including any handle wrap.
      for(const gap of mesh(1,mm*.001).gap)
        assert(Math.abs(gap)<.0018,[name,mm,gap].join(' '))
    }
    const open=mesh(0,.012),relaxed=mesh(.593,.012),shut=mesh(1,.012)
    assert(open.size.y>relaxed.size.y+.02&&relaxed.size.y>shut.size.y+.04)
    assert(Math.abs(relaxed.size.y-.318)<.005)
    assert(relaxed.size.x<.16)
    assert(Math.min(...open.gap)>.004)
  }
})

test('opposed thumb and all fingers close around the oblique 40 mm staff within the leather allowance',()=>{
  for(const name of ['glove','gripGlove']){
    const mesh=gloveMesh(name)
    for(const k of [1,-1])for(const sign of [1,-1]){
      for(const [y,z] of [[0,0],[-.138,.098],[.266,-.038],[-.198,-.008],[.198,.008],[-.241,-.023],[.116,.02]]){
        const axis=V(-k,y,z).normalize().multiplyScalar(sign)
        const {gap}=mesh(1,.020,axis,k)
        for(const d of gap)assert(d>-.002&&d<.003,[name,k,sign,y,z,d].join(' '))
      }
    }
  }
})

test('finger joints share endpoints through closure and the gauntlet stays on the forearm',()=>{
  for(let i=0;i<=60;i++){
    const curl=i/60
    for(const k of [-1,1]){
      const wrist=X(.42*curl),glove=Y(.61*k).multiply(X(-.32*curl))
      const a=V(-.25,-.043,.06).applyMatrix4(glove),b=V(.25,-.143,.072).applyMatrix4(glove)
      const matrices=handMatrices({k,glove,wrist,curl,radius:.0152,shaft:i%2?{a,b,r:.0152}:undefined})
      assert.equal(matrices.length,handBones)
      const up=V(0,1).transformDirection(matrices[0])
      up.x*=-k
      assert(up.transformDirection(glove).distanceTo(V(0,1).transformDirection(wrist))<1e-8)
      dimensions.fingers.forEach(({base,segments},id)=>{
        const joint=V(...base)
        for(let n=0;n<3;n++){
          const prev=matrices[2+id*4+n],next=matrices[3+id*4+n]
          assert(joint.clone().applyMatrix4(prev).distanceTo(joint.clone().applyMatrix4(next))<1e-8)
          const start=joint.clone().applyMatrix4(next)
          joint.y-=segments[n]
          assert(Math.abs(start.distanceTo(joint.clone().applyMatrix4(next))-segments[n])<1e-8)
        }
      })
    }
  }
  assert.equal(closeFingers(undefined,false,0),.593)
  assert(closeFingers(undefined,true,.68)<.1)
  assert.equal(closeFingers(undefined,true,1),1)
  for(const sheet of cuffChecklist){
    assert.equal(sheet.length,32*12)
    assert(sheet.every(v=>Number.isInteger(v)&&v>=0&&v<2**24))
  }
  assert.notDeepEqual(cuffChecklist[0],cuffChecklist[1])
})

test('wrist articulation preserves a handle contact through a rotating load',()=>{
  for(const k of [-1,1]){
    let prior:Skeleton|undefined
    for(let i=0;i<=360;i++){
      const t=i/60
      const contact=V(.263*k,1.166,.417)
      const axis=V(Math.cos(t),.246,Math.sin(t)).normalize()
      const prop=k<0?{right:contact,rightAxis:axis}:{left:contact,leftAxis:axis}
      const pose=solvePose(M(),{eva:true,step:0,move:0,...prop},t,prior,1/60)
      const hand=pose.limbs[k<0?0:1]
      const grip=V(...dimensions.anchor).applyMatrix4(hand.glove)
      assert(grip.distanceTo(contact)<.001)
      const angle=V(0,1).transformDirection(hand.glove).angleTo(V(0,1).transformDirection(hand.wrist))
      assert(angle<limits.wrist_flex[1]+.00001)
      if(prior){
        const last=prior.limbs[k<0?0:1]
        assert(V(1).transformDirection(last.glove).dot(V(1).transformDirection(hand.glove))>.94)
      }
      prior=pose
    }
  }
})
