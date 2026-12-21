import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Frame,M,V,X,Y} from '../src/gpu/geometry.ts'
import {writeVisor,opticWords} from '../src/gpu/visorOptics.ts'

const lens=(f:Frame)=>{
  const p=new Float32Array(opticWords)
  writeVisor(f,p)
  return Array.from(p.slice(12))
}
test('the wearer sees the same visor from either suit after moving or turning',()=>{
  const f=new Frame(new Map())
  const at=(turn:number,lean:number)=>{
    const shell=f.visor=M(10*turn,1.42,-8).multiply(Y(turn)).multiply(X(-.32))
    f.cam.eye.copy(V(0,.179-.014*lean,.034+.082*lean).applyMatrix4(shell))
    f.cam.target.copy(V(.18,.1,1).applyMatrix4(shell))
    f.cam.build(1.55)
    return lens(f)
  }
  for(const lean of [0,.4,1]){
    const c=at(0,lean),p=at(2.8,lean)
    assert(c.every((v,i)=>Math.abs(v-p[i])<1e-6))
    assert.equal(c[3],1)
    assert(Math.abs(c[2]-(.013+.082*lean))<1e-6)
    const forward=V(...c.slice(12,15)),up=V(...c.slice(8,11)),right=V(...c.slice(4,7))
    assert(Math.abs(forward.length()-1)<1e-6&&Math.abs(up.length()-1)<1e-6&&Math.abs(right.length()-1)<1e-6)
    assert(forward.clone().cross(up).distanceTo(right)<1e-6)
    assert(forward.z>.9)
  }
})
test('the effect fades on the rim and clears before exterior, TV and subsequent frames',()=>{
  const f=new Frame(new Map()),p=new Float32Array(opticWords)
  f.visor=M()
  let weight=1,halfway=false
  for(let i=0;i<=250;i++){
    f.cam.eye.copy(V(0,.179,.034+i*.001))
    f.cam.target.set(0,.179,1)
    f.cam.build(.46)
    writeVisor(f,p)
    const q=p[15]
    assert(q>=0&&q<=weight&&weight-q<.043)
    if(q>.1&&q<.9)halfway=true
    weight=q
  }
  assert(halfway)
  assert.equal(weight,0)
  f.cam.eye.set(0,.179,.034)
  writeVisor(f,p)
  assert.equal(p[15],1)
  f.reset()
  writeVisor(f,p)
  assert.equal(p[15],0)
  assert.equal(f.visor,undefined)
})
