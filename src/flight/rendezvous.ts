import {coast, fly, MOON, type Orbit, neededPropellant} from './dynamics.ts'
import {jetIsp,jetThrust,soft,port} from './docking.ts'
import {GET,LB} from './transfer.ts'
import {shoot} from './guidance.ts'
import {dockingPhase} from './lunar.ts'
import {angle,DEG,G0,smooth} from './math.ts'
import type {State} from './state.ts'

// Westbound tangent and local vertical. The frame rotates during a burn.
// RCS uses two 100 lbf jets per translation. Components and firing times
// are fitted to the planar projection of report tables 5-VI and 7-V.
const thrust=jetThrust*2
const flow=thrust/(jetIsp*G0)
const ft=.3048
export const ascentCutoff={r:MOON.radius+18520,v:1686.982,u:8.278,theta:0}
export const dockPitch=-54*DEG
export const formation=GET.dock-118.1
const braking=GET.tpf-145
export const events=[GET.csi,GET.cdh,GET.tpi,braking,GET.station,formation]
export const maneuver=['raise perilune','match the orbit shape','intercept Columbia','brake for rendezvous','hold formation','dock with Columbia']
export type Pulse={begin:number,end:number,heading:number,dv:number,axis:'forward'|'down'|'backward'}
export interface Encounter {columbia:Orbit,pulses:Pulse[],insertion?:number}
// Four main translation events do not account for the propellant used
// to keep attitude and trim the intercept. Use the reduction of 47.1 lb
// up to CSI and approximately 60 lb beyond individual burns thereafter.
// These allowances come from gross masses in table A-I and the shape
// of figure 9.7-2, not a reconstruction of every attitude pulse.
const trimBefore=47.1*LB
const trimFlow=60*LB/(GET.station-GET.csi)
function trim(begin:number,end:number,insert:number){
  const before=Math.max(0,Math.min(GET.csi,end)-begin)
  return before*trimBefore/(GET.csi-insert)+(end-begin-before)*trimFlow
}

function program(mass:number,[csi,rise,cdh,climb]:number[]) {
  const pulses:Pulse[]=[]
  let last:number=GET.csi
  mass-=trimBefore
  function fire(begin:number,along:number,up:number,axis:Pulse['axis']){
    mass-=trimFlow*(begin-last)
    const dv=Math.hypot(along,up)*ft
    const fuel=neededPropellant(mass,dv,jetIsp)
    const end=begin+fuel/flow
    pulses.push({begin,end,heading:Math.atan2(up,along),dv,axis})
    mass-=fuel+trimFlow*(end-begin)
    last=end
  }
  fire(GET.csi,csi,rise,'forward')
  fire(GET.cdh,cdh,climb,'down')
  fire(GET.tpi,22.859,10.841,'forward')
  fire(458310.8,-.16,-1,'forward')
  fire(459210.8,.99,-1.10,'forward')
  // TPF was a manual braking sequence. Approximate the total reported
  // impulse by four progressively smaller burns along the line of sight.
  for(const [offset,fraction] of [[-145,.34],[-34,.29],[119,.23],[313,.14]]){
    const direction=dockPitch-offset*.000884
    fire(GET.tpf+offset,31.4*fraction*Math.cos(direction),31.4*fraction*Math.sin(direction),'backward')
  }
  return pulses
}

function integrate(p:Orbit,mass:number,begin:number,end:number,pulses:Pulse[],step:number,insert?:number) {
  let t=begin
  function drift(stop:number){
    if(insert!==undefined)mass-=trim(t,stop,insert)
    coast(p,MOON,stop-t)
    t=stop
  }
  const totalFlow=flow+(insert===undefined?0:trimFlow)
  for(const pulse of pulses){
    if(pulse.end<=t)continue
    if(pulse.begin>=end)break
    if(t<pulse.begin)drift(pulse.begin)
    const stop=Math.min(end,pulse.end)
    const u=Math.sin(pulse.heading),v=Math.cos(pulse.heading)
    while(t<stop-1e-9){
      const dt=Math.min(step,stop-t)
      const a=thrust/(mass-.5*totalFlow*dt)
      fly(p,MOON.mu,dt,u*a,v*a)
      mass-=totalFlow*dt
      t+=dt
    }
    t=stop
  }
  if(t<end)drift(end)
  return mass
}

// A station defined at the two vehicle centres, with the same orbital
// angular velocity as Columbia. Positive range is measured probe to cone.
const dock=port(false)
const along=-(soft+dock.range-4.7)*Math.cos(dockPitch)-dock.y*Math.sin(dockPitch)
const up=-(soft+dock.range-4.7)*Math.sin(dockPitch)+dock.y*Math.cos(dockPitch)
function station(c:Orbit){
  const r=c.r-up
  return {theta:c.theta-along/c.r,r,u:c.u,v:c.v*r/c.r}
}
// Fit an actual departure to Columbia's independent reference orbit. The
// solver uses four state residuals rather than resetting velocity at each
// event. The flown solution is checked again on arrival.
export function planEncounter(o:Orbit,mass:number,time:number):Encounter|null {
  if(time>=GET.csi||mass<=trimBefore)return null
  const columbia={r:MOON.radius+60.64*1852,u:5.310316,v:1627.241132,theta:dockingPhase}
  coast(columbia,MOON,GET.station-GET.dock)
  const goal=station(columbia)
  function residual(x:number[]){
    const q={...o}
    integrate(q,mass,time,GET.station,program(mass,x),.5,time)
    return [(q.r-goal.r)/1000,angle(q.theta-goal.theta)*goal.r/1000,q.u-goal.u,q.v-goal.v]
  }
  const fit=shoot([51.87,-.30,-7.53,18.47],residual,[14,18,14,18],10)
  const pulses=program(mass,fit)
  if(Math.hypot(...residual(fit))>.01||!fit.every(Number.isFinite)||pulses[0].dv>28||pulses[1].dv>20)return null
  coast(columbia,MOON,time-GET.station)
  return {columbia,pulses,insertion:time}
}

export function relativePosition(o:Orbit,c:Orbit){
  const delta=c.theta-o.theta
  const sin=Math.sin(delta),cos=Math.cos(delta)
  const ahead=c.r*sin,above=c.r*cos-o.r
  const va=c.v*cos+c.u*sin-o.v,vh=c.u*cos-c.v*sin-o.u
  const range=Math.hypot(ahead,above)
  const closing=-(va*ahead+vh*above)/Math.max(.001,range)
  return {ahead,above,range,closing,elevation:Math.atan2(above,ahead)}
}
export function activePulse(s:State){
  return s.encounter?.pulses.find(b=>b.begin<=s.time+1e-7&&b.end>s.time+1e-7)
}
export function flyEncounter(s:State,to:number){
  const {pulses,columbia}=s.encounter!
  const e=s.telemetry
  const dt=to-s.time
  if(s.time>=GET.station){
    const n2=()=>(columbia.v/columbia.r)**2
    const before=n2()
    coast(columbia,MOON,dt*.5)
    const mid=n2()
    coast(columbia,MOON,dt*.5)
    // Small station-keeping corrections oppose the tidal acceleration.
    const dv=.5*Math.abs(up)*(before+4*mid+n2())*dt
    const spent=neededPropellant(e.mass,dv,jetIsp)
    e.mass-=spent;s.rcs-=spent
    Object.assign(s.orbit,station(columbia))
  }else{
    coast(columbia,MOON,dt)
    const mass=integrate(s.orbit,e.mass,s.time,to,pulses,1/60,s.encounter!.insertion)
    s.rcs-=e.mass-mass
    e.mass=mass
    if(to===GET.station){
      const q=station(columbia),o=s.orbit
      if(Math.hypot(q.r-o.r,(q.theta-o.theta)*o.r)>1||Math.hypot(q.v-o.v,q.u-o.u)>.01)
        return 'Failed to reach the station-keeping corridor'
    }
  }
  const hot=pulses.some(p=>to>=p.begin&&to<p.end)
  e.flow=hot?flow:0;e.count=hot?2:0;e.thrust=hot?thrust:0
  e.g=e.thrust/e.mass/G0;e.prop=s.rcs
  e.pitch=attitude(s,to)/DEG
  return s.rcs<0?'Eagle has exhausted its reaction control propellant':''
}

// Apollo +X passes through the top hatch, +Z through the front windows.
// The renderer uses model +Y and +Z for these two axes respectively.
export function attitude(s:State,time=s.time){
  const a=s.encounter!
  let x=(s.burn?.endAngle??0)*DEG
  let last=GET.liftoff+433
  for(const p of a.pulses){
    const target=p.heading+(p.axis==='down'?Math.PI:p.axis==='backward'?-Math.PI/2:Math.PI/2)
    const t=Math.max(last,p.begin-116)
    if(time<=t)return x
    x+=angle(target-x)*smooth(t,p.begin-2,time)
    if(time<=p.end)return x
    last=p.end
  }
  return x+angle(dockPitch+Math.PI-x)*smooth(last,GET.station+85,time)
}

export const releaseSpeed=2.3*ft
export const recoil=releaseSpeed*5462.5/(37100.5+5462.5)
export function driftAfterRelease(t:number){
  const duration=.09
  return releaseSpeed*(t<duration?.5*t*t/duration:t-duration*.5)
}
export const releaseTime=52
export const separationMass=37100.5*LB
