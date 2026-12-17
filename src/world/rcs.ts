import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V,M,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {DEG,TAU,smooth,mix,angle} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {inspection,inspectionTurns,undockMass,jetThrust,turnover,turnEnd,push,retractStart} from '../flight/docking.ts'
import {attitude,activePulse,dockPitch,dockingTurn,holdError,turning,turnStart} from '../flight/rendezvous.ts'
import {burnBank,burnPitch,leveling} from '../flight/guidance.ts'
import {ascentYaw,descentYaw,faceUp,landingYaw} from '../flight/eagle.ts'
import {GET} from '../flight/transfer.ts'
import {coastOrientation,rollTimes,spinUp} from './coastAttitude.ts'
import {jet,hypergolic} from './plumes.ts'

// Apollo 11 Mission Report table A-I. Diagonal moments in slug ft²,
// reordered for the mesh axes (Y is the spacecraft's +X) and converted
// to kg m². Ignore products of inertia and interpolate during APS flight.
const inertia=(x:number,y:number,z:number)=>V(y,x,z).multiplyScalar(1.355817948)
const full=inertia(23658,26065,25922)
const liftoff=inertia(6808,3475,5971)
const inserted=inertia(3457,3082,2273)
const eagle=inertia(3369,3044,2167)
const columbia=inertia(34445,76781,79530)
const returning=inertia(20681,56775,63303)
const home=inertia(15406,49739,51338)
const outbound=inertia(56770,531482,534354)

// Exit centres and bores follow cluster() in models/apollo.mjs. Keep
// both canted outlets as well as both axial outlets on all four quads.
function nozzles(lm:boolean){
  const outlets:{point:Vector3,axis:Vector3,force:Vector3,torque:Vector3,r:number}[]=[]
  const lever=V()
  function outlet(quad:Matrix4,p:Vector3,dir:Vector3,r:number){
    const point=p.applyMatrix4(quad),axis=dir.transformDirection(quad)
    const arm=point.clone()
    // Balanced transverse couples cancel the offset along the axis.
    arm.y=0
    const torque=V().crossVectors(axis,arm).multiplyScalar(jetThrust)
    const force=axis.clone().multiplyScalar(-jetThrust)
    outlets.push({point,axis,force,torque,r})
    for(let i=0;i<3;i++){
      lever.setComponent(i,lever.getComponent(i)+Math.max(0,torque.getComponent(i)))
    }
  }
  for(let i=0;i<4;i++){
    const k=i%2?1:-1,side=i<2?1:-1
    const quad=lm?child(M(),1.685*k,4.62,1.432*side,0,k*(side>0?49:131)*DEG):
      Y((i*90+43)*DEG).multiply(M(0,-1.15,2.096))
    for(const n of [-1,1]){
      outlet(quad,V(0,.455*n,.11),V(0,n,0),.101)
      outlet(quad,V(.494*n,0,.293),V(n,0,.45),.093)
    }
  }
  return {outlets,lever}
}
const lmBank=nozzles(true),smBank=nozzles(false)
type Orientation=(time:number)=>Matrix4

// Estimate angular momentum from the neighbouring attitude samples.
// sin(omega dt) is linear over the 1/60 s baseline at these slew rates.
// Returning it in a common frame includes the gyroscopic term during
// simultaneous pitch and roll. A constant free spin gives zero impulse.
function momentum(pose:Orientation,I:Vector3,t:number){
  const h=1/120
  const r=pose(t-h).invert().multiply(pose(t+h)).elements
  const w=V(r[6]-r[9],r[8]-r[2],r[1]-r[4]).multiplyScalar(.25/h)
  return w.multiply(I).applyMatrix4(pose(t))
}

export function angularImpulse(pose:Orientation,I:Vector3,start:number,end:number){
  return momentum(pose,I,end).sub(momentum(pose,I,start)).applyMatrix4(pose((start+end)/2).invert())
}

// The dynamics advance the commanded attitude and translational burns.
// This reconstructs plausible individual pulses from their impulses.
// Time compression can put a whole firing between two rendered frames.
// Keep a short optical decay in screen time without adding impulse.
function flash(time:number,duration:number,width:number,rate:number){
  if(width<.001||time<0)return 0
  const decay=Math.min(.42*duration,.108*Math.max(1,rate))
  width=Math.min(duration,width)
  const since=time-.5*Math.max(0,duration-width-decay)
  return since<0?0:1-smooth(width,width+decay,since)
}
function quads(f:Frame,frame:Matrix4,lm:boolean,rate:number){
  const {outlets,lever}=lm?lmBank:smBank
  const power=new Float32Array(outlets.length)
  const light=(i:number,value:number)=>{power[i]=Math.max(power[i],value)}
  function steer(time:number,start:number,stop:number,slices:number,I:Vector3,pose:Orientation){
    if(time<start||time>=stop)return
    const dt=(stop-start)/slices
    const first=start+Math.floor((time-start)/dt)*dt
    const duty=angularImpulse(pose,I,first,first+dt).divide(lever)
    for(let i=0;i<outlets.length;i++){
      const a=outlets[i].torque
      const width=Math.sign(a.x)*duty.x+Math.sign(a.y)*duty.y+Math.sign(a.z)*duty.z
      if(width>0)light(i,flash(time-first,dt,width,rate))
    }
  }
  function translate(force:Vector3,time:number,period=1){
    // Fire the outlets with the largest useful component. Opposed
    // canted nozzles cancel each other's transverse and roll impulses.
    for(let j=0;j<3;j++){
      const requested=force.getComponent(j)
      if(Math.abs(requested)<1)continue
      const direction=Math.sign(requested)
      let total=0
      for(const v of outlets){
        const component=v.force.getComponent(j)*direction
        if(component>jetThrust*.75)total+=component
      }
      const value=flash(time%period,period,period*Math.abs(requested)/total,rate)
      for(let i=0;i<outlets.length;i++)if(outlets[i].force.getComponent(j)*direction>jetThrust*.75)light(i,value)
    }
  }
  // Two aft-firing jets on opposite quads settle the propellant.
  function settle(){
    for(let i=0;i<outlets.length;i++){
      const {axis}=outlets[i]
      if(axis.y<-.99&&ullage.quads.includes(i>>2))light(i,1)
    }
  }
  function axialPair(){
    for(let i=0;i<outlets.length;i++){
      const {point,axis}=outlets[i]
      if(axis.y>.99&&point.x*point.z>0)light(i,1)
    }
  }
  function fire(){
    for(let i=0;i<outlets.length;i++){
      const k=power[i]
      if(k<.002)continue
      const {point,axis,r}=outlets[i]
      jet(f,point.clone().applyMatrix4(frame),axis.clone().transformDirection(frame),r,2.68,hypergolic,k,(lm?70:50)+i,1)
    }
  }
  return {steer,translate,axialPair,settle,fire}
}

export function rendezvousTurn(s:State){
  const pulses=s.encounter?.pulses
  if(!pulses?.length||activePulse(s))return
  const next=pulses.findIndex(q=>q.begin>s.time)
  if(next<0){
    const first=turnStart(s)
    for(const [stage,start,stop] of [['roll',first,turning.rolled],['pitch',turning.rolled,turning.pitched],['trim',turning.trim,turning.settled]] as const)
      if(s.time>=start&&s.time<stop)return {start,stop,stage}
    return
  }
  const start=Math.max(next?pulses[next-1].end:0,pulses[next].begin-116)
  const stop=pulses[next].begin-2
  if(s.time>=start&&s.time<stop)return {start,stop,stage:undefined}
}

export function rendezvousOrientation(s:State,t:number){
  const {roll,pitch,trim}=dockingTurn(t,turnStart(s))
  return Z(attitude(s,t)+pitch-TAU/4).multiply(Y(landingYaw))
    .multiply(Z(roll)).multiply(X(pitch)).multiply(Y(trim)).multiply(holdRotation(t))
}
export function holdRotation(t:number,scale=1){
  const [x,y,z]=holdError(t)
  return X(x*scale).multiply(Y(y*scale)).multiply(Z(z*scale))
}

const rendezvousAngle=(s:State,start:number,stop:number)=>
  2*Math.acos(Math.min(1,Math.abs(new Quaternion().setFromRotationMatrix(rendezvousOrientation(s,start).invert().multiply(rendezvousOrientation(s,stop))).w)))
// Attitude hold is divided into one-second slices over any length of approach.
const holdSpan=7200
export function departureOrientation(t:number,pitch:number){
  const turn=smooth(GET.doi-742,GET.doi-132,t)
  const roll=smooth(GET.doi-1132,GET.doi-532,t)
  return Z(mix(-87,pitch-90,turn)*DEG).multiply(Y(-landingYaw-.91*(1-roll)))
}

// Collins saw both ships still for about 3 s, fired the retract bottle and
// "rapidly went to about a 15-degree yaw right angle". A couple of further
// swings followed on the way back, and the latches fired 6 to 8 s after the
// bottle (technical debrief 12.36, report §5.7). The shape between is fitted.
const peak=1,settled=6.3
export const swing={start:retractStart('dock'),stop:retractStart('dock')+settled}
export function contactYaw(t:number){
  const u=t-swing.start
  return 15*DEG*smooth(0,peak,u)*Math.cos((u-peak)*1.8)*Math.exp(-.55*Math.max(0,u-peak))*(1-smooth(5,settled,u))
}

// "16 seconds, 2 jets" (Collins, 135:22:30). Ullage called at 135:23:25,
// ignition at 135:23:42.3 (Flight Journal; mission report).
export const ullage={span:16,quads:[0,2]}

export function returnPitch(time:number,angle:number){
  const coast=mix(dockPitch,0,smooth(GET.finalSep-803,GET.finalSep-90,time))
  return mix(coast,angle*DEG,smooth(GET.tei-450,GET.tei-27,time))
}

const yawSlices=36
export function descentJets(f:Frame,s:State,lm:Matrix4,rate:number){
  if(s.phase==='rise'&&s.burn){
    const b=s.burn,start=b.vertical
    // Leveling off the pad and the yaw back onto the track share the
    // vertical rise. The pitch-over follows.
    const rising=s.age<start
    if(!rising&&s.age>=start+13)return
    const bank=quads(f,lm,true,rate)
    const moment=liftoff.clone().lerp(inserted,s.age/b.duration)
    bank.steer(s.age,rising?leveling.start:start,rising?start:start+13,rising?10:8,moment,t=>
      Y(ascentYaw(t)*DEG).multiply(Z((burnPitch(b,t)-90)*DEG)).multiply(X(burnBank(b,t)*DEG)).multiply(Y(landingYaw)))
    bank.fire()
  }else if(s.phase==='brake'){
    const t=s.time-GET.pdi
    if(t<faceUp.start||t>=faceUp.end)return
    const bank=quads(f,lm,true,rate)
    // DPS pitch can use the gimbal. The 180° yaw uses the quads. Short
    // slices let each halting pulse of the slow first part show.
    bank.steer(t,faceUp.start,faceUp.end,yawSlices,full,u=>Y(descentYaw(u)))
    bank.fire()
  }
}

export function orbitalJets(f:Frame,s:State,cm:Matrix4,lm:Matrix4,rate:number){
  const p=s.phase,t=s.time,d=s.docking
  if(p==='rendezvous'&&s.encounter){
    const b=quads(f,lm,true,rate)
    const pulse=activePulse(s)
    if(pulse){
      if(pulse.axis==='down')b.axialPair()
      else b.translate(V(0,0,pulse.axis==='forward'?1:-1).multiplyScalar(2*jetThrust),t)
    }else{
      const turn=rendezvousTurn(s)
      if(!turn){
        b.steer(t,turning.settled,turning.settled+holdSpan,holdSpan,eagle,holdRotation)
        b.fire()
        return
      }
      const {start,stop,stage}=turn
      const travel=stage?rendezvousAngle(s,start,stop):Math.abs(angle(attitude(s,stop)-attitude(s,start)))
      const slices=travel<.45?2:travel<1.05?4:8
      b.steer(t,start,stop,slices,inserted,u=>rendezvousOrientation(s,u))
    }
    b.fire()
  }else if(p==='transpose'||p==='dock'){
    const first=p==='transpose'
    const b=quads(f,cm,false,rate),hold=first?undefined:quads(f,lm,true,rate)
    if(d.contactAge>=0){
      if(!hold)return
      // Mission Report §5.7. Eagle continued +X thrust after capture,
      // followed by the two crews' alignment corrections. The pivot is
      // constrained by the probe, so part of the torque is mechanical.
      const u=d.contactAge,opened=swing.start+peak
      if(u>=push.start&&u<push.stop)hold.translate(V(0,4*jetThrust,0),u)
      const recover=(v:number)=>Z(contactYaw(v))
      hold.steer(u,opened,swing.stop,10,eagle,recover)
      // Control switched back to AUTO aboard Columbia. With the
      // spacecraft facing each other the +Z axes point opposite ways.
      // Match the effective reaction torque at the captured joint.
      b.steer(u,opened,swing.stop,10,eagle,recover)
    }else{
      // d is Columbia relative to Eagle, measured along the port axes.
      // Columbia flies both approaches. In lunar orbit Eagle only holds
      // attitude, with one brief pulse at each edge of its deadband.
      const acceleration=V(d.ax,d.ay,-d.az)
      acceleration.applyMatrix4(Y(-d.roll/2).multiply(X(TAU/4-d.roll)))
      hold?.steer(t,turning.settled,turning.settled+holdSpan,holdSpan,eagle,holdRotation)
      b.translate(acceleration.multiplyScalar(s.telemetry.mass),s.age)
      if(first&&d.roll>0){
        const pose=(u:number)=>{
          const angle=Math.PI-turnover(u)
          return X(-TAU/4+angle).multiply(Y(angle/2))
        }
        for(const begin of [20,32,45])b.steer(s.age,begin,begin+6,4,columbia,pose)
        b.steer(s.age,55,turnEnd,20,columbia,pose)
      }
    }
    b.fire();hold?.fire()
  }else if(p==='undock'&&s.gear){
    const b=quads(f,lm,true,rate)
    if(s.leg===1)b.steer(t,GET.doi-1132,GET.doi-132,8,full,u=>departureOrientation(u,s.descent.doiPitch))
    else{
      // The release fires no jets. Eagle then nulls its own rate and
      // Columbia, still drifting, stops itself at 40 ft (report §4.9).
      const q=inspection(s.age),{yaw,pitch}=inspectionTurns
      if(q.eagle.a<0)b.translate(V(0,-q.eagle.a*undockMass.eagle,0),s.age)
      const pose=(u:number)=>{const r=inspection(u);return Y(r.angle).multiply(X(r.pitch))}
      b.steer(s.age,yaw.start,yaw.start+yaw.span,14,full,pose)
      b.steer(s.age,pitch.start,pitch.start+pitch.span,6,full,pose)
      b.steer(s.age,pitch.end-pitch.span,pitch.end,6,full,pose)
      if(q.columbia.a<0){
        const c=quads(f,cm,false,rate)
        c.translate(V(0,0,q.columbia.a).applyMatrix4(X(TAU/4)).multiplyScalar(undockMass.columbia),s.age)
        c.fire()
      }
    }
    b.fire()
  }else if(p==='tei'){
    // Released Eagle drifts and tumbles without commanded jets. The
    // service module turns first for clearance and then for the SPS.
    const b=quads(f,cm,false,rate)
    const pose=(u:number)=>X(returnPitch(u,s.leg===3?s.burn!.startAngle:0))
      .multiply(Z(-(s.leg===3?s.burn?.yaw??0:0)*DEG*smooth(GET.tei-450,GET.tei-27,u)))
    b.steer(t,GET.finalSep-803,GET.finalSep-90,6,returning,pose)
    if(s.leg===3)b.steer(t,GET.tei-450,GET.tei-27,2,returning,pose)
    if(s.leg===3&&t>=GET.tei-ullage.span&&t<GET.tei)b.settle()
    b.fire()
  }else if(p==='inward'&&t>GET.sm-238){
    const b=quads(f,cm,false,rate)
    b.steer(t,GET.sm-238,GET.sm-21,8,home,u=>Z(TAU/8*smooth(GET.sm-238,GET.sm-21,u)))
    b.fire()
  }else if((p==='outward'||p==='inward')&&!s.path?.pulse){
    const out=p==='outward',origin=t-s.age,I=out?outbound:home
    const fix=out?GET.outboundFix:GET.inboundFix
    const roll=rollTimes(out,origin)
    const b=quads(f,cm,false,rate)
    const pose=(u:number)=>coastOrientation(s,u).multiply(X(-TAU/4))
    // Propellant for unresolved attitude changes belongs to the coast
    // allowance. Do not charge it a second time on rendered frames.
    const steer=(start:number,stop:number,n=6)=>b.steer(t,start,stop,n,I,pose)
    for(const q of [roll.first,roll.stop-spinUp,roll.second,roll.last-spinUp])steer(q,q+spinUp,4)
    steer(roll.align,roll.settled,10)
    steer(roll.turn,fix-24);steer(roll.resume,roll.aligned)
    steer(roll.leave,roll.exit,10)
    if(out){
      steer(origin+75,GET.clearance-24,12)
      steer(GET.loi-2700,GET.loi-280,12)
    }else{
      steer(origin+140,roll.align,12)
      steer(GET.sm-2700,GET.sm-315,12)
    }
    b.fire()
  }
}
