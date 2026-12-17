import type { Matrix4,Vector3 } from 'three'
import {Frame,V} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {entryPropellant} from '../flight/entry.ts'
import {cmInertia,cmPorts,dumps,minimumOn} from '../flight/cmControl.ts'
import {angularImpulse} from './rcs.ts'
import {jet,hypergolic} from './plumes.ts'

const inertia=V(...cmInertia)
// Axis order in the engine list is roll, pitch, yaw. Account for the
// secondary moments of each canted engine when resolving a coast slew.
// The fitted pre-entry propellant budget already includes these firings.
export function impulseTimes(moment:Vector3,dual:boolean){
  const durations=new Float64Array(12)
  // Select one sign per axis. Cramer's rule is cheap for the eight
  // small bases, and a nonnegative solution never fires opposed jets.
  for(let k=0;k<8;k++){
    const ids=[k&1,2+((k>>1)&1),4+((k>>2)&1)]
    const [a,b,c]=ids.map(j=>{
      const v=V(...cmPorts[j].torque)
      if(dual)v.add(V(...cmPorts[j+6].torque))
      return v
    })
    const bc=V().crossVectors(b,c)
    const det=a.dot(bc)
    const times=[moment.dot(bc)/det,moment.dot(V().crossVectors(c,a))/det,moment.dot(V().crossVectors(a,b))/det]
    if(times.some(q=>q< -1e-9))continue
    for(let i=0;i<3;i++){
      durations[ids[i]]=Math.max(0,times[i])
      if(dual)durations[ids[i]+6]=durations[ids[i]]
    }
    break
  }
  return durations
}
type Port=typeof cmPorts[number]

// Leave a brief, rate-aware persistence for impulses shorter than a
// display frame. This affects only the enhanced external-camera view.
function exposure(age:number,duration:number,rate:number){
  if(age<0||duration<.00001)return 0
  return 1-smooth(duration,duration+Math.min(.92,.138*Math.max(1,rate)),age)
}
export function commandJets(f:Frame,s:State,cm:Matrix4,rate:number,pose:(t:number)=>Matrix4){
  const h=s.heat
  function exhaust(j:Port,power:number){
    if(power<.002)return
    const p=V(...j.exit).applyMatrix4(cm),axis=V(...j.axis).transformDirection(cm)
    // The dump is close to sea level. Expansion in thin air is larger. The
    // burn-off runs the same engines at their full flow until the tanks are
    // empty (Mission Report 8.11.2): only the denser air makes them differ.
    const thin=s.phase==='orient'?1:smooth(3000,30000,h.nav.h)
    jet(f,p,axis,.037,1.96,hypergolic,power,j.id,thin)
  }
  if(s.phase==='orient'){
    const t=s.age
    // Flown by hand or brought back by the computer: one of the two yaw jets.
    if(s.turn?.jet)for(const j of cmPorts.slice(4,6))if(Math.sign(j.torque[2])===s.turn.jet)exhaust(j,1)
    // System 2 was switched off ~69 seconds after SM separation.
    // Flight data do not identify individual pre-EI valve times. Resolve
    // the angular impulse of the actual yaw and pitch across each arc.
    if(t<2.5||t>Math.max(69,s.approvedAt-(s.time-t)+118))return
    const start=t<69?2.5+3.5*Math.floor((t-2.5)/3.5):69+5*Math.floor((t-69)/5)
    const end=start+(start<69?3.5:5)
    const impulse=angularImpulse(pose,inertia,start,end)
    const duty=impulseTimes(impulse,start<69)
    for(let j=0;j<duty.length;j++){
      if(duty[j]<minimumOn*.5)continue
      exhaust(cmPorts[j],exposure(t-start,Math.max(minimumOn,duty[j]),rate))
    }
  }else if(s.phase==='entry'&&h.firings){
    const c=h.firings
    for(let i=0;i<6;i++){
      const power=exposure(h.elapsed-c.starts[i],c.ends[i]-c.starts[i],rate)
      exhaust(cmPorts[i],power)
    }
  }else if(s.phase==='mains'&&h.dumped>0&&h.dumped<entryPropellant-h.rollFuel-h.damperFuel){
    for(const j of dumps)exhaust(j,clamp((h.mains-13)*24))
  }
}
