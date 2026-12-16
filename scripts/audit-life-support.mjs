// Reconcile each portable pack against the Apollo 11 Mission Report and
// the spoken status checks. Run with node --import tsx scripts/audit-life-support.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BTU,capacity,evaStart,evaStop,packs,packsAt,reserve,oxygenFraction} from '../src/flight/lifeSupport.ts'
import {Mission} from '../src/flight/mission.ts'
import {LB} from '../src/flight/transfer.ts'
import {setTerrain} from '../src/flight/terrain.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const end=packsAt(evaStop)
const fixed=x=>+x.toFixed(5)
const summary=(p,i)=>({
  metabolicBtu:fixed(p.energy/BTU),extraKJ:fixed(p.extra/1000),
  oxygenUsedLb:fixed((capacity.oxygen-p.oxygen)/LB),usablePercent:fixed(100*oxygenFraction(p)),
  waterUsedLb:fixed((capacity.water-p.water)/LB),
  electricityWh:fixed(capacity.battery-p.battery),
  removedCO2g:fixed(p.co2*1000),powerW:fixed(packs[i].power),
  preflightOxygenG:fixed(packs[i].prior*1000),
  thermalOffsetW:fixed(packs[i].heat),limit:reserve(p,i).resource
})
// ALSJ a11.step, a11.mobility, a11.clsout. The 109:55 report is excluded
// because the unit is unclear in the transmission. A pressure-derived
// indication and the fraction of initial oxygen *mass* can differ.
const reports=[
  ['109:37:10',0,81],['109:37:52',1,80],
  ['110:41:25',1,63],['110:42:01',0,66],['111:32:09',0,54]
]
const checks=reports.map(([met,id,reported])=>{
  const clock=met.split(':').reduce((x,y)=>x*60+Number(y),0)
  const p=packsAt(clock).crew[id],percent=100*oxygenFraction(p),gross=100*p.oxygen/capacity.oxygen
  const old=100*(1-(clock-393764)/14400)
  return {met,id,reported,usablePercent:fixed(percent),errorPoints:fixed(percent-reported),grossError:fixed(gross-reported),timerError:fixed(old-reported)}
})
function rms(key){return fixed(Math.sqrt(checks.reduce((a,r)=>a+r[key]**2,0)/checks.length))}
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
const start=s.time
for(let i=0;i<78000&&s.phase==='eva'&&!s.failure;i++){
  if(s.hold||a.ladder>=1&&!a.move&&!a.work&&i%30===0)m.act()
  m.step(1/60)
}
assert.equal(s.phase,'return')
console.log(JSON.stringify({
  minutes:(evaStop-evaStart)/60,reportEnd:end.crew.map(summary),checks,
  rmsPoints:rms('errorPoints'),grossRMS:rms('grossError'),previousTimerRMS:rms('timerError'),
  assisted:{start,at:a.support.time,done:a.done,crew:a.support.crew.map(summary)}
},null,2))
