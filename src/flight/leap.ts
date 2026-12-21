import {MOON_G} from './dynamics.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import {footWidth} from './locomotion.ts'
import {carryStep,packedBoxMass} from './carry.ts'
import {separate,type Placement,type Stride,type Tread} from './steps.ts'

export const preload=13/30,launchSpeed=1.23,hopLaunch=.82

// While the boots stay planted the wearer unloads, then pushes through
// the knees and ankles. Choose the changeover so the centre of mass
// returns to its initial level at launchSpeed. The time-reversed stroke
// absorbs a level landing. Keep 18% of static support during unloading.
const unload=.82*MOON_G
const change=launchSpeed*preload/(launchSpeed+unload*preload)
const push=(launchSpeed+unload*change)/(preload-change)
export function jumpStroke(delay:number,height:number,landedAgo:number,speed:number){
  if(!delay&&!height&&landedAgo>=preload)return
  const t=preload-(height?0:delay||landedAgo)
  const u=Math.max(0,t-change)
  const drop=.5*(unload*t*t-(unload+push)*u*u)
  const standing=1.043-.037*smooth(.12,.93,speed)
  return {height:standing-drop,weight:smooth(0,.232,t),crouch:Math.max(0,drop/.153)}
}
export type Liftoff={time:number,feet:{from:Tread,rate:Tread,swing:boolean}[]}

/** Transfer real planted and swinging soles into the jump. The whole
 * body follows the ballistic arc in eva.ts. This part only articulates
 * the legs relative to it, bringing both feet beneath the hips to land.
 * The position and tangent at release come from the last gait tick. */
export function leap(g:Stride,c:Placement,dt:number,height:number,load:number){
  const launch=g.liftoff??={time:0,feet:g.pads.map(({sole,trail,moving})=>{
    const before=moving&&trail?trail:sole
    const rate={
      x:(sole.x-before.x)/dt,z:(sole.z-before.z)/dt,
      yaw:angle(sole.yaw-before.yaw)/dt,
      clearance:(sole.clearance-before.clearance)/dt,
      pitch:(sole.pitch-before.pitch)/dt,bank:(sole.bank-before.bank)/dt
    }
    return {from:{...sole},rate,swing:moving}
  })}
  const flight=height>0
  const t=launch.time+=dt
  const u=flight?clamp(t/.471):1
  const blend=smooth(0,1,u),tangent=t*(1-u)**2
  const tuck=smooth(0,.406,height)
  const co=Math.cos(c.yaw),si=Math.sin(c.yaw)
  for(const [i,pad] of g.pads.entries()){
    const k=2*i-1,b=pad.sole,{from,rate}=launch.feet[i]
    const dx=k*(footWidth+.024*tuck),dz=(.108*k+.029)*tuck
    b.x=mix(from.x,c.x+dx*co+dz*si,blend)+rate.x*tangent
    b.z=mix(from.z,c.z-dx*si+dz*co,blend)+rate.z*tangent
    b.yaw=from.yaw+angle(c.yaw+k*.075-from.yaw)*blend+rate.yaw*tangent
    b.clearance=Math.max(0,(1-blend)*from.clearance+rate.clearance*tangent+(.112+.044*k)*tuck)
    b.pitch=(1-blend)*from.pitch+rate.pitch*tangent+.181*tuck
    b.bank=(1-blend)*from.bank+rate.bank*tangent+.033*k*tuck
    pad.moving=flight
    if(!flight){
      pad.origin=pad.target={x:b.x,z:b.z,yaw:b.yaw}
      pad.dwell=.1
    }
  }
  if(flight)separate(g.pads[1].sole,g.pads[0].sole,1,true)
  const decay=Math.exp(-dt*9)
  g.turn*=decay;g.balance*=decay;g.roll*=decay;g.support*=decay
  g.load*=decay;g.ax*=decay;g.az*=decay;g.rise*=decay
  g.cadence*=decay;g.lope*=decay
  g.vx=(c.x-g.previous.x)/dt;g.vz=(c.z-g.previous.z)/dt
  g.forward=g.vx*si+g.vz*co;g.lateral=g.vx*co-g.vz*si
  g.speed=Math.hypot(g.vx,g.vz)
  g.next=0;g.since=1;g.flight=0
  delete g.vertical
  // Take an ordinary step off the landing before loping again.
  g.bound=0
  carryStep(g,dt,packedBoxMass+load)
  g.previous=c
  if(!flight)g.liftoff=undefined
}
