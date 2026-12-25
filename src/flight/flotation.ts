import {angle,clamp,DEG,G0,interpolate,mix,smooth} from './math.ts'
import {cg} from '../data/cmHull.ts'
import {seaDensity,approachSupport,passage,immersion,waterReaction,firstContact,type Crossing} from './hull.ts'
import {attitudeOf,type Hang} from './hang.ts'
import {type Chute,carriedChute,chuteStep,initialChute,riserHeight,riserOffset} from './cluster.ts'
import {LB} from './transfer.ts'
import {lee,pacific,windSpeed} from './sea.ts'
import {flyingRate,recoveryRate,recoveryTime} from './recoveryForce.ts'

// Body axes in the renderer are +Y to the apex and +Z through the side
// hatch. The flight report gives X relative to station 1000 and Z away
// from the hatch. Heights are referred to the centre of mass in the water.
export {seaDensity}
export const landingMass=10873*LB
export {cg}
// The mains "held the command module at 27.5 degrees" (Smithsonian, Parachute, Main,
// Apollo 11, A19700201000). TN D-7081, figure 5, takes 30 as nominal at the water.
export const toePitch=27.5*DEG
const inertia=4670*1.355818
const displace=landingMass/seaDensity
export const recoveryYaw=Math.atan2(lee.z,-lee.x)
export const bagRadius=[.5461,.5461,.4318] as const
export const bagAzimuth=[-Math.PI/2,Math.PI/2,Math.PI] as const
const sizes=bagRadius.map(r=>4*Math.PI*r**3/3)
export const inAirHeight=approachSupport

// Pitch stability moments, read from the shape of figure 7, NASA
// TN D-7081. The plot is for a 9000 lb model, not flight data. Scale
// the righting arm by landing mass. The two zeros on positive slopes
// correspond to Stable I and II. Allow overshoot in either direction.
const theta=[-30,0,6,12,20,30,40,50,60,70,80,90,100,110,116,125,132,140,148,153,160,177,210]
const torque=[-6.7,-3.8,0,2.8,4.65,5.54,5.46,4.88,3.84,2.41,.32,-1.6,-3.18,-4.16,-4.29,-3.95,-3.89,-2.51,-.78,.15,1.67,4.95,9.4]
export const rightingMoment=(rad:number)=>-interpolate(rad/DEG,theta,torque)*1355.818*(10873/9000)

// Approximate the water-excluding volume between the outer mould line
// and the pressure vessel (the heat shield leaks). For each tilt, bisect
// the free surface and sum submerged circular segments, one per station.
// Do this once per session. Sub-grid effects of the flooded bays and
// appendages are lumped into the displacement and added-mass estimates.
const hullY=[-.321,-.296,-.22,-.133,-.018,.052,.122,.2,.5,1,1.5,2,2.445,2.91]
const shell=[.01,.48,.97,1.35,1.74,1.907,1.947,1.953,1.859,1.583,1.307,1.03,.783,.448]
const inner=[0,0,0,.14,.82,1.07,1.246,1.41,1.572,1.44,1.15,.895,.474,.397]
const waterline:number[]=[],waterplane:number[]=[]
function hydrostatics(){
  const n=168,dy=3.231/n
  const stations=Array.from({length:n},(_,j)=>{
    const y=-.321+(j+.5)*dy
    return {y:y-cg.y,r:interpolate(y,hullY,shell),p:interpolate(y,hullY,inner)}
  })
  function area(x:number,r:number){
    if(x<=-r)return 0
    if(x>=r)return Math.PI*r*r
    return r*r*Math.acos(-x/r)+x*Math.sqrt(r*r-x*x)
  }
  for(let a=0;a<=180;a+=2){
    const c=Math.cos(a*DEG),k=1/Math.max(1e-5,Math.sin(a*DEG))
    function volume(h:number){
      let v=0
      for(const {y,r,p} of stations){
        const cut=(h-c*y)*k+cg.z
        v+=mix(area(cut,p),area(cut,r),.46)
      }
      return dy*v
    }
    let lo=-2,hi=2
    for(let i=0;i<15;i++){
      const mid=(lo+hi)/2
      if(volume(mid)<displace)lo=mid
      else hi=mid
    }
    waterline.push(-hi)
    waterplane.push((volume(hi+.051)-volume(hi-.051))/.102)
  }
}
export function hullAt(angle:number){
  if(!waterline.length)hydrostatics()
  const j=clamp(Math.abs(angle)/(2*DEG),0,90),i=Math.min(89,Math.floor(j))
  const read=(a:number[])=>mix(a[i],a[i+1],j-i)
  return {height:read(waterline),area:read(waterplane)}
}

export function recoveryState(){
  return {
    cuts:[] as Crossing[],mains:[] as Chute[],tension:0,pull:0,tug:0,elapsed:0,seconds:0,clock:0,x:0,z:0,impactX:0,impactZ:0,y:0,sink:0,surge:0,sway:0,wave:0,
    pitch:toePitch,spin:0,roll:0,rollRate:0,yaw:recoveryYaw,twist:0,
    released:-1,detachPitch:0,detachHeight:0,detachX:0,detachZ:0,
    inverted:false,stableAt:-1,stableTime:-1,marker:-1,pumpAt:-1,
    air:0,pressure:0,filled:0,loads:0,amps:0
  }
}
export type RecoveryState=ReturnType<typeof recoveryState>

export function contact(sink:number,seconds:number,pitch=toePitch,x=0,z=0,time=0,hang?:Hang){
  const s=recoveryState()
  s.seconds=seconds
  s.x=s.impactX=x;s.z=s.impactZ=z
  const surface=pacific().surface(x,z,seconds)
  s.wave=surface.h
  s.surge=windSpeed
  s.sink=-sink
  s.pitch=pitch
  if(hang){
    // The swing goes on in the water: attitude, turning and drift as they were.
    const a=attitudeOf(hang)
    s.pitch=a.pitch;s.roll=a.roll;s.yaw=a.yaw;s.spin=a.spin;s.rollRate=a.rollRate
    s.twist=a.yawRate-yawing(s)
    const vx=windSpeed*lee.x+hang.air[0]+hang.vx,vz=windSpeed*lee.z+hang.air[2]+hang.vz
    s.surge=vx*lee.x+vz*lee.z;s.sway=vx*lee.z-vz*lee.x
    s.x=s.impactX=x+hang.x;s.z=s.impactZ=z+hang.z
    const under=pacific().surface(s.x,s.z,seconds)
    s.wave=under.h
    Object.assign(surface,under)
  }
  s.y=s.wave+firstContact(immersion(passage(s,surface,0,0)))
  s.cuts.push(passage(s,surface,0,0))
  const {anchor:a,velocity}=riserState(s)
  if(hang?.main){
    const vx=windSpeed*lee.x+hang.air[0],vz=windSpeed*lee.z+hang.air[2]
    s.mains=hang.chutes.map(c=>carriedChute({x:s.x+c.x,y:s.y+c.y,z:s.z+c.z},{x:vx+c.vx,y:c.vy-sink,z:vz+c.vz},a,velocity,c.tension))
  }else s.mains=[0,1,2].map(i=>initialChute(i,a.x,a.y,a.z,sink,time))
  return s
}
export function cutMains(s:RecoveryState){
  if(s.released>=0)return
  s.detachPitch=s.pitch;s.detachHeight=s.y;s.detachX=s.x;s.detachZ=s.z
  s.released=s.elapsed
  s.tension=s.pull=s.tug=0
  for(const p of s.mains)p.tension=0
}
export function riserState(b:RecoveryState){
  // The same Y X Z Y body transform as the flight view. x is the
  // downwind offset. Its derivative wrt pitch is y and dy/dpitch=-x.
  const h=riserHeight-cg.y,s=riserOffset-cg.z
  const x=h*Math.sin(b.pitch)-s*Math.cos(b.pitch)
  const y=h*Math.cos(b.pitch)+s*Math.sin(b.pitch)
  const yaw=b.yaw,c=Math.cos(yaw),k=Math.sin(yaw),r=Math.cos(b.roll),w=Math.sin(b.roll)
  const anchor={x:b.x-c*x+k*y*w,y:b.y+r*y,z:b.z+k*x+c*y*w}
  const arm={x:-c*y-k*x*w,y:-r*x,z:k*y-c*x*w}
  const velocity={x:lee.x*b.surge+lee.z*b.sway+arm.x*b.spin+k*y*r*b.rollRate,
    y:b.sink+arm.y*b.spin-y*w*b.rollRate,z:lee.z*b.surge-lee.x*b.sway+arm.z*b.spin+c*y*r*b.rollRate}
  return {anchor,arm,velocity}
}
const twistDecay=1.2 // 1/s
const yawing=(b:{roll:number,spin:number,yaw:number})=>.096*b.roll+.072*b.spin-.086*angle(b.yaw-recoveryYaw)
function loadCluster(b:RecoveryState,dt:number){
  const {anchor,arm,velocity}=riserState(b)
  let pull=0,lift=0,tug=0,tension=0
  const {elapsed:t,released}=b
  if(!b.mains)b.mains=[]
  for(const p of b.mains){
    if(p.landed>=0&&t-p.landed>24&&released>=0)continue
    const water=p.y>7?b.wave:pacific().sample(p.x,p.z,b.seconds,99).h
    const f=chuteStep(p,anchor,velocity,released>=0,t,dt,water)
    pull+=lee.x*f.x+lee.z*f.z
    lift+=f.y
    tug+=arm.x*f.x+arm.y*f.y+arm.z*f.z
    tension+=p.tension
  }
  b.pull=pull;b.tug=tug;b.tension=tension
  return {pull,lift,tug}
}
// Part of a sphere's volume below a plane through the local surface.
export function submerged(center:number,radius:number){
  const d=clamp(-center/Math.max(.001,radius),-1,1)
  return .5+.25*d*(3-d*d)
}
const fractionAt=(level:number,i:number)=>clamp(level*(i===2?.717:1.07))
export function bagFill(b:RecoveryState,i:number){
  // Two full and one partially inflated on recovery. The distribution
  // is an estimate from Swim 2's report and the post-flight photographs.
  return fractionAt(b.filled,i)
}
export function bagState(b:RecoveryState,i:number){
  const fraction=bagFill(b,i),r=bagRadius[i]*Math.cbrt(fraction)
  const a=bagAzimuth[i],rho=.68+1.01*r
  const x=rho*Math.sin(a),z=rho*Math.cos(a)-(i===2?0:.15*r)
  const y=2.369+.657*r
  const head=b.wave-b.y-(y-cg.y)*Math.cos(b.pitch)-(z-cg.z)*Math.sin(b.pitch)
  const wet=submerged(-head,r)
  return {fraction,r,x,y,z,head,wet,volume:fraction*sizes[i]}
}
const ft3=.3048**3,atm=101300,psig=6894.757
function gasAt(level:number,outside:number){
  const film=1250+19000*smooth(.849,1.016,level)
  const volume=2*sizes[0]*fractionAt(level,0)+sizes[2]*fractionAt(level,2)
  return volume*(outside+film)/atm
}
export function inflate(b:RecoveryState,dt:number,bus:number){
  // Isothermal gas balance. Inlet flow is specified at ambient conditions.
  // Compression from submersion and bladder tension reduces displacement.
  const head=(2*Math.max(0,bagState(b,0).head)+Math.max(0,bagState(b,2).head))/3
  const outside=atm+seaDensity*G0*head
  const pressure=outside+1250+19000*smooth(.849,1.016,b.filled)
  const psi=(pressure-atm)/psig
  // Two positive displacement pumps, each 5 ft³/min at 10 psig and
  // 28 V. Estimate slip and power from the compressed air work.
  const flow=2*5*ft3/60*clamp(bus/28)*clamp(1+.023*(10-psi),.7,1.23)
  const pumping=bus>=1&&b.filled<1
  b.amps=pumping?(172+atm*flow*Math.log(pressure/atm)/.452)/bus:0
  if(pumping)b.air+=flow*dt
  const maximum=gasAt(1,outside)
  if(b.air>=maximum){b.air=maximum;b.filled=1}
  else{
    let lo=0,hi=1
    for(let j=0;j<18;j++){
      const mid=(lo+hi)/2
      if(gasAt(mid,outside)<b.air)lo=mid
      else hi=mid
    }
    b.filled=b.air?(lo+hi)*.5:0
  }
  b.pressure=outside+1250+19000*smooth(.849,1.016,b.filled)-atm
}

// The assisted director compresses just the post-landing checklist, the
// pumping time and the wait for the swimmers. Give waves and parachutes their own continuous clock.
// At 1×, all three clocks advance together.
export function clockRatio(b:RecoveryState,assist:boolean){
  if(!assist||b.released<0)return 1
  return Math.min(checklistRate(b),flyingRate(recoveryTime(b)))
}
function checklistRate(b:RecoveryState){
  if(b.stableAt>=0)return recoveryRate(b)
  if(!b.inverted)return 1
  if(b.pumpAt<0)return 1+32*smooth(6.8,10.1,b.elapsed)*(1-smooth(150,165,b.clock))
  return 1+26*smooth(0,1.8,b.elapsed-b.pumpAt)*smooth(77,109,b.pitch/DEG)*(1-.921*smooth(.605,.881,b.filled))
}
// The crew let go of the parachutes after the rollover (mission report 4.20).
export const crewRelease=7.1
export function flotationStep(b:RecoveryState,dt:number,automatic:boolean,assist:boolean,bus:number){
  const hz=b.elapsed<3?120:60
  if(dt>1/hz+1e-9){
    const n=Math.ceil(dt*hz-1e-10)
    for(let i=0;i<n;i++)flotationStep(b,dt/n,automatic,assist,bus)
    return
  }
  const t=b.elapsed+=dt
  const step=dt*clockRatio(b,assist)
  b.clock+=step
  b.seconds+=dt
  const swell=b.cuts?.at(-1)??pacific().surface(b.x,b.z,b.seconds-dt)
  const along=swell.sx*lee.x+swell.sz*lee.z
  const across=swell.sx*lee.z-swell.sz*lee.x
  const surface=Math.atan(along)
  const seaPitch=b.pitch+surface
  const {area,height}=hullAt(seaPitch)
  // A twist left over from the descent dies out in the water (estimate).
  if(b.twist)b.twist*=Math.exp(-dt*twistDecay)
  const yawRate=yawing(b)+(b.twist??0)
  const cut=immersion(passage(b,swell,yawRate,0))
  const depth=Math.max(0,firstContact(cut)+cut.level)
  const reaction=waterReaction(cut)
  const wet=smooth(0,.61,depth)*smooth(0,.4,t)
  // Crew reaction and checklist time is an estimate. A player can
  // always release from first contact, independently of the attitude.
  if(automatic&&t>=crewRelease)cutMains(b)
  if(b.pitch>97*DEG)b.inverted=true
  if(b.released>=0&&t>6&&b.marker<0)b.marker=b.clock
  if(automatic&&b.inverted&&b.clock>=160&&b.pumpAt<0)b.pumpAt=t
  if(b.pumpAt>=0)inflate(b,step,b.stableAt<0?bus:0)
  else b.amps=0
  const cluster=loadCluster(b,dt)
  let lift=0,torque=0
  for(let i=0;i<3&&b.filled>0;i++){
    const {fraction,r,y,z}=bagState(b,i)
    const axial=y-cg.y,side=z-cg.z
    const elevation=axial*Math.cos(seaPitch)+side*Math.sin(seaPitch)
    const lever=axial*Math.sin(seaPitch)-side*Math.cos(seaPitch)
    const displaced=fraction*sizes[i]*submerged(elevation+b.y-swell.h,r)
    lift+=displaced*seaDensity*G0
    torque-=lever*displaced*seaDensity*G0
  }
  // Wet-panel momentum flux is separate from added mass, hydrostatic
  // support and the damping of slower heave. Use the same panel loads
  // below for the crosswind, surge and pitching equations.
  const v=b.sink-swell.vy
  const mass=landingMass*(1+.391*wet)
  const heave=clamp(height+swell.h-b.y,-1.2,.86)
  const fractionWet=clamp(1+area*heave/displace,0,2.3)
  const slam=reaction.fy
  const normal=fractionWet*landingMass*G0+lift+slam-20810*v*smooth(0,.529,t)
  b.loads=Math.max(0,normal/(landingMass*G0))
  b.sink+=(normal+cluster.lift-landingMass*G0)*dt/mass
  b.y+=dt*b.sink
  // Wind catches the cluster as horizontal speed is lost. Water drag
  // acts below the centre of mass. Release removes the riser torque.
  const flow=lee.x*swell.vx+lee.z*swell.vz
  const cross=lee.z*swell.vx-lee.x*swell.vz
  const rel=b.surge-flow
  const drag=reaction.fx*lee.x+reaction.fz*lee.z
  const wind=Math.max(0,windSpeed-b.surge)
  const {pull,tug}=cluster
  b.surge+=(drag+.5*1.173*3.4*wind*wind+pull-3191*rel*wet)*dt/mass
  b.sway+=((reaction.fx*lee.z-reaction.fz*lee.x)/mass+(cross-b.sway)*1.1)*dt
  b.x+=dt*(b.surge*lee.x+b.sway*lee.z)
  b.z+=dt*(b.surge*lee.z-b.sway*lee.x)
  const right=rightingMoment(seaPitch)
  const impulse=reaction.torque
  const damping=7830+2946*Math.abs(b.spin)
  // Effective moment is reduced by the compensating shift of the
  // waterline and the compliant strap geometry. Fit to "approximately
  // 5 minutes (nominal)", in which three bags righted the four Block II
  // spacecraft that overturned (TN D-7081, p.22).
  const moment=torque*.422+tug+impulse+right-damping*b.spin
  b.spin+=dt*moment/(inertia*(1+.389*wet))
  b.pitch+=dt*b.spin
  b.rollRate+=dt*(5.9*(Math.atan(across)-b.roll)-2.52*b.rollRate+.33*b.spin)
  b.roll+=dt*b.rollRate
  b.yaw+=dt*yawRate
  b.cuts??=[]
  const end=pacific().surface(b.x,b.z,b.seconds)
  b.wave=end.h
  b.cuts.push(passage(b,end,yawRate,dt*reaction.power))
  while(b.cuts.length>2&&b.cuts[1].t<t-7)b.cuts.shift()
  if(b.stableAt<0&&b.released>=0&&t>4.12&&b.pitch<40*DEG&&Math.abs(b.spin)<.54){
    b.stableAt=t;b.stableTime=b.clock;b.amps=0
  }
}

