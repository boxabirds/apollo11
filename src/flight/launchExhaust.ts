import {clamp, interpolate} from './math.ts'
import {launchPropulsion, f1Sea, f1Exit, ignition, ratio2, SEP1, SEP2,available3,tank3} from './launchPropulsion.ts'
import {PERFORMANCE, stack, TLI, TLI_SHUTDOWN} from './saturn.ts'

// RP-1 has a range of compositions. CH1.95 is the NASA CEA elemental
// surrogate (NTRS 20060046631, p. 5). For the hydrolox stages count
// 2 H2 + O2 -> 2 H2O. Atomic masses in grams per mole.
const C=12.011,H=1.008,O=15.999
const rpOxygen=(2+1.95/2)*O/(C+1.95*H)
const hydrogenOxygen=O/(2*H)
const nominal1=(2.255+2.241+2.259+2.251+2.279)/5
const nominal2=5.564,nominal3=4.932
// AS-506 table 2-2 and §§7.7–9. Smooth the second-burn valve change
// over a short interval. TLI still uses its fitted force programme.
const change3=9974.4,late3=4.929
const mixture3=(t:number)=>t<9728.3?nominal3:interpolate(t,[change3,change3+2.5],[4.5,late3])

/** Mass rates in kg/s reconstructed from nozzle-side flow and O/F.
 * Oxygen demand is the additional mass for complete oxidation. The
 * water value is a ceiling before dissociation or entrainment of air. */
export function combustion(t:number,flow:number){
  const first=t<SEP1
  const ratio=first?interpolate(t,[36,135.2,161.63],[nominal1,2.324,2.334]):
    t<SEP2?ratio2(t):mixture3(t)
  const stoich=first?rpOxygen:hydrogenOxygen
  const fuel=flow/(1+ratio),oxygen=flow-fuel
  const hydrogen=first?fuel*1.95*H/(C+1.95*H):fuel
  const water=Math.min(hydrogen,oxygen/hydrogenOxygen)*(1+hydrogenOxygen)
  return {ratio,fuel,oxygen,stoich,water,oxygenDemand:Math.max(0,fuel*stoich-oxygen),equivalence:stoich/ratio}
}

// Tanks and sumps, AS-506 tables 5-2, 6-2, 7-3. Gas, pressurisation
// and line inventory mean these rates can differ from engine metering.
// Use integrated propellant loss as the independent variable. This
// keeps the species non-negative even during a time-accelerated cutoff.
const valveProp=launchPropulsion(497.6,0,PERFORMANCE).prop
const valveFuel=2572+(valveProp-127)/(1+4.34)
// Table 20-7. Engine delivery, the liquid phase and mass overboard are
// three different quantities. Retain both command and end-of-decay
// inventories even though the fitted impulse tail lasts beyond 10,203.27.
const restartMain=stack(TLI+2.5,0).prop,changeProp=stack(change3,0).prop
const restartCut=stack(TLI_SHUTDOWN,0).prop,restartEnd=stack(TLI_SHUTDOWN+.2,0).prop
const budget=[restartEnd,restartCut,restartMain,available3.restart]
const liquids=[2427+958,2488+970,61037+13250,61151+13301]
const changeFuel=13250-(liquids[2]-interpolate(changeProp,budget,liquids))/(1+4.5)
export function launchTanks(t:number){
  const {prop}=stack(t,0)
  let fuel:number,residual:number
  if(t<SEP1){
    residual=15651+12705
    fuel=interpolate(prop,[0,3639,287336,2078068,2117442],[12705,13954,99059,637830,646319])
  }else if(t<SEP2){
    residual=730+2531
    fuel=interpolate(prop,[0,127,valveProp,439132],[2531,2572,valveFuel,71615])
  }else if(t<TLI){
    const {restart,coast,cutoff,main,ignition}=available3
    residual=3458+59*clamp((coast-prop)/(coast-restart))
    fuel=interpolate(prop,[restart,coast,cutoff,main,ignition,tank3],
      [13301,14382,14395,19734,19757,19780])
  }else{
    residual=interpolate(prop,budget,liquids)-prop
    fuel=interpolate(prop,[restartEnd,restartCut,changeProp,restartMain,available3.restart],
      [958,970,changeFuel,13250,13301])
  }
  return {fuel,oxygen:prop+residual-fuel,residual,prop}
}

// Distribution across the five nozzles. Slot 0 is engine 5, then
// engines 1..4, matching the engine order in world/launcher.ts.
// Table 6-1 coefficients are relative, excluding pressurant flow.
const j2=[1032112,1035083,1017517,1017228,1039576]
export function exhaust(t:number,p:number){
  const first=t<SEP1,second=t<SEP2&&!first
  const n=first||second?5:1
  const run=launchPropulsion(t,p,PERFORMANCE)
  const burn=t>=TLI?stack(t,p):run
  const force=[t>=TLI?burn.thrust:run.inner]
  let total=0
  for(let i=1;i<n;i++){
    const share=first?ignition(t,i)*(f1Sea[i]+(101325-p)*f1Exit):j2[i]
    total+=share
    force.push(share)
  }
  if(total>0)for(let i=1;i<n;i++)force[i]*=run.outer/total

  // Visible energy proxy. Track the carbon feed per unit mixture on
  // S-IC and the maximum steam fraction on J-2. Use nozzle force for
  // onset and extinction so pre-flow and ullage never light main bells.
  const gas=combustion(t,1)
  const nominal=second?nominal2:nominal3
  const relative=first?gas.fuel*(1+nominal1):gas.water/((1+1/hydrogenOxygen)*nominal/(1+nominal))
  const power=force.map((x,i)=>clamp(x*relative/(first?f1Sea[i]+(101325-p)*f1Exit:1_061_000)))
  return {force,power}
}

