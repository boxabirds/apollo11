import type {Mission} from './mission.ts'
import {isDock,type Phase,type State} from './state.ts'
import {firstView} from './firstStep.ts'
import {gearTime} from './gear.ts'
import {EARTH} from './dynamics.ts'
import {aligning,job} from './fieldwork.ts'
import {objective} from './eva.ts'
import {posing} from './crater.ts'
import {trimLaser,levelAt} from './science.ts'
import {DEG,clamp} from './math.ts'

export const sequenced:Phase[]=['sic','sii','sivb','park','outward','orbit','inward']
export const stageWindow=15
export type Request='confirm'|'pilot'|'optional'|'walk'|'align'

// Both the player's prompt and the relief crew use the same eligibility
// checks. A camera, a fast-forward opportunity or an armed command is never
// an outstanding task. A live override is different from an order to proceed.
export function request(m:Mission):Request|undefined{
  const s=m.s,p=s.phase
  if(s.failure||p==='complete')return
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
  switch(p){
    case 'arm':return s.walk?undefined:'confirm'
    case 'hatch':case 'ready':case 'loi':case 'pdi':case 'service':return 'confirm'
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
      if(posing(s)||a.work||a.staging||a.move||a.ladder<1||a.h||a.dy||a.jumpDelay>0||a.done>=job.board)return
      return objective(s).ready?'confirm':'walk'
    }
    case 'orient':return s.shield?undefined:'confirm'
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

// The crew operates the live mission. No pre-recorded states, checkpoint
// jumps, time skips or replacement of the player's chosen difficulty.
export function crewCommand(m:Mission){
  const s=m.s,p=s.phase
  if(p==='tli')s.manualInjection=false
  if(p==='final'){s.descent.manual=false;s.descent.pilot=false}
  switch(request(m)){
    case 'pilot':
      if(isDock(p))s.docking.auto=true
      break
    case 'walk':s.astronaut.move=true;break
    case 'align':case 'confirm':
      if(p==='splash'){
        const b=s.sea
        if(b.stableAt>=0?b.elapsed-b.stableAt<4.5:b.released<0&&b.elapsed<1.3)return
      }
      if(p==='ready')s.power.stacks.fill(true)
      m.proceed()
      break
  }
}

// Start nudging the two handles as the reflector is set down, rather than
// snapping them at confirmation. Use the same 9 degree/s limits as the keys.
export function crewAlignment(s:State,dt:number){
  const a=s.astronaut
  if(a.work!==job.reflector||a.workAt<levelAt-2||a.workAt>levelAt||dt<=0)return
  const increment=9*DEG*Math.min(dt,.09)
  trimLaser(s,dt,{x:clamp(-a.reflectorYaw/increment,-1,1),z:clamp(-a.laserSlope/increment,-1,1),y:0,jump:false,yaw:0})
}
