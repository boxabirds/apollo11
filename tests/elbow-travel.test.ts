import test from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {joints,watch,type Man} from './jointTrace.ts'

// An elbow has to travel from one posture to the next. These are the places
// on the moonwalk where it was on the other side of the arm a frame later
// (96 to 409 mm), while the hand hardly moved.
const places:{from:number,to:number,what:string,most?:number}[]=[
  {from:1196.9,to:1197.4,what:'the scoop, both men'},
  {from:1753.8,to:1754.3,what:'the commander, his right arm folded'},
  {from:1802.6,to:1805.3,what:'the commander, his hand passing his chest'},
  {from:1860.9,to:1861.4,what:'the commander, his right arm',most:4.7} /* until B: 4.6 on x64 */,
  {from:1998.2,to:1998.6,what:'the pilot, as the commander turns to the ladder'},
]
const lead=2 // s for the arms to settle after the start
// The solver's pace is 2.04 m/s. Where the stops of his joints leave no nearer
// posture he takes the nearest there is: 4.3 at the most. It was 8.6 to 24.6.
const usual=4.5 // m/s past the chest
const normal=1.01 // rate of the clock above which it hurries
const at=(j:typeof joints[number])=>joints.indexOf(j)
for(const {from,to,what,most=usual} of places)test(`the elbow travels: ${what}`,async()=>{
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.age<from-lead)m.advance(1/60,neutral())
  let last:{wall:number,elbows:ReturnType<typeof elbowsOf>[]}|undefined,seen=0
  const fast:string[]=[]
  for await(const s of watch({from:m.s,until:s=>s.age>to})){
    const now={wall:s.wall,elbows:s.men.map(elbowsOf)}
    if(last&&s.age>from&&s.rate<=normal)for(const [i,elbows] of now.elbows.entries())elbows?.forEach((p,k)=>{
      const was=last!.elbows[i]?.[k]
      if(!was)return
      seen++
      const speed=p.distanceTo(was)/(s.wall-last!.wall)
      if(speed>most)fast.push(`${s.age.toFixed(2)} ${i?'pilot':'commander'} ${k?'left':'right'} ${speed.toFixed(1)} m/s`)
    })
    last=now
  }
  assert.ok(seen>0,'no frame at normal speed was looked at')
  assert.deepEqual(fast,[])
})
function elbowsOf(man:Man|undefined){
  if(!man)return
  const back=man.chest.clone().invert(),chest=man.points[at('chest')]
  return (['elbowR','elbowL'] as const).map(j=>man.points[at(j)].clone().sub(chest).applyQuaternion(back))
}
