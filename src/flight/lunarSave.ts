import {between,type State} from './state.ts'
import {liftoffPhase,siteAngle} from './lunar.ts'
import type {Mission} from './mission.ts'
import {DEG,clamp} from './math.ts'
import {DPS,P66} from './eagle.ts'
import {GET,LB} from './transfer.ts'
import {MOON} from './dynamics.ts'
import {localDatum} from './lunarGravity.ts'

/** Reintegrate only superseded automatic legs. Retain mission time, orders,
 * the pilot's P64 markings, direct control on final and all visited ground. */
export function migrateLunar(s:State,start:typeof Mission.start) {
  const d=s.descent,p=s.phase
  const older=d.doiPitch==null
  if(!older&&d.gravityModel===2)return
  d.gravityModel=2
  d.braking=null
  d.circularizePitch=152.29
  d.doiPitch=194.24
  if(between(p,'capture','approach')){
    const m=start(p,s.level,s.flag),q=m.s
    if(p==='orbit'&&s.leg){
      m.act()
      m.expedite()
      if(s.leg===2)m.expedite()
    }
    if(p==='undock'||p==='low'||p==='orbit'&&s.leg!==1)m.coastTo(s.time)
    else while(q.time<s.time-1e-6&&q.phase===p&&q.running&&!q.failure&&!q.hold){
      m.step(Math.min(1/60,s.time-q.time))
    }
    if(p!=='undock')s.target=q.target
    for(const key of ['orbit','burn','burnMass','telemetry','rcs','sps','signal'] as const){
      Object.assign(s,{[key]:q[key]})
    }
    s.descent={...q.descent,aimX:d.aimX,aimZ:d.aimZ}
    return
  }
  if(between(p,'final','return')){
    s.orbit.theta=siteAngle(s.time,d.x)
    if(p==='final'){
      s.orbit.r+=localDatum-MOON.radius
      s.orbit.v+=MOON.omega*(MOON.radius-localDatum)
    }
    if(!older)return
    const terminal=clamp((s.time-GET.pdi-P66)/137.8)
    s.rcs=Math.max(0,s.rcs-(16.2+44+51*terminal)*LB)
    // Keep the pilot's actual lateral and vertical rates. Translate the
    // former propellant estimate to the first-tank-depletion convention.
    const e=s.telemetry
    const loss=(429.8+60.8*terminal)*LB
    const ratio=(e.mass-loss)/e.mass
    d.throttle*=ratio
    d.powerTarget*=ratio
    e.mass-=loss
    e.prop=Math.max(0,e.prop-(420.5+40.3*terminal)*LB)
    e.capacity=DPS.fuel
    if(s.stats.touchdown)s.stats.fuel=e.prop
    return
  }
  if(between(p,'rise','depart')){
    const previous=older?4663.466389*DEG:4648.520773*DEG+485678/MOON.radius-MOON.omega*(GET.liftoff-GET.pdi)
    const delta=liftoffPhase-previous
    s.orbit.theta+=delta
    d.launchTheta+=delta
    if(s.encounter)s.encounter.columbia.theta+=delta
  }
}
