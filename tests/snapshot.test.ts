import {test} from 'node:test'
import assert from 'node:assert/strict'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {Mission} from '../src/flight/mission.ts'
import {type Print} from '../src/flight/state.ts'

function state(n:number,branch=0){
  const {s}=new Mission('easy','gb')
  s.astronaut.prints=Array.from({length:n},(_,i):Print=>({
    x:Math.sin(i),z:branch+Math.cos(i),yaw:i*1.13778,time:i/1.83,crew:i%2,foot:2*(i%2)-1,impact:.184006,
    impression:i+1,contact:{kind:(['step','launch','landing','placement'] as const)[i%4],
      touch:i/1.83-.05,vx:i*.137797,vz:-.005384,down:.01,dx:.001009,dz:-.01991,
      sink:.0035,load:190.8,normalImpulse:Math.PI,shearImpulse:1.453,work:.37}
  }))
  return s
}
test('active and return visits retain all 16,384 original boot contacts without repeated copies',()=>{
  const value={s:state(8192),checkpoint:state(8170),origin:{s:state(8192,1),checkpoint:state(8192,1)},frozen:true}
  const packed=packSave(value)
  assert.equal(packed.sole64?.length,682)
  const stored=JSON.stringify(packed)
  assert(stored.length<4e6)
  assert.equal(value.s.astronaut.prints.length,8192)
  const next=unpackSave(JSON.parse(stored))
  assert.deepEqual(next,JSON.parse(JSON.stringify(value)))
  next.s.astronaut.prints[12].contact!.load=0
  assert(next.checkpoint.astronaut.prints[12].contact!.load>0)
  assert(next.origin!.s.astronaut.prints[12].contact!.load>0)
})
test('legacy, unsealed and extended records use plain JSON alongside settled footprints',()=>{
  const value={s:state(115),checkpoint:state(0)}
  const marks=value.s.astronaut.prints
  delete marks[0].contact
  delete marks[0].impression
  Object.assign(marks[95],{depression:.013})
  delete marks[109].impression
  const raw=JSON.stringify(value)
  assert.deepEqual(unpackSave(JSON.parse(raw)),JSON.parse(raw))
  const saved=packSave(value)
  assert.equal(saved.sole64?.length,2)
  assert.deepEqual(unpackSave(JSON.parse(JSON.stringify(saved))),JSON.parse(raw))
  saved.sole64![0]=''
  assert.throws(()=>unpackSave(saved),/Truncated/)
})
