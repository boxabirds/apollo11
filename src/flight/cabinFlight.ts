import {cabinJob,lead,lighting,needsPlayer,tickCabin,ignitionFailure,type CabinJob,type CabinMode} from './cabinJob.ts'
import {bankReady,cm,motorReady} from './cabinControls.ts'
import {accelerate,engineOn} from './loiComputer.ts'
import {captureBurn,captureTarget} from './guidance.ts'
import {lunarCoast} from './lunarGravity.ts'
import {rcsShare,serviceLoss} from './serviceLedger.ts'
import {tickPower} from './power.ts'
import {GET} from './transfer.ts'
import type {Orbit} from './dynamics.ts'
import type {State} from './state.ts'
import type {Mission} from './mission.ts'
import {G0} from './math.ts'

export function activeCabin(s:State){
  return s.cabin?.stage==='done'?undefined:s.cabin
}

export function openInsertion(s:State,level:CabinMode,ignition:Orbit){
  const from=GET.loi-lead(level),loss=serviceLoss(from,GET.loi)
  // A chapter seed is at ignition. The continuous flight reaches the
  // start of the job directly, with its own consumables and power.
  if(s.time>from){
    s.telemetry.mass+=loss
    s.smRcs+=loss*rcsShare
    const end={...s.power}
    tickPower(end,from,GET.loi)
    for(const k of ['energy','hydrogen','oxygen','water','waste'] as const)s.power[k]+=s.power[k]-end[k]
    s.flown-=GET.loi-from
  }
  const mass=s.telemetry.mass-loss
  const burn=captureBurn(ignition,captureTarget(),mass)
  if(!Number.isFinite(burn.duration+burn.startAngle+burn.endAngle)||burn.duration<270||burn.duration>430)return false
  s.cabin=cabinJob(level,ignition,burn,mass)
  s.orbit={...ignition}
  lunarCoast(s.orbit,GET.loi,from,4)
  s.running=true
  s.time=from
  s.age=0
  s.target=GET.loi
  s.telemetry.pitch=burn.startAngle
  return true
}

export function cabinPace(j:CabinJob,t:number,fast:boolean,rate:number){
  const to=GET.loi-t
  if(j.demonstrated)return 1
  if(j.stage==='burn'){
    // Let the player see ignition, confirm bank B, and watch cutoff.
    if(-to<8||j.line===0||j.burn.duration+to<8)return 1
    return Math.min(rate||(fast?36:16),36,Math.max(1,(j.burn.duration+to-7)*3))
  }
  if(j.cutoff)return needsPlayer(j)?1:Math.min(rate||2,4)
  if(j.stage==='stroke')return 1
  if(needsPlayer(j)&&j.stage!=='count'||to<38)return 1
  return Math.min(rate||(fast?30:14),36,Math.max(1,(to-37)*2))
}

export function beforeIgnition(m:Mission,j:CabinJob,next:number,dt:number){
  const s=m.s
  lunarCoast(s.orbit,s.time,next)
  m.clock(next)
  tickCabin(j,next,dt)
  if(next>=GET.loi-12&&['enable','monitor'].includes(j.stage)){
    m.fail(j.stage==='monitor'?'The independent monitor is off. Set EMS MODE to NORMAL when the countdown blanks.':
      'Ignition checks incomplete. Prepare the injector valves and steering controls before the final countdown.')
    return
  }
  if(next>=GET.loi-60&&(!j.pitchChecked||!j.yawChecked)){
    m.fail(j.stage==='test'||j.stage==='stroke'?'Steering test incomplete. Press PRO at 50 25, then watch pitch and yaw return to trim.':
      'Engine checks incomplete. Finish the setup before the last minute.')
  }
}

export function startBurn(m:Mission,j:CabinJob){
  const reason=ignitionFailure(j)
  if(reason){m.fail(reason);return}
  m.program(j.burn,m.s.telemetry.mass)
  lighting(j,m.s.time)
  m.transition('capture')
}

// The display, pulse counters, thrust command and resulting orbit all
// advance with the same step, including during acceleration and rewind.
export function guidanceStep(m:Mission,j:CabinJob,next:number,dt:number,pitch:number,theta:number,speed:number,mass:number){
  const s=m.s
  const impulse=G0*j.burn.isp*Math.log(mass/s.telemetry.mass)
  // The EMS integrates the longitudinal acceleration independently of
  // the AGC's inertial axes and quantised accelerometer pulses. The SPS
  // model includes tail-off in the total impulse, with no separate ramp.
  if(j.control.position[cm.ems]==='NORMAL')j.ems-=impulse/.3048
  accelerate(j.flight,dt,pitch,s.orbit.theta-theta,(speed+s.orbit.v)/2,j.burn.yaw??0,impulse)
  tickCabin(j,next,dt)
  if(!bankReady(j.control,'A')&&!bankReady(j.control,'B'))return m.fail('Thrust lost. Keep a valve bank enabled until cutoff.')
  if(!motorReady(j.control,'pitch')||!motorReady(j.control,'yaw'))return m.fail('Steering lost. Keep the gimbal motors running until cutoff.')
  if(!engineOn(j.flight.computer)){
    if(!j.line)return m.fail('Second bank missed. After ignition, lift the guard and set ΔV THRUST B to NORMAL.')
    s.target=next
    return true
  }
  if(next>=s.target-1e-6)return m.fail('The computer did not stop the engine. Check the burn program.')
  return true
}
