import {MOON_G} from './dynamics.ts'
import {clamp,DEG} from './math.ts'
import {mass} from './locomotion.ts'

/**
 * One event per participating sole in the Eagle site frame. touch is
 * absolute s.age at first contact with the undisturbed bed. Print.time
 * is the time the boot finishes setting down. Launches occur at lift-off.
 * Existing saves may have only Print.impact.
 */
export type BootContact={
  kind:'step'|'launch'|'landing'|'placement'|'scuff'
  touch:number
  /** Horizontal approach velocity (m/s), positive inward speed (m/s). */
  vx:number
  vz:number
  down:number
  /** X/Z travel from contact to rest (m), estimated sinkage (m). */
  dx:number
  dz:number
  sink:number
  /** Static share (N) and impulses above static support (N s). */
  load:number
  normalImpulse:number
  shearImpulse:number
  /** Upper bound on work transferred by this boot (J). */
  work:number
}

// SP-214, figs 4-2,4-3 and soil mechanics discussion. Dynamic contact
// begins where the descending lug reaches the nominal half-inch loose
// layer. Residual depression below it depends on pressure and footprint.
export const looseDepth=.0127
export const bootArea=65*.0254**2
const pound=4.4482216152605
export const suitedWeight=64*pound
export const retroWeight=8.7*pound
export const seismicWeight=18.7*pound
const soleMass=mass.tibia+mass.calcn+mass.talus+mass.toes+1.2
const friction=Math.tan(42*DEG)
const cohesion=520

// Connolly & Carrier (2023), LPSC, NTRS 20220018853. Average nonlinear
// Winkler fit q=163*d^1.86 with q in Pa and d in mm. The shallow layer
// model is intended for boot pressures, and excludes deep excavation.
const exponent=1.86
export const depression=(force:number)=>Math.pow(force/(163*bootArea),1/exponent)*.001

type Kind=BootContact['kind']
type XY={x:number,z:number}
export type Crossing=XY&{touch:number,vx:number,vz:number,down:number}
type Sample=XY&{height:number,time:number}
export type Trace={prev?:Sample,last?:Sample,entry?:Crossing}

/** Locate the descending crossing from three consecutive positions,
 * including unequal physics timesteps. A linear first segment also
 * allows a just-restored swing to meet the bed. */
export function trace(t:Trace,p:XY,height:number,time:number){
  const {prev,last:a}=t
  if(!a||time<=a.time){t.last={x:p.x,z:p.z,height,time};return}
  if(a.height>=looseDepth&&height<looseDepth){
    const dt=time-a.time,r=prev?(a.time-prev.time)/dt:0
    const curvature=(key:'x'|'z'|'height',b:number)=>prev&&r>0?((b-a[key])-(a[key]-prev[key])/r)/(1+r):0
    const c=curvature('height',height),b=height-a.height-c
    const excess=a.height-looseDepth
    const speed=Math.sqrt(Math.max(0,b*b-4*c*excess))
    const u=excess>1e-9?clamp(2*excess/(speed-b)):0
    const x=p.x-a.x,z=p.z-a.z,ax=curvature('x',p.x),az=curvature('z',p.z)
    t.entry={touch:a.time+u*dt,down:speed/dt,
      x:a.x+u*(x+ax*(u-1)),z:a.z+u*(z+az*(u-1)),
      vx:(x+ax*(2*u-1))/dt,vz:(z+az*(2*u-1))/dt}
  }
  const sample=prev??{x:0,z:0,height:0,time:0}
  sample.x=p.x;sample.z=p.z;sample.height=height;sample.time=time
  t.prev=a;t.last=sample
}

/**
 * Momentum and work upper bounds. A short passive step arrests the
 * shank, foot and an assumed 1.2 kg of pressure garment. Following a
 * flight, the rest of the mass also needs an impulse to stop its fall.
 * Share that body impulse over the soles actually supporting the suit.
 */
function contact(kind:Kind,touch:number,vx:number,vz:number,down:number,dx:number,dz:number,
    load:number,normalImpulse:number,duration:number):BootContact{
  // An average extra force over the compliant stance. Soft boots and
  // flexing joints lengthen this well beyond a single simulation tick.
  const dt=clamp(duration,.065,.26)
  const force=load+normalImpulse/dt
  // A deliberate scrape loads the front of the boot. Approximate
  // the engaged part of the toe as 120 by 45 mm (dust-evidence.md).
  const area=kind==='scuff'?.12*.045:bootArea
  const sink=depression(force*(bootArea/area))
  const speed=Math.hypot(vx,vz),run=Math.hypot(dx,dz)
  // Mohr-Coulomb bound for fully mobilised soil. A stationary contact
  // has neither slip nor scrape work, even under a heavy load.
  const traction=cohesion*area+friction*force
  const shearImpulse=run>1e-6?Math.min(soleMass*speed,traction*dt):0
  const scrape=Math.min(.5*shearImpulse*speed,traction*run)
  const compression=force*sink/(1+exponent)
  return {kind,touch,vx,vz,down,dx,dz,sink,load,normalImpulse,shearImpulse,work:compression+scrape}
}

export function touchdown(goal:XY,time:number,entry:Crossing|undefined,share=1,extra=0,flight=0,kind:Kind='step'){
  const load=(suitedWeight+extra)*clamp(share)
  // A pre-solver checkpoint can be inside the last 13 mm of an already
  // planted step. Do not synthesize horizontal speed in this case.
  if(!entry)return contact('placement',time,0,0,0,0,0,load,0,0)
  const {vx,vz,down,touch}=entry
  const arrest=Math.max(0,load/MOON_G-soleMass)*MOON_G*flight*.5
  const impulse=soleMass*down+arrest
  return contact(kind,touch,vx,vz,down,goal.x-entry.x,goal.z-entry.z,load,impulse,
    Math.max(time-touch,.45*flight))
}

export function pushOff(time:number,feet:number,speed:number,preload:number){
  const load=suitedWeight/feet
  return contact('launch',time,0,0,0,0,0,load,load*speed/MOON_G,preload)
}

export function jumpLanding(time:number,h:number,vx:number,vz:number,down:number){
  // Solve the final range in reverse, retaining fractional time on the
  // last gravity tick. Down is positive into the local terrain plane.
  const delay=(height:number)=>{
    const rise=Math.max(0,height-h)
    return 2*rise/Math.max(.01,down+Math.sqrt(Math.max(0,down*down-2*MOON_G*rise)))
  }
  const t0=delay(looseDepth),t1=delay(0),v=Math.max(0,down-MOON_G*t0)
  const load=suitedWeight*.5
  return contact('landing',time-t0,vx,vz,v,vx*(t0-t1),vz*(t0-t1),load,load*v/MOON_G,.206)
}

/** For scripted hand-work, use the derivative of the actual sole spline
 * at the bed, in seconds and metres. */
export function plannedContact(from:XY,to:XY,lift:number,duration:number,time:number,extra=0){
  const u=1-Math.asin(Math.sqrt(clamp(looseDepth/lift)))/Math.PI
  const rem=(1-u)**2*(1+2*u),rate=6*u*(1-u)/duration
  const dx=to.x-from.x,dz=to.z-from.z
  const down=-Math.PI*lift*Math.sin(2*Math.PI*u)/duration
  return touchdown(to,time,{touch:time-(1-u)*duration,down,vx:dx*rate,vz:dz*rate,
    x:to.x-dx*rem,z:to.z-dz*rem},1,extra)
}

/** Ease from the landing pad over its rim. Model the small lateral
 * outward arc used by the commander. Tilt and strut travel enter the
 * render pose separately, so this estimate uses the nominal pad centre. */
export function padStep(to:XY,k:number,time:number,duration:number,pilot=false,sink=.019){
  const height=.163-sink,lift=pilot ? .184 : k>0 ? .125 : .114
  const tip=lift-.127*(pilot ? .149 : .111)
  let lo=.5,hi=1
  for(let j=0;j<20;j++){
    const u=(lo+hi)*.5,v=u*u*(3-2*u)
    if(height*(1-v)+tip*Math.sin(Math.PI*v)>looseDepth)lo=u
    else hi=u
  }
  const u=.5*(lo+hi),v=u*u*(3-2*u),rate=6*u*(1-u)/duration
  const lateral=pilot?0:.086*k
  const dx=to.x-4.478,dz=to.z-.173*k,c=Math.PI*Math.cos(Math.PI*v)
  return touchdown(to,time,{touch:time-(1-u)*duration,down:(height-tip*c)*rate,
    x:to.x-dx*(1-v),z:to.z-dz*(1-v)+lateral*Math.sin(Math.PI*v),
    vx:dx*rate,vz:(dz+lateral*c)*rate},.5,0,0,'placement')
}
