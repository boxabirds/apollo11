import {hopLaunch} from './leap.ts'
import {clamp,smooth} from './math.ts'
import {earlyMass,job,rockMass} from './fieldwork.ts'
import {packedBoxMass} from './carry.ts'
import {launchSpeed} from './leap.ts'
import {LB} from './transfer.ts'
import type {State} from './state.ts'

// Mission Report MSC-00171, table 12-II. Each pair is the duration in
// minutes and the estimated metabolic rate in Btu/h. The two astronauts
// had different jobs even while they were standing next to one another.
export const evaStart=109*3600+13*60
export const evaStop=111*3600+39*60
const duration=evaStop-evaStart
export const BTU=1055.05585262
const watt=BTU/3600
const oxygenPerJ=1.643e-4*LB/BTU // Apollo 11 flight plan §5, LM ECS assumptions
const exhaledRatio=.86*44.0095/31.9988
const heatPerKg=2500900 // NIST IR 5078, liquid feed to vapour at the triple point
const leak=.008*LB/3600 // Estimate below the 0.0315 lb/h PGA test limit
// MSC-00171 p. 10-3 reports the gross load. TN D-8093 p. 37 gives
// 1.04 lb *usable* oxygen at the 1020 psia ground charge. Do not
// promise the balance to a crew working past the flight record.
export const capacity={oxygen:1.26*LB,usable:1.04*LB,water:8.6*LB,battery:270}
const unavailable=capacity.oxygen-capacity.usable
export const availableOxygen=(pack:Pack)=>Math.max(0,pack.oxygen-unavailable)
export const oxygenFraction=(pack:Pack)=>clamp(availableOxygen(pack)/capacity.usable)
const walking=300*4184/3600 // Apollo 14 traverse, 300 kcal/h at 2.4 km/h
const equipped=(172+183)*LB // launch-day commander, NASA TM X-58034 table V, and Apollo 11 press kit EMU
const jumpEfficiency=.25 // approximate muscular efficiency during push-off
function jumpWork(a:State['astronaut']){
  const pocket=a.done>=job.contingency?earlyMass:0
  const load=a.done>=job.seal?packedBoxMass+(a.legacyTransfer?Math.max(0,a.sampleMass-pocket):a.bulkMass):
    a.done===job.basalt?rockMass:0
  return (equipped+pocket+load)*launchSpeed**2/(2*jumpEfficiency)
}

function schedule(rates:number[][]){
  let time=evaStart,energy=0
  const rows=rates.map(([minutes,btu])=>{
    const watts=btu*watt
    const row={time,energy,watts}
    time+=minutes*60
    energy+=watts*minutes*60
    return row
  })
  if(time!==evaStop)throw Error('Incomplete EVA history')
  return {rows,energy}
}
const commander=schedule([[11,900],[3,800],[7,875],[5,675],[4,850],[23,750],[12,825],
  [23,850],[18,675],[12,775],[19,1250],[7,1450],[2,1400]])
const pilot=schedule([[26,1200],[5,1950],[14,1200],[6,1275],[14,1350],[16,850],[19,875],
  [18,1200],[12,1450],[14,1650],[2,1100]])

// Mission Report p. 10-3 records the longer pack operating interval,
// which includes time before the metabolic log. Fit the unrecorded oxygen
// debit and the net non-metabolic heat term to each pack's flight totals.
// The verbal oxygen checks in the surface journal are held out.
function calibrate(plan:typeof commander,minutes:number,oxygenLb:number,waterLb:number,wh:number,workBtu:number){
  const power=wh*60/minutes
  const checkout=.06*LB
  const prior=oxygenLb*LB-checkout-workBtu*BTU*oxygenPerJ-duration*leak
  const heat=((waterLb-.6)*LB*heatPerKg-workBtu*BTU)/duration
  const start=capacity.oxygen-checkout-prior
  const battery=capacity.battery-power*(minutes/60-duration/3600)
  return {...plan,prior,heat,power,start,battery}
}
export const packs=[calibrate(commander,191,.54,2.9,133,2170),calibrate(pilot,186,.60,4.4,135,2982)] as const

export interface Pack{
  /** Primary oxygen and feedwater in kg. Stored electrical energy in Wh. */
  oxygen:number;water:number;battery:number
  /** Integrated metabolic work (J), extra activity (J), exhaled CO₂ (kg). */
  energy:number;extra:number;co2:number
  /** Metabolic power and net sublimator load in W. */
  watts:number;heat:number
}
export interface LifeSupport{
  time:number
  crew:[Pack,Pack]
}
function empty():Pack{
  return {oxygen:0,water:0,battery:0,energy:0,extra:0,co2:0,watts:0,heat:0}
}
function at(profile:typeof packs[number],time:number){
  const rows=profile.rows
  for(let i=rows.length-1;i>=1;i--)if(time>=rows[i].time)return rows[i]
  return rows[0]
}
function evaluate(pack:Pack,id:number,time:number,rate:number){
  const profile=packs[id],row=at(profile,time)
  const elapsed=Math.max(0,time-evaStart)
  const log=clamp(time,evaStart,evaStop)
  const energy=pack.energy=row.energy+(log-row.time)*row.watts+pack.extra
  const oxygen=energy*oxygenPerJ
  pack.oxygen=Math.max(0,profile.start-oxygen-elapsed*leak)
  pack.water=Math.max(0,capacity.water-.6*LB-(energy+elapsed*profile.heat)/heatPerKg)
  pack.battery=Math.max(0,profile.battery-elapsed*profile.power/3600)
  pack.co2=exhaledRatio*oxygen
  pack.watts=rate
  pack.heat=rate+profile.heat
}
const resting=675*watt
/** Exact reconstruction at a mission time for a chapter jump or a save
 * predating the individual packs. Unknown extra traverses are omitted. */
export function packsAt(time:number):LifeSupport{
  const crew:[Pack,Pack]=[empty(),empty()]
  for(let id=0;id<crew.length;id++){
    crew[id].extra=Math.max(0,time-evaStop)*resting
    evaluate(crew[id],id,time,time>=evaStop?resting:at(packs[id],time).watts)
  }
  return {time,crew}
}
export function restoreSuits(s:State){
  if(s.phase!=='eva')return
  const a=s.astronaut
  if(!a.support||a.support.time>s.time)a.support=packsAt(s.time)
  else if(a.support.time<s.time)supportStep(s,a.support.time,0)
  a.oxygen=oxygenFraction(a.support.crew[0])
}
function taskRate(a:State['astronaut'],pilot:boolean){
  // Late crews can still carry out all remaining work. Use the event's
  // measured rate when the mission clock is past the end of the record.
  const id=a.work
  if(!id||a.staging)return resting
  if(id===job.board||id===job.seal)return (pilot?1650:1450)*watt
  if(id>=job.coreA)return (pilot?1450:1250)*watt
  if(id>=job.inspection)return (pilot?1200:775)*watt
  if(id===job.bulk)return 850*watt
  if(id===job.flag)return (pilot?1350:825)*watt
  if(id===job.station)return (pilot?1275:750)*watt
  return (pilot?1200:675)*watt
}
function workRate(a:State['astronaut'],pilot:boolean){
  const speed=pilot?a.partnerSpeed:Math.hypot(a.dx,a.dz)
  const effort=walking*smooth(.02,2.4/3.6,speed)
  // Apollo 14 found a weak speed correlation. Only add a small
  // estimated increment for sustained loping, not a v² drag law.
  return effort*(1+.12*smooth(.92,1.52,speed))
}
function excess(profile:typeof packs[number],begin:number,end:number,effort:number){
  // Split at changes in the historical rate. Repeated small steps and a
  // single long stride across the same boundary cost the same energy.
  let value=0
  while(begin<end){
    const row=at(profile,end-1e-7)
    const since=row===profile.rows[0]?begin:Math.max(begin,row.time)
    value+=(end-since)*Math.max(0,effort-row.watts)
    end=since
  }
  return value
}
export function supportStep(s:State,from:number,dt:number,jumps=0,pilotJumps=0){
  const a=s.astronaut
  const support=a.support??=packsAt(from)
  if(support.time>s.time){restoreSuits(s);return ''}
  const elapsed=s.time-support.time
  const extension=Math.max(0,s.time-Math.max(evaStop,support.time))
  const manual=a.ladder>=1&&!a.work
  const live=Math.min(elapsed,dt)
  const t=Math.min(s.time,evaStop)
  for(let id=0;id<2;id++){
    const pilot=id===1,pack=support.crew[id]
    const history=at(packs[id],t).watts
    const late=taskRate(a,pilot)
    const effort=manual&&(!a.move||pilot&&a.pilotWalk?.active)?workRate(a,pilot):0
    // During a compressed operation only extra *real* motion can
    // supplement the log. The mission clock always charges the full
    // historical interval, including time skipped between sample sites.
    const field=Math.max(0,live-extension),over=Math.min(live,extension)
    pack.extra+=Math.max(0,effort-late)*over+late*extension
    if(effort>0&&field>0)pack.extra+=excess(packs[id],t-field,t,effort)
    if(!pilot&&jumps>0)pack.extra+=jumps*jumpWork(a)
    // Use the same estimated suited mass for the pilot's unloaded hop.
    if(pilot&&pilotJumps>0)pack.extra+=pilotJumps*equipped*hopLaunch**2/(2*jumpEfficiency)
    evaluate(pack,id,s.time,Math.max(effort,s.time>=evaStop?late:history))
  }
  support.time=s.time
  a.oxygen=oxygenFraction(support.crew[0])
  return supplyFault(support)
}
export function supplyFault(support:LifeSupport){
  for(const [id,pack] of support.crew.entries()){
    const who=id?'Lunar module pilot':'Commander'
    if(availableOxygen(pack)<=0)return who+' out of portable oxygen'
    if(pack.water<=0)return who+' out of cooling water'
    if(pack.battery<=0)return who+' out of portable battery power'
  }
  return ''
}
export function reserve(pack:Pack,id:number){
  const oxygen=availableOxygen(pack)/(pack.watts*oxygenPerJ+leak)
  const cooling=pack.water*heatPerKg/pack.heat
  const battery=pack.battery*3600/packs[id].power
  const time=Math.min(oxygen,cooling,battery)
  return {time,resource:time===oxygen?'O₂':time===cooling?'Water':'Battery'}
}
