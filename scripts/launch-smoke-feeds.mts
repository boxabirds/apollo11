// Inflow for scripts/launch-smoke.py from the game's own launch model:
//   node --import tsx scripts/launch-smoke-feeds.mts > feeds.json
import {trenchFeed,padFeed,earlyClimb,thrustLevel,padGround} from '../src/world/launchCloud.ts'
import {launchWind} from '../src/flight/launchWind.ts'
const padElevation=14.6               // metres above sea level at grade
const t=[],trench=[],pad=[],climb=[],thrust=[]
for(let k=-140;k<=1200;k++){
  const s=k/20
  t.push(s);trench.push(+trenchFeed(s).toFixed(4));pad.push(+padFeed(s).toFixed(4));climb.push(+earlyClimb(s).toFixed(2));thrust.push(+thrustLevel(s).toFixed(4))
}
// Height above grade, then the wind to the north and to the east, m/s.
const wind=[]
for(let h=0;h<=600;h+=20){const w=launchWind(h+padElevation);wind.push([h,+w.north.toFixed(3),+w.east.toFixed(3)])}
console.log(JSON.stringify({ground:padGround,t,trench,pad,climb,thrust,wind}))
