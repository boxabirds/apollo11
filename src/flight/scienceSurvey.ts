// ALSJ, Closing Out the EVA, 110:52:57–111:09:50.
// https://apollojournals.org/alsj/a11/a11.clsout.html#1105257
// The equipment has its own coordinates for every latch, grip and stop.
// Map those to elapsed crew motion, leaving both men on one clock when
// the player waits. This also preserves the coordinates of old saves.
import {job} from './jobs.ts'
import {clamp,mix} from './math.ts'
import {bayObserver,laserObserver,seismicSite,reflectorSite,levelAt,deploySeconds,unloadSeconds} from './science.ts'
import {mark,surfaceRoute,type Key} from './surfaceRoute.ts'
import type {State} from './state.ts'

type Crew=State['astronaut']
type Interval=readonly [equipment:number,motion:number]
function convert(points:readonly Interval[],t:number,from:0|1){
  const to=from?0:1
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(t===b[from])return b[to]
    if(t<b[from])return mix(a[to],b[to],clamp((t-a[from])/(b[from]-a[from])))
  }
  return points.at(-1)![to]
}
const unload:Interval[]=[
  [0,0],[5.62,14.54],[12.67,22.13],[16.79,29.48],[25.93,40.8],
  [28.3,44],[30,47],[34.2,56.2],[unloadSeconds,61.56]
]
const deploy:Interval[]=[
  [0,0],[2,5.4],[2.745,11.07],[3.1,11.72],[5,13.72],
  // Throw the dust cover at full speed and keep time through the tilt stop.
  [9.53,20.87],[11.6,22.94],[14.2,28.5],
  [16.3,32.8],[levelAt,34.9],[levelAt+1.3,39.1],[21.39,41.2],[23.318,51.6],
  [24.15,60.05],[24.723,61.5],[27.35,64.7],[30.731,69.4],[31,70.25],
  [31.98,76.4],[33.22,91.47],[34.24,101.81],[deploySeconds,102.5]
]
export const bayElapsed=(t:number)=>convert(unload,t,0)
export const deploymentElapsed=(t:number)=>convert(deploy,t,0)
export const serviceTime=(id:number,t:number)=>convert(id===job.fetch?unload:deploy,t,1)
export function surveyStep(id:number,t:number,dt:number){
  const track=id===job.fetch?unload:deploy
  return convert(track,convert(track,t,0)+dt,1)
}
export const surveyTime=(a:Crew)=>a.work===job.fetch?bayElapsed(a.workAt)+a.carryTime:deploymentElapsed(a.workAt)
// The commander leaves the bay before the pilot. After both packages
// clear the compartment he takes 5942–44 during the first part of the
// traverse, then the player can walk the remaining distance freely.
export const boulderStop=14
export const walkingWithLoads=(a:Crew)=>a.survey&&a.work===job.fetch&&a.workAt>=unloadSeconds
export const surveyActive=(a:Crew)=>a.survey&&!a.staging&&(a.work===job.fetch||a.work===job.reflector)

// Stations and directions read from Pustynski's photo map, 24 Jan 2012
// https://apollojournals.org/alsj/a11/a11photomapVP120124.pdf . The radio
// estimate for Pan 4 is about 60 ft. The mapped point is nearer 20 m.
// The exact instants between calls, strides and turns are reconstructed.
const offload=mark(-10.24,-8.70,.92)
const pan=(i:number)=>mark(-14.62,-13.77,1.42-i*Math.PI/6)
const around=(i:number)=>30.8+1.4*i
const loaded=bayElapsed(unloadSeconds)
const rim=mark(-6.12,-7.64,1.72)
const left=mark(-5.52,-8.31,2.71)
const bay:Key[]=[
  [0,bayObserver],[2.02,mark(bayObserver.x,bayObserver.z,-2.46)],
  [11.62,mark(-10.24,-8.7,-2.46)],[13.55,offload],[20.21,offload],
  [22.2,mark(-10.89,-9.46,-2.44)],[29.84,pan(0)]
]
for(let i=0;i<12;i++)bay.push([around(i)-.17,pan(i)],[around(i)+.17,pan(i)])
bay.push([47.24,mark(-14.62,-13.77,.92)],[60.1,rim],[loaded+9.98,rim],
  [loaded+11.42,mark(-5.9,-8.4,2.65)],[loaded+12.16,mark(-5.9,-8.4,2.65)],
  [loaded+13.13,left],[loaded+boulderStop,left])
export const offloadCrew=(u:number)=>surfaceRoute(bay,u)

// The camera on a boulder is visible behind the reflector in 5952.
// Stand within reach of the ALSCC rock in siteMap.ts, east of the pallet.
// The pilot sets down the first package and keeps the other in his hand.
// Approach the near edge from the reflector. Going to the far side
// put both boots over the half-metre boulder during the approach.
export const rockStance=mark(4.58,-19.46,3.29)
const rock=rockStance
const picture=mark(rock.x,rock.z,Math.atan2(reflectorSite.x-rock.x,reflectorSite.z-rock.z))
const settingDown:Key[]=[
  [0,laserObserver],[3.38,rock],[5.62,rock],[6.55,picture],
  [7.58,picture],[11.07,laserObserver]
]
// The survey returns from the far side of the arrays for the last frame,
// looking down at the level. Respect the small offset of the playable
// seismometer from the historical point (see science.ts).
const bySeismometer=(x:number,z:number)=>mark(x,z,Math.atan2(seismicSite.x-x,seismicSite.z-z))
const south=bySeismometer(6.77,-33.28)
const instruments:Key[]=[
  [49.68,bySeismometer(4.95,-25.73)],[51.6,bySeismometer(5.46,-27.01)],
  [53.44,bySeismometer(5.62,-28.36)],[59.65,south],[61,south],
  [63.2,bySeismometer(6.36,-33.77)],[66,bySeismometer(6.36,-33.77)],
  [68.72,bySeismometer(6.24,-33.21)],[70.59,bySeismometer(6.24,-33.21)],
  [74.65,bySeismometer(9.4,-33.48)],[75.66,bySeismometer(9.4,-33.48)],
  [76.49,bySeismometer(9.37,-33.02)],[77.13,bySeismometer(9.37,-33.02)],
  [80.20,bySeismometer(9.96,-30.61)],[80.91,bySeismometer(9.96,-30.61)],
  [85.17,bySeismometer(10.12,-27.18)],
  [90.92,mark(9.53,-23.22,-.73)],[92.36,mark(9.53,-23.22,-.73)],
  [97.16,bySeismometer(9.83,-27.05)],[100.93,bySeismometer(7.29,-28.40)],
  [102.5,bySeismometer(7.29,-28.40)]
]
export const surveyWalkStart=21.39
export function deploymentCrew(t:number,atReflector:Key[1]){
  const u=deploymentElapsed(t)
  if(t<2.745)return surfaceRoute(settingDown,u)
  if(t<surveyWalkStart)return atReflector
  return surfaceRoute([[41.2,atReflector],...instruments],u)
}
const view=(frame:number,t:number,p?:{x:number,z:number},y=0)=>({frame,t,target:p?{...p,y}:undefined})
const bayDoor={x:-2.11,z:-2.11}
export const offloadPhotos=[
  view(5927,13.74,bayDoor,1.79),view(5928,15.36,bayDoor,1.48),view(5929,20.1,bayDoor,1.31),
  ...Array.from({length:12},(_,i)=>view(5930+i,around(i))),
  view(5942,loaded+9.31,{x:-.66,z:-8.69},1.08),
  view(5943,loaded+11.79,{x:-2.64,z:-14.50},.28),view(5944,loaded+13.42,{x:-2.64,z:-14.50},.28)
]
export const deploymentPhotos=[
  view(5945,7.02,reflectorSite,.97),view(5946,60.05,seismicSite,.84),
  view(5947,64.72,seismicSite,.81),view(5948,70.01,seismicSite,.77),
  view(5949,75.02,seismicSite,.66),view(5950,76.81,seismicSite,.68),
  view(5951,80.47,seismicSite,.73),view(5952,91.47,reflectorSite,.49),
  view(5953,101.81,seismicSite,.49)
]
export function sciencePhoto(a:Crew){
  const t=surveyTime(a)
  return (a.work===job.fetch?offloadPhotos:deploymentPhotos).find(e=>Math.abs(t-e.t)<.58)
}
export function surveyGuide(a:Crew){
  const u=surveyTime(a)
  if(a.work===job.fetch){
    if(u<13.46)return 'Walking southeast to photograph the pilot opening the bay.'
    if(u<20.6)return 'Photographing the seismometer as it comes out of the bay.'
    if(u<29.6)return 'Stepping back from Eagle for a full panorama.'
    if(u<46.8)return 'Taking twelve overlapping views while the pilot unloads the reflector.'
    if(u<54.6)return 'Returning toward the ridge while the pilot closes the bay.'
    if(u>=loaded)return u<loaded+10?'Photographing the pilot carrying both instruments.':'Stepping left for a stereo pair of the rounded boulders.'
  }else{
    if(u<5.8)return 'Leaving the close-up camera by the reflector.'
    if(u<8.1)return 'Photographing the pilot as he moves on with the seismometer.'
    if(u>52&&u<60)return 'Walking south to photograph the seismometer before the arrays open.'
    if(u>63.9&&u<65.6)return 'Photographing the first open solar array.'
    if(u>69.4)return u<81?'Documenting both solar arrays.':u<92.6?'Photographing the reflector from the Earth side.':'Returning for a close view of the seismometer level.'
  }
}
