import {lunarMeter} from '../flight/power.ts'
import {oxygenFraction} from '../flight/lifeSupport.ts'
import {kitGate} from '../flight/flagProgram.ts'
import {job} from '../flight/fieldwork.ts'
import type {Frame} from '../gpu/geometry.ts'
import {eagleReadings,ejectaReadings} from './ejecta.ts'
import {dustReadings} from './grains.ts'
import {isDock,between,type State} from '../flight/state.ts'
import {measurements} from '../ui/hud.ts'
import {launchReadings} from './launch.ts'
import {opening} from './library.ts'

export function here(s:State|undefined,model:number){
  if(!s)return ['saturn-v','command-module','lander'][model]
  if(s.phase==='eva'&&s.astronaut.work===job.station&&s.astronaut.workAt>=kitGate)return 'flag-carrier'
  if(s.phase==='eva')return ['eva','contingency','mesa','flag','bulk-scoop','seq','retroreflector',
    'drive-core','drive-core','tongs','sample-10072','sample-box','ladder'][s.astronaut.work]??'eva'
  return opening[s.phase]
}
function contextRows(id:string,s:State):string[][]{
  if((id==='rcu'||id==='oxygen-dial')&&s.phase==='eva'&&s.astronaut.support){
    return s.astronaut.support.crew.map((pack,i)=>[i?'LMP · oxygen':'CDR · oxygen',(100*oxygenFraction(pack)).toFixed(1)+'%'])
  }
  if(['dc-bus','fuel-cell','inverter','cryogenics','battery','cabin-water','cabin-lights'].includes(id)){
    const b=s.power,after=between(s.phase,'service','complete')
    if(id==='battery'&&!after)return [['Entry reserve',b.entry.toFixed(1)+' Ah']]
    if(after)return [['Battery bus',b.batteryBus.toFixed(1)+' V'],['Battery current',b.batteryAmps.toFixed(1)+' A']]
    if(id==='cryogenics'||id==='cabin-water'||id==='fuel-cell')return [['Hydrogen',b.hydrogen.toFixed(2)+' kg'],['Oxygen',b.oxygen.toFixed(2)+' kg'],['Water produced',b.water.toFixed(2)+' kg']]
    return [['Main bus',b.main.toFixed(1)+' V'],['Current',b.amps.toFixed(1)+' A'],['Cabin light',b.cabinLight?'On':'Off']]
  }
  if((id==='heat-shield'||id==='avcoat')&&between(s.phase,'entry','complete')){
    const a=s.heat
    const mm=(x:number)=>(1000*x).toFixed(2)+' mm'
    const celsius=(x:number)=>(x-273.15).toFixed(0)+' °C'
    if(id==='avcoat')return [['Windward loss',mm(a.ablated)],['Equivalent char',mm(a.charDepth)],
      ['Bondline',celsius(a.layers.at(-1)!)],...(a.profile?[['Shoulder loss',mm(a.profile.shoulder.ablated)]]:[])]
    return [['Windward face',celsius(a.layers[0])],...(a.profile?[['Leeward face',celsius(a.profile.lee.layers[0])]]:[]),
      ['Peak flux so far',(a.peakFlux/1e6).toFixed(2)+' MW/m²'],['Windward load',(a.energy/1e6).toFixed(2)+' MJ/m²']]
  }
  if(id==='plasma'&&s.phase==='entry'){
    const a=s.heat
    return [['Airspeed',a.speed.toFixed(1)+' m/s'],['Shield surface',(a.layers[0]-273.15).toFixed(0)+' °C'],['Peak flux so far',(s.stats.maxHeat/1e6).toFixed(2)+' MW/m²']]
  }
  return launchReadings(id,s)
}
const keys:[RegExp,string][]=[
  [/^Altitude|Above (Earth|Moon)/,'altitude'],[/Velocity|^(Earth|Moon) speed/,'velocity'],[/Ground track/,'ground-track'],
  [/^Hatch/,'hatch'],[/^Crew/,'cabin-clothes'],[/^Deck|To hatch/,'access-arm'],[/^Level/,'level'],
  [/^Dynamic|^Mach/,'max-q'],[/Fuel|O\/F|^RP-1|Engine flow|Hydrogen flow|Oxygen flow|Thrust \/ weight|Stack mass/,'propulsion'],
  [/^Oxygen in tanks/,'liquid-oxygen'],[/pressure|Ambient|Gauge/,'ground-pressure'],[/^Load|g-force/,'loads'],
  [/^Main bus|Current/,'dc-bus'],[/^Battery/,'battery'],[/^Entry reserve/,'silver-zinc'],[/^Water produced/,'cabin-water'],[/^Clock|^Flight clock|Time left/,'time'],
  [/LPD/,'lpd'],[/^Gear|^Slope/,'landing-gear'],[/^Shield|Peak flux|^Windward (face|load)|^Leeward face/,'heat-shield'],
  [/^(Windward loss|Shoulder loss|Equivalent char|Bondline)/,'avcoat'],[/^Bank/,'bank'],[/Airspeed/,'air-data'],
  [/^Canopies/,'reefing'],[/^Mains/,'main-chute'],[/^To mains|^To cover/,'baroswitch'],[/^Descent/,'terminal-speed'],[/^Line load/,'riser'],
  [/Bags/,'bag'],[/Flotation|Tilt/,'uprighting'],[/^Wind/,'wave'],[/^Tube|Penetration/,'core-tube'],[/Blows/,'hammer'],
  [/^O₂|CDR ·|LMP ·/,'plss'],[/^Walked/,'footprint'],[/Samples/,'sample-box'],[/^Eagle/,'lander'],[/Antenna/,'antenna-pse'],
  [/Solar wings|Cells deployed|PCU input/,'solar-panel'],[/Azimuth/,'retroreflector'],[/^Probe|Retraction/,'probe'],
  [/Closing|Docking|Lateral|^Range|^Contact$|Extraction/,'docking'],[/Houston/,'s-band'],[/jets|RCS|Turn/,'rcs'],
  [/^Pitch|Target pitch/,'fdai'],[/^SPS/,'sps'],[/Ignition|Thrust|thrust/,'burn'],[/Correction/,'midcourse-correction'],[/Insertion/,'capture'],
  [/^Entry in/,'entry-interface'],[/^Throttle/,'thrust-control'],[/^Horizontal|Slowing by|Speeding up|Rate of change|^Drift|^Vertical/,'lunar-landing'],
  [/^Target speed|^Suggested speed/,'lm-programs']
]
export function readings(id:string,s:State,f?:Frame){
  if(id==='lm-power'||id==='silver-zinc'){
    const m=lunarMeter(s.power,s.time)
    const voltage=(v:number)=>v.toFixed(2)+' V'
    if(!m)return [
      {label:'Descent reserve',value:s.power.descent.toFixed(1)+' Ah',slug:'lander'},
      {label:'Ascent reserve',value:s.power.ascent.toFixed(1)+' Ah',slug:'lander'}
    ]
    return [
      {label:'Pilot bus',value:voltage(m.lmp),slug:'dc-bus'},
      {label:'Commander bus',value:voltage(m.cdr),slug:'dc-bus'},
      {label:'Balance tie',value:m.tied?'Closed':'Open',slug:'dc-bus'},
      ...m.sources.map((b,i)=>({label:'Battery '+(i+1),slug:id==='lm-power'?'silver-zinc':'lm-power',
        value:(b.connected?b.amps.toFixed(1)+' A':b.ah>0?'Off':'Empty')+' · '+b.ah.toFixed(1)+' Ah'}))
    ]
  }
  const q=(f?.outside??f)?.erosion
  if(id==='ejecta'&&(s.phase==='final'||s.phase==='landed'))return ejectaReadings(q,s)
  if(id==='descent-engine'&&['doi','brake','approach','final'].includes(s.phase)||
     id==='ascent-engine'&&s.phase==='rise')return eagleReadings(s,q)
  if((id==='dust'||id==='residue')&&s.astronaut.soil)return dustReadings(id,s.astronaut.soil)
  const rows=contextRows(id,s)
  return (rows.length?rows:measurements(s)).map(([label,value])=>{
    let slug=label==='Target speed'&&(s.phase==='dock'||s.phase==='transpose')?'docking':keys.find(([k])=>k.test(label))?.[1]??opening[s.phase]
    if(isDock(s.phase)&&['Vertical','Drift'].includes(label))slug='docking'
    if(label==='Level'&&s.phase==='arm')slug='access-arm'
    if(label==='Oxygen'||label==='Hydrogen')slug=s.phase==='eva'?'plss':'cryogenics'
    if(label==='Flared sleeve')slug=id==='s-ii-interstage'?'s-ii':'s-ii-interstage'
    if(label==='Third-stage J-2')slug='j-2'
    if(label==='Separation')slug=s.phase==='undock'?'lander':'adapter'
    return {label,value,slug}
  })
}
