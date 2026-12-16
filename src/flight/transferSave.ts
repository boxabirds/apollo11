import {between,type State} from './state.ts'
import {MOON} from './dynamics.ts'
import {GET} from './transfer.ts'
import {TLI_END} from './saturn.ts'
import type {Mission} from './mission.ts'

/** Previous saves used a circular Moon on departure and planar vectors
 * in both directions. Keep the clock, docking controls, crew and EVA
 * work. Reconstruct only incompatible guidance and translational state. */
export function migrateTransfer(s:State,start:typeof Mission.start){
  const p=s.phase
  const cruise=s.path&&s.path.z==null
  const firing=(p==='capture'||p==='depart')&&s.burn?.yaw==null
  const injecting=p==='tli'&&Math.abs(s.target-TLI_END)>.01
  const arriving=p==='loi'&&Math.abs(s.orbit.r-MOON.radius-159892)<50
  if(!cruise&&!firing&&!injecting&&!arriving)return

  // A player may have spent a long time manually docking. Reproduce
  // that elapsed coast and leave the actual port offsets and fuel alone.
  if(between(p,'separate','extract')){
    const m=start('separate','easy',s.flag)
    const t=Math.max(s.time,TLI_END)
    m.coastTo(t,false)
    s.path=m.s.path;s.orbit=m.s.orbit;s.time=t
    if(p==='separate'){
      s.age=t-TLI_END
      s.target=GET.csm
    }
    return
  }
  const m=start(p,'easy',s.flag),q=m.s
  if(p==='outward'||p==='inward'||p==='orient'){
    if(p==='orient'&&s.shield)m.act()
    if((p==='outward'||p==='inward')&&s.leg){q.order=true;m.expedite()}
    if(q.time<s.time-1e-7)m.step(Math.min(s.time-q.time,m.pending))
  }else if(firing||injecting){
    const finish=Math.min(q.time+Math.max(0,s.age),q.target-.001)
    while(q.time<finish-1e-7&&q.phase===p&&!q.failure)m.step(Math.min(1/60,finish-q.time))
  }
  if(q.phase!==p||q.failure)return
  for(const key of ['path','orbit','age','time','target','leg','burn','burnMass','telemetry','signal','mcc','transferOrigin'] as const){
    Object.assign(s,{[key]:q[key]})
  }
  if(p==='outward'||p==='loi'||p==='capture'||p==='depart')s.sps=q.sps
  if(p==='inward')s.smRcs=q.smRcs
}

