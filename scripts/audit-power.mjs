// Run with node --import tsx scripts/audit-power.mjs. No rendering,
// mission replay or network access required.
import {reactants,loadPower,tickPower,lunarMeter,lunarFeeds} from '../src/flight/power.ts'
import {GET,LB} from '../src/flight/transfer.ts'

function schedule(dt=Infinity,light=true){
  const w=reactants(),timeline={}
  w.cabinLight=light
  const start=w.hydrogen+w.oxygen
  let t=0,voltSeconds=0,ampSeconds=0,cycles=0,minimum=Infinity,peak=-Infinity
  const add=(from,to)=>{
    loadPower(w,from)
    if(from<GET.sm){
      voltSeconds+=w.main*(to-from)
      ampSeconds+=w.amps*(to-from)
    }
    tickPower(w,from,to)
    if(to>=GET.undock&&to<GET.discard){
      const bus=lunarMeter(w,to)
      peak=Math.max(peak,bus.current)
      minimum=Math.min(minimum,bus.lmp,bus.cdr)
    }
    cycles++
  }
  const markers={cruise:GET.undock,pdi:GET.pdi+26,braking:GET.touchdown,ground:GET.liftoff,
    ascent:GET.discard,service:GET.sm,entry:GET.splash}
  const epochs=new Set([...Object.values(markers),...lunarFeeds.map(f=>f.at)])
  for(const boundary of [...epochs].sort((a,b)=>a-b)){
    const label=Object.keys(markers).find(k=>markers[k]===boundary)
    const end=boundary-.0001
    while(t<end){
      const next=Math.min(t+dt,end)
      add(t,next);t=next
    }
    if(label)timeline[label]={mainV:w.main,mainA:w.amps,batteryV:w.batteryBus,batteryA:w.batteryAmps}
    tickPower(w,t,boundary);t=boundary
  }
  // Independent checks from measured tank losses and charge delivery.
  const hydrogen=54.1*LB-w.hydrogen,oxygen=615*LB-w.oxygen
  const expectedWater=hydrogen*(.00201588+.5*.0319988)/.00201588
  const oxygenOther=.000054*GET.sm-(.000054-.000026)*(GET.discard-GET.undock)
  const heatMJ=hydrogen*285830/(.00201588*1e6)-w.energy*3.6
  return {cycles,timeline,
    meanCMV:voltSeconds/GET.sm,meanCMA:ampSeconds/GET.sm,cmAh:ampSeconds/3600,
    energyKWh:w.energy,heatMJ:w.waste,waterKg:w.water,
    hydrogenKg:hydrogen,oxygenKg:oxygen,remainingH2Kg:w.hydrogen,remainingO2Kg:w.oxygen,
    nonStackOxygenKg:oxygenOther,
    residual:{massKg:start-w.hydrogen-w.oxygen-w.water-oxygenOther,
      waterKg:expectedWater-w.water,heatMJ:heatMJ-w.waste},
    minimumLMV:minimum,peakLMA:peak,descentUsedAh:1600-w.descent,ascentUsedAh:592-w.ascent,
    remainingBySourceAh:w.lunar,entryUsedAh:103-w.entry,entryLeftAh:w.entry,overloadSeconds:w.overload}
}
// Read from NASA TN D-6976, fig. 15, PDF p.16. The source fit uses the
// solid line, not the individual LM-5 markers (upward triangles).
function characteristic(){
  const q=lunarMeter(reactants(),GET.pdi).sources,I=[5,10,20,30,40,50,60]
  function fit(s,v,flight){
    const mean=a=>a.reduce((t,x)=>t+x,0)/a.length
    const R=(mean(I)*mean(v)-mean(I.map((i,j)=>i*v[j])))/(mean(I.map(i=>i*i))-mean(I)**2)
    const residual=points=>points.map(([i,V])=>s.emf-s.batteryResistance*i-V)
    const curve=residual(I.map((i,j)=>[i,v[j]]))
    return {interceptV:mean(v)+R*mean(I),slopeOhm:R,maxSolidErrorV:Math.max(...curve.map(Math.abs)),
      lm5ErrorV:residual(flight)}
  }
  return {
    descent:fit(q[0],[31.02,30.82,30.39,29.95,29.40,28.98,28.53],
      [[8.6,30.84],[9.5,30.80],[11.1,30.70],[12.0,30.70],[13.8,30.68],[15.6,30.36]]),
    ascent:fit(q[4],[30.81,30.60,30.33,29.79,29.34,29.02,28.75],[[16.4,30.65]])
  }
}
function lunarSchedule(){
  const w=reactants(),rows=[]
  let t=0,closure=0,wh=0,low=Infinity
  for(let j=0;j<lunarFeeds.length;j++){
    const f=lunarFeeds[j],end=lunarFeeds[j+1]?.at??GET.discard
    tickPower(w,t,f.at)
    const a=lunarMeter(w,f.at)
    tickPower(w,f.at,end-1e-5)
    const b=lunarMeter(w,end-1e-5)
    if(a&&b){
      for(const m of [a,b]){
        const branches=m.sources.reduce((W,s)=>W+(s.emf-s.amps*s.resistance)*s.amps,0)
        closure=Math.max(closure,Math.abs(m.watts-branches))
        if(!f.tap)low=Math.min(low,m.lmp,m.cdr)
      }
      rows.push({from:f.at,watts:f.watts,tie:!!f.tied,pilotV:b.lmp,commanderV:b.cdr,
        online:b.sources.map((s,i)=>s.connected?i+1:'').join(''),amps:b.sources.map(s=>s.amps),
        usedDescentAh:1600-w.descent,usedAscentAh:592-w.ascent})
      wh+=f.watts*(end-f.at)/3600
    }
    tickPower(w,end-1e-5,end);t=end
  }
  return {rows,minimumHighTapV:low,wattHours:wh,worstBusResidualW:closure,
    usedAh:w.lunar.map((q,i)=>(i<4?400:296)-q),deltaAh:[w.lunar[0]-w.lunar[1],w.lunar[2]-w.lunar[3]]}
}

// Repeatable off-nominal tests. Compare a single step to short steps
// across depletion, reverse flow and every contactor transition.
function faults(){
  let seed=17
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const max={ah:0,seconds:0,amps:0,volts:0}
  let closure=0,reversals=0,steps=0,ports=0,bad=0
  for(let run=0;run<600;run++){
    const w=reactants()
    w.lunar=w.lunar.map(c=>rnd()<.2?0:c*rnd()**5)
    const [a,b,c,d,e,f]=w.lunar
    w.descent=a+b+c+d; w.ascent=e+f
    w.cabinLight=rnd()<.5
    const point=lunarFeeds[run%lunarFeeds.length].at
    let t=point-rnd()*195
    const goal=t+300+rnd()**5*40000
    const s=structuredClone(w)
    tickPower(w,t,goal)
    const dt=run%13===0?.41:7.18
    while(t<goal){
      const n=Math.min(t+dt,goal)
      tickPower(s,t,n)
      t=n
      if(++steps%30===0){
        const m=lunarMeter(s,t)
        if(m){
          const sum=m.sources.reduce((v,b)=>v+b.amps,0)
          if(m.sources.some(b=>b.amps<0))reversals++
          if(Math.abs(sum-m.current)>1e-8)bad++
          let p=m.sources.reduce((v,b)=>v+b.bus*b.amps,0)
          if(m.cdr&&m.lmp)closure=Math.max(closure,Math.abs(p-m.watts))
          ports++
        }
      }
    }
    for(const q of w.lunar)if(q<0||!Number.isFinite(q))bad++
    const err={ah:Math.max(...s.lunar.map((v,i)=>Math.abs(v-w.lunar[i]))),seconds:Math.abs(s.overload-w.overload),amps:Math.abs(s.batteryAmps-w.batteryAmps),volts:Math.abs(s.batteryBus-w.batteryBus)}
    for(const [key,v] of Object.entries(err))max[key]=Math.max(max[key],v)
  }
  return {max,closure,reversals,steps,ports,bad}
}

const one=schedule(),many=schedule(1),dark=schedule(Infinity,false)
const partitionError={}
for(const [key,v] of Object.entries(one)){
  if(typeof v==='number'&&key!=='cycles')partitionError[key]=many[key]-v
}
const direct=reactants()
tickPower(direct,0,GET.splash)
const lm=lunarSchedule()
partitionError.largestSourceAh=Math.max(...direct.lunar.map((q,i)=>Math.abs(q-many.remainingBySourceAh[i])))
const stacks=[]
for(let n=3;n>=0;n--){
  const w=reactants()
  w.stacks=w.stacks.map((_,i)=>i<n)
  loadPower(w,0)
  stacks.push({n,V:w.main,A:w.amps,ampsPerStack:n?w.amps/n:0})
}
const lampSavings={cmKWh:one.energyKWh-dark.energyKWh,
  descentAh:one.descentUsedAh-dark.descentUsedAh,ascentAh:one.ascentUsedAh-dark.ascentUsedAh,
  entryAh:one.entryUsedAh-dark.entryUsedAh}
console.log(JSON.stringify({nominal:one,partitionError,stacks,lampSavings,lm,characteristic:characteristic(),
  faults:process.argv.includes('--stress')?faults():undefined,
  singleStep:{energyKWh:direct.energy,descentUsedAh:1600-direct.descent,ascentUsedAh:592-direct.ascent,
    entryUsedAh:103-direct.entry}},(_,v)=>typeof v==='number'?+v.toPrecision(10):v,2))

