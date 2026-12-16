import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Frame,V} from '../src/gpu/geometry.ts'
import {handMatrices,handBones} from '../src/world/glove.ts'
import {gaugeHand,Hardware,hardwareFor,indexAngles} from '../src/learn/hardware.ts'
import shape from '../src/data/glove.json' with {type:'json'}

test('the middle hinge takes more of the bend round the wider test bar',()=>{
  const thin=indexAngles(1,21),wide=indexAngles(1,40)
  assert(thin[0]>wide[0]&&thin[1]<wide[1]&&thin[2]>wide[2])
  for(let d=10;d<=40;d+=.5){
    const last=indexAngles(0,d)
    for(let j=1;j<=100;j++){
      const angles=indexAngles(j/100,d)
      angles.forEach((theta,i)=>{
        assert(theta>=0&&theta<=[94,83,63][i]+1e-6)
        assert(Math.abs(theta-last[i])<4,`Bar ${d}, closure ${j}, joint ${i}, angle ${theta} after ${last[i]}`)
        last[i]=theta
      })
    }
  }
})

test('the rendered glove wraps the gauge within the fingertip allowance',()=>{
  const mesh=gunzipSync(readFileSync('public/assets/models/glove.mesh'))
  const p=V(),q=V(),anchor=V(...shape.anchor)
  for(const d of [10,20.8,30.4,40]){
    for(const curl of [0,.25,.5,.6,.72,.8,.9,.95,1]){
      const hand=gaugeHand(curl,d)
      const transforms=handMatrices(hand)
      assert.equal(transforms.length,handBones)
      const gap=Array<number>(6).fill(Infinity)
      for(let j=0;j<mesh.readUInt32LE(4);j++){
        const start=16+24*j,code=mesh.readUInt16LE(start+20)
        const bone=code>>11,w=(code&2047)/2048
        p.set(mesh.readFloatLE(start),mesh.readFloatLE(start+4),mesh.readFloatLE(start+8))
        q.copy(p)
        p.applyMatrix4(transforms[bone])
        if(w)p.lerp(q.applyMatrix4(transforms[bone+1]),w)
        p.sub(anchor)
        const id=bone<2?5:(bone-2)>>2
        gap[id]=Math.min(gap[id],Math.hypot(p.y,p.z)-hand.radius)
      }
      assert(gap[5]>0,'bar through palm')
      for(const finger of gap.slice(0,5)){
        assert(finger>-.0015)
        if(curl===1)assert(finger<.002)
      }
    }
  }
})

test('inspection targets, grip bar, sleeve card and camera share a local frame',()=>{
  for(const slug of ['glove','grip-test','helmet','overshoe']){
    const rig=new Hardware(...hardwareFor(slug))
    for(const [i,shot] of rig.shots.entries()){
      const f=new Frame(new Map())
      const ids:string[]=[]
      f.draw=(id,t)=>{
        assert(typeof id==='string')
        ids.push(id)
        if(id==='gripGauge'){
          assert(V().setFromMatrixPosition(t).distanceTo(V(...shape.anchor))<1e-7)
          assert(Math.abs(V().setFromMatrixScale(t).y*.03-.001*rig.diameter)<1e-7)
        }
      }
      rig.setView(i,false);rig.draw(f,1.55)
      assert(ids.includes(rig.model))
      const {x,y}=f.cam.ndc(V(shot.x??0,shot.y,shot.z))
      assert(Math.hypot(x,y)<1e-6)
      if(shot.name==='Card'){
        assert(f.cam.up.z<-.995&&f.cam.right.y<-.995)
        assert(f.texels>4*handBones)
      }
      if(rig.model==='glove')assert(ids.includes('gripGauge'))
    }
  }
})
