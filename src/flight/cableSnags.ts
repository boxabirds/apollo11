// The TV lead caught the commander's right boot twice. These are
// interruptions, not new sample strokes. The tool clocks stay where
// they were until both hands are free to resume. The crew positions
// between the recorded actions and the exact boot tracks are estimates.
// ALSJ 110:22:41–110:23:32, 111:15:57–111:16:13.
// https://apollojournals.org/alsj/a11/a11.mobility.html#1102241
// https://apollojournals.org/alsj/a11/a11.clsout.html#1111557
import {job} from './jobs.ts'
import {mark,surfaceRoute,type Mark,type Key} from './surfaceRoute.ts'
import {clamp,mix,smooth} from './math.ts'
import {tableYaw} from './mesa.ts'
import type {State} from './state.ts'

type Crew=State['astronaut']
export type Cable={p:number[],previous:number[],lengths:number[],join:number,toe:number,heel:number,step:number,approach:Record<number,number[]>}
export type Snags={from:Mark,scoop:number,core:number,line?:Cable}
export const beforeCut=8.72,afterPull=22.566
export const pullAside=20.2,turnRight=14.6
export const wireSeconds=pullAside+turnRight
export const onScoop=(a:Crew)=>a.work===job.bulk&&!a.staging&&a.wire!=null&&a.workAt===beforeCut
export const onHandle=(a:Crew)=>a.work===job.coreA&&!a.staging&&a.wire!=null&&a.workAt===afterPull
export function cableStop(a:Crew,dt:number,step=(at:number)=>at+dt){
  const w=a.wire
  if(w&&a.work===job.bulk&&w.scoop<pullAside){
    if(a.workAt===beforeCut)w.scoop=Math.min(pullAside,step(w.scoop))
    return beforeCut
  }
  if(w&&a.work===job.coreA&&w.core<turnRight){
    if(a.workAt===afterPull)w.core=Math.min(turnRight,w.core+dt)
    return afterPull
  }
  return Infinity
}
export function snagGuide(a:Crew){
  if(onScoop(a)){
    const t=a.wire!.scoop
    return t<4.7?'The TV cable has caught the commander’s right toe.':
      t<7?'The commander turns towards the pilot.':
      t<10.91?'The commander raises the cable on his scoop.':
      t<15.2?'The pilot takes the cable and pulls it clear.':'Laying the slack away from the sampling path.'
  }
  if(onHandle(a)){
    const t=a.wire!.core
    return t<4?'The TV cable has caught the right boot again.':
      t<9?'The commander kicks back and turns to his right.':
      t<12?'The pilot bends down with the extension handle.':'The pilot flicks the cable off the boot.'
  }
}
// Coiled TV lead under the right toe, then under the scoop. The
// 16 mm frames show the pilot pull it past the flag, towards the LM.
// https://apollojournals.org/alsj/a11/a11tvcable16mm.jpg
const reach=mark(4.481,6.201,-2.842)
const approach=mark(7.47,7.191,-2.724)
const route:Key[]=[
  [11.42,approach],[11.936,{...approach,heading:-1.914}],
  [15.894,reach],[19.92,reach],
  [22.12,mark(5.714,6.775,-2.76)],[24.82,mark(6.114,4.86,-2.613)],
  [26.34,mark(5.502,4.23,-2.46)],[27.35,mark(5.502,4.23,-2.46)],
  [beforeCut+pullAside,mark(5.502,4.23,1.644)]
]
export function helpWithCable(a:Crew){
  const w=a.wire
  if(!w||a.work!==job.bulk||a.staging||a.workAt>beforeCut)return
  const t=a.workAt+w.scoop
  return surfaceRoute(t>route[0][0]?route:[[0,w.from],[1.41,{...w.from,heading:approach.heading}],route[0]],t)
}
export function facingPilot(a:Crew){
  if(!onScoop(a))return 0
  const t=a.wire!.scoop
  return .434*smooth(4.51,6.614,t)*(1-smooth(13.38,16.247,t))
}
// The commander has finished taking pictures. Face the pilot coming
// back with the inverted core, then turn clockwise half a turn.
export function faceCore(a:Crew,photograph:number){
  if(!a.wire)return photograph
  const towards=tableYaw+Math.PI
  return mix(mix(photograph,towards,smooth(17.69,21.904,a.workAt)),tableYaw,smooth(5.63,9.474,a.wire.core))
}
export function stepToBoot(a:Crew,p:Mark){
  if(!onHandle(a))return p
  const t=a.wire!.core
  const q=smooth(.126,2.614,t)*(1-smooth(12.762,turnRight,t))
  return mark(mix(p.x,4.208,q),mix(p.z,3.438,q),mix(p.heading,-1.202,q))
}
export const firstClock=[
  [0,22*60+38],[1.04,22*60+41],[3.13,22*60+46],[4.68,22*60+51],
  [6.69,22*60+55],[11.14,23*60+5],[pullAside,23*60+28]
]
export const secondClock=[
  [0,15*60+57],[5.62,16*60+3],[6.517,16*60+4],[11.364,16*60+10],
  [12.24,16*60+11],[turnRight,16*60+15]
]
export function snagClock(a:Crew){
  const first=onScoop(a)
  if(!first&&!onHandle(a))return
  const points=first?firstClock:secondClock,base=(first?110:111)*3600
  const t=first?a.wire!.scoop:a.wire!.core
  let [from,t0]=points[0]
  for(let i=1;i<points.length;i++){
    const [to,t1]=points[i]
    if(t<=to)return base+mix(t0,t1,clamp((t-from)/(to-from)))
    from=to;t0=t1
  }
  return base+t0
}
