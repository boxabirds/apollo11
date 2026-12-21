import {activeCabin} from './cabinFlight.ts'
import {needsPlayer} from './cabinJob.ts'
import {recoveryDone} from './recoveryForce.ts'
import {crewRelease} from './flotation.ts'
import type {Mission} from './mission.ts'
import {isDock,type Phase,type State} from './state.ts'
import {firstView,testAt} from './firstStep.ts'
import {gearTime} from './gear.ts'
import {EARTH} from './dynamics.ts'
import {aligning,inspecting,isCore,job,pullAt} from './fieldwork.ts'
import {canPlant,objective} from './eva.ts'
import {posing} from './crater.ts'
import {trimLaser,levelAt} from './science.ts'
import {DEG,clamp} from './math.ts'
import {asked,offered,timed} from './handsOn.ts'
import {clearTime} from './entryTurn.ts'

export const sequenced:Phase[]=['sic','sii','sivb','park','outward','orbit','inward']
export const stageWindow=15
export type Request='confirm'|'pilot'|'optional'|'walk'|'align'

// Both the player's prompt and the relief crew use the same eligibility
// checks. A camera, a fast-forward opportunity or an armed command is never
// an outstanding task. A live override is different from an order to proceed.
export function request(m:Mission):Request|undefined{
  const s=m.s,p=s.phase
  if(s.failure||p==='complete')return
  const cabin=activeCabin(s)
  if(cabin)return needsPlayer(cabin)?'pilot':undefined
  if(isDock(p)){
    const d=s.docking
    if(d.roll>0||d.contactAge>=0)return
    return d.auto?'optional':'pilot'
  }
  if(sequenced.includes(p)){
    if(s.order||s.leg)return
    if(!m.guided&&(p==='sic'||p==='sii'||p==='sivb')&&m.pending>stageWindow)return
    return 'confirm'
  }
  // The computer does these in time by itself. Ask only when a player can take them.
  if(timed(s))return m.autoPlay?s.hands==='crew'?undefined:'confirm':offered(m)?'confirm':asked(m)?'pilot':undefined
  switch(p){
    case 'arm':return s.walk?undefined:'confirm'
    case 'hatch':return m.boarding?undefined:'confirm'
    case 'ready':case 'loi':case 'pdi':case 'service':return 'confirm'
    case 'separate':case 'extract':case 'landed':case 'return':case 'link':
      return !s.order?'confirm':undefined
    case 'tei':return !s.order&&(!s.running||s.age>=2.2)?'confirm':undefined
    case 'tli':return s.manualInjection?'pilot':'optional'
    case 'undock':return !s.order&&!s.leg&&(!s.gear||!s.running||s.age>=gearTime)?'confirm':undefined
    case 'final':return s.hold?'confirm':m.guided&&!s.descent.manual&&!s.descent.pilot?'optional':'pilot'
    case 'eva':{
      if(firstView(s))return
      if(aligning(s))return 'align'
      const a=s.astronaut
      if(s.hold)return 'confirm'
      if(a.pilotWalk?.active)return a.partnerJump?undefined:'walk'
      if(posing(s)||a.work||a.staging||a.move||a.ladder<1||a.h||a.dy||a.jumpDelay>0||a.done>=job.board)return
      return objective(s).ready?'confirm':'walk'
    }
    case 'orient':return s.shield?undefined:m.autoPlay?'confirm':s.age<clearTime?undefined:'align'
    case 'entry':case 'drogue':
      if(!m.guided&&!s.order&&s.orbit.r-EARTH.radius<=(p==='entry'?10000:4450))return 'confirm'
      return
    case 'splash':{
      const b=s.sea
      if(b.stableAt>=0||b.released<0||b.inverted&&b.pumpAt<0)return 'confirm'
      return
    }
  }
}

/** A step with nothing for the player to choose, time or steer. The crew
 * does it at every level. Otherwise the player would only press a button. */
export function routine(m:Mission){
  if(request(m)!=='confirm')return false
  const s=m.s,p=s.phase,a=s.astronaut
  // Walk across at your own pace.
  if(p==='arm'||timed(s))return false
  if(p==='eva')return !(
    a.ladder<1&&a.exitTime===testAt|| // the first step
    canPlant(s)&&!a.work|| // where the flag goes
    inspecting(s)|| // turn the rock in the light
    isCore(a.work)&&s.hold&&a.workAt<pullAt) // each blow of the hammer
  // Easy has no deadlines. Elsewhere these can be too early or too late,
  // and the fuel cells have to be connected by hand.
  return m.guided||!['ready','sic','sii','sivb','final','entry','drogue','splash'].includes(p)
}
// Launch's "Apollo 11, Spacecraft Test Conductor. How do you read?" lasts
// 3.9 s in the game voice and 4.3 s in the AI voice. The count that follows
// clears the radio, so the crew waits for it, with room to load the recording.
const radioCheck=5
/** Seconds to take in the scene before the crew carries on. */
export const dwell=(s:State)=>({hatch:4.5,ready:radioCheck,landed:14,final:3,splash:4.5,eva:1.6} as Partial<Record<Phase,number>>)[s.phase]??.9
/** Steps where Auto play also waits: the next call would cut the report on the air. */
export const hearOut:Phase[]=['hatch','ready']

// The crew operates the live mission. No pre-recorded states, checkpoint
// jumps, time skips or replacement of the player's chosen difficulty.
export function crewCommand(m:Mission){
  const s=m.s,p=s.phase
  if(activeCabin(s)){s.cabin!.crew=true;return}
  if(p==='tli')s.manualInjection=false
  if(p==='final'){s.descent.manual=false;s.descent.pilot=false}
  if(timed(s)){if(s.hands!=='crew')m.crewTiming();return}
  if(p==='orient')s.hands='crew'
  switch(request(m)){
    case 'pilot':
      if(isDock(p))s.docking.auto=true
      break
    case 'walk':s.astronaut.move=true;break
    case 'align':case 'confirm':
      if(p==='splash'){
        const b=s.sea
        if(b.stableAt>=0?!recoveryDone(b):b.released<0&&b.elapsed<crewRelease)return
      }
      if(p==='ready')s.power.stacks.fill(true)
      m.proceed()
      break
  }
}

// The crew turns the handles until nothing is left to see, not just inside 5°.
const crewFinish=.05*DEG
// Start nudging the two handles as the reflector is set down, rather than
// snapping them at confirmation. Use the same 9 degree/s limits as the keys.
export function crewAlignment(s:State,dt:number){
  const a=s.astronaut
  if(a.work!==job.reflector||a.workAt<levelAt-2||a.workAt>levelAt||dt<=0)return
  const increment=9*DEG*Math.min(dt,.09)
  trimLaser(s,dt,{x:clamp(-a.reflectorYaw/increment,-1,1),z:clamp(-a.laserSlope/increment,-1,1),y:0,jump:false,yaw:0})
  // Asked to do it, the crew finishes the job, reports it and carries on.
  if(a.crewAligns&&s.hold&&Math.max(Math.abs(a.reflectorYaw),Math.abs(a.laserSlope))<crewFinish){s.hold=false;a.crewAligns=false}
}
