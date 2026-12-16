// Run with node --import tsx scripts/audit-launch.mjs. This is a
// read-only check. SI throughout, angles in degrees for the report.
import assert from 'node:assert/strict'
import {EARTH,ROT,coast,elements,padOrbit,speed} from '../src/flight/dynamics.ts'
import {groundTrack} from '../src/flight/geography.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {ascent,stack,pitchProgram,SEP1,SEP2,SECO,PARK_INSERTION,TLI} from '../src/flight/saturn.ts'
import {launchCells} from '../src/flight/launchPower.ts'
import {launchAir} from '../src/flight/launchAir.ts'
import {combustion,launchTanks} from '../src/flight/launchExhaust.ts'
import {discarded,discardPose} from '../src/world/discard.ts'
import {M,V} from '../src/gpu/geometry.ts'

function report(o,t){
  const {lat,lon}=groundTrack({phase:t<SEP1?'sic':t<SEP2?'sii':t<SECO?'sivb':'park',time:t,orbit:o})
  return {altitude:o.r-EARTH.radius,planarInertial:speed(o),earthFixed:Math.hypot(o.u,o.v-ROT*o.r),gamma:Math.atan2(o.u,o.v)/DEG,
    range:(o.theta-ROT*Math.max(0,t-.3))*EARTH.radius,lat:lat/DEG,lon:lon/DEG}
}
// Independent check against the spent stage apices, AS-506 table 4-1.
// Apply the whole brief impulse once, then coast the discarded body
// to radial turn-around. Ignore drag and the shape of the impulse.
function apex(part,o){
  const {at,kick,pivot}=discarded[part],angle=pitchProgram(at)*DEG
  const free={...o,u:o.u+kick*Math.sin(angle),v:o.v+kick*Math.cos(angle)}
  let lo=0,hi=200
  for(let i=0;i<45;i++){
    const t=(lo+hi)/2,trial={...free}
    coast(trial,EARTH,t)
    if(trial.u>=0)lo=t
    else hi=t
  }
  coast(free,EARTH,lo)
  return {time:at+lo,height:free.r-EARTH.radius,range:report(free,at+lo).range,
    firstSecondGap:pivot-V(0,pivot,0).applyMatrix4(discardPose(M(),part,1)).y}
}
function fly(hz){
  const o=padOrbit(),samples={},apices={}
  const epochs=[.3,66.3,83,135.2,161.63,SEP1,460.62,548.22,SEP2,699.34,699.54,SECO]
  let t=0,sonic=0,previous=0,peakQ=0,peakAt=0,dragLoss=0,ideal=0,firstLoad
  const load=[0,0,0]
  for(const stop of [SEP1,SEP2,SECO]){
    while(stop-t>1e-8){
      const step=Math.min(1/hz,stop-t)
      // Read intermediate stations on a clone without shortening
      // production cells at the non-integer reporting instants.
      while(epochs.length&&epochs[0]<=t+step+1e-8){
        const at=epochs.shift(),state={...o}
        ascent(state,t,Math.min(step,Math.max(0,at-t)))
        samples[at]=report(state,at)
      }
      const e=ascent(o,t,step)
      if(!sonic&&e.mach>1)sonic=t-step*(e.mach-1)/(e.mach-previous)
      previous=e.mach
      if(e.q>peakQ){peakQ=e.q;peakAt=t}
      if(t+.5*step>=.3){
        firstLoad??=e.g*G0
        load[e.stage-1]=Math.max(load[e.stage-1],e.g*G0)
        dragLoss+=e.drag*step
        ideal+=e.thrust/e.mass*step
      }
      t+=step
    }
    if(stop<SECO)apices[stop===SEP1?'first':'second']=apex(stop===SEP1?'first':'second',o)
  }
  coast(o,EARTH,PARK_INSERTION-t)
  const orbit=elements(EARTH,o)
  samples[PARK_INSERTION]=report(o,PARK_INSERTION)
  const restart={...o};coast(restart,EARTH,TLI-PARK_INSERTION)
  return {hz,samples,apices,sonic,peakQ,peakAt,firstLoad,load,ideal,dragLoss,
    parking:{...o,...orbit,reportApo:orbit.apo-7165,reportPeri:orbit.peri-7165},restart}
}
const trip=fly(60)
assert(Math.abs(trip.samples[PARK_INSERTION].altitude-191206.397335324)<.005)
const convergence=[]
for(const hz of [10,30,60,120,240]){
  const {parking:o,peakQ}=hz===60?trip:fly(hz)
  convergence.push({hz,r:o.r-trip.parking.r,u:o.u-trip.parking.u,v:o.v-trip.parking.v,peakQ})
}
const chemistry=[]
for(const t of [36,135.1,224.04,497.6,514.04,544.04,689.2]){
  const s=stack(t,0)
  chemistry.push({t,tanks:launchTanks(t),rates:combustion(t,s.flow),flow:s.flow})
}
const pressure=[0,7800,13600,44000,46000,56000].map(h=>({h,...launchAir(h)}))
const impulses=[]
for(const [start,stop] of [[-6.4,.3],[.3,135.2],[135.2,161.63],[161.63,SEP1],
  [164,166.2],[166.2,460.62],[460.62,498],[498,548.22],[548.22,SEP2],[552.2,554.7],[554.7,699.34],[699.34,SECO]]){
  const n=Math.ceil((stop-start)*500),dt=(stop-start)/n
  let vacuumImpulse=0,flowIntegral=0
  for(let i=0;i<n;i++){
    const f=stack(start+(i+.5)*dt,0)
    vacuumImpulse+=f.thrust*dt
    flowIntegral+=f.flow*dt
  }
  const first=stack(start,0),last=stack(stop-1e-8,0)
  impulses.push({start,stop,vacuumImpulse,flowIntegral,tankDrop:first.prop-last.prop,massDrop:first.mass-last.mass})
}
const batteries=[0,SEP1,SEP2,PARK_INSERTION,TLI,11723].map(t=>({t,
  cells:Object.fromEntries(Object.entries(launchCells).map(([name,group])=>
    [name,Object.fromEntries(Object.entries(group).map(([id,cell])=>[id,cell(t)]))]))}))
console.log(JSON.stringify({trip,convergence,chemistry,pressure,impulses,batteries},null,2))

