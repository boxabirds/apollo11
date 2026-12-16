import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engineMix,overload,cabinRumble} from '../src/sound/engineSound.ts'

const firstStage={stage:1,power:1,pressure:0}
const outside=(altitude:number|undefined,distance=155,realistic=true)=>engineMix(firstStage,{inside:false,distance,altitude,realistic})
test('an outside view loses the engine as the air thins and hears nothing in space or at the Moon',()=>{
  let last=2
  for(const km of [0,5,10,20,40,60]){const m=outside(km*1000);assert(m.path<last,String(km));last=m.path}
  for(const altitude of [110e3,190e3,undefined]){
    const m=outside(altitude)
    assert.equal(m.path,0);assert.equal(m.crackle,0);assert.equal(m.wind,0)
  }
  // Air rushing past cannot be heard from outside the atmosphere either.
  assert.equal(engineMix({stage:0,power:0,pressure:30000},{inside:false,distance:50,altitude:undefined,realistic:true}).wind,0)
})
test('the cabin keeps a low rumble through the structure, with or without air',()=>{
  const m=engineMix(firstStage,{inside:true,distance:0,altitude:undefined,realistic:true})
  assert.equal(m.path,cabinRumble);assert.equal(m.delay,0)
  assert(m.cutoff<250)
})
test('from farther away the engine is quieter, duller and later',()=>{
  const near=outside(0,60),pad=outside(0,155),far=outside(0,5000)
  assert(near.path>pad.path&&pad.path>far.path&&far.path>.05)
  assert(near.cutoff>pad.cutoff&&pad.cutoff>far.cutoff&&far.cutoff<600)
  assert(Math.abs(pad.delay-155/340)<1e-9)
  assert(near.crackle>pad.crackle*.9&&far.crackle===0)
})
test('switching the setting off keeps the engine audible everywhere at once',()=>{
  for(const altitude of [0,200e3,undefined]){
    const m=outside(altitude,5000,false)
    assert.equal(m.path,1);assert.equal(m.delay,0)
  }
})
test('the overload curve is smooth, lopsided and never exceeds full scale',()=>{
  const c=overload()
  assert(Math.abs(c[(c.length-1)/2])<1e-6)
  for(let i=1;i<c.length;i++)assert(c[i]>c[i-1])
  assert(Math.max(...c)<=1+1e-6&&Math.min(...c)>=-1-1e-6)
  assert(Math.abs(c[0]+c.at(-1)!)>.1)
})
