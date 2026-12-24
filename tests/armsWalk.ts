import {Vector3,type Quaternion} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {watch,type Man} from './jointTrace.ts'
import {crewContact} from './crewContact.ts'
import {Bench} from '../src/world/handling.ts'

// Both men's arms over a stretch of the moonwalk, as Present plays it: how fast the bones
// turn, whether closed hands are on what they hold, and whether the men are in each other.
//
// How fast can a suited arm turn? Nobody seems to have published a maximum. NASA measured the
// shoulder, elbow and wrist in a pressurised suit (29.6 kPa) with a dynamometer set at 60 degrees
// a second: Maida, Gonzalez, Rajulu and Miles, "Predicting Fatigue for Isolated Joints While
// Wearing an Extra-vehicular Mobility Unit (EMU)", SAE 01DHM-11, 2000 (NTRS 20030014826). That is
// what they set for the test, not the most a man can do. So the limits here are estimates: the
// solver keeps an idle arm to about 400 and one at work to about 1000 (armature.ts, rollSpeed and flap).
export const fast=500,flap=1000 // degrees a second
export const offHold=.005 // m
const settle=2 // s for the arms to settle after the start
const normal=1.01 // rate of the clock above which it hurries
const closed=.6,arrived=.99 // curl of the fingers, and weight of the target
const lost=.25 // m of the camera from where the man or the table has it
const near=1.9 // m between two chests, beyond which nothing of them meets
const upper=[1,6],hand=[6,12] // of a man's bones and of his joints
const degrees=360/Math.PI,display=1/60
const side=['right','left'],who=['commander','pilot']
export type Moment={age:number,what:string,much:number}
export type Seen={frames:number,arms:number[],gloves:number[],fastest:Moment,off:Moment[],closed:number,touching:Moment[],lost:Moment[]}
const turned=(a:Quaternion,b:Quaternion)=>degrees*Math.acos(Math.min(1,Math.abs(a.dot(b))))
const inChest=(man:Man)=>{
  const back=man.chest.clone().invert()
  return [...upper.map(i=>man.bones[i]),...man.gloves].map(q=>back.clone().multiply(q))
}
export async function armsBetween(from:number,to:number):Promise<Seen>{
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.phase==='eva'&&m.s.age<from-settle)m.advance(display,neutral())
  const seen:Seen={frames:0,arms:[],gloves:[],fastest:{age:0,what:'',much:0},off:[],closed:0,touching:[],lost:[]}
  const last:({wall:number,q:Quaternion[]}|undefined)[]=[]
  // The one camera, as the simulation has it: a hand that lets go too early drops it.
  const {prototype}=Bench,run=prototype.run
  let camera=0
  prototype.run=function(this:Bench,...of:Parameters<Bench['run']>){
    const load=run.apply(this,of)
    if(of[0].name==='camera')camera=new Vector3().setFromMatrixPosition(load.frame).distanceTo(new Vector3().setFromMatrixPosition(of[1].aim))
    return load
  }
  try{for await(const s of watch({from:m.s,until:s=>s.age>to})){
    const [a,b]=s.men,looked=s.age>=from
    if(looked)seen.frames++
    if(looked&&camera>lost)seen.lost.push({age:s.age,what:'camera',much:camera})
    camera=0
    if(looked&&a&&b&&a.points[1].distanceTo(b.points[1])<near)
      for(const [what,much] of Object.entries(crewContact(a,b)))if(much>0)seen.touching.push({age:s.age,what,much})
    s.men.forEach((man,i)=>{
      if(!man){last[i]=undefined;return}
      const q=inChest(man),was=last[i]
      if(looked&&was&&s.rate<=normal)q.forEach((now,j)=>{
        const much=turned(was.q[j],now)/(s.wall-was.wall)
        ;(j<2?seen.arms:seen.gloves).push(much)
        if(j<2&&much>seen.fastest.much)seen.fastest={age:s.age,what:who[i]+', '+side[j],much}
      })
      last[i]={wall:s.wall,q}
      if(looked)for(const j of [0,1]){
        const {pose}=man,goal=j?pose.left:pose.right,weight=(j?pose.reachLeft:pose.reachRight)??1,curl=j?pose.gripLeft:pose.gripRight
        if(!goal||weight<arrived||!(curl!>closed))continue
        seen.closed++
        const much=man.points[hand[j]].distanceTo(goal)
        if(much>offHold)seen.off.push({age:s.age,what:who[i]+', '+side[j],much})
      }
    })
  }}finally{prototype.run=run}
  return seen
}

// Where the two men are still in each other, each with its own limit: what it is now and 5 mm.
// `narrow hatch`: there is no more room. `until B`: to be cured with the next work on the arms. m
const tight:{from:number,to:number,depth:number,why:string}[]=[
  {from:0,to:3.8,depth:.158,why:'narrow hatch: the commander backs out past the pilot’s legs'},
  {from:254.7,to:255.4,depth:.098,why:'until B: he turns away from the plaque, his arm through the pilot’s'},
  {from:1194.7,to:1198.8,depth:.108,why:'until B: both hands are at the camera at the table'},
  {from:1860.9,to:1862,depth:.094,why:'until B: the commander reaches past the pilot at the box'},
  {from:2022.8,to:2025.1,depth:.119,why:'narrow hatch: he comes in beside the pilot'},
  {from:2027.3,to:2028.7,depth:.064,why:'narrow hatch: he stands up beside him'},
]
const pressed=.035 // m, as far as two padded sleeves give
// A few frames remain above `flap`. Two processors round the last digit differently, and
// where the solver has two poses that are equally good that can add one or two more.
const mostFlaps=5 // single frames above `flap` in one test; before the cure there were 3 to 18
const thrown=2000 // degrees a second that no frame may reach; before the cure 3076 to 7313
const percent=(x:number)=>(100*x).toFixed(2)+'%'
/** `off`: the share of closed hands off their mark that this part of the walk had before, and a little more. */
export async function judgeArms(stretches:[number,number][],off:number){
  const all:Seen[]=[]
  for(const [from,to] of stretches)all.push(await armsBetween(from,to))
  const arms=all.flatMap(s=>s.arms),gloves=all.flatMap(s=>s.gloves),above=(v:number[],x:number)=>v.filter(y=>y>x).length
  const closed=all.reduce((n,s)=>n+s.closed,0),loose=all.flatMap(s=>s.off)
  const inside=all.flatMap(s=>s.touching).filter(({age,much})=>much>Math.max(pressed,...tight.filter(t=>age>=t.from&&age<=t.to).map(t=>t.depth)))
  const gone=all.flatMap(s=>s.lost)
  const fastest=all.map(s=>s.fastest).reduce((a,b)=>b.much>a.much?b:a),worst=inside.reduce((a,b)=>b.much>a.much?b:a,{age:0,what:'nobody',much:0})
  console.log(`upper arms over ${fast} deg/s ${above(arms,fast)} of ${arms.length} (${percent(above(arms,fast)/arms.length)}), over 800 ${above(arms,800)}, over ${flap} ${above(arms,flap)}, `+
    `most ${fastest.much.toFixed(0)} (${fastest.what}, ${fastest.age.toFixed(2)}); gloves over ${fast} ${above(gloves,fast)}; `+
    `closed hands off their hold ${loose.length} of ${closed} (${percent(loose.length/closed)}); in each other ${inside.length} frames, ${worst.what} ${(1000*worst.much).toFixed(0)} mm at ${worst.age.toFixed(2)}; camera lost ${gone.length} frames, from ${gone[0]?.age.toFixed(2)??'-'}`)
  return {arms:above(arms,flap)<=mostFlaps&&fastest.much<thrown,hands:loose.length/closed<=off,apart:inside.length===0,camera:gone.length===0}
}
