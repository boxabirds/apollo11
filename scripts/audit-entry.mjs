// node --import tsx scripts/audit-entry.mjs
// Run the game logic from the TEI chapter. This offline audit reads the same
// terrain as the normal game, emits JSON to stdout and writes no assets.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral} from '../src/flight/state.ts'
import {MOON, EARTH, speed} from '../src/flight/dynamics.ts'
import {LB, GET, moonAt, flightPath, relative, toOrbit, propagate as coast} from '../src/flight/transfer.ts'
import {earthFix} from '../src/flight/transferFrame.ts'
import {serviceLoss,rcsShare} from '../src/flight/serviceLedger.ts'
import {teiEngine} from '../src/flight/guidance.ts'
import {heatFlux,faceLoss,penetration} from '../src/flight/entryThermal.ts'
import {pressureAltitude, recoveryAir, trimCoefficients} from '../src/flight/entryMotion.ts'
import {groundTrack} from '../src/flight/geography.ts'
import {lunarTrack} from '../src/flight/lunar.ts'
import {a as equatorialRadius} from '../src/flight/earthFigure.ts'
import {DEG} from '../src/flight/math.ts'

const bin=readFileSync(new URL('../public/assets/world/tranquility.bin',import.meta.url))
setTerrain(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength))
const ft=.3048, nm=1852, g=9.80665

// Independent inverse geodesic on the WGS 84 ellipsoid. Vincenty's
// short-line iteration is well conditioned for this Pacific crossing.
// This checks endpoint range against the integrated (curved) track.
function directDistance(from,to){
  const a=6378137, f=1/298.257223563, b=a*(1-f)
  const u1=Math.atan((1-f)*Math.tan(from.lat)), u2=Math.atan((1-f)*Math.tan(to.lat))
  const s1=Math.sin(u1), c1=Math.cos(u1), s2=Math.sin(u2), c2=Math.cos(u2)
  const d=to.lon-from.lon, L=Math.atan2(Math.sin(d),Math.cos(d))
  let lambda=L
  for(let i=0;i<30;i++){
    const x=c2*Math.sin(lambda), y=c1*s2-s1*c2*Math.cos(lambda)
    const s=Math.hypot(x,y),c=s1*s2+c1*c2*Math.cos(lambda),arc=Math.atan2(s,c)
    const sinAlpha=c1*x/s, q=1-sinAlpha**2, m=q===0?0:c-2*s1*s2/q
    const C=f*q/16*(4+f*(4-3*q))
    const next=L+(1-C)*f*sinAlpha*(arc+C*s*(m+C*c*(2*m*m-1)))
    if(Math.abs(next-lambda)<1e-13){
      const u=q*((a/b)**2-1)
      const A=1+u/16384*(4096+u*(-768+u*(320-175*u)))
      const B=u/1024*(256+u*(-128+u*(74-47*u)))
      const correction=B*s*(m+B/4*(c*(2*m*m-1)-B/6*m*(4*s*s-3)*(4*m*m-3)))
      return b*A*(arc-correction)
    }
    lambda=next
  }
  throw new Error('Geodesic failed to converge')
}

function propagate(){
  const m=Mission.start('depart','easy'),s=m.s
  function fix(o=s.orbit,body=EARTH){
    const p=body===MOON?lunarTrack({...s,orbit:o}):groundTrack(s)
    return {get:s.time,massLb:s.telemetry.mass/LB,altNm:(o.r-body.radius)/nm,inertialFps:speed(o)/ft,
      gammaDeg:flightPath(o),latDeg:p.lat/DEG,lonDeg:p.lon/DEG,headingDeg:p.hdg===undefined?undefined:p.hdg/DEG}
  }
  const ignition=fix(s.orbit,MOON)
  m.expedite()
  const lunar=toOrbit(relative(s.path,moonAt(s.time)),-1)
  lunar.theta+=s.departureAngle
  const cutoff=fix(lunar,MOON)
  const idealDeltaV=teiEngine.isp*g*Math.log(ignition.massLb/cutoff.massLb)
  m.act()
  m.expedite()
  const correction=fix(), rcs=s.smRcs
  const pulse={dv:s.mcc,duration:s.path.pulse.span}
  // Withhold the single homeward correction. Find the first minimum
  // geocentric radius without drag. Use the equator for a common datum.
  const noCorrection={...s.path}
  delete noCorrection.pulse
  const at=t=>toOrbit(coast({...noCorrection},s.time,t))
  let early=GET.entry-1800,late=GET.entry+1800
  assert(at(early).u<0&&at(late).u>0)
  for(let i=0;i<26;i++){
    const mid=(early+late)/2
    if(at(mid).u>0)late=mid
    else early=mid
  }
  const uncorrected={perigeeGet:late,heightNm:(at(late).r-equatorialRadius)/nm,
    geodeticNm:earthFix(coast({...noCorrection},s.time,late),late).h/nm}
  m.step(pulse.duration)
  pulse.allowanceKg=serviceLoss(GET.inboundFix,s.time)*rcsShare
  pulse.propellantKg=rcs-s.smRcs-pulse.allowanceKg
  m.expedite()
  assert.equal(s.phase,'service')
  const separation={...fix(),spsLb:s.sps/LB,smRcsLb:s.smRcs/LB}
  const service=structuredClone(s)
  m.act()
  const separatedLb=s.telemetry.mass/LB
  m.act()
  m.expedite()
  assert.equal(s.phase,'entry')
  return {service,initial:structuredClone(s),
    trajectory:{ignition,cutoff,idealDeltaV,correction,pulse,uncorrected,separation,separatedLb,interface:{...fix(),airspeed:s.heat.speed}}}
}

// Independent mechanical check in the Earth-fixed frame. Stop at the
// first pressure switch, before canopies or the low-level wind intervene.
// Coriolis and lift do zero work. The speed-independent effective
// potential contains central gravity, J2 and the centrifugal term.
function specificEnergy(p){
  const a=6378137, e2=.00669437999014, s=Math.sin(p.lat)
  const N=a/Math.sqrt(1-e2*s*s)
  const x=(N+p.h)*Math.cos(p.lat), z=(N*(1-e2)+p.h)*s, r=Math.hypot(x,z)
  const phi=-3.986004418e14/r*(1-.00108262668*(a/r)**2*(3*(z/r)**2-1)/2)
  return (p.n*p.n+p.e*p.e+p.u*p.u-(7.292115e-5*x)**2)/2+phi
}
function dragPower(p,mass){
  const v=Math.hypot(p.n,p.e,p.u), air=recoveryAir(p.h)
  const {cd}=trimCoefficients(v/air.sound)
  return .5*air.rho*v**3*cd*Math.PI*(154*.0254/2)**2/mass
}

function integrate(initial,hz){
  const m=new Mission('easy')
  const s=m.s=structuredClone(initial),h=s.heat
  const origin={...h.nav}
  const events={}
  const sample=()=>({
    elapsed:h.elapsed,altM:h.nav.h,pressureFt:pressureAltitude(h.nav.h)/ft,airspeed:h.speed,
    vertical:h.nav.u,load:h.g,massLb:h.mass/LB,latDeg:h.nav.lat/DEG,lonDeg:h.nav.lon/DEG
  })
  let peakSpeed=0,peakReference=0,referenceLoad=0
  let first=0,second=0,low=Infinity,high=0
  let dragWork=0,energyDrop=0,cooling=0,priorPower=dragPower(origin,h.mass)
  const dt=1/hz
  while(s.phase!=='splash'&&!s.failure&&h.elapsed<1300){
    const before=s.phase,program=h.program,blackout=h.blackout
    m.step(dt)
    cooling-=dt*Math.min(0,h.convection)
    if(!events.switch){
      const power=dragPower(h.nav,h.mass)
      dragWork+=dt*(priorPower+power)/2
      priorPower=power
      energyDrop=specificEnergy(origin)-specificEnergy(h.nav)
    }
    if(blackout!==h.blackout)events[h.blackout?'loss':'reacquire']=sample()
    if(h.program!==program)events['P'+h.program]=sample()
    if(!events.switch&&h.switchAt>=0)events.switch=sample()
    if(!events.cover&&h.cover>=0)events.cover=sample()
    if(before!==s.phase)events[s.phase]=sample()
    if(before!=='entry')continue
    peakSpeed=Math.max(peakSpeed,speed(s.orbit))
    const preWall=heatFlux(recoveryAir(h.nav.h).rho,h.speed)+h.shockRadiation
    referenceLoad+=dt*preWall
    peakReference=Math.max(peakReference,preWall)
    if(h.elapsed<200){
      if(h.g>first){first=h.g;events.first=sample()}
      if(h.nav.h<low){low=h.nav.h;events.trough=sample()}
    }else{
      if(h.g>second){second=h.g;events.second=sample()}
      if(h.nav.h>high){high=h.nav.h;events.apex=sample()}
    }
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,'splash')
  assert(h.energy>0&&h.mass>0)
  const unit=1055.056/(ft*ft)
  // Deliberately use the published nominal planform and drag areas,
  // without importing the simulator's calculated effective area.
  const cda=3*4240*.926*ft*ft+Math.PI*(154*.0254/2)**2*.853
  const rho=recoveryAir(0).rho
  const terminal=Math.sqrt(2*h.mass*g/(rho*cda))
  const direct=directDistance(origin,h.nav)
  const nav={get:s.time,peakInertialFps:peakSpeed/ft,curveNm:h.distance/nm,geodesicNm:direct/nm,
    dragWorkMJkg:dragWork/1e6,specificEnergyDropMJkg:energyDrop/1e6,workResidualJkg:dragWork-energyDrop,
    qAtWater:.5*rho*h.speed*h.speed,terminalCheck:terminal,airspeed:h.speed,
    windSpeed:Math.hypot(h.nav.e,h.nav.n),windTowardDeg:(Math.atan2(h.nav.e,h.nav.n)/DEG+360)%360,
    cmRcsUsedLb:(h.rollFuel+h.damperFuel)/LB+(12107.4-12095.5),dumpedLb:h.dumped/LB}
  const thermal={grossPeakBtuFt2S:peakReference/unit,grossLoadBtuFt2:referenceLoad/unit,peakMW:h.peakFlux*1e-6,
    energyMJ:h.energy*1e-6,emittedMJ:h.emitted/1e6,coolingMJ:cooling/1e6,
    pyrolysisMJ:h.pyrolysis*800*1055.056/LB/1e6,oxidationMJ:h.removed*5000*1055.056/LB/1e6,
    peakK:h.peakTemp,faceK:h.layers[0],rearK:h.layers.at(-1),
    recessionMm:1000*h.ablated,charMm:1000*h.charDepth,gasKgM2:h.pyrolysis,consumedCharKgM2:h.removed,
    penetrationMm:1000*penetration(h),shieldLossKg:faceLoss(h),
    profiles:Object.fromEntries(Object.entries({wind:h,...h.profile}).map(([name,c])=>[name,{
      coldPeakBtu:c.coldPeak/unit,coldLoadBtu:c.coldLoad/unit,peakMW:c.peakFlux/1e6,energyMJ:c.energy/1e6,
      peakK:c.peakTemp,faceK:c.layers[0],rearK:c.layers.at(-1),recessionMm:c.ablated*1e3,
      penetrationMm:penetration(c)*1e3,charMm:c.charDepth*1e3,massLossKgM2:c.pyrolysis+c.removed}]))}
  return {events,nav,thermal}
}

function clock(service,level,hz,fast=false,manual=false){
  const m=new Mission(level)
  const s=m.s=structuredClone(service)
  s.level=level
  if(manual)m.rate=1
  m.act()
  m.act()
  const inputs=neutral(),durations={}
  let frame=0,phaseFrame=0
  while(s.phase!=='splash'&&!s.failure&&frame<hz*1900){
    const p=s.phase
    if(fast)m.fast=true
    if(level!=='easy'&&!s.order&&((p==='entry'&&s.heat.nav.h<9400)||(p==='drogue'&&s.heat.nav.h<4100)))m.act()
    if(manual)assert.equal(m.speedFactor,1)
    m.advance(1/hz,inputs)
    frame++
    if(s.phase!==p){durations[p]=(frame-phaseFrame)/hz;phaseFrame=frame}
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,'splash')
  return {level,hz,fast,manual,...durations,total:frame/hz,get:s.time,peakG:s.heat.peakG,energyMJ:s.heat.energy*1e-6}
}

const {initial,service,trajectory}=propagate()
const {events,nav,thermal}=integrate(initial,60)
const convergence=[30,60,120].map(hz=>{
  const r=hz===60?{events,nav,thermal}:integrate(initial,hz)
  return {hz,drogue:r.events.drogue.elapsed,water:r.events.splash.elapsed,
    geodesicNm:r.nav.geodesicNm,workResidualJkg:r.nav.workResidualJkg,peakG:r.events.first.load,energyMJ:r.thermal.energyMJ,
    peakK:r.thermal.peakK,recessionMm:r.thermal.recessionMm}
})
const pacing=[...[24,60,120].map(hz=>clock(service,'easy',hz)),clock(service,'medium',60),
  clock(service,'easy',60,true),clock(service,'hard',60,false,true)]
console.log(JSON.stringify({trajectory,events,nav,thermal,convergence,pacing},(k,n)=>typeof n==='number'?+n.toFixed(6):n,2))
