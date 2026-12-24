import {onTrueClock} from './trueClock.ts'
import {takingWind,kickAt} from './windTimes.ts'
import {afterPull,beforeCut,snagClock,turnRight} from './cableSnags.ts'
import {filmEvents,filmStart} from './goldFilm.ts'
import {atWork,mobilityClock,finishFlag} from './mobility.ts'
import {pictureEnd} from './ceremonyTimes.ts'
import {walkingWithLoads,surveyTime,bayElapsed,boulderStop,deploymentElapsed} from './scienceSurvey.ts'
import {earlyClock,elapsedOutside} from './firstMinutes.ts'
import {craterInReach,getCamera,returningForCamera,runStart,tripClock} from './crater.ts'
import {barTravel,flagSeconds,kitGate,tableEnd,unpackDelay} from './flagProgram.ts'
import {ceremonyClock} from './ceremonyTimes.ts'
import {afterPlaque,plaqueClock,plaqueSeconds,plaqueTime,unveiling} from './plaque.ts'
import {deployingTv,tvClock,tvEnd,tvPlayed,tvTime} from './tvTimes.ts'
import {staff} from '../data/flagKit.ts'
import {ladderTime,exitCrawl,firstPad,repeatAt} from './ladder.ts'
import {buddyReturn,cdrStation,waitingAtBay,blanketStand,lmpStation,tableYaw,windSite,collectorPlanted,collectorReleased,stationDelay,stationSite} from './mesa.ts'
import {inspectionClock} from './inspection.ts'
import {openAt,firstCut,sealBulk,bulkSeconds,cycle} from './bulk.ts'
import {pilotPorch,pilotInside,secondExit,secondPorch,sealedAt,magazineOff,lockFilm,secondLift,sealSeconds} from './closeout.ts'
import {fieldPath} from './tableRoute.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import {job} from './jobs.ts'
import type {State} from './state.ts'
import {unloadClock,scienceBearing,bayObserver,bayPilot,seqSpot,carryEnd,traverseSeconds,unloadSeconds,seismicSite,reflectorSite,built,aboutSite,deployTurn,reflectorWalk,reflectorTip} from './science.ts'

export type Spot={x:number,z:number}
export type Station=Spot&{heading:number}
export const kickPosition={x:5.565,z:2.579}
export {kickAt}
export const windStance={x:windSite.x+.474,z:windSite.z+.076,heading:-Math.PI/2}
const benchPilot=stationSite(-.518,-.813)
const backStep=stationSite(-.518,-1.037)
const toCollector=fieldPath(lmpStation,{x:5.307,z:3.922},{x:4.411,z:6.533},windStance)
const deployPath=fieldPath(backStep,{x:5.307,z:3.922},{x:4.411,z:6.533},{x:windSite.x+.539,z:windSite.z+.035})
export const releaseStance={x:3.724,z:1.007,heading:-2.95}
export const receiveStance={x:4.789,z:1.527,heading:-1.674}

function fraction(t:number,from:number,to:number,ramp=.221){
  const u=clamp((t-from)/(to-from))
  return (u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)**2/(2*ramp):u-ramp/2)/(1-ramp)
}
export function link(a:Spot,b:Spot,q:number){
  return {x:mix(a.x,b.x,q),z:mix(a.z,b.z,q)}
}
export function walkPath(time:number,at:Spot,bearing:number){
  let p=at,h=bearing
  const path={
    turn(to:number,start:number,end:number){
      h+=angle(to-h)*smooth(start,end,time)
      return path
    },
    move(to:Spot,start:number,end:number,via?:Spot){
      const q=fraction(time,start,end)
      p=via?link(link(p,via,q),link(via,to,q),q):link(p,to,q)
      return path
    },
    collect(from:number,start:number,end:number,turn:number,route=toCollector){
      const leg=route.along(fraction(time,start,end,.155))
      const aim=smooth(from,start,time)
      h+=angle(leg.heading-h)*aim
      h+=angle(windStance.heading-h)*smooth(turn,end+.064,time)
      if(time>=start)p=leg
      return path
    },
    result:()=>({...p,heading:h})
  }
  return path
}
export function setupCrew(pilot:boolean,time:number):Station{
  // Hold both sets of planted feet through table deployment and extraction.
  const t=time-Math.min(stationDelay,Math.max(0,time-8.18))
  if(!pilot){
    return walkPath(t,waitingAtBay,tableYaw)
      .move(blanketStand,.016,.762).move(cdrStation,13.81,14.536)
      .turn(1.91,18.13,19.41)
      .move(releaseStance,19.12,23.066,{x:5.26,z:3.711})
      .turn(2.79,19.64,21.47).turn(3.39,21.49,22.67).turn(releaseStance.heading,22.58,23.344).turn(1.214,40.985+unpackDelay,42.914+unpackDelay).result()
  }
  // Down from the ladder, out to the SWC, then back past the discarded
  // contingency sampler. The order comes from the 16 mm surface film.
  return walkPath(t,buddyReturn,-Math.PI/2)
    .turn(-.549,4.21,5.08)
    .move(benchPilot,4.86,7.78,{x:4.812,z:2.768})
    .turn(tableYaw,6.611,7.797)
    .move(backStep,8.211,9.069)
    .collect(9.146,10.277,15.644,14.694,deployPath)
    .turn(-3.918,20.77,22.09)
    .move(kickPosition,21.821,27.776,{x:5.845,z:5.69})
    .turn(Math.PI,24.386,27.182)
    .turn(-2.847,28.791,29.21)
    .move(receiveStance,29.012,30.891)
    .turn(receiveStance.heading,30.261,31.166)
    .result()
}

// Interpolate the elapsed mission time between documented events. Local
// animation, cloth, falling grains and crew motion use the independent
// simulation clock. A long manual excursion never winds the clock back.
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const events:Record<number,number[][]>={
  [job.idle]:[],
  [job.contingency]:[[7.86,met(109,33,35)],[21.87,met(109,35,33)],[23.81,met(109,35,43)],
    [25.47,met(109,35,56)],[29.42,met(109,36,33)],[33.87,met(109,36,47)],
    [34.37,met(109,36,52)],[39.44,met(109,37,8)]],
  [job.station]:[[4.21,met(109,43,16)],[8.18,met(109,58,32)],[collectorPlanted,met(110,3,20)],
    [collectorReleased,met(110,3,36)],[kickAt,met(110,4,40)],[kitGate+5.105,met(110,5,22)],[kitGate+10.573+unpackDelay,met(110,6,29)],[tableEnd,met(110,7,1)]],
  [job.flag]:[[5.137,met(110,7,30)],[8.116,met(110,8,0)],[15.88,met(110,8,30)],[flagSeconds,met(110,11,0)],...ceremonyClock.map(([t,at])=>[t,at])],
  [job.bulk]:[[openAt,met(110,12,32)],[firstCut,met(110,22,40)],[sealBulk,met(110,35,56)],[bulkSeconds,met(110,36,7)]],
  [job.inspection]:inspectionClock,
  [job.fetch]:[[2.835,met(110,52,57)],[5.62,met(110,53,38)],[9.07,met(110,54,4)],[13.19,met(110,55,42)],
    [17.93,met(110,56,30)],[24.62,met(110,57,39)],[30.72,met(110,57,53)]],
  [job.reflector]:[[1.87,met(110,59,28)],[7.846,met(111,1,16)],[18.271,met(111,3,57)],[23.318,met(111,4,48)],
    [24.723,met(111,5,55)],[25.31,met(111,6,20)],[30.631,met(111,7,10)],[34.42,met(111,8,55)]],
  [job.coreA]:[[6.3,met(111,12,30)],[16.47,met(111,15,49)],[24.2,met(111,16,13)],[34.41,met(111,16,51)]],
  [job.coreB]:[[6.3,met(111,17,30)],[23.71,met(111,19,13)],[30.21,met(111,20,4)],[34.41,met(111,20,7)]],
  [job.tools]:[[4.93,met(111,20,11)]],
  [job.basalt]:[[3.14,met(111,21,16)],[17.83,met(111,22,0)]],
  [job.seal]:[[5.62,met(111,24,55)],[sealSeconds,met(111,26,25)]],
  [job.board]:[[pilotPorch,met(111,27,23)],[pilotInside,met(111,28,58)],[magazineOff,met(111,31,4)],
    [lockFilm,met(111,33,56)],[secondLift+5.58,met(111,35,39)],
    [secondExit,met(111,37,22)],[secondPorch,met(111,37,47)],[sealedAt,met(111,39,13)]]
}
// The journal places the one-wing picture before 111:06:34 and 5953
// at 111:09:43–50. Keep the previous finish for an old save at the site.
const surveyEvents=[...events[job.reflector].filter(([t])=>t<24.723),
  [24.15,met(111,5,2)],[24.723,met(111,5,55)],[25.31,met(111,6,20)],
  [27.35,met(111,6,27)],[30.731,met(111,6,37)],[31.98,met(111,7,3)],
  [33.22,met(111,7,40)],[34.24,met(111,9,46)],[34.42,met(111,9,50)]]
// 110:24:35, the 16 mm frame of the pilot taking the camera from the
// table. The commander is out with the scoop (ALSJ, Mobility).
// Times at the middle of the camera stops. The film shows the boot
// planted just beyond its deliberate print near 110:27:00.
const collectionEvents=[[firstCut,met(110,22,40)],[111.8,met(110,24,35)],
  [126.8,met(110,25,49)],[145.5,met(110,27,1)],...events[job.bulk].slice(2)]
// 110:22:40 is the snag on the way to the first sample. Wait
// until the pilot has moved the slack before cutting the soil.
// The two interruptions use their own clocks at a fixed tool time.
const freeScoop=[[beforeCut,met(110,22,38)],[beforeCut,met(110,23,28)],
  [firstCut,met(110,23,32)],...collectionEvents.slice(1,4).map(([t,get])=>[t-2*cycle,get]),
  ...collectionEvents.slice(4)]
const freeTube=[events[job.coreA][0],[16.47,met(111,15,46)],
  [20.1,met(111,15,50)],[afterPull,met(111,15,57)],
  [afterPull,met(111,16,15)],[24.2,met(111,16,25)],events[job.coreA][3]]
const last=(id:number)=>events[id]?.at(-1)?.[1]??met(109,25,13)
// A historical reference on the cuff must move with its simulation
// anchor. A missing anchor is a schedule error, never a guessed date.
export function recordedAt(id:number,position:number){
  const event=events[id].find(([at])=>at===position)
  if(!event)throw Error('Missing field reference for '+id+' at '+position)
  return event[1]
}
// Preserve the mission clock in a save crossing the new deployment mark.
// Previous saves used one 304 s interval from 109:58:32 to 110:03:36.
export function retimeCollector(t:number){
  const start=8.18,old=19.96+stationDelay
  if(t<=start||t>=kickAt)return t
  if(t>=old)return mix(collectorReleased,kickAt,(t-old)/(kickAt-old))
  const elapsed=304*smooth(start,old,t)
  const inverse=(x:number)=>.5-Math.sin(Math.asin(1-2*clamp(x))/3)
  return elapsed<288?mix(start,collectorPlanted,inverse(elapsed/288)):
    mix(collectorPlanted,collectorReleased,inverse((elapsed-288)/16))
}
/** The station job's own clock from its recorded events. */
function stationClock(p:number){
  let at=0,time=last(job.contingency)
  for(const [end,recorded] of events[job.station]){
    const to=Math.max(time,recorded)
    if(p<end)return mix(time,to,smooth(at,end,p))
    at=end;time=to
  }
  return time
}
export function fieldClock(s:State){
  const a=s.astronaut,id=a.work
  if(onTrueClock(a))return s.time
  // ALSJ 110:57:53 to 110:59:03, from choosing the rise to first
  // identifying the reflector location. Tie the clock to arrival, even
  // when the commander walks faster or stops to observe the pilot.
  const arrival=met(110,59,3)
  if(walkingWithLoads(a)||a.done===job.fetch&&(!id||a.staging))return mix(last(job.fetch),arrival,clamp(a.carryTime/traverseSeconds))
  const ran=a.tripTime>0&&(a.done===job.reflector||id===job.coreA)
  const end=(id:number)=>id===job.flag&&a.mobility?met(110,12,0):id===job.reflector&&a.survey?a.gold?runStart:surveyEvents.at(-1)![1]:last(id)
  if(returningForCamera(a))return mix(surveyEvents.at(-1)![1],runStart,a.gold!.lift/getCamera)
  if(ran&&(!id||a.staging))return tripClock(a.tripTime,end(job.reflector))
  if(!id||a.staging)return a.done?end(a.done):s.time
  let at=0,time=id===job.reflector?arrival:end(id-1)
  // The pilot began the first core during the run. Here the commander is
  // back for it, so carry on from the return without winding back.
  if(ran)time=tripClock(a.tripTime,time)
  // The TV clock covers the panorama and the two collector pictures.
  if(deployingTv(a))return tvClock(tvTime(a))
  if(takingWind(a)){
    return a.workAt<collectorReleased?
      mix(tvEnd,met(110,3,36),clamp((a.workAt-30.628)/(collectorReleased-30.628))):
      mix(met(110,3,36),met(110,4,40),clamp((a.workAt-collectorReleased)/(kickAt-collectorReleased)))
  }
  // The unveiling of the plaque, while the job waits at 4.21 s (plaque.ts).
  if(unveiling(a))return plaqueClock(plaqueTime(a),!!a.joined)
  // Older stations finish the TV setup before starting the collector.
  if(id===job.station&&tvPlayed(a)&&a.workAt>4.21)return Math.max(tvEnd,stationClock(a.workAt))
  if(id===job.station&&a.plaqueAt===plaqueSeconds&&a.workAt>4.21&&a.workAt<8.18)
    return mix(afterPlaque,met(109,58,32),smooth(4.21,8.18,a.workAt))
  if(id===job.station&&a.pilotAt>=0&&a.workAt<=4.21){
    if(a.joined)return earlyClock(elapsedOutside(s),a.workAt)
    // Legacy route. The commander opens the thermal blanket while the pilot backs
    // out of the hatch. The equipment waits until both are outside.
    // SP-4029, Apollo 11 timeline, and the Journal at 109:41–109:43.
    const t=s.age-a.pilotAt
    const cue=mix(time,met(109,43,16),smooth(0,4.21,a.workAt))
    let previous=0,from=met(109,39,57)
    for(const [next,to] of [[exitCrawl,met(109,41,56)],[firstPad,met(109,42,50)],
      [repeatAt,met(109,43,1)],[ladderTime,met(109,43,16)]]){
      if(t<next)return Math.min(cue,mix(from,to,clamp((t-previous)/(next-previous))))
      from=to;previous=next
    }
    return cue
  }
  if(id===job.flag&&a.mobility&&a.workAt>=pictureEnd)return end(job.flag)
  const prep=atWork(a)
  if(prep)return mobilityClock(prep)
  const snag=snagClock(a)
  if(snag!=null)return snag
  const collecting=id===job.bulk&&a.mobility
  if(collecting)time=met(110,21,8)
  const p=id===job.fetch?unloadClock(a.workAt):a.workAt
  if(id===job.seal&&a.filmAt!=null){
    const u=a.filmAt,base=111*3600
    let [from,start]=filmEvents[0]
    if(p<filmStart)return mix(time,base+start,p/filmStart)
    for(const [t,stamp] of filmEvents.slice(1)){
      if(u<t)return base+mix(start,stamp,(u-from)/(t-from))
      from=t;start=stamp
    }
    return mix(base+start,last(job.seal),clamp((p-filmStart)/(sealSeconds-filmStart)))
  }
  for(const [end,recorded] of collecting?a.wire?freeScoop:collectionEvents:id===job.coreA&&a.wire?freeTube:id===job.reflector&&a.survey?surveyEvents:events[id]){
    const to=Math.max(time,recorded)
    if(p<end){
      // The 22 actual collection trips span several minutes. A smoothstep
      // flattens below real time at the ends and delays closure by ~21 s.
      return mix(time,to,id===job.bulk||id===job.inspection||id===job.coreA&&a.wire?(p-at)/(end-at):smooth(at,end,p))
    }
    at=end;time=to
  }
  return time
}

// The equipment can wait while the crew prepare the sample, take
// photographs, or leave the table for the call. Show the whole job.
export function workProgress(s:State,seconds:number){
  const a=s.astronaut
  if(a.staging)return 0
  if(a.work===job.flag)return clamp(a.workAt/finishFlag(a))
  if(a.work===job.bulk&&a.mobility){
    const start=met(110,12,0)
    return clamp((fieldClock(s)-start)/(last(job.bulk)-start))
  }
  if(a.work===job.coreA&&a.wire)return clamp((a.workAt+a.wire.core)/(seconds+turnRight))
  if(a.work===job.fetch&&a.survey)return clamp(surveyTime(a)/(bayElapsed(unloadSeconds)+boulderStop))
  if(a.work===job.reflector&&a.survey){
    const extra=craterInReach(s)?getCamera:0
    return clamp((surveyTime(a)+(a.gold?.lift??0))/(deploymentElapsed(seconds)+extra))
  }
  return clamp(a.workAt/seconds)
}

export const collectFoilTime=26.661
export const secondStaff={x:windSite.x+.35,z:windSite.z+.842}
export const liftStaff=7.143,plantStaff=14.195
// The pole changes holes during retrieval. Between them it is carried
// inside the pilot's clearance envelope, including during a pause.
export function staffSite(a:State['astronaut']){
  if(a.done<job.station)return
  if(a.foilTime<=liftStaff)return windSite
  if(a.foilTime>=plantStaff)return secondStaff
}
const harvestSite={x:windStance.x+.35,z:windStance.z+.842}
const toBox=fieldPath(harvestSite,{x:4.901,z:7.342},{x:5.307,z:3.922},lmpStation)
export function returnFoil(t:number){
  // Approach from the free side whether the commander has stepped
  // away for the tongs or is still standing at the shared table.
  if(t>=16.204){
    const p=toBox.along(fraction(t,16.204,21.524,.155))
    const face=p.heading+angle(tableYaw-p.heading)*smooth(20.411,21.53,t)
    return {x:p.x,z:p.z,heading:face}
  }
  const heading=toBox.along(0).heading
  return walkPath(t,lmpStation,tableYaw)
    .collect(0,1.016,6.12,5.314)
    .move(harvestSite,11.638,13.162)
    .turn(heading,14.533,16.204).result()
}

export const flagJoint=staff.lower-staff.seat
export {flagDepth,flagTilt} from './flagProgram.ts'
export const flagHeight=staff.height
export const armTravel=barTravel
export function flagPartner(a:State['astronaut'],t:number){
  const approach=smooth(2.839,5.584,t)*(1-smooth(11.32,14.482,t))
  const pass=smooth(11.571,14.916,t),back=smooth(19.21,22.044,t)
  const x=.447+.395*approach+.075*armTravel(t)-.068*pass+1.344*back
  const z=-.665+.098*pass-.057*back
  const c=Math.cos(a.flagYaw),h=Math.sin(a.flagYaw)
  return {x:a.flagX+c*x+h*z,z:a.flagZ-h*x+c*z,
    heading:a.flagYaw+.018-.485*pass-.791*back}
}

export function bayCrew(pilot:boolean,time:number):Station{
  const t=unloadClock(time)
  if(!pilot){
    return walkPath(t,bayObserver,bayObserver.heading)
      .turn(1.806,3.29,5.7).turn(1.39,6.1,8.2).turn(1.888,10.3,12.907)
      .turn(1.221,14.29,16.72).turn(1.871,19.3,21.89).turn(1.42,22.781,24.621)
      .turn(2.302,26.091,29.238).result()
  }
  const q=(x:number,r:number)=>seqSpot(x,r)
  return walkPath(t,bayPilot,scienceBearing)
    // The insulation is at shoulder height from level ground. Stand two
    // thirds of a metre back from the bay face, with the arm out in front.
    // First to the left, to open the narrow door (110:53:14).
    .move(q(-.32,3.72),0,1.01)
    .move(q(.51,4.013),1.45,2.414)
    .move(q(.51,4.436),3.217,5.615)
    .move(q(-.295,3.396),5.922,7.736)
    .move(q(-.295,4.218),9.07,10.51)
    .move(q(-.512,4.74),10.521,11.981)
    .move(q(.436,4.67),13.48,14.885)
    .move(q(.436,3.435),14.892,16.578)
    .move(q(.436,4.206),17.93,19.37)
    .move(q(.607,4.708),19.381,20.841)
    .move(q(1.311,3.635),22.111,23.487,q(1.534,4.975))
    // Step wide of the staged reflector before bending between the cases.
    .move(q(1.306,4.88),23.677,24.649)
    .move(q(0,4.615),24.682,26.092,q(.51,5.14))
    .move(q(0,5.225),28.087,29.664)
    .turn(2.685,29.003,unloadClock(unloadSeconds)).result()
}
export function carryIn(t:number):Station{
  // Clear the south footpad before bearing west, then face back toward
  // the approaching commander so the two loads stay clear of one another.
  // Approach from the near side, then round the commander with both
  // packages clear. Avoid cutting the corner of the observer's station.
  // The soft crater rim is called out at 110:58:16. The small bowls
  // here are synthetic. Curve around the steepest one on this terrain.
  const p=walkPath(t,seqSpot(0,5.225),2.685)
    .move(carryEnd,0,traverseSeconds,{x:1.69,z:-12.74})
    .turn(2.52,.33,20.48).turn(carryEnd.heading,24.92,traverseSeconds).result()
  const bow=smooth(13.867,23.316,t)*(1-smooth(23.316,traverseSeconds,t))
  p.x+=.565*bow;p.z+=.204*bow
  return p
}
// The deployment was choreographed facing compass west. Turn each stance
// about the package being worked, so hands, feet and handles keep their
// places on it: the reflector first, then the seismometer as each walks over.
export function scienceCrew(pilot:boolean,t:number):Station{
  const p=builtCrew(pilot,t)
  // The pilot walks over between 4.13 s and setting the package down at 9.75 s.
  const u=pilot?smooth(4.129,9.75,t):smooth(21.39,26.616,t)
  const site={x:mix(reflectorSite.x,seismicSite.x,u),z:mix(reflectorSite.z,seismicSite.z,u)}
  return {...aboutSite(site,p),heading:p.heading+deployTurn}
}
function builtCrew(pilot:boolean,t:number):Station{
  if(!pilot){
    // Cover and tilt from the Sun side, facing the array as it stands on
    // end. Then round its south end to the Earth side, take the long
    // handle and step back as the pallet comes down towards him.
    const {x:rx,z:rz}=reflectorSite,at=(x:number,z:number)=>({x:rx+x,z:rz+z})
    return walkPath(t,built.observer,built.observer.heading)
      .move(at(.2,.057),reflectorWalk.from,reflectorWalk.to,at(-.47,-2))
      .turn(2.83,reflectorWalk.from,14.35).turn(Math.PI/2,14.3,14.95)
      .turn(.31,14.8,15.5).turn(-Math.PI/2,15.4,reflectorWalk.to)
      .move(at(1.295,-.261),reflectorTip.from-.2,reflectorTip.to+.15)
      .turn(-.996,reflectorTip.from,reflectorTip.to+.15)
      .move(at(1.45,-.62),19.87,21.257)
      .turn(-1.97,20.493,21.85)
      .move({x:seismicSite.x-2.741,z:seismicSite.z+2.06},21.39,26.616,at(-2.8,-2.4))
      .turn(Math.PI,23,24.6).turn(2.234,24.932,26.651)
      .turn(.122,32.81,34.419).result()
  }
  const {x,z}=seismicSite
  const stance=walkPath(t,built.carryEnd,built.carryEnd.heading)
    .move({x:x+1.332,z:z+6.487},2.236,4.129,{x:x+1.312,z:z+7.322})
    .turn(2.964,2.26,4.584)
    // Lower PSE from the east. Follow the bar with a quartering turn
    // instead of twisting the wrist through the whole change of heading.
    .move({x:x+.645,z:z-.123},4.129,10.239,{x:x+1.115,z:z+2.854})
    .turn(Math.PI+.948,5.013,9.83)
    // Step clear of the folded panels before turning to face south.
    // AS11-40-5947 looks north with the pilot on the north side.
    // Allow a forearm's length between the stance and the two wire
    // loops so a bracket can pass the full utility pocket on its way out.
    .move({x,z:z+1.402},11.8,13.723,{x:x+1.365,z:z+1.64})
    .turn(Math.PI+.079,11.725,13.744)
    .move({x:x+.092,z:z+1.185},17.002,18.415)
    .move({x:x+.082,z:z+.954},19.05,20.665)
    .turn(Math.PI,18.637,20.19)
    .move({x:x-.187,z:z+1.272},24.433,25.563)
    .turn(Math.PI-.341,24.472,25.434)
    .move({x:x-.796,z:z+.613},26.882,28.226,{x:x-.911,z:z+1.204})
    .turn(Math.PI-1.334,26.416,28.172)
    .move({x:x-1.38,z:z+1.348},28.914,30.322,{x:x-1.119,z:z+1.235})
    .turn(Math.PI-.803,29.236,31.127)
    .move({x:x-1.422,z:z+1.812},31.362,32.674)
    .turn(.095,32.424,34.367).result()
  const step=.034*smooth(18.064,18.728,t)*(1-smooth(21.264,23.26,t))
  stance.x+=step*Math.sin(stance.heading)+.084*smooth(17.883,18.61,t)*(1-smooth(21.264,23.26,t))
  stance.z+=step*Math.cos(stance.heading)
  return stance
}
