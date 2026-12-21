import {deploySeconds} from './science.ts'
import {deploymentCrew,rockStance} from './scienceSurvey.ts'
import {surfaceRoute,mark,type Key} from './surfaceRoute.ts'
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

// ALSJ 111:10:49. He retrieves the stereo camera in his left hand.
// The path from frame 5953 round the seismometer to the boulder, the
// times of individual grips and the place he stops for 5962 are estimates.
// https://apollojournals.org/alsj/a11/a11.clsout.html#1111049
type Crew=State['astronaut']
export const getCamera=22.67,putDown=4.28,pickUp=4.86
export const returningForCamera=(a:Crew)=>a.work===job.reflector&&a.gold!=null
const endOfSurvey=deploymentCrew(deploySeconds,rockStance)
const route:Key[]=[
  [0,endOfSurvey],[1.21,mark(endOfSurvey.x,endOfSurvey.z,-1.64)],
  [4.87,mark(4.36,-28.65,-1.64)],[6.07,mark(4.36,-28.65,.074)],
  [16.29,mark(4.96,-20.44,.074)],[17.88,mark(rockStance.x,rockStance.z,-1.63)],
  [18.96,rockStance],[20.99,rockStance],[getCamera,mark(rockStance.x,rockStance.z,-1.02)]
]
export const retrieving=(t:number)=>surfaceRoute(route,t)
export const photoOnWayBack=3.08
export const framingEagle=(a:Crew)=>a.done===job.reflector&&!a.work&&!!a.gold&&a.gold.frame>0&&a.gold.frame<photoOnWayBack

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
  if(a.trip===trip.pictures){
    const part=a.gold?(a.tripAt+putDown)/(panSeconds+putDown+pickUp):a.tripAt/panSeconds
    return outSeconds+stopSeconds*clamp(part)
  }
  const legs=Math.hypot(home.x-p.x,home.z-p.z)
  return a.trip===trip.out?outSeconds*clamp(1-left/legs):
    outSeconds+stopSeconds+(awaySeconds-outSeconds-stopSeconds)*clamp(left/legs)
}
// Earlier saves leave an unrecorded interval before the run. Cross
// that gap during the first strides. New walks reach it at the rock.
const settle=8
export const tripClock=(seconds:number,before:number)=>
  seconds<settle?mix(before,runStart+settle,seconds/settle):runStart+seconds
