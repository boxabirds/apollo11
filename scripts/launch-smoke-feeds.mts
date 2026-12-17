// Inflow for scripts/launch-smoke.py from the game's own launch model, and
// the default camera for scripts/launch-smoke-pack.py to judge it by:
//   node --import tsx scripts/launch-smoke-feeds.mts > feeds.json
import {trenchFeed,padFeed,earlyClimb,thrustLevel,padGround} from '../src/world/launchCloud.ts'
import {launchWind} from '../src/flight/launchWind.ts'
import {launchView} from '../tests/launchView.ts'
const padElevation=14.6               // metres above sea level at grade
const t:number[]=[],trench:number[]=[],pad:number[]=[],climb:number[]=[],thrust:number[]=[]
for(let k=-140;k<=1200;k++){
  const s=k/20
  t.push(s);trench.push(+trenchFeed(s).toFixed(4));pad.push(+padFeed(s).toFixed(4));climb.push(+earlyClimb(s).toFixed(2));thrust.push(+thrustLevel(s).toFixed(4))
}
// Height above grade, then the wind to the north and to the east, m/s.
const wind:number[][]=[]
for(let h=0;h<=600;h+=20){const w=launchWind(h+padElevation);wind.push([h,+w.north.toFixed(3),+w.east.toFixed(3)])}
// Default outside camera and the foot of the engines, site axes.
const view=launchView(-6,14,.2)
console.log(JSON.stringify({ground:padGround,t,trench,pad,climb,thrust,wind,view}))
