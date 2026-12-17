import { approach, clamp, DEG, G0, mix, smooth } from './math.ts'
import { type Input, type Line, type State } from './state.ts'
import { footprint, fromCompass } from './terrain.ts'
import {driftLimit,firstContact,impact,maxSink} from './landing.ts'
import { cabinAxes, fromCabin, DPS, descend, descentProgram, dpsAuxiliary, hoverThrottle, P64, P66, restYaw, SURFACE_V, throttleBand, thrustAxes, verticalSpeedFor, yawLeft } from './eagle.ts'
import { MOON, MOON_G } from './dynamics.ts'
import {sweepBed} from './scour.ts'
import {localDatum} from './lunarGravity.ts'
import {commanderRun,computerAim} from './landingRun.ts'
import {lunarSurface} from './rocks.ts'
import {ground,LEG_RADIUS} from './terrain.ts'
import {altitudeTapes} from './tapeCalls.ts'

// Seconds of high sink under the player's control before the crew says so.
const sinkNotice=3
// 20 feet in metres, where the last height call is made.
const LOW_CALL=20*.3048
// Attitude hold keeps the speed over the ground. Holding the stick changes
// that speed at this rate, m/s². Let go at a crawl and it eases to a stop.
const stickRate=.75,speedCap=30,creep=.3
// In Easy, letting go brings Eagle to a stop at the same rate, and the
// stick cannot add speed beyond a pace that stops within a few metres.
const easyTop=3.2
function heldSpeed(v:number,stick:number,dt:number,easy:boolean){
  if(!stick)return easy?approach(v,0,stickRate*dt):Math.abs(v)<creep?approach(v,0,creep*dt):v
  const top=easy?Math.max(Math.abs(v),easyTop):speedCap
  return clamp(v+stick*stickRate*dt,-top,top)
}
const rangeClick=.5*DEG,crossClick=2*DEG,clickEvery=.5,redesignReach=150
// How closely the assisted run follows the recorded speeds, 1/s.
const follow=.42,steady=.65
// A block this tall under the stage or a pad ends the landing. A limit for
// play, about the room under the descent engine. No flight figure is claimed.
const blockLimit=.6,padReach=.5
export type Callout = (name:Line,tag?:string)=>void

/** Rate of change of the horizontal speed shown to the crew. The
 * inertial tangential acceleration includes the curvature term -u v / r.
 * Lunar surface reference speed is constant in this descent model. */
export function horizontalRate(s:State){
  const d=s.descent,p=s.orbit,e=s.telemetry
  const speed=Math.hypot(d.vx,d.dz)
  if(!speed)return 0
  const a=thrustAxes(e.thrust/e.mass,d.tilt,d.roll,d.yaw)
  return (d.vx*(a.west-p.u*p.v/p.r)+d.dz*a.north)/speed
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
    // Redesignation in P64: each click of the hand controller moved the
    // target half a degree along the scale or two degrees across it
    // (TN D-6846, p. 6). Holding the stick repeats the click. The mark
    // stays within reach of the run that follows, which the real one need not.
    if(t>P64) {
      d.click=i.x||i.z?Math.max(0,(d.click??0)-dt):0
      if((i.x||i.z)&&!d.click){
        const tx=computerAim.x+d.aimX,tz=computerAim.z+d.aimZ
        const to=cabinAxes(tx-d.x,tz-d.z,0),drop=p.r-localDatum-ground(tx,tz)
        const look=Math.atan2(drop,to.forward),slant=Math.hypot(drop,to.forward)
        const along=i.z?drop/Math.tan(Math.max(.02,look-Math.sign(i.z)*rangeClick))-to.forward:0
        const move=fromCabin(along,i.x?Math.sign(i.x)*slant*Math.tan(crossClick):0,0)
        d.aimX=clamp(d.aimX+move.x,-redesignReach,redesignReach)
        d.aimZ=clamp(d.aimZ+move.z,-redesignReach,redesignReach)
        d.click=clickEvery
      }
    }
  } else {
    if (i.x || i.z || i.y)d.pilot=true
    // The turn to the left is never undone by climbing again.
    d.yaw=Math.max(d.yaw??0,yawLeft(d.h))
    if (p66) {
      if(auto && !d.pilot)d.rod=verticalSpeedFor(d.h)
      d.rod=clamp(d.rod+i.y*dt*1.25,-6,2)
      const rod=rateCommand(s)
      const limit = d.h>10 ? 16 : 7,most=MOON_G*Math.tan(limit*DEG)
      // Steer in the frame of the landed cabin, where the stick, the aim
      // point and the ground are. Pitch and roll act about the cabin's
      // own axes, which are still turning onto that frame.
      const drift=fromCompass(vx,d.dz)
      let ax:number,az:number
      if(auto&&!d.pilot){
        // Fly on past the boulders at the recorded speeds, to the spot.
        const run=commanderRun(d,{x:d.aimX,z:d.aimZ})
        d.speedX=run.vx;d.speedZ=run.vz
        ax=run.ax+(run.vx-drift.x)*follow
        az=run.az+(run.vz-drift.z)*follow
      }else{
        // The stick works along and across the cabin, wherever it faces:
        // Fwd and Back are the z input, Left and Right the x input.
        const held=cabinAxes(d.speedX??drift.x,d.speedZ??drift.z,d.yaw)
        const easy=s.level==='easy'
        const goal=fromCabin(heldSpeed(held.forward,i.z,dt,easy),heldSpeed(held.right,i.x,dt,easy),d.yaw)
        d.speedX=goal.x;d.speedZ=goal.z
        ax=(d.speedX-drift.x)*steady
        az=(d.speedZ-drift.z)*steady
      }
      ax=clamp(ax,-most,most);az=clamp(az,-most,most)
      const down=(MOON.mu/p.r-p.v*p.v)/p.r
      const vertical=down+clamp(.92*(rod-p.u),-.55,.74)
      const want=cabinAxes(ax,az,d.yaw)
      d.tiltTarget=-Math.atan2(want.forward,vertical)/DEG
      d.rollTarget=Math.atan2(want.right,Math.hypot(vertical,want.forward))/DEG
      d.powerTarget=clamp(e.mass*Math.hypot(vertical,ax,az)/DPS.thrust,.11,.6)
    } else {
      // Going back to rate of descent holds the speed flown by hand.
      const drift=fromCompass(vx,d.dz)
      d.speedX=drift.x;d.speedZ=drift.z
      d.powerTarget=clamp(d.powerTarget+i.y*.085*dt,throttleBand.minimum,1)
      d.tiltTarget=clamp(d.tiltTarget-i.z*dt*5,-38,38)
      d.rollTarget=clamp(d.rollTarget+i.x*dt*5,-30,30)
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
  d.stickPitch=approach(d.stickPitch??0,steering?clamp(-i.z,-1,1):0,dt*6)
  d.stickRoll=approach(d.stickRoll??0,steering?clamp(i.x,-1,1):0,dt*6)
  d.lever=approach(d.lever??0,final&&d.manual?clamp(d.powerTarget):0,dt*1.65)
  const aux=dpsAuxiliary(t+dt*.5)
  if(dt>0)d.throttle=Math.min(d.throttle,e.prop*G0*DPS.isp/(DPS.thrust*dt))
  const a=descend(p,e.mass,d.throttle,d.tilt,d.roll,dt,aux.jets+aux.other,final?d.yaw:0)
  s.rcs-=aux.jets*dt
  if(s.rcs<0)return 'Eagle has exhausted its reaction control propellant'
  d.vx=p.v-SURFACE_V
  // The track runs west. Position is kept in the site frame.
  const moved=fromCompass((p.theta-last)*localDatum - SURFACE_V*dt,(d.dz+.5*a.lateral*dt)*dt)
  d.x+=moved.x
  d.z+=moved.z
  d.dz+=a.lateral*dt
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
    // Aldrin's "20 feet, down a half" (Lunar Surface Journal 102:45:25).
    if(d.h<LOW_CALL)call('low')
    // Only a sink that the player's own flying sustains is worth a call.
    const sinking=assist&&(d.pilot||d.manual)&&p.u<-Math.max(2,-verticalSpeedFor(d.h)*1.6)
    d.sinkFor=sinking?(d.sinkFor??0)+dt:0
    if(d.sinkFor>=sinkNotice)call('fast')
    // Like the sink call, only for drift that the player's own flying sustains. Aldrin called no such warning.
    if(assist&&(d.pilot||d.manual)&&d.h<15&&Math.hypot(d.vx,d.dz)>driftLimit(p.u))call('drift')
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
    const reach=LEG_RADIUS+padReach
    if(lunarSurface().nearby(d.x,d.z,reach+3).some(b=>b.top-b.bed>blockLimit&&Math.hypot(b.x-d.x,b.z-d.z)<reach+b.radius))
      return 'Eagle came down on a boulder'
    const support=impact(e.mass,-p.u)
    if(support.exhausted)return 'Landing-gear stroke exhausted'
    d.impact={...support,firstY:contact.padY,leg:contact.pad}
    d.floor=pads.height-support.drop
    d.vx=d.dz=d.h=0
    d.yaw=restYaw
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
  // Rate of descent starts from the sink rate at takeover, and attitude
  // hold from the speed over the ground.
  d.rod=clamp(s.orbit.u,-6,0)
  const drift=fromCompass(d.vx,d.dz)
  d.speedX=drift.x;d.speedZ=drift.z
  d.tiltTarget=d.tilt
  d.powerTarget=d.throttle
  if(d.manual) d.powerTarget=hoverThrottle(s.telemetry.mass,d.tilt)+.01
}

export const descentRate=(s:State)=>mix(-3.6,verticalSpeedFor(s.descent.h),s.level==='easy'?1:0)
