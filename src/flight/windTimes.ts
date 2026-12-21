import {clamp,mix} from './math.ts'
import {job} from './jobs.ts'
import {collectorPlanted,collectorReleased,stationDelay} from './mesa.ts'
import {tv,tvHold,tvSeconds} from './tvTimes.ts'
import type {State} from './state.ts'

// Parallel work after the last of the TV lead is free. ALSJ 109:58:32
// (start SWC), 110:01:26 (table and weigh bag out), 110:02:20 (visible
// with SWC), 110:03:20 (mark), 110:03:36 (sighting its shadow).
// https://apollojournals.org/alsj/a11/a11.step.html#1100126
// The time between calls is compressed. Keep the physical time needed
// to walk and use each tool. Old station saves retain the serial route.
type Crew=State['astronaut']
export const beginWind=62.16,atTable=8.18-tvHold,levelTable=atTable+4.231
export const atRack=levelTable+1.64,bagOut=atRack+(12.411-6.03),backAtTable=bagOut+1.73
export const depart=backAtTable+(18.18-12.411),atSite=35.43,finalAim=40.2
export const markWind=finalAim+27,stowTV=finalAim+33
export const homeBy=98.12,kickAt=28.262+stationDelay
export const takingWind=(a:Crew)=>a.work===job.station&&!a.staging&&(a.windAt??0)>0&&a.workAt<kickAt
export function bagTime(a:Crew,t:number){
  return !takingWind(a)?t:clamp(6.03+a.windAt!-atRack,0,12.411)
}
const tvRoute=[
  [0,beginWind],[atTable,tv.pan[0]],[levelTable,67.6],[bagOut,72.6-16/14.6],
  [atSite,76.4],[finalAim,tv.final[1]],[stowTV,tvSeconds]
]
const staffRoute=[
  [0,tvHold],[atTable,8.18],[levelTable,12.411],[backAtTable,12.411],
  [depart,18.18],[atSite,25.625],[finalAim,26.711],
  [finalAim+9,28.631],[finalAim+18,29.628],[markWind,collectorPlanted],
  [stowTV,30.628],[finalAim+36,collectorReleased],[homeBy,kickAt]
]
function sample(keys:number[][],u:number){
  for(let j=1;j<keys.length;j++){
    const [end,to]=keys[j]
    if(u===end)return to
    if(u<end){
      const [start,from]=keys[j-1]
      return mix(from,to,(u-start)/(end-start))
    }
  }
  return keys.at(-1)![1]
}
export function windStep(a:Crew,dt:number){
  if(a.windAt==null||a.windAt>=homeBy||a.workAt<tvHold||a.tvAt+dt<beginWind)return
  const elapsed=a.windAt===0?a.tvAt+dt-beginWind:a.windAt+dt
  a.windAt=Math.min(a.windAt<atTable?atTable:homeBy,elapsed)
  a.tvAt=sample(tvRoute,a.windAt)
  return sample(staffRoute,a.windAt)
}
export function windGuide(a:Crew){
  const u=a.windAt!,t=a.workAt
  return u<atTable?'The pilot leaves the cable and goes to the table.':
    u<levelTable?'The commander pans the TV camera as the pilot raises the table.':
    u<bagOut+.48?'The pilot hangs the weigh bag while the commander films the panorama.':
    t<15.81?'The pilot unfastens the collector straps.':
    t<19.64?'The pilot lifts the collector from its cradle.':
    t<25.1?'The pilot extends the staff until each red band shows.':
    t<27.31?'The pilot turns the reel to face the Sun.':
    t<29.46?'The pilot draws the foil down to the hook.':
    u<markWind+1?'The pilot presses the solar wind collector into the soil.':
    u<stowTV?'The commander stops to photograph the pilot with the collector.':
    t<collectorReleased?'The pilot checks the direction of the shadow.':
    'Both astronauts head back toward the ladder.'
}
// On leaving the television the commander stops twice to expose
// AS11-40-5872/73. Captions say about 110:03:24, not exact seconds.
// https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/images11.html#5872
export function windPhoto(a:Crew,window=.58){
  if(!takingWind(a))return
  const t=a.windAt!,second=t>finalAim+30
  const at=finalAim+(second?31.236:28.829)
  if(Math.abs(t-at)>=window)return
  return {frame:second?5873:5872,t:at,target:{x:a.partnerX,y:1.08,z:a.partnerZ}}
}
