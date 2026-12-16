// Run from the project root with node --import tsx scripts/audit-orbits.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {approachAt,transit} from '../src/flight/journey.ts'
import {Mission} from '../src/flight/mission.ts'
import {GET,moonAt,flightPath} from '../src/flight/transfer.ts'
import {groundTrack,subsolar} from '../src/flight/geography.ts'
import {lunarTrack,earthVisible,skyPositions,lunarHeight} from '../src/flight/lunar.ts'
import {elements,EARTH,MOON,speed} from '../src/flight/dynamics.ts'
import {PERFORMANCE,TLI_MASS,TLI_FINAL} from '../src/flight/saturn.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {earthView,lunarView} from '../src/world/celestial.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {burnPitch,predictBurn,powerStep} from '../src/flight/guidance.ts'

const raw=readFileSync('public/assets/world/tranquility.bin')
setTerrain(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const run=p=>Mission.start(p,'easy')
const f=new Frame(new Map())
const direction=({lat,lon})=>V(Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat))
function sample(s,lunar=false){
  const body=lunar?MOON:EARTH
  const fix=lunar?lunarTrack(s):groundTrack(s)
  const {time:t,orbit:o}=s
  const e=elements(body,o)
  const h=lunar?lunarHeight(s):o.r-body.radius
  f.reset()
  if(lunar)lunarView(f,s,false)
  else earthView(f,s)
  const moon=moonAt(t)
  return {
    displayHeightKm:h/1e3,
    get:t,altitudeKm:(o.r-body.radius)/1e3,speedMS:speed(o),flightPathDeg:flightPath(o),
    latDeg:fix.lat/DEG,lonDeg:fix.lon/DEG,
    solarAltitudeDeg:Math.asin(f.sun.y)/DEG,horizonDeg:-Math.acos(body.radius/(body.radius+h))/DEG,sunlit:f.light,
    earthVisible:lunar?earthVisible(s):undefined,
    periNmi:e.peri/1852,apoNmi:e.apo/1852,periodMin:e.period/60,c3Km2S2:e.c3/1e6,
    dynamicalRangeKm:Math.hypot(moon.x,moon.y,moon.z)/1e3,observedRangeKm:skyPositions(t).distance/1e3
  }
}

const park=run('park')
const projectedTrack=[]
let insertion
for(const t of [709.33,1185,1440,2625.2,4862.5,5715,7924.15,9856.18]){
  park.step(t-park.s.time)
  if(!insertion)insertion=sample(park.s)
  const q=groundTrack(park.s)
  const o=park.s.orbit,v=o.v*EARTH.radius/o.r
  const projected=v*Math.cos(q.hdg)
  const east=v*Math.sin(q.hdg)-EARTH.omega*EARTH.radius*Math.cos(q.lat)
  const estimate=Math.hypot(projected,east)
  park.step(1/60)
  const observed=direction(q).angleTo(direction(groundTrack(park.s)))*EARTH.radius*60
  projectedTrack.push({get:t,estimate,observed,percent:100*(observed/estimate-1)})
}

const tli=run('tli')
const ignition=sample(tli.s)
let dark,half,bright,overPacific
while(tli.s.phase==='tli'&&!tli.s.failure){
  tli.step(1/60)
  earthView(f,tli.s)
  if(!dark&&f.light>0)dark=tli.s.time
  if(!half&&f.light>=.5)half=tli.s.time
  if(!bright&&f.light===1)bright=tli.s.time
  if(!overPacific&&tli.s.time>=10130-1e-6)overPacific=sample(tli.s)
}
assert.equal(tli.s.phase,'separate')
const cutoff=sample(tli.s)
const tliDV=PERFORMANCE[4]*Math.log(TLI_MASS/TLI_FINAL)
const outward=run('outward')
outward.proceed()
outward.step(outward.pending)
const outboundCorrection=outward.s.mcc

const before=run('capture')
const arrival=sample(before.s,true)
const insertionDuration=before.s.burn.duration
const orbit=run('orbit')
const captured=sample(orbit.s,true)
orbit.proceed()
const crossings=[]
let signal=earthVisible(orbit.s),lit=!!captured.sunlit
for(let k=0;k<7600;k++){
  orbit.step(1)
  lunarView(f,orbit.s,false)
  if(signal!==earthVisible(orbit.s)||lit!==(f.light>=.5)){
    signal=earthVisible(orbit.s); lit=f.light>=.5
    crossings.push({get:orbit.s.time,earthVisible:signal,sunlit:lit})
  }
}
orbit.expedite()
const circularisation=sample(orbit.s,true)
const circularisationDuration=orbit.s.burn.duration
orbit.expedite()
const circular=sample(orbit.s,true)

const doi=run('doi')
const descentIgnition=sample(doi.s,true)
const b=doi.s.burn
const predictedCutoff=predictBurn(doi.s.orbit,b,doi.s.telemetry.mass)
const position={...doi.s.orbit}
let descentDV=0,mass=doi.s.telemetry.mass
for(let i=0;i<30*60;i++){
  const frame=powerStep(position,b,doi.s.telemetry.mass,i/60,1/60)
  descentDV+=frame.thrust/((mass+frame.mass)*.5*60)
  mass=frame.mass
}
const low=run('low')
const integrationDifferenceMS=Math.hypot(low.s.orbit.v-predictedCutoff.v,low.s.orbit.u-predictedCutoff.u)
const descentCutoff=sample(low.s,true)
let sunrise
while(low.s.time<GET.doi+250){
  low.step(.1)
  lunarView(f,low.s,false)
  if(f.light>=.5){sunrise=low.s.time;break}
}
assert(sunrise)
const pdi=sample(run('pdi').s,true)
const rise=run('rise')
const liftoff={get:rise.s.time,duration:rise.s.burn.duration,pitchAt23:burnPitch(rise.s.burn,23)}
const rv=run('rendezvous')
const rendezvous=sample(rv.s,true)
const burns=rv.s.encounter.pulses.map(q=>({get:q.begin,duration:q.end-q.begin,dvFps:q.dv/.3048,axis:q.axis}))
const dock=run('dock')
dock.proceed()
let contact
while(dock.s.phase==='dock'&&!dock.s.failure){
  dock.step(1/60)
  if(!contact&&dock.s.docking.contactAge>=0)contact=dock.s.time
}
assert.equal(dock.s.phase,'link')
const joined=sample(dock.s,true)
const depart=sample(run('depart').s,true)

let max=0,sum=0,n=0
for(let t=0;t<GET.sm;t+=120){
  const d=direction(subsolar(t)).angleTo(direction(skyPositions(t).terrestrialSun))/DEG
  sum+=d*d;n++;max=Math.max(max,d)
}
const solarErrorDeg={samples:n,max,rms:Math.sqrt(sum/n)}

const pacing={}
for(const phase of ['outward','inward']){
  const samples=[]
  const initial=run(phase)
  for(const hz of [15,24,30,50,60,90,120,144]){
    const q=new Mission('easy')
    q.s=structuredClone(initial.s)
    q.proceed()
    q.step(phase==='outward'?14:2.7)
    assert(q.travelling)
    let count=0,chartFrames=0,photoFrames=0,portFrames=0,tracking=0,entry=0,exit=0
    while(q.s.phase===phase&&count<40*hz){
      const current=transit(q.s)
      if(current.departure!==undefined)portFrames++
      else if(current.portrait!==undefined)photoFrames++
      else if(current.lookBack!==undefined)tracking++
      else if(phase==='inward'||q.s.time<approachAt){
        if(current.pull<1-1e-7)entry++
        else if(current.arrive>1e-7)exit++
        else chartFrames++
      }
      q.advance(1/hz,neutral());count++
    }
    assert.equal(q.s.phase,phase==='outward'?'loi':'service')
    samples.push({hz,departureSeconds:portFrames/hz,lookingBack:tracking/hz,portraitSeconds:photoFrames/hz,pullback:entry/hz,returnToShip:exit/hz,chartSeconds:chartFrames/hz,seconds:count/hz,arrival:q.s.time})
  }
  pacing[phase]=samples
}

console.log(JSON.stringify({
  insertion,projectedTrack,ignition,sunriseEarth:{begin:dark,half,end:bright},overPacific,cutoff,tliDV,
  outboundCorrection,arrival,insertionDuration,captured,crossings,circularisation,circularisationDuration,circular,
  descentIgnition,descentCutoff,descentDV,integrationDifferenceMS,sunriseMoon:sunrise,pdi,liftoff,rendezvous,burns,
  contact,joined,depart,solarErrorDeg,pacing
},(_,v)=>typeof v==='number'?+v.toFixed(6):v,2))

