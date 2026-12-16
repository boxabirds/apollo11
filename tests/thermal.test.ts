import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {entryOrbit,beginEntry,initShield,migrateEntry,updateMass} from '../src/flight/entry.ts'
import {aeroHeating,areas,conduct,faceLoss,initAvcoat,kineticRecession,penetration,
  referenceConvection,stations} from '../src/flight/entryThermal.ts'
import {LB} from '../src/flight/transfer.ts'
import type {State} from '../src/flight/state.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,y:number,tol=1e-8)=>assert(Math.abs(x-y)<=tol,x+' outside '+y+' ± '+tol)

test('Apollo 4 radiometer location checks the cold-wall law against the published trajectory',()=>{
  // TM X-58091 table I. GET 30040, density 31.3 µlbm/ft³, 32146 ft/s.
  const unit=1055.056/.3048**2
  const q=referenceConvection(31.3e-6*LB/.3048**3,32146*.3048)
  near(q*stations.wind.conv[2]/unit,214,3)
  near(q*stations.shoulder.conv[2]/unit,300,6)
  near(referenceConvection(.0001,10000)*1.12,1.136e6,300)
  near(referenceConvection(.0001,11000)/referenceConvection(.0001,10000),1.1**3.15)
})

test('kinetic and oxygen limits bound oxidation, including a hot surface in vacuum',()=>{
  const c=initAvcoat(),step=1/60,density=16*LB/.3048**3
  c.layers.fill(2500)
  c.maxima.fill(2500)
  c.virgin.fill(0)
  assert(kineticRecession(2500)>0)
  aeroHeating(c,0,10000,240,33)
  conduct(c,step)
  near(c.removed,0)
  near(c.ablated,0)
  assert(c.netFlux<0)
  aeroHeating(c,.0001,10000,240,33)
  assert(c.oxygenLimit>0&&c.oxygenLimit<density*kineticRecession(c.layers[0]))
  const supplied=c.oxygenLimit*step,emitted=c.emitted
  conduct(c,step)
  near(c.removed,supplied)
  near(c.ablated,supplied/density)
  near(c.netFlux*step,c.heat*step+5000*1055.056/LB*supplied-(c.emitted-emitted),1e-6)
  c.layers.fill(1280)
  const kinetic=kineticRecession(1280)
  aeroHeating(c,.0001,10000,240,33)
  assert(kinetic>0&&density*kinetic<c.oxygenLimit)
  const origin=c.ablated
  conduct(c,step)
  near(c.ablated-origin,step*kinetic)
  near(kineticRecession(1200),0)
})

test('off-axis shield columns integrate distinct histories and a spherical surface area',()=>{
  const sh=initShield()
  assert.equal(initShield().profile,null)
  beginEntry(entryOrbit(),sh)
  assert(sh.profile)
  const rc=4.694,r=77*.0254
  const surface=2*Math.PI*rc*(rc-Math.sqrt(rc**2-r**2))
  near(Object.values(areas).reduce((a,b)=>a+b,0),surface)
  for(const c of [sh,...Object.values(sh.profile)])c.pyrolysis=1
  near(faceLoss(sh),surface)
  sh.profile.yaw.removed=.5
  near(faceLoss(sh),surface+areas.yaw*.5)
  const s=Mission.start('splash','easy').s,h=s.heat
  const p=h.profile!
  for(const c of [h,...Object.values(p)]){
    assert(c.layers.length===49&&c.layers.every(t=>t>0&&Number.isFinite(t)))
    assert(c.coldLoad>c.energy&&c.coldPeak>c.peakFlux)
    assert(c.removed>0&&c.pyrolysis>c.removed)
    near(c.removed,c.ablated*16*LB/.3048**3,1e-8)
    // Moving-grid interpolation is first order in depth.
    near(c.pyrolysis/(16*LB/.3048**3),c.ablated+c.charDepth,.00005)
    assert(penetration(c)>c.ablated&&penetration(c)<.6*c.thickness)
  }
  assert(h.peakTemp>p.center.peakTemp&&p.center.peakTemp>p.yaw.peakTemp&&p.yaw.peakTemp>p.lee.peakTemp)
  assert(h.peakFlux>p.shoulder.peakFlux&&h.energy<p.shoulder.energy)
  assert(p.shoulder.ablated>h.ablated&&h.ablated>p.lee.ablated)
  near(h.peakTemp,2830,2)
  near(penetration(h)*1000,18.07,.05)
  near(faceLoss(h),61.03,.08)
})

test('mid-flight single-column checkpoints keep material loss and the original area calibration',()=>{
  const m=Mission.start('entry','easy')
  for(let i=0;i<65*60;i++)m.step(1/60)
  const s=JSON.parse(JSON.stringify(m.s)) as State
  const old=s.heat
  const saved={...old,vaporized:old.removed} as Record<string,unknown>
  for(const k of ['profile','removed','coldLoad','coldFlux','coldPeak','thickness','oxidation','oxygenLimit'])delete saved[k]
  s.heat=saved as unknown as State['heat']
  const never=()=>{throw Error('unexpected trajectory replay')}
  migrateEntry(s,never)
  assert.equal(s.heat.profile,null)
  near(s.heat.removed,old.removed)
  near(s.heat.elapsed,65)
  near(s.heat.layers[0],old.layers[0])
  near(faceLoss(s.heat),Math.PI*(77*.0254)**2*.61*(old.pyrolysis+old.removed))
  s.heat.cover=-1
  updateMass(s.heat)
  const before=s.heat.mass
  s.heat.cover=0
  updateMass(s.heat)
  near(before-s.heat.mass,168.60)
  s.heat.cover=-1
  m.s=s
  m.step(.5)
  assert(s.heat.removed>old.removed&&Number.isFinite(s.heat.mass))
})
