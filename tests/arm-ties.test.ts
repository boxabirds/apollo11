import test from 'node:test'
import assert from 'node:assert/strict'
import type {Quaternion} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {joints,watch} from './jointTrace.ts'

// Two processors round the last digit differently. Where the arm solver had two postures to
// choose from, that digit chose: on x64 an arm turned 90 degrees in one frame, on arm64 it did
// not. A billionth of a metre on the hands' targets does the same on one processor.
const noise=1e-9 // m
const flap=1000 // degrees a second of an upper arm, as in armsWalk.ts; it was up to 5651
const kinds=[2,10,13,17] // seeds with which it went wrong
const joining={from:476,to:483} // s: the commander joins the sections of the flag's pole
const lead=2 // s for the arms to settle after the start
const upper=[1,6] // of a man's bones
const normal=1.01 // rate of the clock above which it hurries
const degrees=360/Math.PI
const between=(a:Quaternion,b:Quaternion)=>degrees*Math.acos(Math.min(1,Math.abs(a.dot(b))))
/** Even numbers between -0.5 and 0.5 (Lehmer). */
function numbers(seed:number){return ()=>(seed=seed*16807%2147483647)/2147483647-.5}
async function to(age:number){
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.age<age-lead)m.advance(1/60,neutral())
  return m.s
}
for(const kind of kinds)test(`a billionth of a metre throws no arm as the pole is joined, noise ${kind}`,async()=>{
  const random=numbers(1000*kind+7),thrown:string[]=[],last:{wall:number,arms:Quaternion[]}[]=[]
  let noisy=false
  for await(const s of watch({from:await to(joining.from),until:s=>s.age>joining.to})){
    if(!noisy)for(const man of s.world.crew){
      const prepare=man.prepare.bind(man)
      man.prepare=(f,base,pose,clock,paused)=>{
        for(const goal of [pose.left,pose.right])if(goal)goal.x+=noise*random()
        return prepare(f,base,pose,clock,paused)
      }
    }
    noisy=true
    for(const [i,man] of s.men.entries()){
      if(!man)continue
      const back=man.chest.clone().invert(),arms=upper.map(j=>back.clone().multiply(man.bones[j])),was=last[i]
      if(was&&s.age>joining.from&&s.rate<=normal)for(const [k,arm] of arms.entries()){
        const speed=between(was.arms[k],arm)/(s.wall-was.wall)
        if(speed>flap)thrown.push(`${s.age.toFixed(2)} ${i?'pilot':'commander'} ${k?'left':'right'} ${speed.toFixed(0)}`)
      }
      last[i]={wall:s.wall,arms}
    }
  }
  assert(noisy)
  assert.deepEqual(thrown,[])
})
// The hold was 7 mm beside the bar, and the bar 5 mm deep in his palm. The glove was pushed out
// of it, and so was off its hold in 568 of 773 frames.
const aligning={from:1430.2,to:1444.7} // s: his left glove on the T of the reflector's handle
const offHold=.005 // m
const settling=.05 // the share of frames in which he takes hold
test('his left glove is on the handle of the reflector, not beside it',async()=>{
  let closed=0,off=0
  for await(const {age,men:[man]} of watch({from:await to(aligning.from),until:s=>s.age>aligning.to})){
    if(!man||age<aligning.from||!man.pose.left||(man.pose.reachLeft??1)<.99||!(man.pose.gripLeft!>.6))continue
    closed++
    if(man.points[joints.indexOf('handL')].distanceTo(man.pose.left)>offHold)off++
  }
  assert(closed>600,'he has hold of it in '+closed+' frames')
  assert(off<=settling*closed,`off its hold in ${off} of ${closed} frames`)
})
