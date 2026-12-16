import {job} from './jobs.ts'
import {clamp,mix,smooth} from './math.ts'
import type {State} from './state.ts'
import {fromCompass,siteBearing} from './terrain.ts'

// Armstrong's unplanned run to Little West crater. Lunar Surface Journal,
// closeout chapter: he left after 111:10:49 and was away for 3 min 15 s,
// with "a one-minute stop out there in the middle to take pictures".
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
export const runStart=met(111,10,49)
const outSeconds=75,stopSeconds=60,awaySeconds=195
export const runEnd=runStart+awaySeconds

// The survey grid puts the bowl's low point 66 m east and 10.5 m north of
// Eagle. The west rim crests 51 m out. Both are kept in the site frame,
// which is turned with the landed Eagle.
export const bowl=fromCompass(-66,10.5)
const rim=fromCompass(-51.3,9.7)
/** A manual landing can end up beside the crater or far away from it. */
const nearest=25,farthest=110
export function rimSite(s:State){
  return {x:rim.x-s.descent.x,z:rim.z-s.descent.z}
}
export function craterInReach(s:State){
  const p=rimSite(s),r=Math.hypot(p.x,p.z)
  return r>nearest&&r<farthest
}

// Frames AS11-40-5954 to 5961, a partial panorama from the rim. The
// Journal gives the numbers and not the bearings. This sweep runs from
// the north-east across the bowl and ends looking back toward Eagle.
export const firstFrame=5954,frameCount=8
const raise=2.2,interval=2.3
export const panSeconds=raise+interval*frameCount+1.6
const panFrom=siteBearing(-.62),panTo=siteBearing(-4.35)
export function panHeading(t:number){
  const n=clamp((t-raise)/interval,0,frameCount-1),i=Math.floor(n)
  // Turn between exposures and hold still for each one.
  return mix(panFrom,panTo,(i+smooth(.3,.95,n-i))/(frameCount-1))
}
export const framesTaken=(t:number)=>Math.floor(clamp((t-raise)/interval+.75,0,frameCount))
/** How far the camera is raised to the visor-side of the chest. */
export const cameraUp=(t:number)=>smooth(0,raise,t)*(1-smooth(panSeconds-1.5,panSeconds,t))

/** Progress of the trip: going out, taking the pictures, then returning. */
export const trip={out:0,pictures:1,back:2} as const
export const onTrip=(s:State)=>s.phase==='eva'&&s.astronaut.done===job.reflector&&!s.astronaut.work&&craterInReach(s)
export const posing=(s:State)=>onTrip(s)&&s.astronaut.trip===trip.pictures
export const headingOut=(s:State)=>onTrip(s)&&s.astronaut.trip===trip.out

/** Seconds of the recorded 195 s that have passed. Distance sets the pace
 * of both legs, so stopping to look around never runs the clock back. */
export function tripSeconds(s:State,home:{x:number,z:number}){
  const a=s.astronaut,p=rimSite(s),left=Math.hypot(a.x-p.x,a.z-p.z)
  if(a.trip===trip.pictures)return outSeconds+stopSeconds*clamp(a.tripAt/panSeconds)
  const legs=Math.hypot(home.x-p.x,home.z-p.z)
  return a.trip===trip.out?outSeconds*clamp(1-left/legs):
    outSeconds+stopSeconds+(awaySeconds-outSeconds-stopSeconds)*clamp(left/legs)
}
// The last event before the run was four minutes of unrecorded work at
// the experiments. Cross that gap during the first strides.
const settle=8
export const tripClock=(seconds:number,before:number)=>
  seconds<settle?mix(before,runStart+settle,seconds/settle):runStart+seconds
