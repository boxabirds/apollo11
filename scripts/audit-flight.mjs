// node --import tsx scripts/audit-flight.mjs
// One uninterrupted crewed route. Inspect the exact frame packets consumed
// by WebGPU without allocating a GPU, opening a browser or writing a save.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral,sequence} from '../src/flight/state.ts'
import {setTerrain,SITE} from '../src/flight/terrain.ts'
import {GET,LB,CM} from '../src/flight/transfer.ts'
import {EARTH,MOON,ROT} from '../src/flight/dynamics.ts'
import {lunarPerturbation} from '../src/flight/lunarGravity.ts'
import {launchWind} from '../src/flight/launchWind.ts'
import {combustion,launchTanks} from '../src/flight/launchExhaust.ts'
import {RELEASE,SEP1,SEP2,SECO,SECO_COMMAND,TLI,TLI_SHUTDOWN,TLI_END} from '../src/flight/saturn.ts'
import {settlingThrust} from '../src/flight/launchPropulsion.ts'
import {activePulse} from '../src/flight/rendezvous.ts'
import {clearance} from '../src/flight/guidance.ts'
import {greenwich} from '../src/flight/transferFrame.ts'
import {APS,DPS} from '../src/flight/eagle.ts'
import {entryPropellant} from '../src/flight/entry.ts'
import {faceLoss} from '../src/flight/entryThermal.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(v,n,d,name)=>assert(Math.abs(v-n)<=d,name+' '+v+' expected '+n+' ± '+d)
const m=new Mission('easy'),s=m.s
m.setAutoPlay(true)
// World builds cloth buffers at construction. Only the geometry transforms
// and volume packets enter this test, so mapped scratch memory suffices.
globalThis.GPUBufferUsage??={INDEX:16,VERTEX:32,COPY_DST:8}
const world=new World({createBuffer:({size})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})})
world.shake=false
const frame=new Frame(new Map())
const body=V()
frame.draw=(id,pose)=>{
  frame.count++
  if(id==='upper')body.setFromMatrixPosition(pose)
}
function render(state){
  frame.reset()
  frame.clock=state.age
  body.set(0,0,0)
  world.draw(frame,state,16/9,state.age)
}
// Read the actual binary layout. Exclude steering couples when checking
// translation. Pairs are symmetric, so scalar weighting cancels their cant.
function reaction(include){
  const total=V(),axis=V(),a=frame.jets
  for(let i=0;i<frame.jetCount*16;i+=16){
    if(!include(a[i+11],a[i+3],a[i+13]))continue
    axis.fromArray(a,i+4)
    near(axis.length(),1,1e-6,'unit exhaust')
    total.addScaledVector(axis,-a[i+12])
  }
  return total.length()>.001?total.normalize():null
}
const phase={},burns={},maps={},transfers=[],inventory={},previous=new Map()
m.onPhase=()=>{
  const e=s.telemetry
  phase[s.phase]={time:s.time,mass:e.mass,prop:e.prop,sps:s.sps,lm:s.rcs,sm:s.smRcs,
    orbit:{...s.orbit},entry:s.power.entry}
}
m.onPhase()
const launch=new Set(['sic','sii','sivb','tli'])
const landing=new Set(['brake','approach','final'])
const powered=new Set([...launch,...landing,'capture','doi','rise','depart','orbit-1','tei-2'])
const coast=new Set(['low','park','orbit','orbit-2','rendezvous'])
const translation=(_kind,_radius,seed)=>seed>=51&&seed<=54
const leg=()=>s.phase+(s.leg?'-'+s.leg:'')

// Large map steps can include an entire correction. Advance a copy to
// mid-pulse for the plume check, without changing the flight cadence.
function correction(pulse){
  const fork=new Mission('easy')
  fork.s=structuredClone(s)
  fork.step(pulse.at+.5*pulse.span-s.time)
  const v=fork.s
  render(v)
  const jet=reaction(v.phase==='inward'?translation:(_k,r)=>r>1)
  assert(jet&&v.telemetry.thrust>0,'missing correction at '+v.time)
  const fixed=V(pulse.x,pulse.y,pulse.z).applyAxisAngle(V(0,0,1),-greenwich(v.time))
  const basis=frame.basis
  const expect=V(...[0,1,2].map(i=>fixed.dot(V(basis[i],basis[i+3],basis[i+6]))))
  const deg=jet.angleTo(expect)/DEG
  transfers.push({time:v.time,deg})
  near(deg,0,.001,'inertial correction')
}

// Recover ground speed from successive coordinates, including the camera
// origin shift onto the terrain. Compare the along-track component to the
// rotating-body projection of the propagated velocity. No camera pixels.
function track(q){
  const moon=frame.mode===2||frame.mode===3
  if(!moon&&frame.mode!==1)return
  const R=moon?MOON.radius:EARTH.radius
  let lat=frame.latitude*DEG,lon=frame.longitude*DEG
  if(moon&&(landing.has(q)||q==='rise')){
    lon-=body.x/(R*Math.cos(lat))
    lat+=body.z/R
  }
  const normal=V(Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat))
  const east=V(-Math.sin(lon),Math.cos(lon),0),b=frame.basis
  const axis=moon?east.clone().negate():V(b[0],b[3],b[6])
  const spin=moon?-MOON.omega:EARTH.omega*Math.cos(lat)*east.dot(axis)
  const speed=R*(s.orbit.v/s.orbit.r-spin)
  const old=previous.get(q)
  if(old){
    const dt=s.time-old.time
    const measured=normal.clone().sub(old.normal).dot(axis.clone().add(old.axis).normalize())*R/dt
    const expected=(speed+old.speed)/2
    const a=maps[q]??={n:0,metresPerSecond:0,percentOver50:0}
    a.n++
    a.metresPerSecond=Math.max(a.metresPerSecond,Math.abs(measured-expected))
    if(Math.abs(expected)>50)a.percentOver50=Math.max(a.percentOver50,100*Math.abs(measured/expected-1))
  }
  previous.set(q,{normal,axis,speed,time:s.time})
}

function physics(q,old,pulse){
  const e=s.telemetry,o=s.orbit
  const rocket=launch.has(q),planet=rocket?EARTH:MOON
  const dt=s.time-old.time
  // Rotate both sampled polar velocities to the same midpoint frame.
  // The differenced vector includes central gravity and drag. Remove
  // those terms before comparing to the actual opposite exhaust vectors.
  const r=.5*(old.r+o.r),delta=(o.v/o.r+old.v/old.r)*dt*.25
  const u=Math.sin(delta),c=Math.cos(delta)
  let x=(c*(o.v-old.v)+u*(o.u+old.u))/dt
  let y=(c*(o.u-old.u)-u*(o.v+old.v))/dt+planet.mu/(r*r)
  if(rocket){
    const wind=launchWind(old.r-EARTH.radius),along=old.v-ROT*old.r-wind.along
    const k=e.drag/Math.hypot(along,old.u,wind.cross)
    x+=k*along
    y+=k*old.u
  }else if(s.burn?.epoch&&!pulse&&['capture','orbit-1','doi'].includes(q)){
    const g=lunarPerturbation(r,old.theta+delta,old.time+.5*dt)
    x-=g.forward
    y-=g.radial
  }
  const a=V(x,y,landing.has(q)?(s.descent.dz-old.dz)/dt:0)
  const mass=rocket?e.mass:(old.mass+e.mass)*.5
  const name=pulse?'LM translation':q
  const b=burns[name]??={n:0,deg:0,relativeForce:0,positive:0,negative:0}
  // The first stage and settling jets overlap briefly. Test each family
  // separately, even when both point in the same net direction.
  const main=reaction(q==='tei-2'?translation:pulse?(_k,r)=>r<.15:(k,r)=>k<5&&r>.35)
  const aux=rocket&&reaction(k=>k===7)
  assert(main||aux,'no exhaust with '+e.thrust+' N at '+s.time)
  if(rocket&&settlingThrust(s.time)>1000)assert(aux,'settling jets absent')
  for(const force of [main,aux]){
    if(!force)continue
    if(landing.has(q)||q==='rise'){
      // Invert Rz(-x/R) Rx(z/R) relative to the moving local vertical.
      force.applyAxisAngle(V(0,0,1),body.x/MOON.radius).applyAxisAngle(V(1,0,0),-body.z/MOON.radius)
    }
    // Yawed SPS burns and the initial APS tilt use the in-plane projection.
    if(!landing.has(q))force.z=0
    const angle=a.angleTo(force)/DEG
    const residual=Math.abs(a.length()*mass/e.thrust-force.length())
    if(angle>b.deg){b.deg=angle;b.at=s.time}
    b.relativeForce=Math.max(b.relativeForce,residual)
    if(force.dot(V(o.v,o.u,s.descent.dz))>0)b.positive++
    else b.negative++
    b.n++
  }
}

const pulsed=new Set(),crossed=new Set()
const initialFlow=APS.thrust/(G0*APS.isp)-APS.other
let coastStart,apsEnd,finalFuel,oldEntry=Infinity,oldDescent=Infinity,oldAscent=Infinity
let lowEntryVolts=Infinity,minimumRisingSpeed=Infinity
let last=-Infinity,steps=0
const step=m.step.bind(m)
m.step=(dt,...args)=>{
  const q=leg(),t=s.time,p=s.phase,oldSps=s.sps,oldLm=s.rcs,oldSm=s.smRcs
  const impulse=s.path?.pulse??(p==='outward'&&t<GET.clearance?clearance:null)
  if(impulse&&!crossed.has(impulse.at)&&t+dt>=impulse.at+impulse.span/2){
    correction(impulse)
    crossed.add(impulse.at)
  }
  const pulse=p==='rendezvous'?activePulse(s):null
  if(p==='rendezvous'&&s.leg===0&&t<GET.csi-1e-6)coastStart={...s.orbit}
  if(p==='rise'){
    apsEnd={time:t,prop:s.telemetry.prop}
    if(s.age>0)minimumRisingSpeed=Math.min(minimumRisingSpeed,s.orbit.u)
  }
  if(p==='final')finalFuel=s.telemetry.prop
  const hot=powered.has(q)||pulse
  const watch=hot||coast.has(q)
  const interval=hot?(p==='doi'||p==='final'||q==='tei-2'||pulse||p==='rise'&&s.age<10?.13:1.03):4
  const old=watch&&t-last>=interval?{...s.orbit,mass:s.telemetry.mass,time:t,dz:s.descent.dz}:null
  step(dt,...args)
  steps++
  const e=s.telemetry,elapsed=s.time-t
  assert(elapsed>=-1e-6&&e.mass>0&&Math.min(e.prop,s.rcs,s.smRcs,s.sps)>=-1e-5,'negative clock or inventory at '+s.time)
  assert(s.rcs<=oldLm+1e-6&&s.smRcs<=oldSm+1e-6&&s.sps<=oldSps+1e-6,'tank increase at '+s.time)
  const bus=s.power
  assert(bus.entry<=oldEntry+1e-6&&bus.descent<=oldDescent+1e-6&&bus.ascent<=oldAscent+1e-6,'battery recharge at '+s.time)
  assert(bus.overload===0,'bus interruption at '+s.time)
  if(s.time>=GET.sm)lowEntryVolts=Math.min(lowEntryVolts,bus.main)
  oldEntry=bus.entry;oldDescent=bus.descent;oldAscent=bus.ascent
  if(q!==leg()||elapsed<1e-5)return
  if(p==='rise')near(e.flow,initialFlow,1e-7,'APS effective flow')
  if(landing.has(q))near(e.flow*G0*DPS.isp,e.thrust,1e-6,'DPS impulse and flow')
  if(launch.has(p)){
    const mid=t+.5*elapsed
    if(mid<RELEASE)return
    const gas=combustion(mid,e.flow)
    const a=inventory[q]??={fuel:0,oxygen:0,flow:0}
    a.fuel+=gas.fuel*elapsed
    a.oxygen+=gas.oxygen*elapsed
    a.flow+=e.flow*elapsed
    assert(gas.fuel>=0&&gas.oxygen>=0&&gas.water<=e.flow+1e-8)
    const tank=launchTanks(mid)
    near(tank.oxygen+tank.fuel-tank.residual,tank.prop,1e-6,'stage species')
  }
  if(!old||pulse&&activePulse(s)!==pulse)return
  last=s.time
  render(s)
  if(q!=='tei-2'&&!pulse)track(q)
  if(hot&&e.thrust>10&&t>=1){
    physics(q,old,pulse)
    if(pulse)pulsed.add(pulse.begin)
  }
}

let frames=0
while(!s.failure&&s.phase!=='complete'&&frames++<120000)m.advance(1/30,neutral())
assert.equal(s.phase,'complete',s.failure||s.phase+' stalled')
assert.deepEqual(Object.keys(phase),sequence)
assert.equal(pulsed.size,9)
assert.equal(crossed.size,3)
const w=s.power,h=s.heat
const mass=(from,to)=>phase[from].mass-phase[to].mass
const spend=(from,to,key)=>phase[from][key]-phase[to][key]
const chemistry={
  hydrogen:54.1*LB-w.hydrogen,oxygen:615*LB-w.oxygen,water:w.water,
  cabinOxygen:.000054*GET.sm-.000028*(GET.discard-GET.undock),
  generatedKWh:w.energy,rejectedMJ:w.waste,entryAh:w.entry,lowEntryVolts,
  lunarAh:w.lunar
}
// The rendezvous transition switches the HUD gauge from APS propellant
// to RCS. Integrate the final partial interval to recover the tank value.
const apsRemaining=apsEnd.prop-initialFlow*(phase.rendezvous.time-apsEnd.time)
const ledger={
  parkLoss:mass('park','tli'),parkLiquid:spend('park','tli','prop'),
  injected:mass('tli','separate'),
  sps:phase.arm.sps-s.sps,smRcs:phase.arm.sm-s.smRcs,lmRcs:phase.arm.lm-s.rcs,
  captureRemainder:mass('capture','orbit')-spend('capture','orbit','sps'),
  doiRemainder:mass('doi','low')-spend('doi','low','prop')-spend('doi','low','lm'),
  descentOther:mass('pdi','landed')-spend('pdi','landed','prop')-spend('pdi','landed','lm'),
  apsRemaining,ascentOther:mass('rise','rendezvous')-(phase.rise.prop-apsRemaining),
  rendezvousRemainder:mass('rendezvous','dock')-spend('rendezvous','dock','lm'),
  departRemainder:mass('depart','inward')-spend('depart','inward','sps'),
  faceLoss:faceLoss(h),cmJets:h.rollFuel+h.damperFuel+h.dumped,
  seaRemainder:CM-phase.splash.mass-faceLoss(h)-h.rollFuel-h.damperFuel-h.dumped-149.01-(90.4+194.4+240.8)*LB
}
for(const q of powered){
  const b=burns[q]
  assert(b?.n>=10,'missing coverage '+q)
  if(['capture','orbit-1','doi','brake','approach','final','tei-2'].includes(q))assert.equal(b.positive,0,'retrograde '+q)
  else if(q==='rise')assert(b.positive>.98*b.n,'prograde lunar ascent')
  else assert.equal(b.negative,0,'prograde '+q)
}
for(const [q,b] of Object.entries(burns)){
  near(b.deg,0,q==='rise'?.04:.001,'force axis '+q)
  near(b.relativeForce,0,q==='rise'?.00003:.00001,'force magnitude '+q)
}
for(const [q,limit] of Object.entries({sic:.2,sii:.5,sivb:.25,park:.25,tli:.8,capture:.2,orbit:.3,'orbit-1':.03,
  'orbit-2':.3,doi:.05,low:.1,brake:1.5,approach:.2,rise:.35,rendezvous:.5,depart:1.2})){
  assert(maps[q]?.n>=10,'ground track samples '+q)
  near(maps[q].percentOver50,0,limit,'ground rate percent '+q)
}
near(maps.final.metresPerSecond,0,.05,'final ground rate')
// Flow and tank tables use different accounting boundaries. Report
// both differences so a stage cannot silently drift away from its
// historical depletion data, even if the two species still sum to flow.
for(const [q,a,b] of [['sic',RELEASE,SEP1],['sii',SEP1,SEP2],['sivb',SEP2,SECO],['tli',TLI,TLI_END]]){
  const v=inventory[q],begin=launchTanks(a),end=launchTanks(b-1e-6)
  near(v.fuel+v.oxygen,v.flow,1e-5,'species closure '+q)
  for(const name of ['fuel','oxygen']){
    const tank=begin[name]-end[name]
    v[name+'LessTank']=v[name]-tank
    near(v[name]/tank,1,name==='fuel'?.025:.01,q+' '+name+' versus tank depletion')
  }
}
near(ledger.injected,inventory.tli.flow,.05,'TLI tank closure')
near(ledger.parkLoss,1051,.01,'park gross mass loss')
near(ledger.parkLiquid,1221,.01,'park available-liquid change')
// Scope the liquid, gas and gross mass accounts separately. AS-506 tables
// 20-5/7 give whole kg including lines and gas mixtures in the two tanks.
function thirdStage(){
  const begin=launchTanks(552.2),cut=launchTanks(SECO_COMMAND),park=launchTanks(SECO),
    restart=launchTanks(TLI),command=launchTanks(TLI_SHUTDOWN),end=launchTanks(TLI_END)
  function budget(a,b,gasGain,otherLoss,reportedLoss){
    const oxygen=a.oxygen-b.oxygen,hydrogen=a.fuel-b.fuel
    const inferredLoss=oxygen+hydrogen-gasGain+otherLoss
    near(inferredLoss,reportedLoss,1.01,'S-IVB rounded mass budget')
    return {oxygen,hydrogen,gasGain,otherLoss,inferredLoss,reportedLoss}
  }
  // Gas = LOX headspace + fuel headspace + bottled helium + start tank.
  // Other = spent cases, settling motor propellant and APS loss.
  const first=budget(begin,park,67-16+52-19+176-200+3-2,61+10-1+298-297,166571-135102)
  const coast=budget(park,restart,126-67+167-52+160-176+2-3,1+297-246,135102-134046)
  const second=budget(restart,end,205-126+286-167+108-160+3-2,246-237,134046-63116)
  near(coast.hydrogen,1081,.01,'§7.5 boiloff')
  near(coast.hydrogen-(167-52),966,.01,'§7.5 vent estimate')
  near(coast.hydrogen+coast.oxygen+restart.residual-park.residual,ledger.parkLiquid,.01,'park change')
  near(command.fuel+command.oxygen-end.fuel-end.oxygen,73,.01,'second decay')
  near(second.hydrogen+second.oxygen-ledger.injected,132,.02,'restart liquid minus TLI budget')
  // Sensitivity only. Net gas retained in the fuel tank and start sphere
  // goes against hydrogen. Attribute bottled helium to oxidizer headspace.
  // Apply the same measured tail and gas terms to all table 7-3 estimates.
  const meter=inventory.sivb
  const lead=launchTanks(SEP2).fuel-begin.fuel
  const gasFuel=52-19+3-2,gasOx=first.gasGain-gasFuel
  const residual=(o,h)=>({
    hydrogen:h+(cut.fuel-park.fuel)-gasFuel-meter.fuel,
    oxygen:o+(cut.oxygen-park.oxygen)-gasOx-meter.oxygen
  })
  const best=residual(begin.oxygen-cut.oxygen,begin.fuel-cut.fuel)
  near(best.hydrogen,-meter.fuelLessTank-lead-gasFuel,1e-5,'S-IVB hydrogen scope')
  near(best.oxygen,-meter.oxygenLessTank-gasOx,1e-5,'S-IVB oxygen scope')
  near(best.hydrogen,0,54,'unresolved first burn hydrogen')
  near(best.oxygen,0,25,'unresolved first burn oxygen')
  return {first,coast,second,lead,gasFuel,gasOx,liquidLessGasAndMeter:{
    best,puIndicated:residual(87187-61242,19756-14284),puVolumetric:residual(87360-61354,19786-14380),
    flowIntegral:residual(87119-61007,19753-14437)
  }}
}
for(const key of ['captureRemainder','doiRemainder','rendezvousRemainder','departRemainder','seaRemainder']){
  near(ledger[key],0,1e-4,'unaccounted mass '+key)
}
near(ledger.smRcs/LB,560,.2,'SM RCS')
near(ledger.descentOther,7.4*LB,.02,'descent consumables')
assert(finalFuel>=phase.landed.prop&&phase.landed.prop>0)
near(ledger.ascentOther,12*LB,1e-5,'ascent consumables')
near(apsRemaining,295*LB,.02,'APS reserve')
near(ledger.cmJets,entryPropellant,1e-5,'CM firing and dump')
near(phase.splash.time,GET.splash,2,'water contact')
const c=chemistry
near(c.cabinOxygen+c.water,c.hydrogen+c.oxygen,1e-5,'cell mass balance')
near(c.water,c.hydrogen*(1+.5*.0319988/.00201588),1e-5,'cell stoichiometry')
near(c.generatedKWh*3.6+c.rejectedMJ,c.hydrogen/.00201588*.28583,.001,'cell energy balance')
near(w.descent,w.lunar.slice(0,4).reduce((a,b)=>a+b),1e-9,'descent cells')
near(w.ascent,w.lunar[4]+w.lunar[5],1e-9,'ascent cells')
assert(lowEntryVolts>=25.5&&c.entryAh>0&&Math.min(...w.lunar)>0)

function invariants(planet,a,b){
  const energy=q=>(q.u*q.u+q.v*q.v)/2-planet.mu/q.r
  const drift={energy:Math.abs(energy(b)/energy(a)-1),momentum:Math.abs(b.v*b.r/(a.v*a.r)-1)}
  assert(Math.max(drift.energy,drift.momentum)<1e-7,'free coast conservation')
  return drift
}
const gravity={
  earth:invariants(EARTH,phase.park.orbit,phase.tli.orbit),
  moon:invariants(MOON,phase.rendezvous.orbit,coastStart)
}

// Conservative upper bound on angular travel, independent of the shooting
// solver. Assume a monotonically rising ascent to 10 nmi in 434.88 s.
// After the 13 s pitch-over allow ANY steering. See docs/audit/flight.md.
function ascentArc(){
  const T=434.88, R=MOON.radius-2, top=MOON.radius+18521, hz=300
  const curve=t=>{
    const u=Math.max(0,Math.min(1,(t-10)/13))
    return u*u*(3-2*u)
  }
  let vmax=MOON.omega*MOON.radius,centrifugal=0,earlyX=0,earlyY=0,late=0
  for(let k=0;k<hz*T;k++){
    const t=k/hz,t1=Math.min(T,(k+1)/hz)
    // Overestimate available acceleration and remaining flight time
    // on every short cell. Use opposite endpoints for decreasing terms.
    const dv=(t1-t)*15667.5/((10776.6-4848*t1/T)*LB)
    const w=T-t
    let forward=1
    if(t<23){
      forward=t<6?Math.sin(3.2*DEG):Math.sin(53.1*DEG*curve(t1))
      earlyX+=w*forward*dv
      earlyY+=w*Math.cos(51*DEG*curve(t))*dv
    }else late+=w*dv
    vmax+=forward*dv
    centrifugal+=w*vmax*vmax/R*(t1-t)
  }
  const y=18518+MOON.mu/(top*top)*T*T/2-centrifugal-earlyY
  const maxDeg=((earlyX+Math.sqrt(late*late-y*y))/R-MOON.omega*T*(R/top)**2)/DEG
  const requiredDeg=SITE.lon-12.99-MOON.omega*T/DEG
  const flownDeg=(phase.rendezvous.orbit.theta-phase.rise.orbit.theta)/DEG
  assert(minimumRisingSpeed>=0&&flownDeg<maxDeg&&maxDeg<requiredDeg)
  return {maxDeg,requiredDeg,flownDeg,westShortfallKm:(requiredDeg-flownDeg)*DEG*MOON.radius/1000}
}
console.log(JSON.stringify({frames,steps,phases:sequence.length,splash:s.stats.waterAt,translations:pulsed.size,
  transfers,burns,maps,inventory,thirdStage:thirdStage(),chemistry,ledger,gravity,ascent:ascentArc()},(_,v)=>typeof v==='number'?+v.toPrecision(9):v,2))
