import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,M,X,Y,Z,type Mesh} from '../src/gpu/geometry.ts'
import type {Hit} from '../src/gpu/picker.ts'
import {DEG} from '../src/flight/math.ts'
import {MOON} from '../src/flight/dynamics.ts'
import {lunarHeight} from '../src/flight/lunar.ts'
import {landingYaw} from '../src/flight/eagle.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {DustTrail} from '../src/world/approach.ts'
import {library,pickedPlace,search,topic} from '../src/learn/library.ts'
import {eagleReadings,ejectaReadings,thickestRing} from '../src/learn/ejecta.ts'

const plane=new Frame(new Map())
const hit=(kind:number,v:number):Hit=>({id:'',kind,index:-1,variant:0,
  local:[v,0,0],position:[v,0,0],u:.32,v:.61})

test('the inspection ray separates soil, jets, plasma and scuffs',()=>{
  for(const [radius,key] of [[.764,'descent-engine'],[.478,'ascent-engine'],[1.24,'sps'],[.037,'cm-jets'],
    [.093,'rcs'],[.101,'rcs'],[.113,'rcs'],[0,'plume']] as const){
    assert.equal(topic(hit(-104,Math.fround(radius)),plane),key)
  }
  for(const [k,key] of [[-102,'plume'],[-103,'plume'],[-105,'plasma'],[-106,'ejecta'],[-208,'dust']] as const){
    assert.equal(topic(hit(k,.9),plane),key)
  }
  assert.match(pickedPlace(hit(-106,Math.log(4)),plane)!,/25\.0%/)
  assert.equal(search('landing plume')[0],'ejecta')
  assert(library['descent-engine'].related?.includes('ejecta'))
  assert(library['ascent-engine'].related?.includes('ejecta'))
})

test('inspection uses the active nozzle, counts only airborne soil after cutoff and preserves flight',()=>{
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  const m=Mission.start('final','easy')
  const s=m.s,d=s.descent
  if(s.hold)m.act()
  for(let i=0;i<9000&&d.h>12.192;i++)m.step(1/60)
  assert(Math.abs(d.h-12.192)<.02)
  const {x,z}=d,y=lunarHeight(s)-(x*x+z*z)/(2*s.orbit.r)
  const frame=M(x,y,z).multiply(Z(-x/MOON.radius)).multiply(X(z/MOON.radius))
    .multiply(Z(d.tilt*DEG)).multiply(X(d.roll*DEG)).multiply(Y(landingYaw))
  const trail=new DustTrail(),view=new Frame(new Map())
  const before=structuredClone(s)
  trail.draw(view,s,frame,0)
  const q=view.erosion!
  const body=structuredClone(q)
  const ring=thickestRing(q)!
  // At 40 ft on the recorded run: 2.5 ft/s down and 3 ft/s forward, over
  // the level ground where the stereo model had the descent stage.
  assert(Math.abs(ring.radius-6.94)<.07)
  assert(Math.abs(ring.mass-.03493)<.0004)
  assert(Math.abs(ring.depth-.933)<.003)
  const equipment=eagleReadings(s,q),soil=ejectaReadings(q,s)
  const values=(rows:typeof soil)=>Object.fromEntries(rows.map(({label,value})=>[label,value]))
  for(const {slug} of [...equipment,...soil])assert(library[slug],slug)
  assert.equal(values(equipment)['Soil lifted'],values(soil)['Soil lifted'])
  assert.match(values(soil)['Mean launch speed'],/^13\.2\d m\/s$/)
  assert.match(values(soil)['Light through ring'],/^39\.\d%$/)
  assert.deepEqual(s,before)
  assert.deepEqual(q,body)
  s.phase='landed'
  const tail=values(ejectaReadings({...q,off:.15},s))
  assert.equal(tail['Soil lifted'],'0.00 kg/s')
  assert.equal(tail['Thrust'],'0.00 kN')
  assert.equal(tail['Since cutoff'],'0.15 s')
  assert(!('Mean launch speed' in tail))
  assert(!!tail['Light through ring'])
  assert.equal(thickestRing({...q,off:2}),undefined)
  assert(!('Light through ring' in values(ejectaReadings(undefined,s))))
})

test('a worker swap keeps the displayed terrain alive for guide selection until frame reset',()=>{
  const destroyed:string[]=[]
  const mock=(label:string)=>({destroy(){destroyed.push(label)}}) as Mesh
  const first=mock('first'),second=mock('second'),last=mock('last')
  const frame=new Frame(new Map([['terrain',first]]))
  frame.draw('terrain',M())
  frame.replaceMesh('terrain',second)
  frame.replaceMesh('terrain',last)
  frame.replaceMesh('terrain',last)
  assert.equal(frame.draws[0].mesh,first)
  assert.equal(frame.meshes.get('terrain'),last)
  assert.deepEqual(destroyed,[])
  frame.reset()
  assert.deepEqual(destroyed,['first','second'])
  frame.draw('terrain',M())
  assert.equal(frame.draws[0].mesh,last)
  frame.reset()
  assert.deepEqual(destroyed,['first','second'])
})

