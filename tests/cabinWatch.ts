// Shared by the cabin crew tests: watch Columbia's cabin frame by frame and list faults.
import type {Matrix4,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {cabinView} from '../src/world/cabin.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import type {CrewMember} from '../src/world/astronaut.ts'
import type {State} from '../src/flight/state.ts'

export const at=(h:number,m:number,s=0)=>h*3600+m*60+s
const spot=(m:Matrix4)=>V().setFromMatrixPosition(m)
export type Seen={direct:boolean,drawn:boolean,marks:Vector3[],pelvis:Vector3,gloves:Vector3[]}
export const frameTime=.25 // s between frames: the crew move in viewing time, at one second a second here
export function watch(phase:State['phase']|((t:number)=>State['phase']),from:number,to:number,step=frameTime,frame0=frameTime){
  const s={...new Mission('easy').s} as State
  const phaseAt=typeof phase==='string'?()=>phase:phase
  let frame:(Seen|undefined)[]=[]
  const crew=[0,1,2].map(role=>({neckRing:{reset(){}},render(f:Frame,base:Matrix4,pose:Pose){
    const p=solvePose(base,pose,f.clock)
    const head=V(0,.174,.02).applyMatrix4(p.helmet)
    const marks=[p.pelvis,p.chest,p.helmet,...p.limbs.flatMap(v=>[v.glove,v.sole,v.leg.lower])].map(spot)
    frame[role]={direct:!!pose.direct,drawn:true,marks:[head,...marks],pelvis:spot(p.pelvis),gloves:p.limbs.map(v=>spot(v.glove))}
  }})) as unknown as CrewMember[]
  const seen:{t:number,crew:(Seen|undefined)[]}[]=[]
  for(let k=0;from+k*frame0<=to;k++){
    const t=from+k*frame0,f=new Frame(new Map());f.clock=t-from+10;s.time=t;s.phase=phaseAt(t);frame=[]
    cabinView(f,s,crew,1.6,0,0,1,false)
    if(k%Math.round(step/frame0)===0)seen.push({t,crew:[0,1,2].map(r=>frame[r])})
  }
  return seen
}
// The pressure shell narrows from 1.79 m at y=.26 to .64 m at y=2.54; the tunnel to Eagle
// is 0.82 m across above the forward bulkhead at y=2.18.
export const inside=(p:Vector3)=>{
  const r=Math.hypot(p.x,p.z)
  return p.y>.28&&(r<1.79-.505*(p.y-.26)-.03||p.y>2.1&&r<.41)
}
// The main display console: a slab 2.12 by 0.88 m, centre (0, 1.57, 0.038), tilted 60°,
// from 0.084 m behind its face plane to 0.038 m in front (models/manifest.json).
const panel={centre:V(0,1.57,.038),normal:V(0,-.866,.5),up:V(0,.5,.866)}
export const inPanel=(p:Vector3)=>{
  const o=p.clone().sub(panel.centre),d=o.dot(panel.normal)
  return d>-.09&&d<.045&&Math.abs(o.x)<1.06&&Math.abs(o.dot(panel.up))<.44
}
export const hms=(t:number)=>`${Math.floor(t/3600)}:${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`
const eye=V(-.61,.861,.713),clearOfEye=.15 // m, from the trunk
const fastest=1.5 // m/s: faster than any man moves in the cabin
/** Every interval where a man is not drawn, a man vanishes other than up the tunnel,
 * a man is drawn outside the cabin, or a mark moves faster than a man can. */
export function faults(seen:ReturnType<typeof watch>){
  const out:string[]=[]
  for(const [j,{t,crew}] of seen.entries())for(const r of [0,1,2]){
    const now=crew[r],before=j?seen[j-1].crew[r]:undefined
    if(now)for(const p of now.marks)if(!inside(p)||inPanel(p)){out.push(`${hms(t)} role ${r} ${inPanel(p)?'in the console':'outside the cabin'} at ${p.toArray().map(v=>v.toFixed(2))}`);break}
    // Your eye stays at the left couch: a man leaving it must not carry his body through it.
    if(now&&!now.direct)for(const f of [0,.25,.5,.75]){
      // Along the trunk, from the hips (mark 1) towards the base of the neck (mark 3); the
      // neck itself starts at your eye.
      if(now.marks[1].clone().lerp(now.marks[3],f).distanceTo(eye)<clearOfEye){out.push(`${hms(t)} role ${r} has your eye inside his body`);break}
    }
    if(before&&!now&&before.pelvis.y<2.9)out.push(`${hms(t)} role ${r} vanished at ${before.pelvis.toArray().map(v=>v.toFixed(2))}, not up the tunnel`)
    if(!before&&now&&j&&now.pelvis.y<2.9)out.push(`${hms(t)} role ${r} appeared at ${now.pelvis.toArray().map(v=>v.toFixed(2))}, not down the tunnel`)
    if(before&&now){
      const dt=t-seen[j-1].t,speed=Math.max(...now.marks.map((p,k)=>p.distanceTo(before.marks[k])))/dt
      if(speed>fastest)out.push(`${hms(t)} role ${r} jumped at ${speed.toFixed(1)} m/s`)
    }
  }
  return out
}
