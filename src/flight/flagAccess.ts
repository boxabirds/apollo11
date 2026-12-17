import {scoops} from './bulk.ts'
import {bulkStation,windSite} from './mesa.ts'
import {coreSeconds,pilotRoute} from './fieldwork.ts'
import {bayCrew,carryIn,collectFoilTime,returnFoil,scienceCrew,type Spot} from './operations.ts'
import {deploySeconds,reflectorSite,seismicSite,traverseSeconds,unloadSeconds} from './science.ts'
import {angle,clamp} from './math.ts'
import {fromCompass} from './terrain.ts'

export const bulkObserver={x:1.177,z:6.56,heading:1.544}
export const staffOffset=.581

// The pilot can go around a pole en route to an activity. Once the
// handholds are in use, both actors must follow their shared path.
// Index those segments once, on the first placement request. A shot
// at a new bearing checks only the nearby segments in one 2 m cell.
type Passage={x:number,z:number,dx:number,dz:number,inv:number,r2:number}
const passages=new Map<number,Passage[]>()
const cell=(v:number)=>Math.floor(v/2)
const key=(i:number,j:number)=>i*1024+j
function reserve(a:Spot,b:Spot,r:number){
  const {x,z}=a,dx=b.x-x,dz=b.z-z,d2=dx*dx+dz*dz
  const row={x,z,dx,dz,inv:d2?1/d2:0,r2:r*r}
  for(let i=cell(Math.min(a.x,b.x)-r);i<=cell(Math.max(a.x,b.x)+r);i++)
    for(let j=cell(Math.min(a.z,b.z)-r);j<=cell(Math.max(a.z,b.z)+r);j++){
      const at=key(i,j)
      const rows=passages.get(at)
      if(rows)rows.push(row)
      else passages.set(at,[row])
    }
}
function trace(at:(t:number)=>Spot,end:number,r:number){
  let last=at(0)
  for(let i=1;i<=Math.ceil(end*6);i++){
    const p=at(Math.min(i/6,end))
    if((p.x-last.x)**2+(p.z-last.z)**2<.035**2&&i/6<end)continue
    reserve(last,p,r)
    last=p
  }
}
function buildPassages(){
  reserve(bulkObserver,bulkObserver,.66)
  for(const q of scoops){
    reserve(bulkStation,q.feet,.5)
    reserve(q.feet,q,.174)
  }
  for(const second of [false,true]){
    trace(t=>pilotRoute(second,t),coreSeconds,.56)
    trace(t=>bayCrew(second,t),unloadSeconds,.54)
    trace(t=>scienceCrew(second,t),deploySeconds,second?1.07:.56)
  }
  trace(returnFoil,collectFoilTime,.58)
  trace(carryIn,traverseSeconds,1.12)
  reserve(seismicSite,seismicSite,1.49)
  reserve(reflectorSite,reflectorSite,.74)
}
function occupiesPath(x:number,z:number){
  if(!passages.size)buildPassages()
  const rows=passages.get(key(cell(x),cell(z)))
  if(!rows)return false
  for(const q of rows){
    const a=x-q.x,b=z-q.z,t=clamp((a*q.dx+b*q.dz)*q.inv)
    if((a-t*q.dx)**2+(b-t*q.dz)**2<q.r2)return true
  }
  return false
}

// A flag location may be safe for the commander while the pilot's
// two-metre retreat would go through a landing leg or the collector.
// Keep the selected spot, rotating the two-person stance as a unit.
// The fly runs along the crossbar, +x of the flag frame. It pointed
// 24° south of east, azimuth 114°, towards Eagle (ALSJ photogrammetry
// 4.4.2, AS11-40-5874). In the site frame that is this yaw.
const flyAzimuth=114*Math.PI/180
const fly=fromCompass(Math.sin(-flyAzimuth),Math.cos(flyAzimuth))
export const preferredYaw=Math.atan2(-fly.z,fly.x)
export function flagBearing(a:Spot&{heading:number}){
  const preferred=preferredYaw+clamp(angle(a.heading)*.166,-.29,.29)
  function clear(yaw:number){
    const c=Math.cos(yaw),h=Math.sin(yaw)
    const x=a.x+c*staffOffset,z=a.z-h*staffOffset
    // flagPartner traverses x=.379..1.723 and z=-.665..-.567 m
    // in the staff frame. Bound the entire swept interval, including
    // 49 mm either side of the midpoint, before taking the first step.
    function gap(px:number,pz:number,start=.379,end=1.723,v=-.616){
      const dx=px-x,dz=pz-z,u=c*dx-h*dz
      return Math.hypot(Math.max(0,start-u,u-end),h*dx+c*dz-v)
    }
    return gap(0,0)>5.114&&gap(windSite.x,windSite.z)>.635&&
      gap(windSite.x,windSite.z,-.11,1.61,0)>.45&&
      !occupiesPath(x,z)
  }
  if(clear(preferred))return preferred
  // Try neighbouring directions in 1.5° increments, nearest first.
  for(let i=1;i<=120;i++){
    const step=i*Math.PI/120
    if(clear(preferred+step))return preferred+step
    if(clear(preferred-step))return preferred-step
  }
}
