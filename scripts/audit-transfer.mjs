// node --import tsx scripts/audit-transfer.mjs
// Fly from ignition, saving the actual vehicle's state at each command.
// Coast those copies independently, withholding all *subsequent* burns.
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {EARTH,MOON,speed} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {GET,LB,flightPath,toOrbit,relative,propagate} from '../src/flight/transfer.ts'
import {earthFix,lunarFix} from '../src/flight/transferFrame.ts'
import {moonAt,magnitude,velocity,components,lunarAxes,dot,unit,cross} from '../src/flight/ephemeris.ts'
import {groundTrack} from '../src/flight/geography.ts'
import {TLI_END,TLI_SHUTDOWN} from '../src/flight/saturn.ts'
import {ejection,clearance} from '../src/flight/guidance.ts'
import {EI} from '../src/flight/earthFigure.ts'

const ft=.3048,nm=1852
function state(t,o,{lat,lon,hdg},body=EARTH){
  return {get:t,hNm:(o.r-body.radius)/nm,vFps:speed(o)/ft,gammaDeg:flightPath(o),
    latDeg:lat/DEG,lonDeg:lon/DEG,headingDeg:hdg/DEG}
}
function lunar(p,t){
  const w=relative(p,moonAt(t))
  const direction=(r,v)=>{
    const east=unit(cross({x:0,y:0,z:1},r)),north=cross(unit(r),east)
    return Math.atan2(dot(east,v),dot(north,v))
  }
  const b=lunarAxes(t)
  return {...state(t,toOrbit(w),{...lunarFix(p,t),hdg:direction(w,velocity(w))},MOON),
    bodyHeadingDeg:direction(components(w,b),components(velocity(w),b))/DEG}
}
function firstZero(q,a,b,fn){
  const evaluate=(p,t,u)=>fn(propagate({...p},t,u),u)
  assert(fn(q,a)<0 && evaluate(q,a,b)>0)
  for(let k=0;k<35;k++){
    const m=(a+b)/2,p=propagate({...q},a,m)
    if(fn(p,m)>0)b=m
    else {a=m;q=p}
  }
  return {p:q,t:a}
}
function closest(t0,path){
  const a=GET.loi-4000
  const q=propagate({...path},t0,a)
  const {p,t}=firstZero(q,a,GET.loi+1000,(r,t)=>toOrbit(relative(r,moonAt(t))).u)
  return lunar(p,t)
}
const m=Mission.start('tli','easy'),s=m.s
const active=()=>({...state(s.time,s.orbit,groundTrack(s)),massLb:s.telemetry.mass/LB,spsLb:s.sps/LB})
function flyTo(t){
  while(s.time<t-1e-6){
    assert(!s.failure&&s.running)
    m.step(Math.min(t-s.time,s.phase==='tli'?1/60:Infinity))
  }
  return active()
}
const stages={restart:active(),shutdown:flyTo(TLI_SHUTDOWN),cutoff:flyTo(10203.2),tailEnd:flyTo(TLI_END)}
assert.equal(s.phase,'separate')
const branches={tailEnd:{at:s.time,path:{...s.path}}}
stages.injection=flyTo(10213.2)
stages.separation=flyTo(GET.csm)
m.act()
m.expedite() // transposition
m.expedite() // approach and capture
assert.equal(s.phase,'extract')
stages.extract=flyTo(GET.extract)
m.act()
assert.equal(s.phase,'outward')
branches.spring={at:s.time,path:{...s.path}}
m.proceed()
stages.clearance=flyTo(GET.clearance)
stages.clear=flyTo(GET.clearance+clearance.span)
branches.clear={at:s.time,path:{...s.path}}
stages.correction=flyTo(GET.outboundFix)
const pulse=s.path.pulse
stages.corrected=flyTo(GET.outboundFix+pulse.span)
branches.corrected={at:s.time,path:{...s.path}}
const increments={springFps:magnitude(ejection)/ft,clearanceFps:magnitude(clearance)/ft,
  courseFps:magnitude(pulse)/ft,courseSeconds:pulse.span}
const end=propagate({...s.path},s.time,GET.loi)
stages.arrival=lunar(end,GET.loi)
const check=propagate({...s.path},s.time,GET.loi,6)
const delta=relative(end,check)
const convergence={positionM:magnitude(delta),velocityMS:magnitude(velocity(delta))}
const pericynthion=Object.fromEntries(Object.entries(branches).map(([key,{at,path}])=>[key,closest(at,path)]))
// The free-return row withholds the lunar orbit insertion burn. Check
// for the *first* crossing of 400,000 ft, or report closest approach.
const start=485000,q=propagate({...end},GET.loi,start)
const low=firstZero({...q},start,560000,p=>toOrbit(p).u)
const miss=earthFix(low.p,low.t).h>EI
const {p,t}=miss?low:firstZero(q,start,low.t,(r,t)=>EI-earthFix(r,t).h)
const fix=earthFix(p,t)
const freeReturn={miss,...state(t,{...toOrbit(p),r:EARTH.radius+fix.h},fix)}
console.log(JSON.stringify({stages,increments,pericynthion,freeReturn,convergence},null,2))
