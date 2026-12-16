import {clamp} from './math.ts'
import {LB,GET} from './transfer.ts'

// Apollo 11 Mission Report §§8.2, 8.3, 8.11 and 9.3. The 103 Ah
// conservative entry reserve is the reported lower bound before separation.
const FARADAY=96485.33212
const capacity=[400,400,400,400,296,296]
const entry={capacity:103,resistance:.038,knee:1/1.8}
export const reactants=()=>({
  hydrogen:54.1*LB, oxygen:615*LB, water:0, energy:0, waste:0,
  stacks:[true,true,true], main:29.4, amps:68.7,
  descent:1600, ascent:592, lunar:capacity.slice(), entry:entry.capacity,
  batteryBus:29.5, batteryAmps:0, overload:0, cabinLight:true, afloat:false, pumps:0,
})
export type Power=ReturnType<typeof reactants>
export function load(watts:number,emf:number,resistance:number){
  // Stable high-voltage root of P=I(E−IR). Beyond the maximum power
  // point bound delivery at E²/(4R) and let the bus trip on undervoltage.
  if(emf<=0)return {volts:0,current:0}
  const power=Math.max(0,watts)
  const d=emf*emf-4*resistance*power
  const volts=.5*(emf+Math.sqrt(Math.max(0,d)))
  return {volts,current:d<0?volts/resistance:power/volts}
}

const lampWatts=54
const hms=(h:number,m:number,s=0)=>3600*h+60*m+s
// Branch ordering is batteries 1...6. The normal feeds take 1,2,5
// to the pilot's bus, 3,4,6 to the commander's. During the extended
// surface stay the two sides share load through the balance tie.
const pilot=0b010011,commander=0b101100
const lower=0b001111,upper=0b110000,both=lower|upper
const peak=2471,stay=890.2,ascent=1577
const ready=1400,flying=2090
// Epoch evidence and fitted demand are separated in docs/audit/power.md.
// The earlier short checkout on 17 cells is distinct from activation.
type Feed={at:number,mask:number,watts:number,tied?:boolean,tap?:boolean}
export const lunarFeeds:readonly Feed[]=[
  {at:hms(82,59,35),mask:lower,watts:550,tied:true,tap:true},
  {at:hms(83,26,40),mask:0,watts:0},
  {at:hms(95,54),mask:lower,watts:ready},
  // Equivalent exercise within ACT-36/37. Exact switch times unknown.
  {at:hms(97,25,30),mask:upper,watts:ready},
  {at:hms(97,28,30),mask:lower,watts:ready},
  {at:GET.undock,mask:lower,watts:flying},
  {at:hms(102,8,33),mask:both,watts:flying},
  {at:GET.pdi,mask:both,watts:peak},
  {at:GET.pdi+26,mask:both,watts:flying},
  {at:GET.touchdown,mask:both,watts:ready},
  {at:hms(102,55),mask:lower,watts:ready},
  {at:hms(104,35),mask:lower,watts:stay,tied:true},
  {at:hms(121,43),mask:lower,watts:ready},
  {at:hms(123,56,53),mask:upper|0b001010,watts:ready},
  {at:GET.liftoff-300,mask:upper,watts:ready},
  {at:GET.liftoff,mask:upper,watts:ascent},
]
const changes=[...lunarFeeds.map(f=>f.at),GET.discard,GET.sm]
function feeds(t:number):Feed|undefined{
  if(t<lunarFeeds[0].at||t>=GET.discard)return
  for(let i=lunarFeeds.length-1;i>=0;i--)if(t>=lunarFeeds[i].at){
    const f=lunarFeeds[i]
    return f.mask?f:undefined
  }
}
function activePower(w:Power,f:Feed){
  return f.watts-(w.cabinLight?0:lampWatts)
}

// Loaded battery characteristic fitted to NASA TN D-6976 fig. 15.
// The end of the nominal Ah budget references the sample-cell tests
// at 1.41 V/cell. Feeder losses and imbalance are model parameters.
const line=.006
const spread=[-.0018,.10531]
const R=[.046,.046,.046,.046,.039,.039]
const G=R.map((r,i)=>(1+(i<4?(i%2?1:-1)*spread[i>>1]:0))/(r+line))
const lowG=G.map((g,i)=>i<4?1/(1/g-R[i]*3/20):g)
function emf(q:number,i:number,tap:boolean){
  if(tap&&i<4)return 17*1.62
  const e=i<4?31.28:31
  const end=20*1.41+(i<4?25:50)*R[i]
  const taper=Math.max(0,1-q/(.8*capacity[i]))
  return e-(e-end)*taper*taper
}

// Recover legacy saves without creating or throwing away Ah. There is
// no record of the original split in an aggregate-only checkpoint.
function charges(w:Power){
  const q=w.lunar
  const descentValid=q?.length===6&&q[0]+q[1]+q[2]+q[3]===w.descent
  const ascentValid=q?.length===6&&q[4]+q[5]===w.ascent
  if(descentValid&&ascentValid)return q
  const d=clamp(w.descent/4,0,400),a=clamp(w.ascent/2,0,296)
  const recovered=[d,d,d,d,a,a]
  if(descentValid)for(let i=0;i<4;i++)recovered[i]=q[i]
  if(ascentValid)for(let i=4;i<6;i++)recovered[i]=q[i]
  return recovered
}
function connected(q:number[],mask:number){
  for(let i=0;i<6;i++)if(q[i]<=0)mask&=~(1<<i)
  return mask
}

// Solve P = V Σgᵢ(Eᵢ−V) at the high root, including any reverse current.
// The ECA warning leaves reverse-current isolation to the crew.
function circuit(q:number[],mask:number,p:number,tap:boolean,amps?:number[]){
  if(!mask)return {volts:0,current:0}
  const g=tap?lowG:G
  let ge=0,sum=0
  for(let i=0;i<6;i++)if(mask&(1<<i)){
    const e=emf(q[i],i,tap)
    ge+=e*g[i];sum+=g[i]
    if(amps)amps[i]=e
  }
  const bus=load(p,ge/sum,1/sum)
  if(amps)for(let i=0;i<6;i++)if(mask&(1<<i))amps[i]=(amps[i]-bus.volts)*g[i]
  return bus
}
function lunarLoad(q:number[],f:Feed,p:number,amps?:number[]){
  const mask=connected(q,f.mask)
  if(f.tied){
    const bus=circuit(q,mask,p,!!f.tap,amps)
    return {lmp:bus.volts,cdr:bus.volts,current:bus.current}
  }
  const a=circuit(q,mask&pilot,p/2,false,amps)
  const b=circuit(q,mask&commander,p/2,false,amps)
  return {lmp:a.volts,cdr:b.volts,current:a.current+b.current}
}

/** A read-only sample for Learn and the power audit, with signed branch currents. */
export function lunarMeter(w:Power,t:number){
  const f=feeds(t)
  if(!f)return
  const amps=capacity.map(()=>0),q=charges(w),watts=activePower(w,f)
  const bus=lunarLoad(q,f,watts,amps)
  const g=f.tap?lowG:G
  const sources=q.map((ah,i)=>({
    ah,amps:amps[i],connected:!!(f.mask&(1<<i))&&ah>0,
    emf:emf(ah,i,!!f.tap),resistance:1/g[i],batteryResistance:R[i]*(f.tap&&i<4?17/20:1),
    bus:(1<<i)&pilot?bus.lmp:bus.cdr
  }))
  return {...bus,watts,tied:!!f.tied,sources}
}

// Synchronous solver scratch, never referenced by state or the meter.
// Reverse current loads the other sources. The accounting grants no
// reusable Ah to a primary battery receiving this current.
const scratch=()=>capacity.map(()=>0)
const k1=scratch(),k2=scratch(),k3=scratch(),k4=scratch(),probe=scratch(),next=scratch()
function shift(q:number[],mask:number,k:number[],h:number){
  for(let i=0;i<6;i++)if(mask&(1<<i))probe[i]=q[i]-h*Math.max(0,k[i])
}
function trial(q:number[],mask:number,p:number,tap:boolean,seconds:number){
  const h=seconds/3600
  shift(q,mask,k1,h/2);circuit(probe,mask,p,tap,k2)
  shift(q,mask,k2,h/2);circuit(probe,mask,p,tap,k3)
  shift(q,mask,k3,h);circuit(probe,mask,p,tap,k4)
  let dry=false
  for(let i=0;i<6;i++)if(mask&(1<<i)){
    const used=h/6*(Math.max(0,k1[i])+2*Math.max(0,k2[i])+2*Math.max(0,k3[i])+Math.max(0,k4[i]))
    next[i]=q[i]-used
    if(next[i]<=0)dry=true
  }
  return dry
}

function runCircuit(q:number[],mask:number,p:number,tap:boolean,seconds:number){
  let elapsed=0,safe=0
  while(elapsed<seconds&&mask){
    const start=circuit(q,mask,p,tap,k1)
    // All powered combinations at their scheduled loads hold above
    // 24 V down to the final participating pack. An open bus cannot.
    let step=Math.min(30,seconds-elapsed)
    let dry=trial(q,mask,p,tap,step)
    // Resolve a change of current direction before integrating any
    // reverse draw. The no-recharge rule has a kink at zero current.
    while(step>.05&&k1.some((a,i)=>(mask&(1<<i))&&a*k4[i]<0)){
      step*=.5
      dry=trial(q,mask,p,tap,step)
    }
    if(dry){
      // Hold the active set fixed for the trial. Find the *first*
      // zero, then immediately solve again with that branch removed.
      let lo=0,hi=step
      for(let j=0;j<42;j++){
        const mid=(lo+hi)/2
        if(trial(q,mask,p,tap,mid))hi=mid
        else lo=mid
      }
      step=hi
      trial(q,mask,p,tap,step)
    }
    for(let i=0;i<6;i++)if(mask&(1<<i)){
      q[i]=Math.max(0,next[i])
      if(q[i]===0)mask&=~(1<<i)
    }
    if(start.volts>=24)safe+=step
    elapsed+=step
  }
  return Math.min(seconds,safe)
}
function dischargeLunar(w:Power,f:Feed,seconds:number){
  const q=charges(w),mask=connected(q,f.mask),p=activePower(w,f)
  w.lunar=q
  const available=f.tied?runCircuit(q,mask,p,!!f.tap,seconds):
    Math.min(runCircuit(q,mask&pilot,p/2,false,seconds),runCircuit(q,mask&commander,p/2,false,seconds))
  w.descent=q[0]+q[1]+q[2]+q[3]
  w.ascent=q[4]+q[5]
  return available
}

function entryDemand(w:Power){
  return (w.afloat?452+28*w.pumps:2460)+(w.cabinLight?lampWatts:0)
}
const maxEMF=31.2,span=2.4,minEMF=maxEMF-span
function entryLoad(charge:number,watts:number){
  if(charge<=0)return {volts:0,current:0}
  const fraction=clamp(charge/(entry.capacity*entry.knee))
  return load(watts,minEMF+span*fraction,entry.resistance)
}

// Constant-power discharge, q in Ah. The loaded terminal voltage is
// constant above the knee, with a linear *open-circuit* taper below it.
// In the taper integrate V(q) dq = P dt/3600, so accelerated coasts
// and single frames cross the same voltage and charge boundaries.
function dischargeEntry(w:Power,p:number,seconds:number){
  const {capacity,resistance,knee}=entry
  const kneeAh=capacity*knee,slope=span/kneeAh
  let q=w.entry
  if(q<=0)return 0
  const amp=load(p,maxEMF,resistance).current
  const plateau=Math.min(seconds,Math.max(0,q-kneeAh)*3600/amp)
  q-=plateau*amp/3600
  const rest=seconds-plateau
  if(rest<=0){w.entry=q;return seconds}
  const k=4*resistance*p
  const primitive=(q:number)=>{
    const e=minEMF+q*slope
    const a=Math.sqrt(Math.max(0,e*e-k))
    return (e*e+e*a-k*Math.log(e+a))/(4*slope)
  }
  const start=primitive(q)
  const target=start-p*rest/3600
  const threshold=25.5
  // At V=threshold, E=V+PR/V. Account only for actual seconds below
  // threshold, including any part of the step after a battery runs dry.
  const cutoff=clamp((threshold+p*resistance/threshold-minEMF)/slope,0,q)
  const safe=plateau+Math.min(rest,(start-primitive(cutoff))*3600/p)
  if(target<=primitive(0))q=0
  else{
    // Derivative of the primitive is the loaded terminal voltage.
    const before=q
    for(let j=0;j<3;j++){
      const v=load(p,minEMF+q*slope,resistance).volts
      q=clamp(q-(primitive(q)-target)/v,0,before)
    }
  }
  w.entry=q
  return safe
}

// A switch changes current immediately at a checklist hold. Only a
// positive advance in mission time consumes charge or reactants.
export function loadPower(w:Power,t:number){
  if(t>=GET.sm){
    const battery=entryLoad(w.entry,entryDemand(w))
    w.main=w.batteryBus=battery.volts
    w.amps=w.batteryAmps=battery.current
    return
  }
  mainLoad(w,t>=GET.undock&&t<GET.discard)
  const f=feeds(t)
  if(!f){
    w.batteryAmps=0
    w.batteryBus=t<GET.discard?w.main:0
    return
  }
  w.lunar=charges(w)
  const bus=lunarLoad(w.lunar,f,activePower(w,f))
  // The legacy one-voltage display represents P_total / I_total.
  // Equal split loads give a harmonic mean. A missing side reads zero.
  w.batteryBus=bus.lmp===bus.cdr?bus.lmp:2*bus.lmp*bus.cdr/(bus.lmp+bus.cdr)
  w.batteryAmps=bus.current
}
function mainLoad(w:Power,solo:boolean){
  const n=w.stacks.filter(Boolean).length
  const live=n>0&&w.hydrogen>0&&w.oxygen>0
  const watts=(solo?1820:1995)+(w.cabinLight?lampWatts:0)
  const cell=load(watts,30.43,.045/Math.max(1,n))
  w.main=live?cell.volts:0
  w.amps=live?cell.current:0
}
function supply(w:Power,lm:boolean,seconds:number){
  // The 31 cells in each series stack see its share of the total bus
  // current. Two electrons per H₂ molecule. Metabolic oxygen is a
  // separate sink and continues even with all three stacks off.
  const rate=31*w.amps/(2*FARADAY)
  const h=rate*.00201588,o=rate*.5*.0319988
  const cabin=lm?.000026:.000054
  const hTime=h?w.hydrogen/h:Infinity,oTime=w.oxygen/(o+cabin)
  const live=Math.min(seconds,hTime,oTime)
  w.hydrogen=hTime<=live?0:Math.max(0,w.hydrogen-h*live)
  w.oxygen=oTime<=live?0:Math.max(0,w.oxygen-o*live-cabin*seconds)
  w.water+=(h+o)*live
  const power=w.main*w.amps
  w.energy+=power*live/3.6e6
  w.waste+=Math.max(0,rate*285830-power)*live/1e6
  return w.main>=25.5?live:0
}

export function tickPower(w:Power,from:number,to:number){
  if(to<=from||to<=0)return
  let t=Math.max(0,from)
  while(t<to){
    const end=Math.min(to,changes.find(change=>change>t)??to)
    const seconds=end-t,lm=t>=GET.undock&&t<GET.discard
    let safe=seconds
    if(t>=GET.sm)safe=dischargeEntry(w,entryDemand(w),seconds)
    else{
      mainLoad(w,lm)
      safe=supply(w,lm,seconds)
      const f=feeds(t)
      if(f)safe=Math.min(safe,dischargeLunar(w,f,seconds))
    }
    w.overload=Math.max(0,w.overload-safe)+(seconds-safe)
    t=end
  }
  // The displays read the new configuration at the time on the clock.
  loadPower(w,to)
}
