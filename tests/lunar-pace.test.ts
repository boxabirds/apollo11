// How fast the crew travels, against the Apollo 11 film and TV. The fastest
// Apollo 11 run measured is Aldrin's 1.04 m/s at 110:15:46 (Carr and McGee
// 2009, PLoS ONE 4:e6614, table S1, after Fordham 1970). Cadence stays in
// the Apollo 16 time and motion study's 35 to 52 strides a minute.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {stance} from '../src/flight/steps.ts'
import {setTerrain} from '../src/flight/terrain.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const apollo11Fastest=1.04,tolerance=.02
const fewestStrides=35,mostStrides=52
const hz=60,dt=1/hz,settle=6,span=8

function manual(run:boolean){
  const m=Mission.field('science','hard'),s=m.s,a=s.astronaut
  Object.assign(a,{x:14,z:13,dx:0,dz:0,heading:0,partnerX:30,partnerZ:30,partnerSpeed:0,
    feet:stance({x:14,z:13,yaw:0}),partnerFeet:stance({x:30,z:30,yaw:0}),step:0,partnerStep:0})
  const lands:number[]=[],was=[false,false]
  let x0=0,z0=0
  for(let n=0;n<(settle+span)*hz;n++){
    const t=n*dt
    m.step(dt,{...neutral(),yaw:Math.PI,z:-1,run})
    if(Math.abs(t-settle)<dt/2){x0=a.x;z0=a.z}
    a.feet!.pads.forEach((p,i)=>{if(t>settle&&was[i]&&!p.moving)lands.push(t);was[i]=p.moving})
  }
  const speed=Math.hypot(a.x-x0,a.z-z0)/span
  const gap=(lands.at(-1)!-lands[0])/(lands.length-1)
  return {speed,strides:30/gap}
}

test('a lope is no faster than the fastest Apollo 11 run, at an Apollo cadence',()=>{
  for(const run of [false,true]){
    const g=manual(run),label=JSON.stringify(g)
    assert(g.speed<=apollo11Fastest+tolerance,label)
    assert(g.strides>=fewestStrides&&g.strides<=mostStrides,label)
  }
})

test('the guided commander and the free pilot keep to Apollo 11 speeds',()=>{
  for(const start of ['science','flag'] as const){
    const m=Mission.field(start,'easy'),s=m.s,a=s.astronaut
    // Send the pilot well away from his post so that he walks back over open ground.
    const x=a.partnerX+14,z=a.partnerZ+12
    Object.assign(a,{partnerX:x,partnerZ:z,partnerSpeed:0,partnerFeet:stance({x,z,yaw:0})})
    let peak=0,px=x,pz=z
    for(let n=0;n<30*hz;n++){
      m.step(dt,neutral())
      const v=Math.hypot(a.partnerX-px,a.partnerZ-pz)/dt
      px=a.partnerX;pz=a.partnerZ;peak=Math.max(peak,v)
    }
    assert(peak<=apollo11Fastest+tolerance,start+' pilot '+peak)
  }
  // The commander's assisted walk to a distant job.
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  Object.assign(a,{x:a.x+16,z:a.z+9,dx:0,dz:0,feet:null})
  let peak=0
  for(let n=0;n<40*hz;n++){
    if(!a.move&&!a.work&&n%15===0)m.act()
    m.step(dt)
    if(!a.work)peak=Math.max(peak,Math.hypot(a.dx,a.dz))
  }
  assert(peak>.9&&peak<=apollo11Fastest+tolerance,'commander '+peak)
})
