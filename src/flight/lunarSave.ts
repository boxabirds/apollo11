import {between,type State} from './state.ts'
import {liftoffPhase,siteAngle} from './lunar.ts'
import type {Mission} from './mission.ts'
import {DEG,clamp} from './math.ts'
import {DPS,P66,restYaw,yawLeft} from './eagle.ts'
import {compass,footprint,fromCompass} from './terrain.ts'
import {GET,LB} from './transfer.ts'
import {MOON} from './dynamics.ts'
import {localDatum} from './lunarGravity.ts'

/** Reintegrate only superseded automatic legs. Retain mission time, orders,
 * the pilot's P64 markings, direct control on final and all visited ground. */
/** Saves made before the site frame was turned onto the landed Eagle kept
 * positions as metres west and north. Keep each one over the same ground.
 * The surface layout was always relative to the cabin, so it turns with it. */
function turnFrame(s:State){
  const d=s.descent
  if(d.siteFrame===1)return false
  d.siteFrame=1
  const landed=between(s.phase,'landed','return')
  d.yaw=landed?restYaw:s.phase==='final'?yawLeft(d.h):0
  if(!between(s.phase,'brake','rise'))return true
  const turn=(x:number,z:number)=>fromCompass(x,z)
  Object.assign(d,turn(d.x,d.z))
  const aim=turn(d.aimX,d.aimZ)
  d.aimX=aim.x;d.aimZ=aim.z
  // Sealed rows are cached by identity, so replace them.
  if(d.scour){
    const at=(x:number,z:number):[number,number]=>{const p=turn(x,z);return [p.x,p.z]}
    d.scour.pulses=d.scour.pulses.map(p=>[...at(p[0],p[1]),p[2],p[3],p[4],p[5],p[6]])
    for(const probe of d.scour.probes??[])probe.lines=probe.lines.map(l=>[...at(l[0],l[1]),...at(l[2],l[3])])
    if(d.scour.drift)d.scour.drift=at(...d.scour.drift)
  }
  // The four pads now rest on slightly different ground.
  if(landed)d.floor=footprint(d.x,d.z).height-(d.impact?.drop??0)
  return true
}
export function migrateLunar(s:State,start:typeof Mission.start) {
  const d=s.descent,p=s.phase
  // The braking and approach tables were refitted with the frame. A save
  // made part-way down them is flown again from its last phase change.
  const refit=turnFrame(s)&&(p==='brake'||p==='approach')
  const older=d.doiPitch==null,current=!older&&d.gravityModel===2
  if(current&&!refit)return
  d.gravityModel=2
  d.braking=null
  if(!current){
    d.circularizePitch=152.29
    d.doiPitch=194.24
  }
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
    // The approach now ends at takeover, nine seconds sooner. A save from
    // those seconds resumes there, on hold, with the same difficulty.
    if(q.phase!==p){Object.assign(s,q,{level:s.level,flag:s.flag});return}
    if(p!=='undock')s.target=q.target
    for(const key of ['orbit','burn','burnMass','telemetry','rcs','sps','signal'] as const){
      Object.assign(s,{[key]:q[key]})
    }
    s.descent={...q.descent,aimX:d.aimX,aimZ:d.aimZ}
    return
  }
  if(between(p,'final','return')){
    s.orbit.theta=siteAngle(s.time,compass(d.x,d.z).west)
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
