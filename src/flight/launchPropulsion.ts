import settling from '../data/settling.json'
import {clamp,interpolate,mix,smooth} from './math.ts'

// AS-506 flight evaluation, tables 2-2, 20-1, 20-3, 20-5 and 20-9.
// The mass ledger describes the entire vehicle. The tank ledger (tables
// 5-2, 6-2, 7-3) has different boundaries. A tank can lose liquid to
// the pressurisation circuit without that mass leaving the vehicle.
export const RELEASE=.3,CECO1=135.2,OECO1=161.63,SEP1=162.3
export const RING=192.3,ESCAPE=197.9,CECO2=460.62,OECO2=548.22,SEP2=549
export const SECO_COMMAND=699.34,SECO_MASS=699.54,SECO=700,PARK_INSERTION=709.34
export const STACK=2_899_008,TO_ORBIT=135_102
const opening2=164,main2=166.2,opening3=552.2,main3=554.7
const valve2=498
const progress=(t:number,a:number,b:number)=>clamp((t-a)/(b-a))

// Effective axial thrust in newtons, common to the flight reconstruction,
// visual settling jets and live readings. Both starts overlap separation.
export const settlingThrust=(t:number)=>t<SEP1?336000*progress(t,162.16,SEP1):
  t<SEP2?336000*(1-progress(t,165.95,166.57))+32000*progress(t,548.9,SEP2):
  32000*(1-progress(t,552.55,553.1))

// A piecewise linear flow trace, integrated exactly to arbitrary time.
// Propellant and delivered impulse never depend on the rendering cadence.
type Knot=[number,number]
function trace(nodes:Knot[]){
  const area=[0]
  for(let i=1;i<nodes.length;i++){
    const [a,u]=nodes[i-1],[b,v]=nodes[i]
    area.push(area[i-1]+.5*(u+v)*(b-a))
  }
  const n=nodes.length-1
  const integral=area[n]
  function curve(t:number){
    if(t<=nodes[0][0])return {rate:nodes[0][1],used:0}
    if(t>=nodes[n][0])return {rate:nodes[n][1],used:1}
    let i=1
    while(nodes[i][0]<t)i++
    const [a,u]=nodes[i-1],[b,v]=nodes[i]
    const rate=mix(u,v,(t-a)/(b-a))
    return {rate,used:(area[i-1]+.5*(u+rate)*(t-a))/integral}
  }
  return Object.assign(curve,{integral})
}
// Fixed-integral quadratic or power-law tail. Normalize the independent
// mass and impulse measurements over the same shutdown interval.
function decay(t:number,from:number,to:number,level:number,impulse:number){
  const u=1-progress(t,from,to),k=(to-from)*level/impulse
  return {left:u**k,thrust:level*u**(k-1)}
}

// F-1. Force reconstructed at standard sea-level conditions, table 5-1,
// in engine order 5 (centre), 1, 2, 3, 4. The pressure correction uses
// the projected area of one exit. Buildup curves follow fig. 5-2.
export const f1Sea=[6674000,6740000,6674000,6725000,6783000] as const
const totalSea=f1Sea.reduce((a,b)=>a+b,0)
const mainDelay=[-.001,.28,.589,.259,.535]
const riseTime=[-3.49,-3.13,-3,-2.92,-2.7,-2.48,-2.22,-1.96,-1.73,-1.4,-1.08]
const riseLevel=[0,.012,.056,.317,.633,.751,.832,.936,.99,.998,1]
export function ignition(t:number,index:number){
  return interpolate(t-mainDelay[index],riseTime,riseLevel)
}
// Estimated average per hold-down position from fig. 9-1.
export const restraint=(t:number)=>t>=.9?0:4000*interpolate(t,
  [.3,.321,.4,.47,.62,.748,.8,.9],[260,328,354,346,318,236,166,0])

// Mainstage flow variation from fig. 5-3. Each segment is normalised
// to vehicle weighing, independently of the instantaneous flow reading.
const five=trace([[RELEASE,13185],[10,13183],[45,13201],[80,13279],[110,13329],[CECO1,13350]])
const four=trace([[CECO1,10691],[147,10637],[OECO1,10653]])
const pilotFlow=trace([[-6.4,0],[-4,.08],[-3.36,.11],[-2.48,.68],[-1.91,.971],[-1,1.001],[RELEASE,1]])
export const f1Exit=10.48
const endCentre1=135.88
const term1=2659605,term4=10612096

function first(t:number,p:number,tune:number,startBias:number){
  tune+=startBias*(1-smooth(20,75,t))
  const cap=2145798-28356
  let mass:number,prop:number,flow:number,inner:number,outer:number,aux=0
  let lighting=0
  if(t<RELEASE){
    const run=pilotFlow(t)
    // 39,374 kg left the tanks and the vehicle mass fell by 39,307 kg.
    mass=2938315-39307*run.used
    prop=cap-39374*run.used
    flow=run.rate*39374/pilotFlow.integral
    let total=0
    inner=0
    for(let k=0;k<5;k++){
      const f=(f1Sea[k]+(101325-p)*f1Exit)*ignition(t,k)
      total+=f
      if(f>0)lighting++
      if(!k)inner=f
    }
    const q=progress(t,-1.22,RELEASE)
    outer=mix(total-inner,13185*tune*(1-f1Sea[0]/totalSea)-4*f1Exit*p,q)
    inner=mix(inner,13185*tune*f1Sea[0]/totalSea-f1Exit*p,q)
  }else if(t<CECO1){
    const run=five(t)
    mass=STACK-1788819*run.used
    prop=2078068-1790732*run.used
    flow=run.rate
    const fraction=mix(f1Sea[0]/totalSea,1-10691/13350,run.used)
    inner=flow*fraction*tune-f1Exit*p
    outer=flow*(1-fraction)*tune-4*f1Exit*p
  }else if(t<OECO1){
    const run=four(t),centre=decay(t,CECO1,endCentre1,2659*tune-f1Exit*p,term1)
    mass=1110189-281799*run.used-908*(1-centre.left)-190*progress(t,endCentre1,138)
    prop=287336-282789*run.used-908*(1-centre.left)
    flow=run.rate+908*centre.thrust/term1
    inner=centre.thrust
    outer=run.rate*tune-4*f1Exit*p
  }else{
    const out=decay(t,OECO1,SEP1,10653*tune-4*f1Exit*p,term4)
    const u=progress(t,162.16,SEP1)
    mass=823625+3634*out.left+33*(1-u)
    prop=3639*out.left
    flow=3634*out.thrust/term4
    inner=0
    outer=out.thrust
    aux=settlingThrust(t)
  }
  return {stage:1,count:t<RELEASE?lighting:(inner>0?1:0)+(outer>0?4:0),capacity:cap,
    mass,prop,flow,inner,outer,aux,thrust:inner+outer+aux}
}


// S-II, AS-506 §§6.2–6.5, fig. 6-3. The engine mixture shift takes
// several seconds. There are four thrust-producing J-2s after CECO.
// A separate centre trace carries the residual engine impulse.
// The report gives the time of full thrust and transient propellant,
// but no pressure trace. Reconstruct an area equivalent to 582 kg.
const start2=trace([[opening2,0],[164.62,4],[165,20],[165.2,560],[165.83,2748.81],[main2,4391]])
const high=trace([[main2,4391],[168.5,4391],[171.26,5133],[224.04,5141.516],[325,5130],[CECO2,5124.792]])
const low=trace([[CECO2,4107.537],[461.64,4093.107],[494.84,4086],[496.5,4035],
  [valve2,3532],[499.5,3119],[501.4,3093],[514.04,3082.769],[544.04,3059.402],[547.97,3054],[OECO2,2783.479]])
export const ratio2=(t:number)=>interpolate(t,[main2,168.5,171.26,224.04,494.84,496.5,valve2,499.5,514.04,544.04],
  [5,5,5.55,5.564,5.54,5.47,4.94,4.37,4.36,4.29])
const stage2Low=4183,stage2High=4150.2
const stage2Isp=(mr:number)=>mix(stage2High,stage2Low,clamp((5.564-mr)/(5.564-4.34)))
// Allocate the measured 435,498 kg by integrating each mainstage segment.
const highUse=435498*(high.integral/stage2High)/(high.integral/stage2High+low.integral/stage2Low)
const lowUse=435498-highUse
const centreRatio=1017.255/5124.792
// §6.4 gives 5% at 0.3 s. Fit the area to the 49 kg centre
// shutdown allowance and terminate the last 5% over another 0.1 s.
const shoulder=(49*stage2High/1017255-.0575)/.15
const centre2=trace([[CECO2,1],[CECO2+.1,shoulder],[CECO2+.3,.05],[CECO2+.4,0]])
const low5=OECO2+.75
const tail5=.05*2783479
const tailIntegral=581916+.5*tail5*(SEP2-low5)
function shut2(t:number){
  const end=decay(t,OECO2,low5,2783479-tail5,581916-.75*tail5)
  const u=progress(t,low5,SEP2)
  const thrust=end.thrust+tail5*(1-u)
  const rest=end.left*(581916-.75*tail5)+tail5*Math.max(0,low5-t)+.5*tail5*(SEP2-low5)*(1-u)**2
  return {thrust,left:rest/tailIntegral}
}
const endMixture=ratio2(OECO2)
function second(t:number,tune:number,lateBias:number){
  const cap=442393-3261
  const cases=(t>=RING?3982:0)+(t>=ESCAPE?4042:0)
  const aux=settlingThrust(t)
  let mass:number,prop:number,flow:number,inner:number,outer:number
  if(t<opening2){
    const u=progress(t,SEP1,163.04),v=progress(t,163.04,opening2)
    mass=658630-83*u-184*v
    inner=outer=flow=0;prop=cap
  }else if(t<main2){
    const run=start2(t)
    mass=658363-595*run.used-309*progress(t,opening2,main2)
    flow=1000*run.rate/4170
    prop=cap-582*run.used
    inner=200*run.rate
    outer=800*run.rate
  }else if(t<OECO2){
    const mr=ratio2(t),eff=stage2Isp(mr)
    const a=high(t),b=low(t)
    const centre=centre2(t)
    const late=t>=CECO2
    const primary=1000*(late?b.rate:a.rate)
    inner=late?1017255*centre.rate:primary*centreRatio
    outer=late?primary:primary-inner
    flow=primary/eff+(late?inner/stage2High:0)
    // The independently reconstructed tank integrals do not have the
    // same system boundary as propellant plus venting in table 20-9.
    mass=657459-cases-highUse*a.used-lowUse*b.used-49*centre.used
    prop=cap-582-(highUse*a.used+lowUse*b.used)*(438374/435498)-49*centre.used
  }else{
    const run=shut2(t)
    inner=0;outer=run.thrust
    flow=outer/stage2Isp(endMixture)
    mass=213757+129*run.left+2*(1-progress(t,548.9,SEP2))
    prop=127*run.left
  }
  const drift=t<CECO2?(tune/stage2High-1)*smooth(224.04,283,t)*(1-smooth(414,CECO2,t)):
    lateBias*smooth(461.64,467,t)*(1-smooth(506,514.04,t))
  inner*=1+drift;outer*=1+drift
  return {stage:2,count:(inner>0?1:0)+(outer>0?4:0),capacity:cap,
    mass,prop,flow,inner,outer,aux,thrust:inner+outer+aux}
}

// S-IVB first burn, §7.3–4. Finite ramp with reported area. The
// mass table's 699.54 endpoint is earlier than zero thrust implied
// by 188,302 N s at ~0.90 MN. Keep the two measurements distinct.
const impulse3=857243,cutoff3=188302,initial3=879000,closing3=909464
const start3=main3-2*impulse3/initial3
const cruise3=trace([[main3,879],[559.7,900],[569.7,910],[616.7,905],[665,903],[689.2,901.223],[SECO_COMMAND,closing3/1000]])
// Table 7-3, BEST ESTIMATE, checked against the sums of in-tank and
// below-tank liquid in table 20-5. The first cutoff is a command, then
// another 81 kg leaves the liquids. The pre-restart gauge withholds the
// 3,458 kg at the second command and reconciles to the TLI budget on coast.
const active3=(oxygen:number,hydrogen:number)=>oxygen+hydrogen-3458
export const tank3=active3(87315,19780)
export const available3={
  ignition:active3(87315,19757),main:active3(86993+180,19708+26),
  cutoff:active3(61120+180,14369+26),coast:active3(61052+180,14356+26),
  restart:active3(61151,13301)-59
}
const specific3=4204
function third(t:number,tune:number){
  let mass:number,prop:number,flow:number,inner:number
  const aux=settlingThrust(t)
  if(t<opening3){
    const early=progress(t,SEP2,549.2),lead=progress(t,549.2,opening3)
    mass=166636-2*early-63*lead
    prop=mix(tank3,available3.ignition,lead)
    inner=flow=0
  }else if(t<main3){
    const u=progress(t,start3,main3)
    mass=166571-165*u*u-10*progress(t,opening3,553.1)
    prop=mix(available3.ignition,available3.main,u*u)
    inner=initial3*u
    flow=inner/specific3
  }else if(t<SECO_COMMAND){
    const run=cruise3(t)
    mass=166396-31153*run.used-(t>=settling.skirt.release?61:0)
    prop=mix(available3.main,available3.cutoff,run.used)
    inner=run.rate*1000
    flow=inner/specific3
  }else{
    const end=decay(t,SECO_COMMAND,SECO,closing3,cutoff3)
    const v=progress(t,758.5,9320.4)
    const tail=progress(t,SECO_COMMAND,SECO_MASS)
    mass=135182-80*tail-1051*v
    prop=t<SECO_MASS?mix(available3.cutoff,available3.coast,tail):mix(available3.coast,available3.restart,v)
    inner=end.thrust
    flow=inner/specific3
  }
  inner*=1+(tune/specific3-1)*smooth(main3,564,t)*(1-smooth(675,689.2,t))
  return {stage:3,count:inner>0?1:0,capacity:tank3,
    mass,prop,flow,inner,outer:0,aux,thrust:inner+aux}
}
export const launchPropulsion=(t:number,p:number,tuning:readonly number[])=>
  t<SEP1?first(t,p,tuning[1],tuning[0]):t<SEP2?second(t,tuning[2],tuning[6]):third(t,tuning[3])

