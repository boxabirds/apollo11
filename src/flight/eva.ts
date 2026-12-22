import {boundRate,freePilot,lopeAcceleration,steerPilot,strollPace,turnRate,walkAcceleration} from './crewWalk.ts'
import {takingWind,windStep} from './windTimes.ts'
import {windPilot,windCommander} from './windCrew.ts'
import {advanceCable} from './cableMotion.ts'
import {helpWithCable,cableStop,stepToBoot,faceCore,facingPilot} from './cableSnags.ts'
import {exchangingFilm,filmEnd,filmRoute,filmStart,onFilm} from './goldFilm.ts'
import {departAt,readyAt,takeAt,rackAt,toolBeat,stepAcross,settingUp,tubeTime} from './coreSetup.ts'
import {prepare,atWork,finishFlag,advanceMobility,callWalk,disturbSoil} from './mobility.ts'
import {boulderStop,deploymentCrew,offloadCrew,surveyActive,surveyStep,surveyTime,surveyWalkStart,walkingWithLoads} from './scienceSurvey.ts'
import {elapsedOutside,firstMinutes,highJumps,meetingEnd,outsideCrew,shortHops,sinceLanding,walkOut} from './firstMinutes.ts'
import {jumpLanding,padStep,plannedContact,pushOff,touchdown,type BootContact} from './bootSoil.ts'
import {bulkObserver,flagBearing,staffOffset} from './flagAccess.ts'
import {stationDelay} from './mesa.ts'
import {awayFromTools,bulkCrew,weighed,cycle,tripCrew,weighedTrips} from './bulk.ts'
import {sealCrew,returnCrew,pilotInside,secondLift,padApproach,lockFilm,pilotPorch,recoverFilm,secondPorch,secondLanding} from './closeout.ts'
import access from '../data/egress.json' with {type:'json'}
import {avoidOverlap,clearTime,keepDistance,navigate,tableSpace,walkingSpace} from './crewClearance.ts'
import {oxygenFraction} from './lifeSupport.ts'
import {leap,preload,launchSpeed,hopLaunch} from './leap.ts'
import {bulkLegs,nearby,nextLeg,lastScuff,surveyLeg,scuffStop,outings,pick,printPatch,spotOf,type Errand,type Spot} from './errands.ts'
import {inspectionCrew,inspectionStart,inspectingEagle} from './inspection.ts'
import {cameraStep,pilotPrint} from './dataCamera.ts'
import {advanceTools} from './toolMotion.ts'
import {holdClock} from './holding.ts'
import {leadSpot,pilotSpot,planted,callSites} from './ceremony.ts'
import {plaqueSeconds,plaqueSpot,plaqueTime,unveiling} from './plaque.ts'
import {deployingTv,tvHold,tvPilotSpot,tvSeconds,tvSpot,tvTime} from './tvDeploy.ts'
import {advanceStep,onMarks,stance} from './steps.ts'
import {carryMarks,experimentPrints,plantedFeet,startMarks} from './experimentSteps.ts'
import {unloadTime,bayPilot,bayObserver,laserObserver,observerHold,crossingSpace,loadedClearance,traverseSeconds,waitNotice,waitPatience,reflectorSite,setLaser,registered,levelAt,alignTimeStep,seismicFlipAt,unturned} from './science.ts'
import {bayCrew,carryIn,scienceCrew,setupCrew,kickAt,returnFoil,collectFoilTime,flagPartner,staffSite,retimeCollector} from './operations.ts'
import {getCamera,retrieving,returningForCamera,putDown,pickUp,framingEagle,photoOnWayBack,craterInReach,headingOut,onTrip,panHeading,panSeconds,posing,rimSite,trip,tripSeconds} from './crater.ts'
import {exitCrawl,topRung} from './ladder.ts'
import {egress,facingEagle,firstView,firstClearance,footSite,offAt,testAt,padAt,mesaPause} from './firstStep.ts'
import { angle,clamp,approach,smooth,TAU } from './math.ts'
import {gaitParameters,EVA_WALK,EVA_LOPE,footWidth} from './locomotion.ts'
import {ground} from './terrain.ts'
import {barriers,landingRise,travel as surfaceStep} from './surfaceWalk.ts'
import {footing} from './soleSupport.ts'
import {MOON_G} from './dynamics.ts'
import type {State,Input} from './state.ts'
import {bulkStep,cue,keepTime,lastOuting,nextOuting,onTrueClock,outing as outingAt,pilotFree,placeOf,recordTime,resumeAt,snagStep,startsAt,trial} from './trueClock.ts'
import type {Callout} from './pilot.ts'

import {job,tasks,aligning,isCore,isMesa,coreMass,earlyMass,rockMass,ladderTime,secondExit,seismicSite,buddyReturn,
  boardSite,nextStop,samplerPath,scoopTime,pilotRoute,tableYaw,lmpStation,pullAt,coreTimeStep,samplerTimeStep,windSite,coreSites,cdrStation} from './fieldwork.ts'
// A boot's toe-out (recordFoot) and how firmly he pressed it in: ours.
const bootToe=.075,printImpact=.7
export {tasks,ladderTime,secondExit,secondLanding,boardTime,buddyReturn,seismicSite} from './fieldwork.ts'

// Re-time old porch, footpad and ingress checkpoints by event. Exact
// action gates survive a reload, including the failed pilot return hop
// and both pauses during the two independent sample-box transfers.
export function migrateLadder(s:State,oldBulk=false){
  const a=s.astronaut
  if(a.ladderVersion>=2)return
  const previous=a.ladderVersion===1
  a.ladderVersion=2
  if(previous){
    // Keep the same foot and hand contacts on either side of the added
    // pause. GET is monotonic under Mission.clock on the old timeline.
    if(a.ladder>=1)a.exitTime=offAt
    else{
      if(a.exitTime>topRung)a.exitTime+=mesaPause
      a.ladder=a.exitTime/offAt
    }
    return
  }
  const oldPad=8.53,oldCrawl=7.64,oldApproach=1.74
  const porch=oldApproach+oldPad,inside=porch+oldCrawl
  const second=inside+28.01+8.52
  const map=(v:number,values:number[][])=>{
    let t0=0,v0=0
    for(const [t1,v1] of values){
      if(Math.abs(v-t1)<1e-7)return v1
      if(v<t1)return v0+(v-t0)*(v1-v0)/(t1-t0)
      t0=t1;v0=v1
    }
    return v0+(v-t0)
  }
  const exit=[[3.48,exitCrawl],[oldPad,padAt],[oldPad+6.4,testAt]]
  if(a.ladder>=1)a.exitTime=offAt
  else{
    a.exitTime=Math.min(offAt,map(a.exitTime,exit))
    a.ladder=a.exitTime/offAt
  }
  if(a.pilotAt>=0&&s.age>a.pilotAt){
    const dt=s.age-a.pilotAt
    a.pilotAt=Math.max(0,s.age-map(dt,[[3.48,exitCrawl],[oldPad,ladderTime]]))
  }
  if(a.work===job.board-2*Number(oldBulk)){
    a.workAt=map(a.workAt,[[oldApproach,padApproach],[porch,pilotPorch],[inside,pilotInside],
      [inside+6.87,recoverFilm],[inside+17.09,lockFilm],[second-oldApproach,secondExit-padApproach],
      [second,secondExit],[second+oldPad,secondPorch],[second+oldPad+oldCrawl,secondLanding]])
  }
}


export function migratePocket(s:State){
  const a=s.astronaut
  if(a.pocketVersion)return
  if(a.work===job.contingency){
    const t=a.workAt
    a.workAt=t<=4?t*2:t<=21.47?t+4:25.47+(t-21.47)*(tasks[0].seconds-25.47)/(26.216-21.47)
  }
  a.pocketVersion=1
}

// A save paused at the old first checkpoint must still require the
// deploy action. Once confirmed, continue from the same mission fraction.
export function migrateStation(s:State){
  const a=s.astronaut
  if(a.stationVersion>=2)return
  if(!a.stationVersion&&a.work===job.station&&a.workAt>8.18){
    const fraction=clamp((a.workAt-8.18)/(9.146-8.18))
    a.workAt+=stationDelay*fraction
  }
  if(a.work===job.station)a.workAt=retimeCollector(a.workAt)
  a.stationVersion=2
}
export function migrateUnload(s:State){
  const a=s.astronaut
  if(a.unloadVersion>=2)return
  if(!a.unloadVersion&&a.work===job.fetch)a.workAt=unloadTime(a.workAt)
  if(a.done===job.fetch&&(!a.work||a.staging)){
    // A prior traverse took 19.89 s. Preserve its progress. If the
    // commander occupies the revised line, wait on the approach side.
    const target=traverseSeconds*clamp(a.carryTime/19.89)
    let t=target
    const occupied=(carryTime:number)=>{
      const p=carryIn(carryTime)
      const {x,z,r}=loadedClearance({partnerX:p.x,partnerZ:p.z,carryTime})
      return Math.hypot(x-a.x,z-a.z)<r
    }
    while(t>0&&occupied(t))t=Math.max(0,t-.05)
    if(occupied(t)){
      t=target
      while(t<traverseSeconds&&occupied(t))t=Math.min(traverseSeconds,t+.05)
    }
    const p=carryIn(t)
    a.carryTime=t
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0;a.partnerSpeed=0
    a.partnerFeet=stance({x:p.x,z:p.z,yaw:p.heading},plantedFeet(a,true))
  }else if(a.done>=job.fetch)a.carryTime=traverseSeconds
  a.unloadVersion=2
}
export function taskIndex(s:State){
  return Math.min(s.astronaut.done,tasks.length-1)
}
const stopDistance=(id:number)=>id===job.basalt?.665:.024
// Previously the bulk job already gave the camera back. Leave those
// players en route to the science bay with their acquired equipment.
export function migrateInspection(a:State['astronaut']){
  if(a.inspectionVersion)return
  if(a.done>=job.bulk)a.done++
  if(a.work>job.bulk)a.work++
  a.inspectionVersion=1
}
// Programs written before the separate bulk survey used task IDs 4–11.
// Keep the documented sample and its mass. A player already past the flag
// with tools in hand completes the original single equipment transfer.
export function migrateBulk(s:State){
  const a=s.astronaut
  a.inspectionVersion=1
  a.bulkMass=0
  a.legacyTransfer=a.done>=job.bulk||a.work>=job.bulk
  if(a.legacyTransfer){
    if(a.done>=job.flag)a.done+=2
    if(a.work>=job.bulk)a.work+=2
    if(a.work===job.board&&a.workAt>=pilotInside)a.workAt+=secondLift-pilotInside
  }
}
// Older saves used a brief scripted lift and an independent pilot timer.
// Resume at a defined two-person checkpoint with any completed kit intact.
export function migrateScience(s:State){
  const a=s.astronaut
  a.reflectorYaw=0
  if(a.foilTime>=23.68||a.done>=job.seal)a.foilTime=collectFoilTime
  if(a.done>=job.reflector||a.laser){
    a.carryTime=traverseSeconds;a.seismic=true
  }else if(a.done===job.fetch){
    const p=carryIn(traverseSeconds)
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0;a.partnerSpeed=0
    a.carryTime=traverseSeconds;a.seismic=false;a.seismicAge=0
  }
  if(a.work===job.fetch||a.work===job.reflector){
    a.work=a.workAt=0;a.staging=false;a.move=false
    if(s.phase==='eva')s.hold=false
  }
}
const flagRange=6.4
const blockedFlag='The flag would block the crew’s route. Move a few steps and try again.'
export function objective(s:State){
  const a=s.astronaut,n=taskIndex(s)
  // The run to the crater comes between two numbered tasks. Walking up
  // to the sample table instead leaves it out.
  const table=tasks[n],skipped=Math.hypot(table.x-a.x,table.z-a.z)<=table.reach
  const crater=posing(s)||headingOut(s)&&!skipped
  const target:FieldTask=crater?{...craterTask,...rimSite(s)}:tasks[n],id=n+1
  const distance=Math.hypot(target.x-a.x,target.z-a.z)
  const onGround=!a.work&&a.ladder>=1&&a.h===0&&a.dy===0&&a.jumpDelay<=0
  const safe=id===job.flag&&Math.hypot(a.x,a.z)>flagRange&&tasks.every((t,j)=>
    j===n||Math.hypot(t.x-a.x,t.z-a.z)>1.56)
  const clear=awayFromTools(a.x,a.z)&&[...coreSites,windSite].every(p=>Math.hypot(a.x-p.x,a.z-p.z)>2.04)
  const ready=onGround&&!posing(s)&&(id===job.flag?safe&&clear:distance<=target.reach)
  return {n,target,distance,ready,crater}
}
type FieldTask={x:number,z:number,reach:number,seconds:number,name:string,icon:string,action:string,walk:string,hint:string}
const craterTask:Omit<FieldTask,'x'|'z'>={name:'Little West crater',icon:'Camera',reach:1.5,action:'Photograph the crater',
  walk:'Little West crater',seconds:panSeconds,hint:'Take a run of pictures from the rim, then hurry back.'}
export const atLadder=(s:State)=>Math.hypot(s.astronaut.x-boardSite.x,s.astronaut.z)<1.65
export const canPlant=(s:State)=>taskIndex(s)+1===job.flag&&objective(s).ready&&flagBearing(s.astronaut)!=null

export function evaAction(s:State){
  const a=s.astronaut
  if(a.ladder<1){s.hold=!s.hold;return}
  if(firstView(s))return
  if(s.hold&&a.work){
    // Not lined up yet: below Hard the crew does it, then carries on.
    if(aligning(s)&&a.crewAligns)return
    if(aligning(s)&&!registered(s)){
      if(s.level==='hard')s.notice='Alignment outside ±5°'
      else{a.crewAligns=true;s.notice=''}
      return
    }
    s.hold=false;s.notice='';return
  }
  if(a.work||a.h>0||a.dy||a.jumpDelay>0)return
  if(posing(s))return
  const p=a.pilotWalk
  if(p?.active){
    if(a.partnerJump)return
    // Release the pilot to walk back to his mark, without moving either
    // suit in this frame. Both crew then stage the next job as usual.
    p.active=false;p.after=a.done+1
    if(!objective(s).ready){a.move=true;return}
  }
  const {n,target,ready,distance,crater}=objective(s)
  if(ready&&crater){
    a.trip=trip.pictures;a.tripAt=a.gold?-putDown:0;a.move=false
    return
  }
  // A place outside Eagle's exclusion zone can fail both the station
  // clearance and the later carry route. Explain a blocked route even
  // when the station clearance check also rejected the placement.
  if(n+1===job.flag&&Math.hypot(a.x,a.z)>flagRange){
    const yaw=flagBearing(a)
    if(yaw==null){s.notice=blockedFlag;return}
    if(s.notice===blockedFlag)s.notice=''
    if(ready)a.flagYaw=yaw
  }
  if(ready){
    const id=a.work=n+1
    if(id>=job.seal)a.pilotWalk=undefined
    a.workAt=0;a.move=false;a.staging=true
    const bearing=id===job.basalt?2.68:distance<.008?a.heading:Math.atan2(target.x-a.x,target.z-a.z)
    const r=id===job.basalt?stopDistance(id):0
    a.stanceX=target.x-Math.sin(bearing)*r
    a.stanceZ=target.z-Math.cos(bearing)*r
    a.stanceAngle=id===job.board?facingEagle:isMesa(id)?tableYaw:id===job.contingency?.393:
      id===job.fetch?bayObserver.heading:id===job.reflector?laserObserver.heading:bearing+(id===job.basalt?.337:0)
    if(id===job.reflector)setLaser(s)
    if(id===job.flag){
      a.stanceX=a.x;a.stanceZ=a.z
      a.stanceAngle=a.flagYaw+Math.PI/2
      a.flagX=a.x+Math.sin(a.stanceAngle)*staffOffset
      a.flagZ=a.z+Math.cos(a.stanceAngle)*staffOffset
    }
  }else if(s.level!=='hard')a.move=!a.move
  else s.notice=target.name+' out of reach.'
}
export function recordFoot(s:State,id:number,k:number,impact:number,forward=0,event?:BootContact){
  const a=s.astronaut
  const yaw=id?a.partnerAngle:a.heading
  const co=Math.cos(yaw),si=Math.sin(yaw)
  const x=(id?a.partnerX:a.x)+footWidth*k*co+forward*si
  const z=(id?a.partnerZ:a.z)-footWidth*k*si+forward*co
  const contact=event??touchdown({x,z},s.age,undefined,.5)
  a.prints.push({x,z,yaw:yaw+k*.075,foot:k,crew:id,time:s.age,impact,contact})
}
function gait(s:State,id:number,distance:number,impact:number,speed:number,dt=0){
  // Preserve specific surveyed placements during the instrument route.
  // All remaining footfalls come from the per-boot physics state below.
  if(dt>0&&experimentPrints(s,id===1,dt,impact)){
    const {stride}=gaitParameters(speed),a=s.astronaut
    const step=TAU*distance/stride
    if(id)a.partnerStep+=step
    else a.step+=step
  }
}

/** Mass inside the box resting on the gloves. The early collection
 * travels in the thigh pocket and the parked box loses support as
 * the overhead line takes the load. Container tare is added in steps. */
export function carriedSamples(s:State){
  const {work,workAt:t,done,bulkMass,sampleMass,legacyTransfer}=s.astronaut
  if(done<job.seal&&work!==job.seal)return 0
  const documented=Math.max(0,sampleMass-bulkMass-earlyMass)
  if(work===job.seal)return t<(legacyTransfer?8.86:12.88)?0:legacyTransfer?documented:bulkMass
  if(work!==job.board)return legacyTransfer?documented:bulkMass
  if(legacyTransfer)return t<secondLift+1.18?documented:0
  if(t<pilotInside+1.18)return bulkMass
  if(t>=lockFilm&&t<secondLift+1.18)return documented
  return 0
}
function footprints(s:State,id:number,dt:number){
  const a=s.astronaut,pilot=id===1,key=pilot?'partnerFeet':'feet'
  const elapsed=s.age-a.pilotAt
  if(pilot?(a.pilotAt<0||elapsed<ladderTime||a.work===job.board&&!a.staging):a.work===job.board&&a.workAt>=secondExit-padApproach){
    // Retain the stopped, planted pair while the first boot transfers
    // onto the landing pad. Climbing cannot lay new regolith tracks.
    if(a.work!==job.board||a.workAt>(pilot?padApproach:secondExit))a[key]=null
    return
  }
  const c=pilot?{x:a.partnerX,z:a.partnerZ,yaw:a.partnerAngle}:{x:a.x,z:a.z,yaw:a.heading}
  if(!pilot&&(a.h>0||a.feet?.liftoff)){
    leap(a.feet??=stance(c),c,dt,a.h,carriedSamples(s))
    return
  }
  const planned=plantedFeet(a,pilot)
  if(planned){
    // Keep the last real stance as the starting point for free walking.
    // stance() plants a pair of soles. Keep the actual swing height
    // for the carried load's support response during scripted steps.
    const pair=stance(c,planned)
    for(let i=0;i<2;i++)pair.pads[i].sole.clearance=planned[i].clearance
    pair.tool=a[key]?.tool
    a[key]=pair
    return
  }
  if(pilot&&a.partnerJump){
    const feet=a.partnerFeet??=stance(c)
    if(a.partnerJump.h>0||feet.liftoff)leap(feet,c,dt,a.partnerJump.h,0)
    // Both boots stay down while he gathers himself and while he lands.
    else feet.previous=c
    return
  }
  const feet=a[key]??=stance(c)
  if(Math.hypot(c.x-feet.previous.x,c.z-feet.previous.z)>.45){
    a[key]=stance(c)
    return
  }
  advanceStep(feet,c,dt,s.age,id,print=>{
    a.prints.push(print)
  },id?0:carriedSamples(s),startMarks(a,pilot),s.descent)
  const keyStep=pilot?'partnerStep':'step'
  a[keyStep]=feet.phase
}
// Match the prescribed starting point to sub-millimetre tolerance
// before changing controllers, even for 120 Hz slow-motion inspection.
const sharedMark=.00017
// A heavy suit under light gravity has little grip to change speed with.
// Aldrin began with short hops and allowed "two to three or maybe four
// easy paces" to stop, Lunar Surface Journal 110:13.
// Turning rate for the panorama, and the distance left on either leg at
// which a guided run eases down to a walk.
const panTurn=1.1,runUntil=4
// Forward speed of a jump over a rock that he is touching, and how close
// counts as touching. Both are estimates.
const leapForward=1.15,leapReach=.35
// The bound builds quickly from a walk. Just after a jump the legs have to
// push up from a crouch first, so it takes longer.
const recoveryRate=.7,recovery=2.2
// Faster than the Apollo 16 walking traverse, the second astronaut lopes.
const lopeFrom=(EVA_WALK+EVA_LOPE)/2
// Gait speed reported for the timed routes of scripted work. Those routes
// keep their recorded clocks, so they keep the earlier ceiling.
const routeTop=1.4
function work(s:State,dt:number,call:Callout){
  const a=s.astronaut,id=a.work
  if(!id)return
  const target=tasks[id-1]
  if(a.staging){
    const delta=angle(a.stanceAngle-a.heading)
    a.heading+=clamp(delta,-dt*2.42,dt*2.42)
    const gap=Math.hypot(a.stanceX-a.x,a.stanceZ-a.z)
    const pinned=id===job.station||id===job.inspection||id===job.fetch||id===job.bulk||id===job.reflector
    const tolerance=pinned?sharedMark:id===job.seal?.0012:.012
    if(Math.abs(delta)>.013||gap>tolerance||Math.hypot(a.dx,a.dz)>.032)return
    if(id===job.seal&&a.foilTime<collectFoilTime)return
    if(id===job.seal&&a.gold&&!a.legacyTransfer&&!onHisMark(s))return
    if(id===job.contingency&&a.printAt>=0&&s.age-a.printAt<5.54)return
    if(id===job.flag){
      const p=flagPartner(a,0)
      if(Math.hypot(a.partnerX-p.x,a.partnerZ-p.z)>sharedMark||Math.abs(angle(a.partnerAngle-p.heading))>.029)return
    }
    if(id===job.fetch&&(Math.hypot(a.partnerX-bayPilot.x,a.partnerZ-bayPilot.z)>sharedMark||Math.abs(angle(a.partnerAngle-bayPilot.heading))>.031))return
    if(id===job.reflector&&a.carryTime<traverseSeconds)return
    // Nobody starts a job half way through something of his own.
    if((a.leadRest??0)>0||(a.pilotRest??0)>0||a.partnerJump)return
    if((id===job.station||id===job.inspection)&&!onHisMark(s))return
    if(!onMarks(a.feet,startMarks(a,false))||!onMarks(a.partnerFeet,startMarks(a,true)))return
    // Let a pivot finish before gripping something fixed to the lander.
    // Otherwise the bespoke tool choreography starts on a different foot.
    if(a.feet?.pads.some(p=>p.moving)||a.feet&&(a.feet.speed>.044||id===job.fetch&&a.feet.cadence>.057))return
    // The swing of his arms decays with cadence, even after the sole
    // touches down. Let it settle before the approach to the ladder.
    if((id===job.fetch||id===job.board||isCore(id)||id===job.flag)&&a.partnerFeet&&
       (a.partnerFeet.speed>.044||a.partnerFeet.pads.some(p=>p.moving)||(id===job.fetch||id===job.board)&&a.partnerFeet.cadence>.057))return
    if(id===job.board||isCore(id)){
      const ready=id===job.coreA&&a.boxPrep!=null
      if(ready&&a.boxPrep!==readyAt)return
      const q=id===job.board?buddyReturn:lmpStation
      const face=ready?pilotRoute(false,departAt).heading:id===job.board?facingEagle:tableYaw
      if(Math.hypot(a.partnerX-q.x,a.partnerZ-q.z)>(isCore(id)?sharedMark:.024)||Math.abs(angle(a.partnerAngle-face))>.037||!a.seismic)return
      // The partner is already standing here. Beginning a shared task
      // cannot create a second stamp or launch dust from a stationary boot.
    }
    // Without the excursion, put the camera away before the commander
    // uses his hands at the latches. Normally the pilot has them open.
    if(id===job.coreA&&a.boxPrep==null&&a.gold&&a.gold.lower<2.69){
      a.gold.lower=Math.min(2.69,a.gold.lower+dt)
      return
    }
    a.staging=false
    a.dx=a.dz=0
    // Wait for the photographer before starting a fresh egress. Never
    // send a pilot halfway down the ladder back to the hatch on reload.
    if(id===job.station&&a.pilotAt<0){a.joined=true;a.windAt=0;a.pilotAt=s.age+walkOut}
    if(id===job.flag&&!a.legacyTransfer)a.mobility=prepare()
    if(id===job.bulk&&a.mobility)a.trueClock=trial.on
    if(id===job.fetch)a.survey=!a.legacyTransfer
    if(id===job.seal&&a.gold&&!a.legacyTransfer)a.filmAt=0
    if(id===job.coreA)call('drive')
    if(id===job.reflector)call('laserReady')
  }
  const last=a.workAt,stop=nextStop(s)
  const finish=id===job.flag?finishFlag(a):target.seconds
  if(id===job.bulk)keepTime(s,dt)
  if(id===job.bulk)advanceMobility(a,dt,()=>callSites(a),recordTime(s))
  const real=onTrueClock(a)
  // Leave the thermal blanket shut during descent and familiarisation.
  const meeting=firstMinutes(s)&&elapsedOutside(s)<meetingEnd
  // After the blanket the commander unveils the plaque (plaque.ts).
  const atPlaque=id===job.station&&Math.abs(last-4.21)<1e-9&&s.age>=a.pilotAt+ladderTime&&plaqueTime(a)<plaqueSeconds
  if(atPlaque)a.plaqueAt=Math.min(plaqueSeconds,(a.plaqueAt??0)+dt)
  const waiting=id===job.station&&(s.age<a.pilotAt+ladderTime||atPlaque)
  // Then, with the pilot at the bay, he sets up the television camera (tvDeploy.ts).
  const wind=id===job.station&&!waiting?windStep(a,dt):undefined
  const camera=wind==null&&id===job.station&&last<=tvHold+1e-9&&tvTime(a)<tvSeconds
  if(camera&&!waiting&&Math.abs(last-tvHold)<1e-9&&plaqueTime(a)>=plaqueSeconds)a.tvAt=Math.min(tvSeconds,(a.tvAt??0)+dt)
  const survey=surveyActive(a)
  if(returningForCamera(a))a.gold!.lift=Math.min(getCamera,a.gold!.lift+dt)
  // Once released to free walking, partner() owns the traverse clock.
  // Advance it once only on the step when the photo pair ends.
  const photographing=walkingWithLoads(a)&&a.carryTime<boulderStop
  if(photographing)a.carryTime=Math.min(boulderStop,a.carryTime+dt)
  const closeup=onFilm(a)
  if(exchangingFilm(a))a.filmAt=Math.min(filmEnd,a.filmAt!+dt)
  a.workAt=wind??Math.min(finish,stop,cableStop(a,dt,real?at=>snagStep(at,recordTime(s),dt):undefined),closeup?filmStart:Infinity,meeting||atWork(a)?0:waiting?4.21:Infinity,camera&&!(Math.abs(last-tvHold)<1e-9&&a.tvAt>=tvSeconds)?tvHold:Infinity,id===job.contingency?samplerTimeStep(last,dt):isCore(id)?coreTimeStep(id===job.coreB,last,dt):survey?surveyStep(id,last,dt):id===job.reflector?alignTimeStep(last,dt):real?bulkStep(a,recordTime(s),dt):last+dt)
  if(a.legacyTransfer&&id===job.board&&last<pilotInside&&a.workAt>=pilotInside)a.workAt+=secondLift-pilotInside
  if(a.workAt===stop)s.hold=true
  if(id===job.board&&last<padApproach)pilotPads(s,last,a.workAt,false)
  if(id===job.bulk){
    const weighedMass=real?weighedTrips(a.workAt):weighed(a.workAt)
    a.sampleMass+=weighedMass-a.bulkMass
    a.bulkMass=weighedMass
  }
  const shipping=!a.legacyTransfer&&(id===job.seal||id===job.board&&a.workAt<secondExit-padApproach)
  // The flag stands part way through its job. The salute and the call follow.
  if(id===job.flag&&last<planted&&a.workAt>=planted&&!a.flag){a.flag=true;a.flagT=planted;call('flag')}
  const ceremony=id===job.flag&&a.workAt>planted
  if(id===job.contingency||id===job.station||id===job.reflector||id===job.inspection||id===job.fetch||id===job.bulk||shipping||ceremony){
    const p=returningForCamera(a)?retrieving(a.gold!.lift):survey&&id===job.fetch?offloadCrew(surveyTime(a)):
      survey?deploymentCrew(a.workAt,scienceCrew(false,Math.min(surveyWalkStart,a.workAt))):
      meeting?outsideCrew(false,elapsedOutside(s)):ceremony?leadSpot(a,a.workAt):id===job.inspection?inspectionCrew(false,a.workAt):id===job.bulk?callWalk(a,false)??(real?tripCrew(a.workAt,a.sideStep??0):bulkCrew(a.workAt)):id===job.seal?closeup?filmRoute(false,a.filmAt!):sealCrew(a.workAt):id===job.board?returnCrew(a.workAt):
      id===job.station?(takingWind(a)?windCommander(a):deployingTv(a)?tvSpot(tvTime(a)):unveiling(a)?plaqueSpot(setupCrew(false,4.21),plaqueTime(a)):setupCrew(false,a.workAt)):id===job.fetch?bayCrew(false,a.workAt):
      id===job.reflector?scienceCrew(false,a.workAt):samplerPath(scoopTime(a.workAt))
    const step=Math.hypot(p.x-a.x,p.z-a.z)
    a.heading=p.heading+facingPilot(a);a.x=p.x;a.z=p.z
    a.sweepSpeed=step/dt
    gait(s,0,step,.45,a.sweepSpeed,meeting||survey||closeup||wind!=null||real?dt:a.workAt-last)
    s.stats.walked+=step
  }
  if(id===job.reflector&&last<seismicFlipAt&&a.workAt>=seismicFlipAt)call('seismic','seismic:tape')
  // Armstrong reported the reflector level at 111:03:57, once the bubble was accepted.
  if(id===job.reflector&&last<=levelAt&&a.workAt>levelAt)call('laserSet','laserSet:tape')
  if(id===job.reflector&&last<30.731&&a.workAt>=30.731){a.seismic=true;call('seismic','seismic:script');call('arrays','arrays:tape')}
  if(id===job.station&&last<kickAt&&a.workAt>=kickAt)a.knockedAt=s.age-a.workAt+kickAt
  if(id===job.coreA&&(a.gold||a.wire)){
    const h=Math.atan2(coreSites[0].x-cdrStation.x,coreSites[0].z-cdrStation.z)
    const face=smooth(a.boxPrep==null?5.44:3.07,7.13,a.workAt)*(1-smooth(17.86,20.41,a.workAt))
    a.heading=faceCore(a,tableYaw+angle(h-tableYaw)*face)
  }
  if(id===job.coreA&&last<pullAt&&a.workAt>=pullAt)call('resist')
  if(walkingWithLoads(a)&&(photographing||a.carryTime<boulderStop))return
  if(id===job.reflector&&survey&&a.workAt>=finish&&craterInReach(s)){
    a.gold??={lift:0,frame:0,lower:0}
    if(a.gold.lift<getCamera)return
  }
  if(a.workAt>=finish&&id!==job.board){
    if(id===job.bulk){a.boxClosedAt=s.age;a.pilotCamera=2}
    a.work=0;a.workAt=0;a.done=id
    switch(id){
      case job.contingency:
        a.sampleMass+=earlyMass
        call('contingency');break
      case job.flag:
        if(!a.flag){a.flag=true;a.flagT=target.seconds;call('flag')}
        break
      case job.inspection:a.pilotCamera=0;break
      case job.fetch:if(!survey)a.carryTime=0;break
      case job.reflector:a.seismic=true;a.laser=true;call('laserSet','laserSet:script');break
      case job.coreA:a.sampleMass+=coreMass[0];call('secondCore');break
      case job.coreB:a.core=true;a.sampleMass+=coreMass[1];call('coreTaken');break
      case job.tools:call('rockJob');break
      case job.basalt:a.sample=true;a.sampleMass+=rockMass;call('rockTaken');break
    }
  }
}
// The pilot crosses the rim in two sideways transfers (boarding.ts).
// Include the intermediate stance and the separate landings of both
// boots, instead of stamping both soles when control changes hands.
function pilotPads(s:State,before:number,t:number,out:boolean){
  const a=s.astronaut
  for(let j=out?3:0;out?j>=0:j<2;j+=out?-1:1){
    const at=padApproach*(out?1-.195*j:.195*(j+1)-.004)
    if(before>=at||t<at)continue
    const k=2*(j%2)-1
    const mid={x:4.794,z:.544+k*footWidth}
    const site={x:buddyReturn.x,z:buddyReturn.z+k*footWidth}
    const goal=out&&j<2?site:mid
    const time=s.age-t+at,duration=.191*padApproach
    const contact=j>=2?padStep(mid,k,time,duration,true,s.descent.impact?.sink):
      plannedContact(out?mid:site,goal,.141-.127*.149,duration,time)
    const yaw=goal===mid?facingEagle:facingEagle+.075*k
    a.prints.push({...goal,foot:k,yaw,crew:1,impact:k===1 ? .63 : .68,time,contact})
  }
}
// Creeping forward as the commander inches away is still waiting.
const creep=.1
function heldUp(a:State['astronaut'],progress:number,underway:boolean,dt:number){
  a.pilotWait=underway&&progress<dt*creep?(a.pilotWait??0)+dt:0
}
export const blockingPilot=(s:State)=>s.phase==='eva'&&(s.astronaut.pilotWait??0)>=waitNotice

// Room beyond the instruments' own envelope, so that the pilot isn't
// stopped again the moment the planned steps resume.
const rejoinMargin=.15,rejoinStep=1/30
/** The first later point on the route, clear of the commander from there
 * to the instrument site, at which both boots are on the ground. */
function rejoinAt(a:State['astronaut']){
  const clear=(t:number)=>{
    const p=carryIn(t)
    return Math.hypot(p.x-a.x,p.z-a.z)>=crossingSpace+rejoinMargin
  }
  let first=0
  for(let t=traverseSeconds;t>a.carryTime&&clear(t);t-=rejoinStep)if(carryMarks(t))first=t
  return first
}
const loadedPace=.62,loadedAcceleration=.8,loadedTurn=1.1
/** Leave the surveyed instrument route, go around the commander under
 * the same clearance, and settle onto the planned footmarks farther on. */
function walkAround(s:State,dt:number){
  const a=s.astronaut
  const blocked=()=>{
    const p=carryIn(a.carryRejoin)
    return Math.hypot(p.x-a.x,p.z-a.z)<crossingSpace
  }
  if(blocked())a.carryRejoin=rejoinAt(a)||a.carryRejoin
  const goal=carryIn(a.carryRejoin),start={x:a.partnerX,z:a.partnerZ}
  const left=Math.hypot(goal.x-start.x,goal.z-start.z)
  const disks=[{x:0,z:0,r:eagleSpace},{x:a.x,z:a.z,r:crossingSpace+.03},...barriers(s.descent,start)]
  if(a.flag)disks.push({x:a.flagX,z:a.flagZ,r:flagSpace})
  const drive=blocked()?{x:0,z:0}:navigate(start,goal,disks)
  const length=Math.hypot(drive.x,drive.z)
  const settle=left<.2
  const course=settle?goal.heading:Math.atan2(drive.x,drive.z)
  const error=angle(course-a.partnerAngle)
  const target=length<1e-9?0:Math.min(loadedPace,Math.sqrt(2*loadedAcceleration*left),Math.max(.02,left*3))*
    (settle?1:1-.94*smooth(.12,1.2,Math.abs(error)))
  const speed=approach(a.partnerSpeed,target,dt*loadedAcceleration)
  const reach=Math.min(1,speed*dt/Math.max(1e-9,length))
  const free=avoidOverlap(start.x-a.x,start.z-a.z,drive.x*reach,drive.z*reach,crossingSpace)
  const step=surfaceStep(s.descent,start,free.x,free.z,a.partnerFeet?.relief)
  const move=Math.hypot(step.x,step.z)
  a.partnerX+=step.x;a.partnerZ+=step.z;a.partnerSpeed=move/dt
  const rate=a.partnerTurn??0
  a.partnerTurn=approach(rate,Math.sign(error)*Math.min(loadedTurn,Math.sqrt(6*Math.abs(error)),6*Math.abs(error)),dt*3)
  a.partnerAngle+=(rate+a.partnerTurn)*dt*.5
  a.pilotWait=length<1e-9||move<speed*dt*creep?(a.pilotWait??0)+dt:0
  // The mission clock is tied to this traverse. Keep it moving with
  // the distance covered instead of jumping at the end of the detour.
  const remaining=a.carryRejoin-a.carryTime
  if(left>1e-6)a.carryTime+=remaining*Math.min(1,move/Math.max(move,left+move))
  if(left<sharedMark&&Math.abs(angle(goal.heading-a.partnerAngle))<.002&&onMarks(a.partnerFeet,carryMarks(a.carryRejoin))){
    a.carryTime=a.carryRejoin;a.carryRejoin=0;a.pilotWait=0
    a.partnerX=goal.x;a.partnerZ=goal.z;a.partnerAngle=goal.heading;a.partnerTurn=0
  }
}
// Keep the cases clear of Eagle's legs and of the flag.
const eagleSpace=4.991,flagSpace=1.12
/** Where he stands while he waits for the next job, if it has a place. */
function waitingPlace(s:State):{x:number,z:number,heading:number}|undefined{
  const a=s.astronaut
  if(a.work===job.flag)return flagPartner(a,0)
  if(a.done===job.contingency)return setupCrew(true,0)
  if(a.done===job.flag)return bulkObserver
  if(a.done===job.bulk)return inspectionStart
  if(a.done===job.inspection)return bayPilot
  // From the start of the seal he waits at the foot of the ladder.
  if(a.done>=job.seal||a.work===job.seal&&!a.staging)return {...buddyReturn,heading:facingEagle}
  // From the instruments he comes back around the seismometer first.
  if(a.done>=job.reflector&&a.partnerZ>=seismicSite.z+1.63)return {...(settingUp(a)?cdrStation:lmpStation),heading:tableYaw}
}
function onHisMark(s:State){
  const a=s.astronaut,p=waitingPlace(s)
  if(a.pilotAt<0||s.age<a.pilotAt+ladderTime||!p)return true
  return !a.errand&&Math.hypot(a.partnerX-p.x,a.partnerZ-p.z)<.002&&Math.abs(angle(a.partnerAngle-p.heading))<.02&&
    a.partnerSpeed<.044&&!a.partnerFeet?.pads.some(q=>q.moving)
}
// Walking pace used to judge how long either man needs to be back.
const backPace=.75,comingPace=1.35
/** Where he goes with his own time: the gaits and walks of the bulk
 * sample, or a short walk between jobs. Returns the place he is at or on
 * his way to. */
function errands(s:State,dt:number):Spot|undefined{
  const a=s.astronaut,sampling=a.work===job.bulk&&!a.staging
  const free=sampling||!a.work
  let e=a.errand
  if(e&&(e.spot?!free:!sampling))e=a.errand=undefined
  if(!e){
    const p=waitingPlace(s)
    const settled=!!p&&a.partnerSpeed<pilotStill&&Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)<.02
    a.pilotIdle=free&&settled?(a.pilotIdle??0)+dt:0
    if(sampling&&onTrueClock(a)){
      if(recordTime(s)>=startsAt(a.mobility?.stage))e=a.errand=outingAt(a.mobility?.stage,resumeAt(a,recordTime(s)))
      a.sampled=true
    }else if(sampling&&!a.sampled){
      const i=nextLeg(a.workAt,0)
      a.sampled=true
      if(i<bulkLegs.length)e=a.errand={leg:i,t:0,stuck:0}
    }else if(free&&settled&&a.pilotIdle>2.6+2.4*pick(a.outings??0,3)){
      a.pilotIdle=0
      e=a.errand=outing(s)
    }
    if(!e)return
  }
  const scuff=atWork(a)?.stage==='scuff'
  const here=e.index!=null&&placeOf(a.mobility?.stage,e.index)||scuff&&scuffStop(e.leg)||spotOf(e)!
  if(e.spot&&!outingHolds(s,here)){a.errand=undefined;return}
  const gap=Math.hypot(here.x-a.partnerX,here.z-a.partnerZ),stopped=a.partnerSpeed<.03&&!a.partnerJump
  const there=stopped&&gap<.17&&Math.abs(angle(here.face-a.partnerAngle))<.13
  // A stone or the other man can keep him from the very spot.
  e.stuck=stopped&&!there&&(a.pilotRest??0)<=0?e.stuck+dt:0
  if(there||e.t>0||e.stuck>3)e.t+=dt
  if(scuff&&e.t>0&&scuffStop(e.leg))disturbSoil(s,dt)
  cameraStep(a,here,e)
  // The deliberate print: one right boot, set down on the patch.
  if(here.camera==='print'&&e.t>=pilotPrint.out[1]&&e.t-dt<pilotPrint.out[1])
    a.prints.push({...printPatch,yaw:a.partnerAngle-bootToe,foot:-1,crew:1,time:s.age,impact:printImpact,contact:touchdown(printPatch,s.age,undefined,printImpact)})
  if(here.stay?e.t<here.stay:gap>=.7&&!e.t)return here
  if(onTrueClock(a)&&e.index!=null){
    // The next place in his list, once its time has come. Until then he
    // stands where he is and looks about.
    const stage=a.mobility?.stage,i=nextOuting(stage,e.index,recordTime(s))
    if(stage==='scuff'&&recordTime(s)>=cue.prepare-1&&lastOuting(stage,e.index)){
      a.mobility!.stage='collect';a.mobility!.time=0
      a.wire={scoop:0,core:0,from:{x:a.partnerX,z:a.partnerZ,heading:a.partnerAngle}}
      a.errand=undefined
      return
    }
    if(i===e.index)return here
    a.errand=outingAt(stage,i)
    return placeOf(stage,i)??spotOf(a.errand)
  }
  if(e.spot){
    // Often on to somewhere else, sometimes back to his mark first.
    a.pilotIdle=0
    e=a.errand=pick(a.outings??0,7)<.6?outing(s):undefined
    return spotOf(e)
  }
  if(scuff&&e.leg===lastScuff&&a.mobility){
    a.mobility.stage='collect';a.mobility.time=0
    a.wire={scoop:0,core:0,from:{x:a.partnerX,z:a.partnerZ,heading:a.partnerAngle}}
  }
  const i=a.mobility?surveyLeg(a.workAt,e.leg+1):nextLeg(a.workAt,e.leg+1)
  const next=scuff&&i<=lastScuff?scuffStop(i):bulkLegs[i]
  // Time spent clearing the TV cable moves the camera errand to
  // the fourth excursion. The commander is again clear of the table.
  if(next?.from&&a.workAt<next.from-(a.wire&&next.camera==='take'?2*cycle:0))return here
  a.errand=next&&{leg:i,t:0,stuck:0}
  return next
}
function outing(s:State):Errand|undefined{
  const a=s.astronaut,list=outings(a.done),n=a.outings??0
  a.outings=n+1
  for(let k=0;k<list.length;k++){
    // Take them in turn, in strides that share no factor with their number.
    const spot=list[(n*(list.length%5?5:3)+k)%list.length]
    if(Math.hypot(spot.x-a.partnerX,spot.z-a.partnerZ)<.8||Math.hypot(spot.x-a.x,spot.z-a.z)<1.4)continue
    if(a.flag&&Math.hypot(spot.x-a.flagX,spot.z-a.flagZ)<1.2)continue
    if(outingHolds(s,spot))return {leg:-1,t:0,stuck:0,spot}
  }
}
/** He may be a pace or two from his mark at any time. Farther only while
 * the commander needs longer to reach the next job than he to come back. */
function outingHolds(s:State,spot:Spot){
  const a=s.astronaut,p=waitingPlace(s)
  if(!p)return false
  const back=Math.hypot(spot.x-p.x,spot.z-p.z)
  if(back<nearby)return true
  const coming=a.work===job.bulk?tasks[job.bulk-1].seconds-a.workAt:Math.max(0,objective(s).distance-1)/comingPace
  return coming>1.35*back/backPace+2
}
// The two-footed hop. "The so-called kangaroo hop does work, but it seems
// as though your forward mobility is not quite as good" (110:13:42). The
// height and the pace of it are estimates.
const hopGather=.34,hopSettle=.3
function hop(s:State,go:Spot|undefined,dt:number){
  const a=s.astronaut,d=s.descent
  let j=a.partnerJump
  const left=go?Math.hypot(go.x-a.partnerX,go.z-a.partnerZ):0
  const bearing=go?Math.atan2(go.x-a.partnerX,go.z-a.partnerZ):a.partnerAngle
  if(!j){
    // Walk round to face the way he means to go, stop, then hop.
    if(!go?.hop||left<1.2||a.partnerSpeed>.03||(a.pilotRest??0)>0||Math.abs(angle(bearing-a.partnerAngle))>.2)return false
    if(a.partnerFeet?.pads.some(p=>p.moving))return false
    j=a.partnerJump={h:0,dy:0,delay:preload,ago:preload,speed:0}
  }
  const si=Math.sin(a.partnerAngle),co=Math.cos(a.partnerAngle)
  const x0=a.partnerX,z0=a.partnerZ
  j.ago+=dt
  if(!j.h&&!j.dy){
    if(j.delay>0){
      j.delay-=dt
      // Leaning into it over the last part of the push.
      if(j.delay<hopGather*.6)j.speed=approach(j.speed,go?.pace??0,dt*(go?.pace??0)/(hopGather*.6))
      if(j.delay<=0){
        j.delay=0;j.dy=hopLaunch
        if(a.pilotWalk?.active)a.pilotJumps=(a.pilotJumps??0)+1
        for(const [i,pad] of a.partnerFeet?.pads.entries()??[])
          a.prints.push({x:pad.sole.x,z:pad.sole.z,yaw:pad.sole.yaw,time:s.age,foot:2*i-1,crew:1,impact:.9,contact:pushOff(s.age-dt,2,hopLaunch,preload)})
      }
    }else{
      j.speed=approach(j.speed,0,dt*(go?.pace??.9)/hopSettle)
      if(j.ago>hopSettle+.08&&j.speed===0){
        if(go?.hop&&left>1.2)j.delay=preload
        else if(j.ago>=preload){
          a.partnerJump=undefined;a.partnerSpeed=0
          if(a.pilotWalk?.active)a.pilotWalk.dx=a.pilotWalk.dz=0
          return true
        }
      }
    }
  }
  // Preserve the pilot's horizontal impulse, including a sidestep.
  // Deceleration starts only after the landing has transferred the load.
  const p=a.pilotWalk?.active?a.pilotWalk:undefined
  const scale=p&&!j.delay&&!j.h&&!j.dy?1-smooth(0,hopSettle,j.ago):1
  const dx=p?p.dx*scale:si*j.speed,dz=p?p.dz*scale:co*j.speed
  const step=surfaceStep(d,{x:x0,z:z0},dx*dt,dz*dt,a.partnerFeet?.relief,p?j.h:0)
  const free=avoidOverlap(x0-a.x,z0-a.z,step.x,step.z,walkingSpace)
  if(!p||!solid(s,x0+free.x,z0+free.z)){
    a.partnerX+=free.x;a.partnerZ+=free.z
  }else free.x=free.z=0
  a.partnerSpeed=Math.hypot(free.x,free.z)/dt;a.partnerTurn=0
  if(j.h>0||j.dy){
    const bed=ground(d.x+x0,d.z+z0)-ground(d.x+a.partnerX,d.z+a.partnerZ)
    const h=j.h+j.dy*dt-.5*MOON_G*dt*dt+bed
    j.dy-=MOON_G*dt
    if(h<=0&&j.dy<0){
      const contact=jumpLanding(s.age,h,free.x/dt,free.z/dt,-j.dy)
      const impact=Math.max(.5,-j.dy)
      j.h=j.dy=0;j.ago=0
      for(const sign of [-1,1])recordFoot(s,1,sign,impact,0,{...contact})
    }else j.h=Math.max(1e-6,h)
  }
  return true
}
const pilotStill=.01 // m/s
export const pilotEase=1.5 // s
// Once a job is called he lets his own business go at once: the job
// waits for it to end (work), so a slow ease-out kept the player waiting.
const jobCalled=4 // per second
function partner(s:State,dt:number,input:Input){
  const a=s.astronaut
  if(a.seismic){a.seismicAge+=dt}
  const arrival=a.pilotAt+ladderTime
  if(a.pilotAt<0)return
  const t=s.age-arrival+padApproach
  if(t>0&&s.age-dt<arrival)pilotPads(s,t-dt,t,true)
  if(s.age<arrival)return
  if(s.age-dt<arrival){
    a.partnerX=buddyReturn.x;a.partnerZ=buddyReturn.z;a.partnerAngle=facingEagle
    a.partnerFeet=stance({...buddyReturn,yaw:facingEagle})
    // Finish the last foot plant before integrating a free step or turn.
    a.partnerTurn=0;a.partnerSpeed=0
    return
  }
  if(a.pilotWalk?.active){
    a.pilotRest=Math.max(0,(a.pilotRest??0)-1.5*dt)
    holdClock(a,dt)
    const p=a.pilotWalk
    if(input.jump&&!p.jumpHeld&&!a.partnerJump){
      a.partnerJump={h:0,dy:0,delay:preload,ago:preload,speed:0}
    }
    p.jumpHeld=input.jump
    if(!hop(s,undefined,dt))steerPilot(s,p,input,dt,solid)
    return
  }
  const call=helpWithCable(a)??(onFilm(a)?filmRoute(true,a.filmAt!):callWalk(a,true))
  if(call){
    // Let go of the bench before crossing to the other side. A
    // frozen hold clock would keep turning him toward the commander
    // throughout the walk and even during the cassette transfer.
    if(a.work===job.bulk&&a.wire)a.pilotRest=Math.max(0,(a.pilotRest??0)-1.5*dt)
    if(onFilm(a)){
      // Waiting for the commander to clear the table, or back at the
      // foot of the ladder while he returns to the sample container.
      // Free the arms only after he has let go of the table.
      const t=a.filmAt!
      const free=a.workAt>1.8&&t<3.35||t>49.65
      a.pilotRest=clamp((a.pilotRest??0)+(free?dt:-1.5*dt),0,pilotEase)
    }
    holdClock(a,dt)
    const step=Math.hypot(call.x-a.partnerX,call.z-a.partnerZ)
    a.partnerSpeed=step/dt
    a.partnerX=call.x;a.partnerZ=call.z;a.partnerAngle=call.heading;a.partnerTurn=0
    gait(s,1,step,.54,a.partnerSpeed)
    return
  }
  // A player may go straight to the table. Until the commander
  // actually sets off for the rim the earlier joint route still works.
  if(!a.work&&a.boxPrep==null&&a.tripTime>=8&&onTrip(s)&&!a.legacyTransfer){
    a.boxPrep=0
    a.errand=undefined
  }
  if(a.work===job.coreA&&a.boxPrep===0)a.boxPrep=undefined
  const setup=settingUp(a)
  const reel=a.done>=job.coreB&&a.foilTime<collectFoilTime
  const go=reel||setup||a.done===job.fetch?undefined:errands(s,dt)
  // How long he has stood with nothing asked of him, up to a couple of
  // seconds. What he does of his own accord eases in on this and out
  // again before he sets off or a job begins. Saves from before it start
  // at nought.
  const mark=go?{...go,heading:go.face}:waitingPlace(s)
  const wanted=!!mark&&(Math.hypot(mark.x-a.partnerX,mark.z-a.partnerZ)>(go?.17:.02)||Math.abs(angle(mark.heading-a.partnerAngle))>.12)
  // At the foot of the ladder too: the climb waits for it to end.
  // His stops with the camera are work of his own.
  const checking=setup&&a.boxPrep===takeAt&&!a.work&&a.tripTime<121
  const unasked=checking||!setup&&!reel&&!wanted&&!a.staging&&!a.partnerJump&&!go?.camera&&(!a.work||a.work===job.bulk||a.work===job.seal)
  a.pilotRest=unasked&&a.partnerSpeed<pilotStill?Math.min(pilotEase,(a.pilotRest??0)+dt):Math.max(0,(a.pilotRest??0)-(a.staging?jobCalled:1.5)*dt)
  holdClock(a,dt)
  if(firstMinutes(s)||inspectingEagle(a)){
    const meeting=firstMinutes(s),u=sinceLanding(s)
    if(meeting){
      if(shortHops.some(t=>u>=t&&u-dt<t))a.partnerJump={h:0,dy:0,delay:preload,ago:preload,speed:0}
      if(a.partnerJump&&hop(s,undefined,dt))return
    }
    const p=meeting?outsideCrew(true,elapsedOutside(s)):inspectionCrew(true,a.workAt)
    const step=Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)
    a.partnerSpeed=step/dt
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0
    gait(s,1,step,.54,a.partnerSpeed)
    return
  }
  if(a.done===job.fetch&&!returningForCamera(a)||a.work===job.fetch&&!a.staging){
    const fetch=a.work===job.fetch
    const deploy=a.work===job.reflector&&!a.staging
    const clock=a.carryTime
    if(!fetch&&!deploy){
      if(a.carryRejoin){walkAround(s,dt);return}
      a.carryTime=clearTime(a,carryIn,clock,Math.min(traverseSeconds,clock+dt),crossingSpace)
      heldUp(a,a.carryTime-clock,clock<traverseSeconds,dt)
      if(a.pilotWait>=waitPatience){
        a.carryRejoin=rejoinAt(a)
        // Nowhere clear to rejoin yet. Look again after another pause.
        if(a.carryRejoin)return
        a.pilotWait=waitNotice
      }
    }
    const p=fetch&&!walkingWithLoads(a)?bayCrew(true,a.workAt):deploy?scienceCrew(true,a.workAt):carryIn(a.carryTime)
    const step=Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)
    a.partnerSpeed=Math.min(routeTop,step/dt)
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0
    gait(s,1,step,.69,a.partnerSpeed,fetch||deploy?dt:a.carryTime-clock)
    return
  }
  if(setup&&(a.boxPrep!>0||a.partnerZ>=seismicSite.z+1.63&&onHisMark(s)&&!a.pilotRest)){
    const t=a.boxPrep!
    const at=(time:number)=>{
      if(time<rackAt)return stepAcross(time)
      if(time<takeAt)return pilotRoute(false,Math.min(time-rackAt,takeAt-time,1.08))
      return pilotRoute(false,toolBeat(time-takeAt))
    }
    // Keep the prepared tools in the rack until the commander has
    // nearly finished the panorama. Do not stand with a load for minutes.
    const stop=!a.work&&(a.tripTime<121||a.pilotRest>0)&&t<=takeAt?takeAt:readyAt
    a.boxPrep=clearTime(a,at,t,Math.min(stop,t+dt),tableSpace)
    heldUp(a,a.boxPrep-t,t<stop,dt)
    const p=at(a.boxPrep)
    const step=Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)
    a.partnerSpeed=step/dt
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0
    gait(s,1,step,.54,a.partnerSpeed)
    return
  }
  const roll=a.done>=job.coreB&&a.foilTime<collectFoilTime
  if(roll||a.done===job.contingency&&a.work===job.station&&!a.staging||(isCore(a.work)||a.work===job.flag)&&!a.staging){
    if(roll){
      const sharing=Math.hypot(a.x-cdrStation.x,a.z-cdrStation.z)<.46
      const clock=a.foilTime
      a.foilTime=clearTime(a,returnFoil,clock,Math.min(collectFoilTime,clock+dt),sharing?tableSpace:walkingSpace)
      heldUp(a,a.foilTime-clock,clock<collectFoilTime,dt)
    }
    const p=a.work===job.flag?pilotSpot(a,a.workAt):roll?returnFoil(a.foilTime):a.done===job.contingency?(takingWind(a)?windPilot(a):deployingTv(a)?tvPilotSpot(tvTime(a)):setupCrew(true,a.workAt)):stepToBoot(a,pilotRoute(a.work===job.coreB,tubeTime(a)))
    const step=Math.hypot(p.x-a.partnerX,p.z-a.partnerZ)
    a.partnerSpeed=Math.min(routeTop,step/dt)
    a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading;a.partnerTurn=0
    gait(s,1,step,.54,a.partnerSpeed)
    return
  }
  const atLadder=a.work===job.board||a.done>=job.seal||a.work===job.seal&&!a.staging,board=atLadder&&!go
  // After stowing the solar wind reel the pilot is already at the
  // sample table. Remain there until the commander starts sealing the
  // box, then head for the ladder in a single turn out of the station.
  const station=!go&&!atLadder&&(a.done>=job.reflector||returningForCamera(a))
  if(board&&a.work===job.board&&!a.staging)return
  if(hop(s,go,dt))return
  // Move to the next fixed work station once the kit is ready. Waiting
  // for the command to arrive on the other side of the lander caused a
  // sharp turn with a long swing already committed to the old heading.
  const meet=go?undefined:a.done===job.contingency?setupCrew(true,0):
    a.done===job.flag?bulkObserver:a.work===job.flag?flagPartner(a,0):a.done===job.bulk?inspectionStart:a.done===job.inspection?bayPilot:undefined
  const clear=station&&a.partnerZ<seismicSite.z+1.63
  const out=a.partnerX>seismicSite.x-1.459
  const assigned=!!meet||board||station
  const bench=setup?cdrStation:lmpStation
  let tx=go?go.x:meet?meet.x:clear?seismicSite.x-1.541:board?buddyReturn.x:station?bench.x:a.x+(a.flag?-2.22:2.02)
  let tz=go?go.z:meet?meet.z:clear?seismicSite.z+(out?-1.4:2):board?buddyReturn.z:station?bench.z:a.z-1.25
  // A following position can be inside the lander. Project the *goal*
  // onto accessible ground, never the walking astronaut. This also
  // keeps the pilot on the assigned side when waiting for the rock box.
  const exclusion=station?4.719+.299*(1-smooth(.57,1.76,a.partnerZ)):4.991
  const targetRadius=Math.hypot(tx,tz)
  if(targetRadius<exclusion+.043){
    const heading=Math.atan2(tx,tz)
    tx=(exclusion+.043)*Math.sin(heading);tz=(exclusion+.043)*Math.cos(heading)
  }
  const staff=staffSite(a)
  if(staff&&Math.hypot(tx-staff.x,tz-staff.z)<.521){
    // A free following position can fall on the pole itself. Wait on
    // the approach side until the destination is clear again.
    const angle=Math.atan2(a.partnerX-staff.x,a.partnerZ-staff.z)
    tx=staff.x+.521*Math.sin(angle);tz=staff.z+.521*Math.cos(angle)
  }
  const start={x:a.partnerX,z:a.partnerZ}
  const obstacles=barriers(s.descent,start)
  // A free following position can also land inside a boulder. Project
  // the goal onto its approach side, leaving the real pilot continuous.
  if(!assigned)for(const o of obstacles){
    const x=start.x-o.x,z=start.z-o.z
    if((tx-o.x)**2+(tz-o.z)**2>=o.r**2)continue
    const gain=o.r/Math.max(1e-8,Math.hypot(x,z))
    tx=o.x+x*gain;tz=o.z+z*gain
  }
  const dx=tx-a.partnerX,dz=tz-a.partnerZ,r=Math.hypot(dx,dz)
  const left=Math.max(0,r-(assigned?0:.12))
  // Before a hop he turns on the spot to face the way he will go.
  const targetSpeed=go?.hop&&left>1.2?0:Math.min(go?.pace??Infinity,.57+.35*smooth(.52,3.3,r)+(EVA_LOPE-.92)*smooth(3.83,6.18,r),Math.sqrt(2*1.087*left),left*(assigned?4.17:1.97))
  const radius=station||a.work===job.flag?tableSpace:walkingSpace
  const disks=[{x:0,z:0,r:exclusion},{x:a.x,z:a.z,r:station?tableSpace:radius+.079}]
  // The commander goes to and fro here with the scoop and looks at his feet.
  if(a.work===job.bulk&&!a.staging)disks.push({x:3.75,z:5.45,r:2.75})
  if(staff)disks.push({...staff,r:.473})
  if(a.flag&&Math.hypot(a.partnerX-a.flagX,a.partnerZ-a.flagZ)<3.1)disks.push({x:a.flagX,z:a.flagZ,r:.52})
  disks.push(...obstacles)
  const drive=navigate(start,{x:tx,z:tz},disks)
  const course=Math.atan2(drive.x,drive.z)
  const turn=Math.abs(angle(course-a.partnerAngle))
  // Don't run sideways to catch up after rounding the gear. Gather
  // the feet and turn into the next leg before pushing off again.
  const slow=1-.936*smooth(.12,1.36,turn)
  // Slide the last few centimetres to each rendezvous while facing
  // the work. Leaving a step unfinished would move the wrists too
  // quickly as the next activity takes control of the pilot's pose.
  const settle=(station||!!meet)&&left<.184&&!clear
  // With empty hands and room to run, lope. It eases back into a walk
  // well before the next work station.
  if(a.partnerFeet){
    const stride=!settle&&targetSpeed>lopeFrom&&a.partnerSpeed>lopeFrom*.6?1:0
    a.partnerFeet.bound=approach(a.partnerFeet.bound??0,stride,dt*boundRate)
  }
  const still=a.partnerSpeed<pilotStill
  const stepSpeed=settle?approach(a.partnerSpeed,Math.max(.015,targetSpeed),dt*1.21):
    left<.016?0:approach(a.partnerSpeed,targetSpeed*slow,dt*1.21)
  const turnSpeed=settle?stepSpeed:Math.min(stepSpeed,.109+1.28*slow*slow)
  // Release the working stance before turning under the backpack.
  const release=a.work===job.seal&&!a.staging?smooth(0,.41,a.workAt):1
  const q=Math.min(1,release*turnSpeed*dt/Math.max(1e-8,Math.hypot(drive.x,drive.z)))
  const step=avoidOverlap(a.partnerX-a.x,a.partnerZ-a.z,drive.x*q,drive.z*q,radius)
  const delta=surfaceStep(s.descent,start,step.x,step.z,a.partnerFeet?.relief)
  const move=Math.hypot(delta.x,delta.z)
  a.partnerSpeed=move/dt
  const desired=left>.138?course:go?go.face:meet?meet.heading:board?facingEagle:station?tableYaw:Math.atan2(a.x-a.partnerX,a.z-a.partnerZ)
  // The next short waypoint can change direction abruptly at a tangent.
  // A loaded pilot needs time to reverse the yaw of the suit and pack.
  // Use stopping distance to decelerate into the requested bearing.
  const error=angle(desired-a.partnerAngle)
  // Let what he is doing come to an end before the first step.
  if(still&&a.pilotRest>0&&(wanted||a.staging)){a.partnerSpeed=0;a.partnerTurn=0;return}
  const yawAccel=5.7
  const speed=Math.min(2.17,Math.sqrt(2*yawAccel*Math.abs(error)),7.2*Math.abs(error))
  const initial=a.partnerTurn??0
  a.partnerTurn=approach(initial,Math.sign(error)*speed*release,dt*yawAccel)
  a.partnerAngle+=(initial+a.partnerTurn)*dt*.5
  a.partnerX+=delta.x;a.partnerZ+=delta.z
  if(move>1e-8)gait(s,1,move,.46,a.partnerSpeed)
}
function solid(s:State,x:number,z:number){
  const a=s.astronaut
  if(Math.hypot(x,z)<3.48||Math.hypot(x,z)>=275)return true
  const mx=Math.max(Math.abs(x),Math.abs(z)),mn=Math.min(Math.abs(x),Math.abs(z))
  if(mn<.54&&mx<4.81)return true
  // Reserve the lower rungs and the whole dismount while the pilot is
  // committed to the ladder. A collision test only at his landing mark
  // permits the commander to run underneath the descending boots.
  if(a.pilotAt>=0&&s.age<a.pilotAt+ladderTime){
    const u=x-access.bottomZ,dx=buddyReturn.x-access.bottomZ,dz=buddyReturn.z
    const t=clamp((u*dx+z*dz)/(dx*dx+dz*dz))
    if(Math.hypot(u-t*dx,z-t*dz)<walkingSpace||
       Math.hypot(clamp(u,-2*access.railSlope,0)-u,z)<walkingSpace)return true
  }
  if(a.flag&&Math.hypot(x-a.flagX,z-a.flagZ)<.31)return true
  const staff=staffSite(a)
  if(staff&&Math.hypot(x-staff.x,z-staff.z)<.377)return true
  if(a.laser&&Math.hypot(x-reflectorSite.x,z-reflectorSite.z)<.57)return true
  // The opened station, square to its pallet.
  const p=unturned(x-seismicSite.x,z-seismicSite.z)
  return a.seismic&&Math.abs(p.x)<1.168&&Math.abs(p.z)<1.169
}
// Prints are actual regolith impressions. A rigid supporting facet
// takes the load instead of stamping a boot and throwing dust through
// it. Filter only the new contacts before the soil integration step.
function soilMarks(s:State,first:number){
  const {prints}=s.astronaut
  let to=first
  for(let i=first;i<prints.length;i++){
    const p=prints[i]
    if(footing(s.descent,p).solidRise===0)prints[to++]=p
  }
  if(to<prints.length)prints.length=to
}

/** Locomotion is local to the touchdown point. User steering changes
 * horizontal momentum only when planted. The arc of a jump is integrated
 * analytically in uniform lunar gravity and clipped against the live DTM. */
export function walk(s:State,i:Input,dt:number,call:Callout) {
  const a=s.astronaut,d=s.descent,first=a.prints.length
  if(a.oxygen<.15||a.support&&oxygenFraction(a.support.crew[1])<.15)call('oxygen')
  if(a.ladder<1){
    egress(s,dt,call)
    soilMarks(s,first)
    if(a.ladder>=1)a.feet=stance({x:a.x,z:a.z,yaw:a.heading})
    return
  }
  if(a.flag)a.flagT+=dt
  if(a.printAt>=0&&s.age>a.printAt+4.13&&!a.done)call('outside')
  a.landedAgo+=dt
  // Stop for the down-sun photograph on the assisted return. A player
  // steering independently stays in charge of the walk.
  if(a.gold&&onTrip(s)&&a.trip===trip.back&&a.move&&a.tripTime>=167)
    a.gold.frame=Math.min(photoOnWayBack,a.gold.frame+dt)
  const posed=posing(s),cameraStop=framingEagle(a),working=a.work!==0||posed||cameraStop
  if(posed){
    a.tripAt+=dt
    if(a.tripAt>=panSeconds+(a.gold?pickUp:0))a.trip=trip.back
  }
  work(s,dt,call)
  // The same for the commander while the player leaves him standing.
  const waiting=a.ladder>=1&&!working&&Math.hypot(a.dx,a.dz)<pilotStill
  a.leadRest=waiting?Math.min(pilotEase,(a.leadRest??0)+dt):Math.max(0,(a.leadRest??0)-1.5*dt)
  if((!working||pilotFree(a))&&a.pilotWalk)freePilot(s)
  const px=a.partnerX,pz=a.partnerZ
  partner(s,dt,i)
  // Omit the change of origin when the pilot leaves the ladder.
  if(a.pilotMetres!=null&&a.pilotAt>=0&&s.age-dt>=a.pilotAt+ladderTime)
    a.pilotMetres+=Math.hypot(a.partnerX-px,a.partnerZ-pz)
  if(a.pilotWalk&&!working){
    // Leave the other suit on its assigned walk. The player can
    // interrupt that walk later by taking the commander back.
    i={x:0,y:0,z:0,jump:false,yaw:0}
    if(!a.move&&!objective(s).ready)a.move=true
  }
  const clearing=firstView(s)
  if(clearing){
    // Clear the ladder in a straight, backward shuffle. A pivot on the
    // original contact would stamp a second sole across the left print.
    const t=s.age-a.printAt+firstClearance
    i={turn:0,x:0,z:1-smooth(2.17,2.93,t),y:0,jump:false,yaw:0}
  }
  if(!working&&!a.h&&!a.dy){
    const turn=i.turn??0
    if(turn)a.move=false
    const speed=Math.hypot(a.dx,a.dz)
    const prev=a.turnSpeed??0
    a.turnSpeed=turnRate(prev,turn,speed,dt)
    a.heading+=.5*(prev+a.turnSpeed)*dt
  }else a.turnSpeed=0
  const bearing=i.turn===undefined?i.yaw:a.heading+Math.PI
  const c=Math.cos(bearing),k=Math.sin(bearing)
  let x=c*i.x+k*i.z,z=c*i.z-k*i.x
  if(working){x=z=0}
  if(posed||cameraStop){
    const target=cameraStop?Math.atan2(-a.x,-a.z):panHeading(a.tripAt>panSeconds?0:a.tripAt)
    const error=angle(target-a.heading)
    a.heading+=clamp(error*(1-Math.exp(-5*dt)),-panTurn*dt,panTurn*dt)
  }
  const side=!!i.x&&!i.z,backing=i.z>0
  const carrier=a.done===job.fetch&&(a.staging||!a.work)?loadedClearance(a):undefined
  const wait=carrier&&a.carryTime<traverseSeconds
  const distance=a.move?objective(s).distance:0
  const running=onTrip(s)&&a.move&&distance>runUntil
  const pace=i.run&&!backing&&!side||running?EVA_LOPE:a.move?
    .48+(EVA_WALK-.48)*smooth(.5,4.8,distance)+(EVA_LOPE-EVA_WALK)*smooth(5.8,10,distance):
    backing||side?.42:strollPace
  if(a.move&&!cameraStop){
    if(x||z||i.jump)a.move=false
    else{
      const goal=objective(s),n=goal.n
      const target=wait?observerHold:goal.target
      const distance=wait?Math.hypot(a.x-target.x,a.z-target.z):goal.distance
      const tx=target.x-a.x,tz=target.z-a.z
      const gap=distance-stopDistance(n+1)
      let magnitude=clamp(Math.sqrt(Math.max(0,2*1.08*gap))/pace)
      if(gap<.078){a.move=!!wait;magnitude=0}
      const r=Math.max(.01,distance)
      x=tx/r*magnitude;z=tz/r*magnitude
      // The commander walks back past the reflector on the way from
      // the seismometer. Aim for the clear side of each experiment.
      if(a.laser&&a.z<reflectorSite.z+2){
        const clear=navigate(a,target,[{x:reflectorSite.x,z:reflectorSite.z,r:.876},
          {x:seismicSite.x,z:seismicSite.z,r:1.881}])
        const length=Math.max(.01,Math.hypot(clear.x,clear.z))
        x=magnitude*clear.x/length;z=magnitude*clear.z/length
      }
      // Round Eagle and the flag on the way back from the crater.
      if(onTrip(s)&&a.trip===trip.back){
        const disks=[{x:0,z:0,r:eagleSpace}]
        if(a.flag)disks.push({x:a.flagX,z:a.flagZ,r:flagSpace})
        const clear=navigate(a,target,disks),length=Math.max(.01,Math.hypot(clear.x,clear.z))
        x=magnitude*clear.x/length;z=magnitude*clear.z/length
      }
      const near=Math.hypot(a.x,a.z)
      // Follow the tangent around the landing gear if a direct line is obstructed.
      if(near<5.53&&distance>1.39&&a.x*x+a.z*z<-.03&&n+1!==job.flag){
        const sign=Math.sign(a.z*target.x-a.x*target.z)||1
        x=(sign*a.z+.12*a.x)/near*magnitude
        z=(-sign*a.x+.12*a.z)/near*magnitude
      }
      // Both crew approach the ladder foot from the experiments. The
      // pilot reaches it first. Treat the landing leg and the pilot as
      // separate obstacles to keep a clear tangent past both at once.
      if(a.done===job.reflector&&a.z> -6.3&&a.z<1.37&&a.x>0){
        const clear=navigate(a,target,[{x:0,z:0,r:4.635},
          {x:4.23,z:0,r:1.02},{x:a.partnerX,z:a.partnerZ,r:1.174}])
        const length=Math.max(.01,Math.hypot(clear.x,clear.z))
        x=magnitude*clear.x/length;z=magnitude*clear.z/length
      }
      if(a.flag){
        const ux=a.x-a.flagX,uz=a.z-a.flagZ,away=Math.hypot(ux,uz)
        if(away<.81&&ux*x+uz*z<0){
          const sign=Math.sign(ux*z-uz*x)||1
          x=-sign*uz/away*magnitude;z=sign*ux/away*magnitude
        }
      }
    }
  }
  const m=Math.max(1,Math.hypot(x,z))
  // ALSJ 109:44:28. Use the same preload, impulse, support surfaces and
  // regolith contacts as for a manual jump. No movement command in flight.
  const trial=firstMinutes(s),elapsed=trial?sinceLanding(s):0
  if(trial&&highJumps.some(t=>elapsed>=t&&elapsed-dt<t))a.jumpDelay=preload
  // A second press while he crouches or is in the air does nothing.
  if(i.jump&&!a.jumpHeld&&a.h===0&&!a.dy&&a.jumpDelay<=0&&a.landedAgo>.28&&!working)a.jumpDelay=preload
  a.jumpHeld=i.jump
  if(a.jumpDelay>0){
    // Transfer impulse through a supporting sole. During the flight
    // portion of a lope, gather the knees and wait for support.
    const unsupported=a.feet?.pads.every(b=>b.moving)
    if(!unsupported||a.jumpDelay>preload*.55)a.jumpDelay-=dt
    if(a.jumpDelay<1e-9){
      const velocity=trial?MOON_G*.5*(elapsed<highJumps[1]?1.23:elapsed<highJumps[2]?1.41:1.6):launchSpeed
      a.jumpDelay=0;a.dy=velocity
      // The checklist activity is already in the measured work schedule.
      // Only a player's extra jumps spend extra oxygen and trigger radio.
      if(!trial)a.jumps++
      // Pushed up against a rock there is no run-up left. Lean into the
      // jump, so that it goes forward as well as up.
      const push=Math.hypot(x,z)
      if(push>0&&Math.hypot(a.dx,a.dz)<leapForward&&surfaceStep(d,a,x/push*leapReach,z/push*leapReach,a.feet?.relief).blocked){
        a.dx=x/push*leapForward;a.dz=z/push*leapForward
      }
      const count=a.feet?.pads.filter(p=>!p.moving).length??0
      for(const [i,pad] of a.feet?.pads.entries()??[]){
        if(pad.moving)continue
        const {x,z,yaw}=pad.sole
        const contact=pushOff(s.age-dt,count,velocity,preload)
        a.prints.push({x,z,yaw,time:s.age,foot:2*i-1,crew:0,impact:1.12,contact})
      }
      if(!trial&&a.jumps===2)call('jump')
    }
  }
  if(!a.h&&a.dy===0){
    let tx=x*pace/m,tz=z*pace/m
    if(a.staging){
      const u=(wait?observerHold.x:a.stanceX)-a.x,v=(wait?observerHold.z:a.stanceZ)-a.z,r=Math.hypot(u,v)
      const velocity=Math.min(.643,Math.sqrt(3.3*r),r*6.14)/Math.max(.001,r)
      tx=u*velocity;tz=v*velocity
    }
    if(a.move||a.staging){
      const obstacles=barriers(d,a)
      if(obstacles.length){
        const goal=wait?observerHold:a.staging?{x:a.stanceX,z:a.stanceZ}:objective(s).target
        const path=navigate(a,goal,obstacles)
        if(path.x!==goal.x-a.x||path.z!==goal.z-a.z){
          const gain=Math.hypot(tx,tz)/Math.max(.01,Math.hypot(path.x,path.z))
          tx=path.x*gain;tz=path.z*gain
        }
      }
    }
    if(a.pilotAt>=0&&s.age>=a.pilotAt+ladderTime&&(a.move||a.staging)){
      const staff=staffSite(a)
      if(carrier){
        if(wait){
          const space=keepDistance(a.x-carrier.x,a.z-carrier.z,tx,tz,carrier.r)
          tx=space.x;tz=space.z
        }else{
          const path=navigate(a,laserObserver,[carrier])
          const gain=Math.hypot(tx,tz)/Math.max(.001,Math.hypot(path.x,path.z))
          tx=path.x*gain;tz=path.z*gain
        }
      }else if(staff&&Math.hypot(a.x-staff.x,a.z-staff.z)<2.78){
        // The direct tangent around the carrier can lead straight
        // into the collector. Permit a short step away from the table
        // to get around both, including after a manual interception.
        const target=a.staging?{x:a.stanceX,z:a.stanceZ}:objective(s).target
        const disks=[{...staff,r:.566},{x:a.partnerX,z:a.partnerZ,r:walkingSpace+.141}]
        if(a.flag)disks.push({x:a.flagX,z:a.flagZ,r:.52})
        const path=navigate(a,target,disks)
        const distance=Math.hypot(path.x,path.z)
        const speed=Math.min(Math.hypot(tx,tz),Math.max(.31,Math.sqrt(1.25*distance)))
        const gain=speed/Math.max(.01,distance)
        tx=path.x*gain;tz=path.z*gain
      }else{
        const space=keepDistance(a.x-a.partnerX,a.z-a.partnerZ,tx,tz,tableSpace)
        tx=space.x;tz=space.z
      }
    }
    const dx=tx-a.dx,dz=tz-a.dz
    const free=!working&&!a.move&&!a.staging
    const loping=free&&(i.run&&i.z<0||Math.hypot(a.dx,a.dz)>strollPace)
    // Guided walks lope too when they are long and the hands are empty.
    const guided=a.move&&pace>lopeFrom&&a.done<job.coreB&&!carriedSamples(s)
    if(a.feet)a.feet.bound=approach(a.feet.bound??0,free&&i.run&&i.z<0||guided?1:0,dt*(a.landedAgo<recovery?recoveryRate:boundRate))
    const amount=Math.min(1,(working?2.72:loping?lopeAcceleration:walkAcceleration)*dt/Math.max(1e-8,Math.hypot(dx,dz)))
    a.dx+=amount*dx;a.dz+=amount*dz
  }
  const visible=a.pilotAt>=0&&s.age>=a.pilotAt+ladderTime
  const contact=visible&&(a.staging||!a.work)
  const cx=carrier?.x??a.partnerX,cz=carrier?.z??a.partnerZ
  const clearance=carrier?.r??(a.staging||a.work||a.move&&objective(s).distance<1.8?tableSpace:walkingSpace)
  const u=a.x,v=a.z
  if(contact){
    const delta=avoidOverlap(u-cx,v-cz,a.dx*dt,a.dz*dt,clearance)
    a.dx=delta.x/dt;a.dz=delta.z/dt
  }
  const step=surfaceStep(d,a,a.dx*dt,a.dz*dt,a.feet?.relief,a.h)
  // A face stops a walker. In the air the push is still there, and carries
  // him on as soon as the boots are above the edge.
  if(step.blocked&&a.h<=0&&a.dy<=0){a.dx=step.x/dt;a.dz=step.z/dt}
  const nextX=u+step.x,nextZ=v+step.z
  if(!solid(s,nextX,nextZ)){a.x=nextX;a.z=nextZ}
  else{
    // Dropping either component of the slide against equipment can
    // undo the suit constraint. Check the actually accepted segment.
    const limit=contact?Math.min(clearance,Math.hypot(u-cx,v-cz)):0
    const open=(x:number,z:number)=>!solid(s,x,z)&&(!contact||Math.hypot(x-cx,z-cz)>=limit-1e-10)
    const clear=(x:number,z:number)=>open(x,z)&&!surfaceStep(d,a,x-a.x,z-a.z,a.feet?.relief,a.h).blocked
    if(clear(nextX,v))a.x=nextX
    else a.dx=0
    if(clear(a.x,nextZ))a.z=nextZ
    else a.dz=0
  }
  const travel=Math.hypot(a.x-u,a.z-v)
  s.stats.walked+=travel
  if(onTrip(s)&&(a.tripTime>0||a.move||travel>0))a.tripTime=Math.max(a.tripTime,tripSeconds(s,a.trip===trip.out?a.gold?retrieving(getCamera):laserObserver:cdrStation))
  if(a.firstPrint&&a.printAt<0&&Math.hypot(a.x-footSite,a.z-footWidth)>1.13&&!a.h)a.printAt=s.age
  const speed=Math.hypot(a.dx,a.dz)
  if(!working&&!a.h&&!a.dy&&a.move&&speed>.08){
    // Guided travel may follow a curving path. Manual walking retains
    // its heading through a reversal, lateral step or change of camera.
    let course=Math.atan2(a.dx,a.dz)
    // Approach the table with the camera on the outside of the turn.
    // The last sidesteps leave its long post clear of the table edge.
    if(a.gold&&a.done===job.reflector){
      const d=Math.hypot(a.x-cdrStation.x,a.z-cdrStation.z)
      course+=angle(tableYaw-course)*smooth(2.2,0.96,d)
    }
    const error=angle(course-a.heading)
    a.heading+=clamp(error*(1-Math.exp(-9*dt)),-2.36*dt,2.36*dt)
  }
  if(a.h>0||a.dy!==0){
    // Integrate the free-flight arc in the fixed lunar frame. Height
    // above support is a local coordinate. Transfer its origin from
    // launch to the intended pair of landing soles without an impulse.
    const start=a.feet?.relief??0
    const bed=ground(d.x+u,d.z+v)-ground(d.x+a.x,d.z+a.z)
    const free=a.h+a.dy*dt-.5*MOON_G*dt*dt+bed+start
    a.dy-=MOON_G*dt
    const rise=a.dy>0?0:landingRise(d,{x:a.x,z:a.z,yaw:a.heading})
    const level=a.dy>0?start*Math.exp(-dt*13):rise*(1-smooth(.009,.204,free-rise))
    const dy=bed+start-level
    a.h=free-level
    if(a.feet){
      if(level>0)a.feet.relief=level
      else delete a.feet.relief
    }
    if(a.h<=0){
      const impact=Math.max(.5,-a.dy)
      const contact=jumpLanding(s.age,a.h,(a.x-u)/dt,(a.z-v)/dt,-a.dy-dy/dt)
      a.landedAgo=clamp(a.h/Math.min(-.1,a.dy+dy/dt),0,dt)
      a.h=a.dy=0
      for(const sign of [-1,1])recordFoot(s,0,sign,impact,0,{...contact})
    }
  }
  footprints(s,0,dt)
  footprints(s,1,dt)
  soilMarks(s,first)
  advanceTools(s,dt)
  advanceCable(s,dt)
}
