// ALSJ, Mobility and Photography, 110:12:32–110:24:35.
// https://apollojournals.org/alsj/a11/a11.mobility.html#1101232
// The film commentary before 110:22:41 places the first collection after
// the call. Preparation starts before it. Keep the blade and empty bag on
// the rack while the commander puts down the camera and walks to the flag.
import {touchdown} from './bootSoil.ts'
import {ceremonyEnd,presidentAt,honorAt,thanksAt,pictureEnd} from './ceremonyTimes.ts'
import {gaitTrial,firstScuff,northScuff,lastScuff,scuffStop} from './errands.ts'
import {job} from './jobs.ts'
import {clamp,mix,smooth} from './math.ts'
import {bulkStation,tableYaw} from './mesa.ts'
import {mark,surfaceRoute,type Mark} from './surfaceRoute.ts'
import type {State} from './state.ts'
import {outing,callStep,cue,onTrueClock} from './trueClock.ts'

type Crew=State['astronaut']
export type Mobility={stage:'trial'|'call'|'scuff'|'collect',time:number,route?:{
  walk:number,origin:Mark,commander:Mark,pilot:Mark
}}
export const prepare=():Mobility=>({stage:'trial',time:0})
export const atWork=(a:Crew)=>a.work===job.bulk&&!a.staging&&a.mobility&&a.mobility.stage!=='collect'?a.mobility:undefined
export const finishFlag=(a:Crew)=>a.mobility?pictureEnd+2.8:ceremonyEnd
const bench=mark(bulkStation.x,bulkStation.z,tableYaw)
const gap=(a:Mark,b:Mark)=>Math.hypot(a.x-b.x,a.z-b.z)
const face=(a:Mark,b:Mark)=>Math.atan2(b.x-a.x,b.z-a.z)
const callSeconds=ceremonyEnd-presidentAt
// Times inside the walks are estimates. Leave room for both turns and
// accelerate and brake on the way. Do not lose a hop to a clock change.
const trialEnd=86
// Full trial plus a walk out to meet the pilot and the soil test.
// The original allowance already included the length of the call itself.
export const mobilityAllowance=trialEnd+18+54
export function advanceMobility(a:Crew,dt:number,places:()=>{commander:Mark,pilot:Mark},now=0){
  const m=atWork(a)
  if(!m)return
  const real=onTrueClock(a)
  m.time=real&&m.stage==='call'?callStep(m.time,m.route!.walk,now,dt):m.time+dt
  if(m.stage==='trial'){
    const e=a.errand
    if((real?now<cue.toFlag:m.time<trialEnd)||a.partnerJump||!e||e.leg!==gaitTrial-1||e.t<.8)return
    const {commander,pilot}=places()
    const origin=mark(a.partnerX,a.partnerZ,a.partnerAngle)
    const walk=4.26+1.25*Math.max(gap(bench,commander),gap(origin,pilot))
    m.stage='call';m.time=0
    m.route={origin,pilot,commander,walk}
    a.errand=undefined
  }else if(m.stage==='call'&&m.time>=m.route!.walk+callSeconds){
    m.stage='scuff';m.time=0
    a.errand=real?outing('scuff',0):{leg:firstScuff,t:0,stuck:0}
  }
}
export function saluteTime(a:Crew){
  if(a.work===job.flag&&!a.staging)return a.workAt
  const m=atWork(a)
  if(m?.stage==='call')return Math.max(pictureEnd,presidentAt+m.time-m.route!.walk)
  return 0
}
export function callWalk(a:Crew,pilot:boolean){
  const m=atWork(a),route=m?.route
  if(!route||!m||pilot&&m.stage!=='call')return
  const {walk,origin,commander}=route
  const returning=m.stage==='scuff'
  const from=returning?commander:pilot?origin:bench
  const to=returning?bench:pilot?route.pilot:commander
  const heading=face(from,to)
  return surfaceRoute([[0,from],[2.1,{...from,heading}],[walk-2.1,{...to,heading}],[walk,to]],m.time)
}

const get=(m:number,s:number)=>110*3600+m*60+s
const interp=(u:number,a:number,b:number,start:number,end:number)=>mix(start,end,clamp((u-a)/(b-a)))
export function mobilityClock(m:Mobility){
  const t=m.time
  if(m.stage==='trial'){
    if(t<2.3)return interp(t,0,2.3,get(12,0),get(12,32))
    if(t<12.8)return interp(t,2.3,12.8,get(12,32),get(13,15))
    return interp(t,12.8,trialEnd,get(13,15),get(15,47))
  }
  if(m.stage==='call'){
    const elapsed=t-m.route!.walk
    if(elapsed<0)return interp(t,0,m.route!.walk,get(15,47),get(16,30))
    const at=presidentAt+elapsed
    if(at<honorAt)return interp(at,presidentAt,honorAt,get(16,30),get(17,44))
    if(at<thanksAt)return interp(at,honorAt,thanksAt,get(17,44),get(18,21))
    return interp(at,thanksAt,ceremonyEnd,get(18,21),get(18,31))
  }
  if(t<31)return interp(t,0,31,get(18,31),get(19,30))
  if(t<41)return interp(t,31,41,get(19,30),get(20,6))
  return interp(t,41,46,get(20,6),get(21,8))
}

export function mobilityTask(m:Mobility){
  if(m.stage==='trial')return m.time<3?'Bulk sample':'Mobility trial'
  return m.stage==='call'?'Call from the President':'Soil test'
}
export function mobilityGuide(a:Crew){
  const m=atWork(a)
  if(!m)return
  if(m.stage==='trial'){
    const leg=a.errand?.leg??0
    if(m.time<3.2)return 'Setting the data camera on the equipment table for bulk collection.'
    if(leg<=3)return 'Preparing the first sample box while the pilot tries a run to the west.'
    if(leg<=6)return 'The pilot tries quick changes of direction in the low gravity.'
    if(leg===7)return 'The pilot tries hopping with both feet together.'
    return 'Running back toward Eagle to finish the mobility trial.'
  }
  if(m.stage==='call'){
    const t=saluteTime(a)
    if(t<presidentAt)return 'Houston asks for both astronauts in the television picture.'
    return t<thanksAt?'The President is on the line from the White House.':'Saluting the television camera before going back to work.'
  }
  const leg=a.errand?.leg
  return leg===firstScuff?'Returning to the equipment table as the pilot kicks soil toward the south.':
    leg===northScuff?'The pilot kicks north in undisturbed soil and tries the other boot.':
    leg===lastScuff?'Closer to the TV camera, the pilot watches where the grains fall.':
    'Turning west to see the spray in different light.'
}

// The film shows one spray to the south, another facing west, roughly
// half a dozen north and one last left-footed kick before 110:19:30.
// Exact beats, contact speeds and scrape lengths are reconstructed.
const sprays=[1.26,2.61,3.91,5.24,6.57,7.9,9.45]
const single=[1.38]
// The journal also records further sprays from a second position
// north of the flag. Two here, an estimate from the 1 fps film.
// https://apollojournals.org/alsj/a11/a11f.1101839.mov
const further=[1.54,3.87]
// On one clock: landings of the dust on the restored television, less its
// flight. Eight beside the flag, the last with the left foot, then five.
const timedSprays=[2.6,6.6,12.1,16.6,20.6,26.1,30.6,34.6],timedFurther=[2.6,5.6,20.6,30.1,51.6]
const kicks=(a:Crew,leg:number)=>leg===northScuff?a.trueClock?timedSprays:sprays:leg===lastScuff?a.trueClock?timedFurther:further:single
const leftFooted=(time:number)=>time===sprays.at(-1)||time===timedSprays.at(-1)
export function scuffPose(a:Crew){
  const e=a.errand
  if(atWork(a)?.stage!=='scuff'||!e||!scuffStop(e.leg))return
  for(const time of kicks(a,e.leg)){
    const dt=e.t-time
    if(dt<-.56||dt>.68)continue
    const wind=smooth(-.56,-.23,dt),release=smooth(.24,.68,dt)
    const load=wind*(1-release)
    const swing=smooth(-.15,.15,dt)
    const rise=smooth(.02,.21,dt)
    const lift=(.082*wind*(1-smooth(-.19,-.03,dt))+.19*rise)*(1-release)
    const reach=(-.144*wind+.431*swing)*(1-release)
    return {foot:leftFooted(time)?1:-1,load,lift,reach}
  }
}
export function disturbSoil(s:State,dt:number){
  const a=s.astronaut,e=a.errand
  if(atWork(a)?.stage!=='scuff'||!e||!a.partnerFeet)return
  for(const at of kicks(a,e.leg)){
    if(e.t<at||e.t-dt>=at)continue
    const foot=leftFooted(at)?1:-1
    const sole=a.partnerFeet.pads[foot>0?1:0].sole
    const yaw=a.partnerAngle,dx=Math.sin(yaw),dz=Math.cos(yaw)
    // The toe is already moving forward at the bottom of the arc.
    // Use the walking soil solver for work, impulse and free flight.
    const time=s.age-(e.t-at),speed=1.5*.431/.3
    const x=sole.x+.19*dx,z=sole.z+.19*dz
    const contact=touchdown({x,z},time,{touch:time-.048,down:.19,vx:speed*dx,vz:speed*dz,
      x:x-.10*dx,z:z-.10*dz},.24,0,0,'scuff')
    a.prints.push({x,z,yaw,foot,time,crew:1,impact:.24,contact})
  }
}
