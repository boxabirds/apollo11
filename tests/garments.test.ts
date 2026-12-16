import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Garment} from '../src/cloth/garment.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {X} from '../src/gpu/geometry.ts'

test('between solver ticks the thermal cover follows the pressure restraint without adding velocity',()=>{
  for(const part of ['arm','leg','coat'] as const){
    const a=new Garment(part,1),b=new Garment(part,1)
    const advance=(piece:Garment,step:number,dt:number)=>{
      const t=step/60,bend=(1-Math.cos(t*Math.PI))*.997
      const flex=part==='coat'?0:part==='arm'?-bend:bend
      const waist=part==='coat'?X(-.211*bend):undefined
      piece.update(flex,dt,MOON_G,.1*t,waist)
      const {p}=piece,g=piece['guide'],n=piece['normal']
      for(let j=0;j<p.length;j+=3){
        const gap=(p[j]-g[j])*n[j]+(p[j+1]-g[j+1])*n[j+1]+(p[j+2]-g[j+2])*n[j+2]
        assert(gap>-.000001,'thermal cover touched the guide at '+[part,step,j,gap])
      }
    }
    advance(a,0,1/60)
    advance(b,0,1/60)
    for(let j=1;j<50;j++){
      advance(a,j,1/60)
      advance(b,j-.5,1/120)
      advance(b,j,1/120)
      assert.equal(a.clock,b.clock)
      let peak=0
      for(let i=0;i<a.p.length;i++)peak=Math.max(peak,Math.abs(a.p[i]-b.p[i]))
      assert(peak<.00002,part+' fixed-tick mismatch '+peak)
    }
  }
})
