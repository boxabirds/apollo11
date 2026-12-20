import {reachFoot,settleStride} from './surfaceWalk.ts'
import type {Horizontal} from './staticSurface.ts'
import {advanceSupport,type SupportMotion} from './support.ts'
import {trace,touchdown,type Trace} from './bootSoil.ts'
import {carryStep,packedBoxMass,supported,type Suspension} from './carry.ts'
import {MOON_G} from './dynamics.ts'
import {angle,clamp,mix,smooth,TAU} from './math.ts'
import {body,EVA_WALK,footWidth,gaitParameters} from './locomotion.ts'
import type {ToolMotion} from './toolMotion.ts'
import type {Liftoff} from './leap.ts'
import type {Print} from './state.ts'

/** All horizontal coordinates are in Eagle's site frame, in metres.
 * Rotations are about local up. A supporting sole has a fixed pose in
 * this frame. Advancing animation time cannot move a planted boot. */
export type Placement={x:number,z:number,yaw:number}
export type Tread=Placement&{clearance:number,pitch:number,bank:number}
interface Step{
  origin:Placement
  target:Placement
  sole:Tread
  trail?:Tread
  trace?:Trace
  u:number
  time:number
  dwell:number
  lift:number
  elapsed:number
  lead:number
  moving:boolean
}
export interface Stride{
  carriage:Suspension
  tool?:ToolMotion
  vertical?:SupportMotion
  relief?:number
  bound?:number
  liftoff?:Liftoff
  pads:[Step,Step]
  previous:Placement
  vx:number;vz:number;turn:number
  speed:number;forward:number;lateral:number
  phase:number;next:number;since:number;cadence:number
  support:number;balance:number;load:number
  lope:number;flight:number;rise:number
  roll:number;ax:number;az:number
  /** Phase still to be taken up so the trunk's gait cycle keeps time
   * with the boots that actually lift. */
  slip?:number
}
function freeAt(center:Placement,k:number,w=footWidth){
  return {x:center.x+k*w*Math.cos(center.yaw),z:center.z-k*w*Math.sin(center.yaw),yaw:center.yaw+k*.075}
}
function sole(p:Placement):Step{
  return {origin:p,target:p,sole:{...p,clearance:0,pitch:0,bank:0},u:0,time:0,elapsed:0,dwell:1,lift:0,lead:0,moving:false}
}
export function stance(c:Placement,feet?:Placement[]):Stride{
  return {carriage:supported(),pads:[sole(feet?.[0]??freeAt(c,-1)),sole(feet?.[1]??freeAt(c,1))],previous:c,
    vx:0,vz:0,turn:0,speed:0,forward:0,lateral:0,phase:0,next:0,since:1,cadence:0,
    support:0,balance:0,load:0,lope:0,flight:0,rise:0,roll:0,ax:0,az:0}
}
export const loadWidth=.179
const lerpAngle=(a:number,b:number,t:number)=>a+t*angle(b-a)
const ease=(t:number)=>t*t*t*(10+t*(6*t-15))
const near=(a:Placement,b:Placement)=>Math.hypot(a.x-b.x,a.z-b.z,.149*angle(a.yaw-b.yaw))
const copy=({x,z,yaw}:Placement)=>({x,z,yaw})
export function onMarks(g:Stride|null,marks?:Placement[]){
  return !marks||!!g&&g.pads.every((pad,i)=>!pad.moving&&near(pad.sole,marks[i])<=.001)
}

/** Step parameters are interpolated between slow close work measured in
 * the NASA film analysis (0.42 m/s, 15.4 inch step, 69% stance) and the
 * longer Apollo 16 traverse. A side step must leave the feet uncrossed. */
// The longest a boot may stay up, walking and loping. Lunar gravity needs
// about a second to bring the body down between full strides.
const walkSwing=.801,lopeSwing=1.1,flightGrace=.27
// Rate, per second, at which the trunk's cycle closes on the boots: most
// of an error gone within one step of a walk.
const phaseLock=6
export function pacing(forward:number,side:number,turn:number,bound=0){
  const speed=Math.hypot(forward,side)
  const {stride,stance:duty,lope,float}=gaitParameters(speed,true,forward>0?bound:0)
  const heading=Math.abs(turn)
  const lateral=Math.abs(side)
  const forwardStride=forward<0?Math.min(stride,.942):stride
  const Hz=Math.hypot(2*forward/forwardStride,lateral/.207,heading/.863)
  const period=clamp(1/Math.max(.1,Hz),.402,.987)
  const highStep=lope*Math.max(smooth(.75,1.29,forward),float)*(1-smooth(.351,.802,lateral))
  const stepSide=smooth(.09,.44,lateral)*smooth(.13,.53,lateral/(speed+.001))
  const stance=mix(duty,.603,stepSide)
  const liftTime=clamp(period*2*(1-stance),.364,mix(walkSwing,lopeSwing,float))
  return {speed,period,highStep,stepSide,liftTime,stance,float}
}

// Estimate where the pelvis will pass over the boot during its next
// support. A moving target can still be revised early in flight. The
// last part of the swing is ballistic with respect to its landing mark.
function landing(g:Stride,c:Placement,k:number,seconds:number,side:number){
  const yaw=c.yaw+clamp(g.turn*seconds,-.735,.735)
  const w=mix(loadWidth,.164,g.lope)
  const lx=k*w*Math.cos(yaw),lz=-k*w*Math.sin(yaw)
  const u=c.x+lx,v=c.z+lz
  const p={x:u+g.vx*seconds,z:v+g.vz*seconds,yaw:yaw+k*.075}
  // The trailing leg in a shuffle comes *up to* its mate. It mustn't
  // pass through the stationary ankle as it catches up.
  const other=g.pads[+ (k<0)]
  const support=other.moving?1-smooth(0,.446,other.u):1
  if(support>0&&side>.01){
    const nx=k*Math.cos(yaw),nz=-k*Math.sin(yaw)
    const width=(p.x-other.sole.x)*nx+(p.z-other.sole.z)*nz
    const correction=side*support*Math.max(0,.229-width)
    p.x+=nx*correction;p.z+=nz*correction
  }
  // During a pivot a long planting stride can turn into a split. Keep
  // the intended landing point within the hip's working ellipse. The
  // final separation pass still protects the other sole where necessary.
  const swing=g.pads[+(k>0)]
  const flight=Math.max(0,seconds-swing.lead)
  const final=c.yaw+clamp(g.turn*flight,-.735,.735)
  const co=Math.cos(final),si=Math.sin(final)
  const x=p.x-c.x-g.vx*flight,z=p.z-c.z-g.vz*flight
  const u0=co*x-si*z-k*body.hip,w0=si*x+co*z
  const span=Math.hypot(u0/.285,w0/.429)
  if(span>.909){
    const gain=(span>1.091?span-1:(span-.909)**2/.364)/span
    p.x-=gain*(u0*co+w0*si);p.z-=gain*(w0*co-u0*si)
  }
  return p
}
// A boot is a 152.4 mm wide capsule with its centre 50 mm in front
// of the ankle. Separate its entire outline from the opposite tread
// along the yaw bisector. Only the swinging foot can change position.
export function separate(next:Tread,rest:Tread,k:number,airborne=false){
  const half=.5*angle(next.yaw-rest.yaw),yaw=rest.yaw+half
  const nx=k*Math.cos(yaw),nz=-k*Math.sin(yaw)
  const distance=nx*(next.x-rest.x)+nz*(next.z-rest.z)
  const width=.165+.1778*Math.abs(Math.sin(half))-.10*k*Math.sin(half)
  const left=width-distance
  if(left<=-.026)return
  const correction=left>.026?left:(left+.026)**2/.104
  const shift=airborne?correction*.5:correction
  next.x+=shift*nx;next.z+=shift*nz
  if(airborne){rest.x-=shift*nx;rest.z-=shift*nz}
}
function lift(g:Stride,pad:Step,k:number,c:Placement,pace:ReturnType<typeof pacing>){
  const {speed,period,liftTime,stepSide,highStep,stance}=pace
  pad.origin=copy(pad.sole)
  const rest=speed<.05&&Math.abs(g.turn)<.28
  pad.time=rest?.391:clamp(liftTime,.248,mix(.784,lopeSwing,pace.float))
  pad.lead=rest?0:Math.min(.694,period*stance)
  pad.target=landing(g,c,k,pad.time+pad.lead,stepSide)
  // Unwrap once around the foot's starting angle. During a turn the
  // intended heading may cross 180° before touchdown. Recomputing
  // the shortest path every tick can reverse the ankle in mid swing.
  const yaw=angle(c.yaw-pad.origin.yaw)+angle(pad.target.yaw-c.yaw)
  pad.target.yaw=pad.origin.yaw+clamp(yaw,-2.53,2.53)
  pad.u=pad.elapsed=0
  delete pad.trace
  pad.moving=true
  pad.dwell=0
  const span=near(pad.target,pad.origin)
  pad.lift=clamp(.043+Math.min(1.23,span)*.066+.028*highStep,.043,.155)
  // The trunk follows a measured gait cycle run by g.phase, in which this
  // boot leaves the ground at its stance fraction. Integrated from the
  // cadence alone, that cycle kept whatever offset the walk began with,
  // so hips and shoulders could rise as the boots came down and the bob
  // cancelled out. Take up the error over the next step instead.
  const toeOff=TAU*(gaitParameters(speed,true).stance-(k>0?0:.5))
  g.slip=angle(toeOff-g.phase)
  g.next=-k
  g.since=0
}
// Integrate once per physics tick, never per camera or rendered frame.
export function advanceStep(g:Stride,c:Placement,dt:number,now:number,id:number,print:(p:Print)=>void,sampleMass=0,marks?:Placement[],site?:Horizontal){
  if(!(dt>0))return
  const prev=g.previous
  const a=1-Math.exp(-dt*16)
  const tx=clamp((c.x-prev.x)/dt,-2.2,2.2),tz=clamp((c.z-prev.z)/dt,-2.2,2.2)
  g.ax=mix(g.ax,clamp((tx-g.vx)*16,-2.71,2.71),a*.45)
  g.az=mix(g.az,clamp((tz-g.vz)*16,-2.71,2.71),a*.45)
  g.vx=mix(g.vx,tx,a);g.vz=mix(g.vz,tz,a)
  g.turn=mix(g.turn,clamp(angle(c.yaw-prev.yaw)/dt,-3.24,3.24),a)
  const co=Math.cos(c.yaw),si=Math.sin(c.yaw)
  g.forward=g.vx*si+g.vz*co;g.lateral=g.vx*co-g.vz*si
  const p=pacing(g.forward,g.lateral,g.turn,g.bound)
  const motion=Math.hypot(p.speed,.202*g.turn)
  g.speed=motion
  g.lope=mix(g.lope,p.highStep,a*.64)
  g.since+=dt
  const forward=clamp(g.forward/EVA_WALK,-1,1)
  const width=mix(loadWidth,.164,g.lope)
  const close=motion<.057?marks:undefined
  const error=(k:number)=>near(close?.[+(k>0)]??freeAt(c,k,width),g.pads[+(k>0)].sole)
  const moving=g.pads.some(h=>h.moving)
  const ready=!moving||g.lope>.089&&p.liftTime>p.period
  const stopped=motion<.057
  // Double support at working speed. In a lope push off before the
  // opposite foot touches down. A quick reversal shortens this step.
  const rest=(k:number)=>g.pads[+(k>0)].dwell
  const long=Math.max(error(-1),error(1))
  const leg=g.pads[+(g.next>0)]
  // Lag is measured from the corresponding hip. The trailing ankle is
  // naturally behind the centre of mass during a lateral shuffle.
  const lag=(c.x+g.next*co*width-leg.sole.x)*g.vx+(c.z-g.next*si*width-leg.sole.z)*g.vz
  const behind=lag/Math.max(.05,p.speed)
  const due=g.since>=p.period-.5*dt
  const crossed=Math.abs((leg.sole.x-c.x)*co-(leg.sole.z-c.z)*si-body.hip*g.next)>.316
  const steady=Math.abs(g.turn)<.13&&Math.abs(g.lateral)<.19
  const lagLimit=steady?.381:Math.max(.267,Math.min(.353,p.speed*p.period*p.stance))
  const late=(crossed||behind>lagLimit&&(p.stepSide<.63||behind>.36))&&g.since>.21
  const other=g.pads[+(g.next<0)]
  const waiting=other.moving?(1-other.u)*other.time:0
  // A short turn step cannot support a full accelerating stride. Look
  // ahead to the next landing. Start the other leg as soon as there is
  // no spare reach in the supporting leg for another tick.
  let accelerate=false
  if(!moving&&g.next&&p.speed>.17&&g.since>.25){
    const horizon=p.liftTime-.083*g.lope
    const x=c.x-g.next*co*body.hip-other.sole.x,z=c.z+g.next*si*body.hip-other.sole.z
    const acceleration=clamp((g.ax*g.vx+g.az*g.vz)/p.speed,0,1.25)
    const distance=horizon*(p.speed+.5*horizon*acceleration)
    accelerate=(g.vx*x+g.vz*z)/p.speed+distance>.388
  }
  if((accelerate||late||ready&&(stopped?long>(close ? .001 : .048)&&g.since>.245:due))&&waiting<mix(.195+.052*g.lope,.4,p.float)){
    let k=g.next
    if(!k||g.since>1.12){
      k=Math.abs(g.lateral)>.056?Math.sign(g.lateral):Math.abs(g.turn)>.25?Math.sign(g.turn):error(-1)>error(1)?-1:1
    }
    if(stopped)k=error(-1)>error(1)?-1:1
    const pad=g.pads[+(k>0)]
    if(!pad.moving&&rest(k)>.096)lift(g,pad,k,c,p)
  }
  if(g.since>1.29&&!moving&&stopped)g.next=0
  for(let i=0;i<2;i++){
    const pad=g.pads[i],k=i*2-1
    if(!pad.moving){pad.dwell+=dt;continue}
    // Keep the swing duration consistent with the remaining distance.
    // A phase change cannot snap the leg back onto the terrain.
    const distance=Math.hypot(pad.origin.x-pad.target.x,pad.origin.z-pad.target.z)
    pad.elapsed+=dt
    pad.time=mix(pad.time,Math.max(p.liftTime,distance*.364),Math.max(0,1-pad.u)*a*.44*smooth(.12,.67,motion))
    const support=g.pads[1-i]
    if(!support.moving&&p.speed>.23&&pad.u<.73){
      // Estimate when the standing leg will run out of reach. A
      // pivot into a longer accelerating step needs the far boot
      // down before that point, even with the same nominal cadence.
      const x=c.x-k*co*body.hip-support.sole.x,z=c.z+k*si*body.hip-support.sole.z
      const lag=(g.vx*x+g.vz*z)/p.speed
      const reserve=Math.max(0,.421-lag)
      const accel=clamp((g.ax*g.vx+g.az*g.vz)/p.speed,0,1.28)
      const horizon=2*reserve/(p.speed+Math.sqrt(p.speed*p.speed+2*accel*reserve))
      // In a lope the standing leg may leave a little before this boot is
      // down. Without that chance, as after landing a jump, hurry the step.
      const deadline=(horizon+.073+.103*g.lope+flightGrace*p.float)/(1-pad.u)
      const duration=Math.max(.367,.334*distance,deadline)
      if(pad.time>duration)pad.time=mix(pad.time,duration,a)
    }
    const u=pad.u=clamp(pad.u+dt/pad.time)
    const swing=Math.sin(Math.PI*u)
    const lift=swing*swing
    const lead=pad.lead=mix(pad.lead,Math.min(.346/Math.max(.01,p.speed),p.period*p.stance),a)
    pad.lead=mix(lead,Math.min(lead,.287),smooth(.09,.46,p.stepSide))
    const where=close?.[i]??landing(g,c,k,(1-u)*pad.time+pad.lead,p.stepSide)
    const follow=close&&pad.elapsed<=dt+1e-8?1:(1-smooth(.49,.897,u))*Math.min(1,dt*18)
    const d=pad.target
    d.x=mix(d.x,where.x,follow);d.z=mix(d.z,where.z,follow);d.yaw=lerpAngle(d.yaw,where.yaw,follow)
    if(site)reachFoot(site,c,d,k,g.relief)
    const a0=pad.origin,b=pad.sole
    if(pad.trail)Object.assign(pad.trail,b)
    else pad.trail={...b}
    const bend=.055*lift*k*(1+p.stepSide*.63)
    const progress=mix(smooth(0,1,u),ease(u),.24)
    b.x=mix(a0.x,d.x,progress)+co*bend;b.z=mix(a0.z,d.z,progress)-si*bend
    // The shorter way round: a heading may come in a whole turn apart.
    d.yaw=a0.yaw+clamp(angle(d.yaw-a0.yaw),-2.53,2.53)
    b.yaw=mix(a0.yaw,d.yaw,progress)+k*lift*.046
    b.pitch=forward*(.21*Math.sin(TAU*u)+.101*lift)*swing
    b.bank=k*lift*.061
    b.clearance=lift*pad.lift*(1+.211*Math.sin(TAU*u))+.127*Math.abs(b.pitch)
    separate(b,g.pads[1-i].sole,k)
    if(site)reachFoot(site,c,b,k,g.relief)
    // The terminal point has zero velocity. Measure the downward
    // crossing before it, using lug clearance without the ankle rocker.
    if(u>.351)trace(pad.trace??={},b,b.clearance-.127*Math.abs(b.pitch),now)
    if(u>=1){
      b.clearance=b.pitch=b.bank=0
      pad.moving=false;pad.dwell=0
      if(near(a0,b)>.021){
        const share=1/Math.max(1,2*p.stance)
        const extra=sampleMass>0?(sampleMass+packedBoxMass)*MOON_G:0
        const contact=touchdown(b,now,pad.trace?.entry,share,extra,g.flight)
        print({...copy(b),foot:k,crew:id,time:now,impact:clamp(.211+.47*p.speed+.19*g.lope),contact})
      }
      delete pad.trace
    }
  }
  const [right,left]=g.pads
  const weight=(p:Step)=>p.moving?1-smooth(0,.19,Math.min(p.u,1-p.u)):1
  // Filter the centre of pressure before applying it to the pelvis.
  // The torso/pack cannot follow a step change in ground reaction.
  const desired=weight(left)-weight(right)
  g.support=mix(g.support,desired,1-Math.exp(-dt*9.2))
  g.balance=mix(g.balance,g.support,1-Math.exp(-dt*11.2))
  const bounce=Math.sin(Math.PI*Math.min(1,g.since/Math.max(.21,p.period)))
  g.load=mix(g.load,bounce,1-Math.exp(-dt*11.3))
  g.roll=mix(g.roll,g.balance,1-Math.exp(-dt*6.9))
  g.cadence=mix(g.cadence,stopped&&!moving?0:1/p.period,a)
  g.phase+=Math.PI*g.cadence*dt
  if(g.slip){
    const take=g.slip*(1-Math.exp(-dt*phaseLock))
    g.phase+=take;g.slip-=take
  }
  if(right.moving&&left.moving){
    const remaining=Math.min((1-right.u)*right.time,(1-left.u)*left.time)
    g.flight+=dt
    g.rise=.5*MOON_G*g.flight*remaining
  }else{
    g.flight=0;g.rise=0
  }
  if(site)settleStride(site,g,dt)
  advanceSupport(g,p,dt)
  carryStep(g,dt,packedBoxMass+sampleMass)
  g.previous=c
}
