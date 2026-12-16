import {clamp} from './math.ts'
import {SEP1,SEP2} from './launchPropulsion.ts'

// AS-506 §13, tables 13-1 to 13-4. All charge in Ah. Battery 1D10
// and 1D20 consumptions are printed in ampere-MINUTES. Model the
// expected load on intact stage buses. The CSM has a separate supply.
const transfer=-50
type Leg=[end:number,amps:number]
function battery(capacity:number,legs:Leg[]){
  return (seconds:number)=>{
    let used=0,current=0,from=transfer
    for(const [until,load] of legs){
      used+=load*clamp(seconds-from,0,until-from)/3600
      if(seconds>=from&&seconds<until)current=load
      from=until
    }
    return {capacity,current,used,remaining:capacity-used}
  }
}
const average=(capacity:number,charge:number,end:number)=>
  battery(capacity,[[end,3600*charge/(end-transfer)]])

// §13.3 reports 36 A during S-IC boost and 49–57 A during S-II.
// Match the main battery integral with one mean for each burn.
const main2=(7.96*3600-36*(SEP1-transfer))/(SEP2-SEP1)
const one={
  operations:average(640/60,29.6/60,SEP1),
  instruments:average(640/60,90/60,SEP1)
}
const two={
  main:battery(35,[[SEP1,36],[SEP2,main2]]),
  instruments:average(35,3.80,SEP2),
  recirculation1:average(30,5.68,161.8),
  recirculation2:average(30,5.73,161.8)
}
// Figures 13-1 to 13-4. Approximate the heater and circulation plateaus
// up to spacecraft separation. The plots contain gaps and heater cycles
// too fine to identify the exact transition times.
const detach=11723
const three={
  forward1:battery(300,[[5650,10],[6090,17],[7860,10],[8200,17],[9390,10],[9760,17],[detach,10]]),
  forward2:battery(24.75,[[1210,4.15],[5770,.5],[9728.3,3.85],[9974.4,4.5],[detach,3.85]]),
  aft1:battery(300,[[250,9],[550,1],[810,13],[2080,1],[2560,7.5],[3170,1],[3460,7.5],[5460,1],
    [6650,7.5],[8140,1],[8320,7.5],[9020,1],[9420,7.5],[9740,5],[10250,11],[10520,4],[11100,1],[11540,9],[detach,1]]),
  aft2:battery(75,[[550.4,72],[759,19],[3220,0],[3340,46],[6040,0],[6160,46],[9497.2,0],
    [9527.2,22],[9847.8,70],[10230,22],[detach,0]])
}
const unit={
  d10:average(350,181.2,35214),
  d30:average(350,235.2,35214),
  d40:average(350,337.1,35214)
}
export const launchCells={one,two,three,unit}

