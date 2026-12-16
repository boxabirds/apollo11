import { approach, clamp, DEG, G0, mix, smooth } from './math.ts'
import { type Input, type Line, type State } from './state.ts'
import { footprint } from './terrain.ts'
import {driftLimit,firstContact,impact,maxSink} from './landing.ts'
import { DPS, descend, descentProgram, dpsAuxiliary, hoverThrottle, P64, P66, SURFACE_V, throttleBand, verticalSpeedFor } from './eagle.ts'
import { MOON, MOON_G } from './dynamics.ts'
import {sweepBed} from './scour.ts'
import {localDatum} from './lunarGravity.ts'
import {altitudeTapes} from './tapeCalls.ts'

// Seconds of high sink under the player's control before the crew says so.
const sinkNotice=3
export type Callout = (name:Line,tag?:string)=>void

/** Rate of change of the horizontal speed shown to the crew. The
 * inertial tangential acceleration includes the curvature term -u v / r.
 * Lunar surface reference speed is constant in this descent model. */
export function horizontalRate(s:State){
  const d=s.descent,p=s.orbit,e=s.telemetry
  const speed=Math.hypot(d.vx,d.dz)
  if(!speed)return 0
  const a=e.thrust/e.mass
  const ax=-a*Math.sin(d.tilt*DEG)*Math.cos(d.roll*DEG)-p.u*p.v/p.r
  return (d.vx*ax+d.dz*a*Math.sin(d.roll*DEG))/speed
}

// The ROD switch request and the rate that reaches the controller can
// differ under assistance. Instruments must display the latter.
export function rateCommand(s:State){
  const d=s.descent
  if(s.level==='easy')return d.pilot?Math.max(d.rod,verticalSpeedFor(d.h)-.4):verticalSpeedFor(d.h)
  if(s.level==='medium')return Math.max(d.rod,-Math.max(1.35,Math.sqrt(Math.max(d.h,0)*.66)))
  return d.rod
}

/** P66 and direct throttle. Vertical-rate requests are inferred in the local
 * vertical frame. Throttle, pitch, and roll all have finite slew rates. */
export function lunarStep(s:State,i:Input,t:number,dt:number,call:Callout,crew=false) {
  const d=s.descent, e=s.telemetry, p=s.orbit, assist=s.level!=='hard'
  const final = s.phase==='final'
  const auto = final && (crew||s.level==='easy') && !d.manual
  const p66 = final && !d.manual
  const cmd = descentProgram(t+dt*.5,d.braking?.pitch,d.braking?.power)
  const last=p.theta
  const vx=p.v-SURFACE_V
  if (!final) {
    d.throttle=cmd.throttle
    d.tilt=cmd.tilt
    d.roll=0
    // Target redesignation shifts the landing point during P64.
    if(t>P64) {
      d.aimX=clamp(d.aimX+i.x*dt*3,-40,40)
      d.aimZ=clamp(d.aimZ+i.z*dt*3,-40,40)
    }
  } else {
    if (i.x || i.z || i.y)d.pilot=true
    if (p66) {
      if(auto && !d.pilot)d.rod=verticalSpeedFor(d.h)
      d.rod=clamp(d.rod+i.y*dt*1.25,-6,2)
      const rod=rateCommand(s)
      const limit = d.h>10 ? 16 : 7
      const command = (error:number,v:number,stick:number)=>{
        const goal = stick ? stick*3.2 : clamp(-error*.077,-1.6,1.6)
        return clamp((goal-v)*(auto?.42:.65),-MOON_G*Math.tan(limit*DEG), MOON_G*Math.tan(limit*DEG))
      }
      if (i.x) d.aimX=clamp(d.x+i.x*4,-250,250)
      if (i.z) d.aimZ=clamp(d.z+i.z*4,-250,250)
      const ax=command(d.x-d.aimX,vx,i.x)
      const az=command(d.z-d.aimZ,d.dz,i.z)
      const down=(MOON.mu/p.r-p.v*p.v)/p.r
      const vertical=down+clamp(.92*(rod-p.u),-.55,.74)
      d.tiltTarget=-Math.atan2(ax,vertical)/DEG
      d.rollTarget=Math.atan2(az,Math.hypot(vertical,ax))/DEG
      d.powerTarget=clamp(e.mass*Math.hypot(vertical,ax,az)/DPS.thrust,.11,.6)
    } else {
      d.powerTarget=clamp(d.powerTarget+i.y*.085*dt,throttleBand.minimum,1)
      d.tiltTarget=clamp(d.tiltTarget-i.x*dt*5,-38,38)
      d.rollTarget=clamp(d.rollTarget+i.z*dt*5,-30,30)
    }
    const selected=d.powerTarget>.8?1:Math.min(throttleBand.maximum,d.powerTarget)
    d.throttle=approach(d.throttle,selected,dt*.6)
    d.tilt=approach(d.tilt,d.tiltTarget,dt*6)
    d.roll=approach(d.roll,d.rollTarget,dt*6)
  }
  // Only a pilot input moves a manual control. In particular the
  // powered-descent program does not back-drive the throttle lever.
  // Retain the hand position for pause, replay and camera changes.
  const steering=final||t>P64
  d.stickPitch=approach(d.stickPitch??0,steering?clamp(-i.x,-1,1):0,dt*6)
  d.stickRoll=approach(d.stickRoll??0,steering?clamp(i.z,-1,1):0,dt*6)
  d.lever=approach(d.lever??0,final&&d.manual?clamp(d.powerTarget):0,dt*1.65)
  const aux=dpsAuxiliary(t+dt*.5)
  if(dt>0)d.throttle=Math.min(d.throttle,e.prop*G0*DPS.isp/(DPS.thrust*dt))
  const a=descend(p,e.mass,d.throttle,d.tilt,d.roll,dt,aux.jets+aux.other)
  s.rcs-=aux.jets*dt
  if(s.rcs<0)return 'Eagle has exhausted its reaction control propellant'
  d.vx=p.v-SURFACE_V
  d.z+=(d.dz+.5*a.lateral*dt)*dt
  d.dz+=a.lateral*dt
  d.x+=(p.theta-last)*localDatum - SURFACE_V*dt
  d.h=p.r-localDatum
  let pads:ReturnType<typeof footprint>|undefined
  let contact:ReturnType<typeof firstContact>|undefined
  if (d.h<400) {
    // Bring in local relief continuously. Near the surface resolve the
    // attitude and the lowest points of the four circular pad soles.
    pads=footprint(d.x,d.z)
    const y=d.h-(d.x*d.x+d.z*d.z)/(2*p.r)
    const local=smooth(400,215,d.h)
    const gear=smooth(25,12,y-pads.highest)
    if(gear>0){
      contact=firstContact(d)
      d.probe=y<=contact.tipY
    }else d.probe=false
    d.slope=pads.slope/DEG
    d.h=mix(d.h,y-mix(pads.highest,contact?.padY??pads.highest,gear),local)
    d.floor=pads.height
  }
  e.mass=a.mass
  e.prop=Math.max(0,e.prop-a.flow*dt)
  e.count=a.thrust>0?1:0
  e.flow=a.flow
  e.thrust=a.thrust
  e.g=a.thrust/a.mass/G0
  e.pitch=90-d.tilt
  if(final){
    // The last powered step still moves soil. After pad contact the
    // flight integrator below resets both thrust and the orbit datum.
    if(d.h<90||d.scour)sweepBed(s,dt)
    // Integrated hover time to first tank depletion, less the 20 s
    // go/no-go margin and the flight report's 5 s indication bias.
    const decision=-Math.log1p(-e.prop/e.mass)*G0*DPS.isp/MOON_G-25
    if(decision<60)call('sixty')
    if(decision<30)call('thirty')
    if(d.h<30.48)call('hundred')
    altitudeTapes(d.h,call)
    if(d.h<3.05)call('low')
    // Only a sink that the player's own flying sustains is worth a call.
    const sinking=assist&&(d.pilot||d.manual)&&p.u<-Math.max(2,-verticalSpeedFor(d.h)*1.6)
    d.sinkFor=sinking?(d.sinkFor??0)+dt:0
    if(d.sinkFor>=sinkNotice)call('fast')
    if(assist&&d.h<15&&Math.hypot(d.vx,d.dz)>driftLimit(p.u))call('drift')
    if(d.h>500 || t>P66+420)return 'Outside the terminal approach envelope'
  }
  if (d.h<=0) {
    s.stats.landingV=p.u
    s.stats.landingH=Math.hypot(d.vx,d.dz)
    s.stats.fuel=e.prop
    s.stats.range=Math.hypot(d.x,d.z)
    s.stats.touchdown=s.time
    if(p.u < -maxSink) return 'Excessive vertical speed at contact'
    if(s.stats.landingH>driftLimit(p.u)) return 'Excessive sideways drift at contact'
    if(!pads||!contact||d.slope>12||pads.roughness>1.1) return 'The landing gear could not absorb the slope'
    if(Math.hypot(d.tilt,d.roll)>9) return 'Landing attitude exceeded 9°'
    const support=impact(e.mass,-p.u)
    if(support.exhausted)return 'Landing-gear stroke exhausted'
    d.impact={...support,firstY:contact.padY,leg:contact.pad}
    d.floor=pads.height-support.drop
    d.vx=d.dz=d.h=0
    d.throttle=0
    p.u=0
    // Immobilised on the terrain mesh. Return to its mean-radius
    // reference before the EVA and ascent model take over.
    p.v=-MOON.omega*MOON.radius
    p.r=MOON.radius+d.floor+(d.x*d.x+d.z*d.z)/(2*MOON.radius)
    e.flow=e.thrust=e.count=0
    e.g=MOON_G/G0
    e.pitch=90
  }
  return ''
}
export function terminalHandover(s:State) {
  const d=s.descent
  d.manual=s.level==='hard'
  d.rod=-3.6
  d.tiltTarget=d.tilt
  d.powerTarget=d.throttle
  if(d.manual) d.powerTarget=hoverThrottle(s.telemetry.mass,d.tilt)+.01
}

export const descentRate=(s:State)=>mix(-3.6,verticalSpeedFor(s.descent.h),s.level==='easy'?1:0)
