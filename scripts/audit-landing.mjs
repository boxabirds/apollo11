// Run with node --import tsx scripts/audit-landing.mjs from the repository root.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {GET, LB} from '../src/flight/transfer.ts'
import {MOON,MOON_G,elements,speed} from '../src/flight/dynamics.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {DPS,APS} from '../src/flight/eagle.ts'
import {setTerrain,footprint} from '../src/flight/terrain.ts'
import {lunarTrack,lunarHeight} from '../src/flight/lunar.ts'
import {lmReadings} from '../src/world/lmCabin.ts'

const bytes=readFileSync('public/assets/world/tranquility.bin')
setTerrain(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const ft=.3048
const unpack=(s)=>{
  const {orbit:o,descent:d,telemetry:e}=s,coord=lunarTrack(s)
  return {
    get:s.time,phase:s.phase,secondsSincePDI:s.time-GET.pdi,heightFt:lunarHeight(s)/ft,
    speedFps:speed(o)/ft,radialFps:o.u/ft,angleDegrees:Math.atan2(o.u,o.v)/DEG,
    groundLongitude:coord.lon/DEG,groundLatitude:coord.lat/DEG,
    remainingLb:e.prop/LB,massLb:e.mass/LB,rcsLb:s.rcs/LB,
    thrustN:e.thrust,tilt:d.tilt,pitch:e.pitch,rangeM:d.x,clearanceM:d.h
  }
}

// Independent check of the differential equations. The flight solver
// uses polar states and midpoint updates. This reference uses Cartesian
// position and velocity, RK4 and the same actual held engine commands.
function propagate(y,dt,mass0,mass1,thrust,pitch){
  const cr=Math.sin(pitch*DEG),ct=Math.cos(pitch*DEG)
  function rates([x,z,u,w],mass){
    const r=Math.hypot(x,z)
    const a=thrust/mass
    const radial=(a*cr-MOON.mu/(r*r))/r,tangent=a*ct/r
    return [u,w,x*radial-z*tangent,z*radial+x*tangent]
  }
  const inc=(d,h)=>y.map((b,i)=>b+h*d[i])
  const mid=.5*(mass0+mass1)
  const a=rates(y,mass0),b=rates(inc(a,dt*.5),mid),c=rates(inc(b,dt*.5),mid),d=rates(inc(c,dt),mass1)
  return y.map((b0,i)=>b0+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6)
}

function descent(hz,level='easy'){
  const m=Mission.start('doi',level),s=m.s,e=s.telemetry,o=s.orbit
  const duration=1/hz,orbitStart=unpack(s)
  const burn=s.burn
  let doiDV=0
  while(s.phase==='doi'&&!s.failure){
    const t=s.time,mass=e.mass,prop=e.prop
    m.step(duration)
    doiDV+=(prop-e.prop)*G0*burn.isp*2/(mass+e.mass)
    assert(s.time>t)
  }
  const doi={start:orbitStart,end:unpack(s),throttleUpS:burn.turnover,deltaV:doiDV}
  m.expedite()
  assert.equal(s.phase,'pdi')
  const ignition=unpack(s),start=o.theta
  m.proceed()
  let y=[o.r,0,o.u,o.v]
  let dv=0,high,low,probe,peakR=0,peakV=0
  const commands=[]
  let nextCommand=0
  while(s.phase!=='landed'&&!s.failure&&s.time<GET.pdi+1100){
    if(s.hold)m.proceed()
    const p=s.phase,t=s.time,mass=e.mass,prop=e.prop
    m.step(duration)
    const dt=s.time-t
    const thrust=(prop-e.prop)*G0*DPS.isp/dt
    dv+=thrust*dt*2/(mass+e.mass)
    if(p!=='final'){
      // The cabin pitch scale counts up from the retrograde horizon.
      y=propagate(y,dt,mass,e.mass,thrust,180-e.pitch)
      const c=Math.cos(o.theta-start),a=Math.sin(o.theta-start)
      peakR=Math.max(peakR,Math.hypot(y[0]-c*o.r,y[1]-a*o.r))
      peakV=Math.max(peakV,Math.hypot(y[2]-c*o.u+a*o.v,y[3]-a*o.u-c*o.v))
    }
    if(s.phase!==p&&s.phase==='approach')high=unpack(s)
    if(s.phase!==p&&s.phase==='final')low=unpack(s)
    if(s.phase==='final'&&s.descent.h<4&&!probe&&lmReadings(s).contact)probe=unpack(s)
    if(s.time-GET.pdi>=nextCommand){
      commands.push({elapsed:s.time-GET.pdi,throttle:s.descent.throttle,altitudeFt:s.descent.h/ft,sinkFps:-o.u/ft})
      nextCommand+=60
    }
    assert(dt>0)
  }
  assert.equal(s.phase,'landed',s.failure)
  const touchdown=unpack(s)
  return {
    hz,doi,ignition,high,low,probe,touchdown,commands,
    errorVsCartesianRK4:{peakPositionM:peakR,peakVelocityMS:peakV},
    burn:{inertialDVFps:dv/ft,spentLb:DPS.fuel/LB-e.prop/LB,
      estimatedHoverSeconds:-Math.log1p(-e.prop/e.mass)*G0*DPS.isp/MOON_G,
      sinkMS:-s.stats.landingV,driftMS:s.stats.landingH,offsetM:s.stats.range,bed:footprint(s.descent.x,s.descent.z),
      impact:s.descent.impact,callouts:s.log.filter(x=>['sixty','thirty','hundred','low','landed'].includes(x.line))}
  }
}

function rise(hz){
  const m=Mission.start('rise','easy'),s=m.s,e=s.telemetry
  const begin=unpack(s)
  let dvs=0,ten
  while(s.phase==='rise'&&!s.failure){
    const t=s.time,before=e.mass
    m.step(1/hz)
    dvs+=s.burn.thrust*(s.time-t)*2/(before+e.mass)
    if(!ten&&s.age>10-1e-5)ten=unpack(s)
  }
  assert.equal(s.phase,'rendezvous',s.failure)
  const shape=elements(MOON,s.orbit)
  return {hz,begin,ten,end:unpack(s),engine:s.burn,flightSeconds:s.time-GET.liftoff,
    deltaVFps:dvs/ft,ratioDVFps:G0*APS.isp*Math.log(APS.initial/e.mass)/ft,
    apoNmi:shape.apo/1852,periNmi:shape.peri/1852}
}
const baseline=descent(60),ascent=rise(60)
const convergence=[30,60,120,240].map(hz=>{
  const f=hz===60?baseline:descent(hz),r=hz===60?ascent:rise(hz)
  return {hz,gateFeet:f.high.heightFt,contact:f.touchdown.get,remainingLb:f.touchdown.remainingLb,
    vertical:f.burn.sinkMS,offset:f.burn.offsetM,apsFt:r.end.heightFt,...f.errorVsCartesianRK4}
})
const compare=(nominal,actual)=>({nominal,actual,percentError:100*(actual-nominal)/Math.abs(nominal)})
const checks={
  doiImpulse:compare(76.4,baseline.doi.deltaV/ft),
  ignitionHeight:compare(49376,baseline.ignition.heightFt),
  ignitionSpeed:compare(5564.9,baseline.ignition.speedFps),
  highGate:compare(7129,baseline.high.heightFt),
  highGateSink:compare(-125,baseline.high.radialFps),
  integratedDescent:compare(6930,baseline.burn.inertialDVFps),
  durationBetweenEvents:compare(754.8,baseline.touchdown.secondsSincePDI),
  fuelConsumption:compare(17414,baseline.burn.spentLb),
  mass:compare(16153.2,baseline.touchdown.massLb),
  firstStarvation:compare(50,baseline.burn.estimatedHoverSeconds),
  sink:compare(1.7*ft,baseline.burn.sinkMS),
  ascentTime:compare(434.88,ascent.flightSeconds),
  ascentSpeed:compare(5537.9,ascent.end.speedFps),
  ascentImpulse:compare(6070.1,ascent.deltaVFps),
  insertionMass:compare(5928.6,ascent.end.massLb)
}
console.log(JSON.stringify({checks,convergence,baseline,ascent},(_k,v)=>typeof v==='number'?+v.toFixed(8):v,2))

