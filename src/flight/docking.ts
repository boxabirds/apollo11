import g from '../data/spacecraft.json'
import {clamp, DEG, G0, smooth} from './math.ts'
import type {Input,Line,Phase,State} from './state.ts'
import {GET,LB} from './transfer.ts'

export const reach=g.commandRing+g.landerRing
export const soft=reach+g.extension
export const separationOffset=g.commandDatum-g.landerDatum-2*g.csmCentre-soft
export const turnEnd=156
// Mission Report §8.1 gives 6–8 seconds of gas retraction for each
// docking. In lunar orbit Collins fired the bottle about 3 s after contact,
// with both ships still (technical debrief 12.36). No delay is on record
// for the first docking, so leave a short interval for capture there.
export const retractTime=6.5
export const retractStart=(p:Phase)=>p==='dock'?3:.62
export const captureTime=(p:Phase)=>retractStart(p)+retractTime+.35
export const smRcs=1340*LB
export const lmRcs=634*LB
export const jetThrust=444.82
export const jetIsp=289
// Mission Report table A-I, Columbia at the lunar docking. The approach
// uses about this much SM propellant on the guided path, so start above it.
export const approachFuel=14.23*LB
export const commandMass=36847.4*LB+approachFuel
export function port(extraction:boolean) {
  return {x:extraction?0:-2.45,y:extraction?0:1.66,range:extraction?separationOffset:18,roll:extraction?Math.PI:0,
    dx:0,dy:0,closing:0,auto:false,locked:false,contactAge:-1,ax:0,ay:0,az:0,held:0}
}

/** Symmetric finite acceleration at both ends of the back-away. */
export function drift(t:number,duration:number,burn:number,distance:number){
  const v=distance/(duration-burn)
  const u=clamp(t,0,duration)
  const edge=Math.min(u,duration-u)
  const half=edge<burn?.5*v*edge*edge/burn:v*(edge-.5*burn)
  return {x:u<duration/2?half:distance-half,v:v*clamp(edge/burn),a:t<duration&&t>=0&&edge<burn?(u<duration/2?1:-1)*v/burn:0}
}

// Mission report 4.4. Pitch-up was interrupted several times before
// reaching the 2 deg/s manoeuvre. Timing within the interruptions is fitted.
export function turnover(t:number){
  const starts=smooth(20,26,t)*3+smooth(32,38,t)*3+smooth(45,51,t)*3
  // 2°/s steady rate with finite acceleration at the two ends.
  return (starts+drift(t-55,turnEnd-55,15.5,171).x)*DEG
}

export function pullback(t:number){
  // Spring ejection then slow drift away from the aft adapter.
  return t<.6?.5*.32*t*t/.6:.32*(t-.3)
}
// Undocking and inspection, mission report §4.9 and the Flight Journal.
// The phase clock starts 3 s before the release at 100:12:00.
const ft=.3048,since=(h:number,m:number,s:number)=>h*3600+m*60+s-GET.undock+undockAge
export const undockAge=3
// The release gave Eagle 0.4 ft/s, which Eagle nulled. Columbia kept its
// own share out to 40 ft and stopped there by eye. That share follows from
// the masses at release (serviceLedger.ts). How soon Eagle nulled and how
// long each push took are estimates.
const station=40*ft,shove=4,eagleRate=.4*ft,eagleSpan=10
const eagleTravel=eagleRate*(eagleSpan-shove)
export const undockMass={eagle:33683.5*LB,columbia:(70760.3-33683.5)*LB}
const columbiaRate=eagleRate*undockMass.eagle/undockMass.columbia
export const columbiaSpan=(station-eagleTravel)/columbiaRate+shove
export const stationAge=undockAge+columbiaSpan
// "Starting my yaw" at 100:13:13. Armstrong asks to pitch at 100:14:22 and
// Collins is ready at 100:15:26. Three legs seen at 100:17:06, "looking
// good" at 100:17:49. The report calls the yaw 360°. AS11-44-6574 shows
// Eagle's front and legs to Columbia, about a quarter turn of pitch. The
// rates, and the pitch back, are estimates.
const yaw={start:since(100,13,13),span:66,ramp:8}
const pitch={start:since(100,15,26),end:since(100,17,49),span:30,ramp:8,angle:-Math.PI/2}
export const inspectTime=pitch.end+6
export function inspection(t:number){
  const u=t-undockAge
  const eagle=drift(u,eagleSpan,shove,eagleTravel),columbia=drift(u,columbiaSpan,shove,station-eagleTravel)
  const over=drift(t-pitch.start,pitch.span,pitch.ramp,1),back=drift(t-pitch.end+pitch.span,pitch.span,pitch.ramp,1)
  return {gap:eagle.x+columbia.x,eagle,columbia,
    angle:drift(t-yaw.start,yaw.span,yaw.ramp,2*Math.PI).x,pitch:pitch.angle*(over.x-back.x)}
}
export const inspectionTurns={yaw,pitch}
export const retract=(capture:number,p:Phase)=>smooth(retractStart(p),retractStart(p)+retractTime,capture)

// Report §5.7. Armstrong fired +X on feeling contact and, with no sign of
// capture, kept it on until the swing had developed. The minimum deadband
// is half a degree (debrief 12.36). The drift rate inside it is an estimate.
export const push={start:.25,stop:4}
export const deadband=.5*DEG
const holdFlow=.0004 // kg/s, the mean of the small reversals in holdError()

function consume(s:State,impulse:number) {
  const spent=impulse/(G0*jetIsp)
  s.smRcs-=spent
  s.telemetry.mass-=spent
  s.telemetry.prop=s.smRcs
  return s.smRcs<0?'RCS propellant exhausted':''
}
// Eagle's own tanks while it holds attitude for Columbia.
function hold(s:State,spent:number){
  s.docking.held-=spent;s.rcs-=spent
}
/** Hand the controls from Eagle to Columbia at the end of the rendezvous. */
export function takeColumbia(s:State){
  s.docking.held=s.telemetry.mass
  Object.assign(s.telemetry,{mass:commandMass,stage:4,flow:0,thrust:0,count:0,prop:s.smRcs,capacity:smRcs,g:0,q:0,mach:0,drag:0})
}
/** Eagle flew this approach in earlier builds. Keep the relative motion and
 * put the player's hand on Columbia's jets. */
export function migrateDocking(s:State){
  if(s.phase!=='dock'||s.docking?.held)return
  s.docking??=port(false)
  takeColumbia(s)
}

export const assistedCap=.58
// The allowed squared speed falls linearly with range, retaining 29% of
// axial thrust in reserve. Predict range at the END of the step using the
// same trapezoid as translate(). Solving for v1 prevents a one-step
// overshoot on the moving boundary without clipping velocity or fuel.
function maxNextSpeed(range:number,v0:number,a:number,dt:number) {
  const slope=2*.71*a
  const h=.25*slope*dt
  const v1=Math.sqrt(.068**2+slope*Math.max(0,range-.5*v0*dt)+h*h)-h
  return Math.min(assistedCap,v1)
}

// Share the active controller's setpoint with both displays. A negative
// value outside the approach corridor is an instruction to back away.
export const contactLimit=.25
export function closingTarget(s:State){
  const d=s.docking
  if(Math.hypot(d.x,d.y)>=Math.max(.12,.6*d.range))return -.04
  return clamp(.03048+Math.max(0,d.range)*.039,.03048,s.phase==='transpose'?.12945:.194)
}

type Callout = (line:Line,tag?:string)=>void
/** Relative motion in the local port frame. Columbia is the active ship
 * in both dockings. In lunar orbit Eagle holds attitude for it. */
export function translate(s:State,i:Input,dt:number,call:Callout) {
  const d=s.docking,lunar=s.phase==='dock'
  const easy=s.level==='easy', guard=s.level!=='hard',mass=s.telemetry.mass
  if(lunar)hold(s,holdFlow*dt)
  if(d.contactAge>=0){
    if(lunar&&d.contactAge>=push.start&&d.contactAge<push.stop)hold(s,4*jetThrust*dt/(G0*jetIsp))
    d.contactAge+=dt
    const damping=Math.exp(-dt*4.28)
    d.x*=damping;d.y*=damping
    d.dx=d.dy=d.closing=d.ax=d.ay=d.az=0
    if(d.contactAge>=captureTime(s.phase)){d.locked=true;d.x=d.y=0}
    return ''
  }
  if(d.roll>0){
    const t=s.age
    const flight=drift(t,149,7.1,31.72)
    d.range=separationOffset+flight.x
    d.closing=-flight.v
    d.roll=Math.max(0,Math.PI-turnover(t))
    const slide=drift(t,149,7.1,1)
    d.x=1.4*slide.x;d.y=-.86*slide.x;d.dx=1.4*slide.v;d.dy=-.86*slide.v
    d.ax=1.4*slide.a;d.ay=-.86*slide.a;d.az=-flight.a
    if(t>=turnEnd-1e-7){d.roll=0;call('approach')}
    // Approximate combined pitch and roll impulse using effective inertia
    // and two opposed jets. Include intermittent attitude corrections.
    const alpha=(turnover(t)-2*turnover(t-dt)+turnover(t-2*dt))/(dt*dt)
    const steering=Math.abs(alpha)*130000/1.97+smRcs*.000072*jetIsp*G0
    return consume(s,(mass*(Math.abs(d.ax)+Math.abs(d.ay)+Math.abs(d.az))+steering)*dt)
  }
  if(d.auto&&(i.x||i.y||i.z))d.auto=false
  const a=jetThrust*2/mass,azLimit=2*a
  function axis(error:number,v:number,input:number) {
    if(input)return a*input
    if(d.auto||easy||(guard&&Math.abs(error)<.24))
      return clamp(-.069*error-.56*v,-a,a)
    if(guard)return clamp(-1.35*v,-a,a)
    return 0
  }
  const offset=Math.hypot(d.x,d.y)
  const target=closingTarget(s),safe=target>=0
  d.ax=axis(d.x,d.dx,i.x);d.ay=axis(d.y,d.dy,i.y)
  d.az=i.z*azLimit
  if(d.auto)d.az=clamp((target-d.closing)*1.6,-azLimit,azLimit)
  else if(guard){
    if(!i.z&&d.closing<0)d.az=clamp(((safe?0:-.04)-d.closing)*2,-azLimit,azLimit)
    // Constrain thrust toward the target. Never weaken a pilot's brake,
    // even outside the corridor or after restoring an overspeed save.
    const maximum=safe?(maxNextSpeed(d.range,d.closing,azLimit,dt)-d.closing)/dt:(-.04-d.closing)*2
    d.az=Math.max(-azLimit,Math.min(d.az,maximum))
  }
  const impulse=(Math.abs(d.ax)+Math.abs(d.ay)+Math.abs(d.az))*dt*mass
  const error=consume(s,impulse)
  if(error)return error
  d.x+=dt*(d.dx+d.ax*dt*.5);d.dx+=d.ax*dt
  d.y+=dt*(d.dy+d.ay*dt*.5);d.dy+=d.ay*dt
  d.range-=dt*(d.closing+d.az*dt*.5);d.closing+=d.az*dt
  if(guard&&d.range<4){
    if(d.closing>.26)call('dockSpeed',s.phase+'-speed')
    if(offset>.55)call('dockOffset',s.phase+'-offset')
  }
  if(d.range<=0){
    if(offset>.18||Math.hypot(d.dx,d.dy)>.12)return 'Docking probe missed the drogue'
    if(d.closing>contactLimit)return 'Docking impact exceeded 0.25 m/s'
    d.range=0
    d.contactAge=0
    s.stats.dockRate=d.closing
    d.closing=0
  }
  if(d.range>58||offset>18)return 'Lost the docking corridor'
  return ''
}
