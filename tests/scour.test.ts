import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import gear from '../src/data/spacecraft.json'
import {Mission} from '../src/flight/mission.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {unpackRehearsal} from '../src/flight/rehearsal.ts'
import {MOON,MOON_G} from '../src/flight/dynamics.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {lunarHeight} from '../src/flight/lunar.ts'
import {landingYaw} from '../src/flight/eagle.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {annuli,cumulative,dustAngle,plumeRadius,sourceAt,transport} from '../src/flight/erosion.ts'
import {bedView,jetAtBed,pulseLimit,radialBins,radialRange,recordPlume,returnProfile,
  ringWidth,settlingTime,type Pulse,type Scour} from '../src/flight/scour.ts'
import {contactWindow,drag,type Furrow} from '../src/flight/scuffs.ts'
import {Frame,M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {ScourTable} from '../src/gpu/scour.ts'
import {lowerStage,surfaceFrame} from '../src/world/lander.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(a:number,b:number,e=1e-6)=>assert(Math.abs(a-b)<=e,`${a} vs ${b} ± ${e}`)
const start=Mission.start('final','easy').s
function approach(initial:State,left=0,north=0,stop=-1){
  const m=new Mission('easy')
  m.s=structuredClone(initial)
  if(m.s.hold)m.act()
  const s=m.s,d=s.descent
  for(let i=0;i<17000&&s.phase==='final'&&d.h>stop;i++){
    m.step(1/60,d.h<26&&d.h>18?{...neutral(),x:left,z:north}:neutral())
    assert(!s.failure,s.failure)
  }
  return s
}
const parked=approach(start)
const away=approach(start,.7,-.45)
const sum=(p:Pulse[])=>p.reduce((m,q)=>m+q[4],0)
const craft=(s:State)=>{
  const {x,z,roll,tilt}=s.descent,y=lunarHeight(s)-(x*x+z*z)/(2*s.orbit.r)
  return M(x,y,z).multiply(Z(-x/MOON.radius)).multiply(X(z/MOON.radius))
    .multiply(Z(tilt*DEG)).multiply(X(roll*DEG)).multiply(Y(landingYaw))
}

test('bed source and rendered nozzle agree in the tilted frame away from the survey origin',()=>{
  const s=approach(start,.7,-.45,11)
  for(const tilt of [-23,0,19])for(const roll of [-11,0,17]){
    const m=craft(Object.assign(s,{descent:{...s.descent,tilt,roll}}))
    const q=sourceAt(V(0,.383,0).applyMatrix4(m),V(0,-1,0).transformDirection(m),s.telemetry.thrust,s.age)!
    const w=jetAtBed(s)!
    for(const key of ['x','z','height','mass','normal','radius'] as const)near(w[key],q[key],1e-8)
  }
  s.telemetry.thrust=0
  assert.equal(jetAtBed(s),undefined)
})

test('annular returns match independent integration over the release interval and slope cone',()=>{
  const pulse:Pulse=[0,0,3.2,12400,27.4,0,.37]
  const sizes=transport(pulse[2],pulse[3],pulse[4])!
  const radius=plumeRadius(pulse[2])
  const range=2*Math.tan(dustAngle)/MOON_G
  for(const age of [0,.15,.7,settlingTime,99]){
    const q=returnProfile(pulse,age)
    let e=0,d=0
    for(let i=0;i<radialBins;i++){
      const r=(i+1)*ringWidth,area=Math.PI*(2*i+1)*ringWidth**2
      assert(q.out[i*2]>=0&&q.out[i*2+1]>=0)
      e+=q.out[2*i]*area;d+=q.out[2*i+1]*area
      if(![6,17,37,61,130,335,radialBins-1].includes(i))continue
      let independent=0
      for(const shell of annuli){
        for(const size of sizes){
          const v=size.v*shell.speed
          const w=pulse[4]*shell.weight*size.fraction/cumulative(3)
          let fraction=0
          for(let j=0;j<128;j++){
            const release=radius*(shell.start+(j+.5)/128*(shell.end-shell.start))
            fraction+=clamp(Math.min(r-release,age*v)/(range*v*v))
          }
          independent+=w*fraction/128
        }
      }
      near(d,independent,3e-5)
    }
    near(q.eroded,e,1e-5);near(q.landed,d,1e-5)
    near(q.landed+q.far+q.aloft,pulse[4],1e-9)
    if(!age)near(q.aloft,pulse[4])
  }
  const local=returnProfile(pulse,settlingTime)
  near(local.landed,returnProfile(pulse,99).landed)
  near(settlingTime,Math.sqrt(range*radialRange))
})

test('the map follows real manual steering and records the last powered sample',()=>{
  assert.equal(parked.phase,'landed')
  assert.equal(away.phase,'landed')
  const h=parked.descent.scour!,w=away.descent.scour!
  // The recorded run spends a minute below 100 ft, where the former
  // straight descent took forty seconds and lifted 2,237 kg.
  near(sum(h.pulses),2966.74,3)
  assert(sum(w.pulses)<sum(h.pulses))
  // The stick now changes a held speed, so the same touch carries farther.
  assert(Math.hypot(away.descent.x,away.descent.z)>15)
  assert(h.pulses.at(-1)![5]+.51>h.elapsed)
  const table=new ScourTable(),field=bedView(parked,4)!
  assert(table.update(field))
  // The recorded run crosses the ground while it comes down, so its
  // releases no longer share one origin as a straight descent did.
  assert(table.params[4]>1&&table.params[4]<=128)
  const result=table.profiles.slice()
  assert(!table.update(bedView(parked,10)!))
  for(const phase of ['eva','return','rise'] as const){
    const state:State=JSON.parse(JSON.stringify(parked))
    state.phase=phase
    assert(table.update(bedView(state,0)!))
    assert.deepEqual(table.profiles,result)
  }
  const alt=bedView(away,10)!
  assert(table.update(alt))
  assert(table.params[4]>20)
  near(table.params[0],away.descent.x,.3)
  near(table.params[1],away.descent.z,.3)
  assert(table.profiles.every(v=>Number.isFinite(v)&&v>=0))
})

test('clock seeks, intervening reads and older snapshots retain the correct history',()=>{
  const archive=new FlightArchive([structuredClone(start)])
  function seek(time:number){
    const q=archive.seek(time,'easy','us',Infinity).next()
    assert(q.done)
    return q.value
  }
  const t=parked.time
  const before=seek(t-25.124)
  const middle=structuredClone(before.descent.scour!)
  const landed=seek(t+45)
  assert.equal(bedView(landed,0)?.at,landed.descent.scour!.elapsed+settlingTime)
  const tail=landed.descent.scour!
  assert(sum(tail.pulses)>sum(middle.pulses))
  assert.deepEqual(before.descent.scour,middle)
  tail.pulses[0][4]=1e6
  assert.equal(bedView(seek(t-70),1),undefined)
  assert.deepEqual(seek(t-25.124).descent.scour,middle)
  assert(sum(seek(t+60).descent.scour!.pulses)<3000)
  const legacy=structuredClone(away)
  Reflect.deleteProperty(legacy.descent,'scour')
  const inferred=bedView(legacy,1)!
  assert(inferred.history.pulses.length>55)
  near(inferred.history.pulses[0][0],away.descent.x)
  near(inferred.history.pulses[0][1],away.descent.z)
  assert(!Object.hasOwn(legacy.descent,'scour'))
  const resume=JSON.parse(JSON.stringify(before))
  assert.deepEqual(approach(resume).descent.scour,approach(before).descent.scour)
})

test('compressed rehearsals restore a shared read-only source before cloning playable states',()=>{
  const route={beds:[parked.descent.scour],prints:[],chapters:{},field:{},
    clock:[start,{...parked,descent:{...parked.descent,scour:0}},{...parked,time:parked.time+1,descent:{...parked.descent,scour:0}}]}
  const {clock}=unpackRehearsal(JSON.stringify(route))
  assert.equal(clock[1].descent.scour,clock[2].descent.scour)
  assert.deepEqual(clock[1].descent.scour,parked.descent.scour)
  assert.throws(()=>unpackRehearsal(JSON.stringify({...route,beds:[]})),/Missing landing record/)
})

test('a long translated hover keeps cumulative mass and first moments with bounded save size',()=>{
  const history:Scour={pulses:[],elapsed:0},plane=()=>0
  let mass=0,mx=0,mt=0
  for(let i=0;i<950;i++){
    history.elapsed+=.5
    const q=sourceAt({x:9*Math.sin(.03*i),y:9,z:5},{x:0,y:-1,z:0},12000,history.elapsed,plane)!
    recordPlume(history,q,.5)
    mass+=q.mass*.5;mx+=q.mass*.5*q.x;mt+=q.mass*.5*(history.elapsed-.25)
  }
  const p=history.pulses
  assert.equal(p.length,pulseLimit)
  near(sum(p),mass)
  near(p.reduce((q,e)=>q+e[0]*e[4],0),mx)
  near(p.reduce((q,e)=>q+e[5]*e[4],0),mt)
  const table=new ScourTable()
  table.update({history,at:history.elapsed})
  assert(table.params[4]<=128&&table.profiles.every(Number.isFinite))
})


test('the three actual probe tips cut their own tracks and all four pads seat at the chosen site',()=>{
  const m=new Mission('easy')
  m.s=approach(start,.7,-.45,3)
  const s=m.s,d=s.descent
  const frame=new Frame(new Map())
  let contacts=0,k=0
  frame.mode=3
  frame.draw=(name,matrix)=>{
    if(name!=='feeler')return
    const path=d.scour!.probes![k++]
    if(!path.active||s.phase!=='final')return
    const p=V(0,-gear.probeDrop,.054).applyMatrix4(matrix)
    near(p.y,ground(p.x,p.z),.006)
    const tip=path.lines.at(-1)!
    near(tip[2],p.x,1e-6);near(tip[3],p.z,1e-6)
    contacts++
  }
  for(let i=0;i<500&&s.phase==='final';i++){
    k=0
    lowerStage(frame,craft(s),2,d.h,false)
    assert.equal(k,3)
    m.step(1/60)
  }
  assert.equal(s.phase,'landed')
  assert(contacts>120)
  const marks=bedView(s,5)!
  frame.scour=marks
  k=0
  lowerStage(frame,surfaceFrame(d.x,d.floor,d.z),2,0,true,d.impact)
  assert.equal(marks.pads!.length,4)
  assert.equal(marks.tips!.length,3)
  for(const [x,z,r,h] of marks.pads!){
    near(Math.hypot(x-d.x,z-d.z),gear.socket[1],.16)
    assert(r>=.289&&r<=.469)
    near(h,d.impact!.sink-.002,.012)
  }
  const copy=structuredClone(marks.history.probes)
  contactWindow(frame.params,marks.history,marks)
  for(let i=0;i<3;i++){
    const a=176+24*i,j=frame.params[a+3]
    assert(j>=1&&j<=5)
    near(frame.params[a+4*j+2],marks.tips![i].x,1e-5)
    near(frame.params[a+4*j+3],marks.tips![i].z,1e-5)
  }
  assert.equal(frame.params[254],4)
  assert.deepEqual(marks.history.probes,copy)
  frame.reset()
  assert.equal(frame.scour,undefined)
  assert(frame.params.slice(160,260).every(v=>v===0))
})

test('the ground shader skips only points clear of every shoe, tip and drag mark',()=>{
  const params=new Float32Array(260)
  const marks:{probes:Furrow[]}={probes:[{active:false,lines:[[14,-2,18,3]]}]}
  contactWindow(params,marks,{pads:[[-4,-7,.41,.03]],tips:[{x:-3,y:0,z:11}]})
  const [west,south,east,north]=params.slice(248,252)
  // padHeight tests 230 mm past the lip. The furrow shading dies at 94 mm.
  assert(west<=-4.64&&south<=-7.64&&east>=18.094&&north>=11.094)
  assert(west>-5&&south>-8&&east<19&&north<12)
})

test('lifting a feeler leaves a gap in its furrow',()=>{
  const path:Furrow={active:false,lines:[]}
  for(let x=0;x<=1;x+=.05)drag(path,{x,y:0,z:.02*x*x})
  drag(path)
  for(let x=3;x<=4;x+=.05)drag(path,{x,y:0,z:.02*x*x})
  assert(path.lines.some(a=>a[2]<1.1))
  assert(path.lines.some(a=>a[0]>=3))
  assert(path.lines.every(a=>a[2]<1.1||a[0]>=3))
})
