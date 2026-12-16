import gear from '../data/spacecraft.json'
import {fullStroke,probeReach} from './gear.ts'
import {MOON,MOON_G} from './dynamics.ts'
import {clamp,DEG} from './math.ts'
import {ground,LEG_RADIUS} from './terrain.ts'

const foot=.3048
export const maxSink=10*foot
// Final landing-gear velocity envelope in NASA TN D-6850, p. 4.
// The independent maxima cannot both be reached on the same landing.
export function driftLimit(vertical:number){
  return clamp(4*(10*foot-Math.abs(vertical))/3,0,4*foot)
}

type Pose={x:number,z:number,tilt:number,roll:number}
export const sensorOutboard=.429
export const sensorHeight=gear.probeDrop-probeReach
export const sensorOffset=.054
const flat=.289
const underside=.002
const offsets=[[0,0],[flat,0],[0,flat],[-flat,0],[0,-flat]]
const axes=[[1,0],[0,-1],[-1,0],[0,1]]

/** Height of the body datum at first contact. Use the same leg axes,
 * sensor mounts, offsets and attitude as the deployed Sculta model.
 * All tests are in the local terrain frame. Only three legs have probes. */
export function firstContact(d:Pose){
  const {x,z}=d
  const a=d.tilt*DEG,b=d.roll*DEG
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
  const rx=x/MOON.radius,rz=z/MOON.radius
  const cr=Math.cos(rx),sr=Math.sin(rx),cz=Math.cos(rz),sz=Math.sin(rz)
  function level(i:number,j:number,k:number){
    // Rotation order Z(-x/R) X(z/R) Z(tilt) X(bank).
    const up=cb*j-sb*k,north=sb*j+cb*k
    const west=i*ca-sa*up,vertical=i*sa+ca*up
    const h=vertical*cz-north*sz
    const dx=cr*west+sr*h,dy=cr*h-sr*west,dz=vertical*sz+north*cz
    return ground(x+dx,z+dz)-dy
  }
  let padY=-Infinity,pad=-1,tipY=-Infinity,tip=-1
  for(let leg=0;leg<4;leg++){
    const [i,k]=axes[leg]
    for(const [dx,dz] of offsets){
      const y=level(i*LEG_RADIUS+dx,underside,k*LEG_RADIUS+dz)
      if(y>padY){padY=y;pad=leg}
    }
    if(leg===0)continue
    const arm=LEG_RADIUS+sensorOutboard+sensorOffset
    const y=level(i*arm,-probeReach,k*arm)
    if(y>tipY){tipY=y;tip=leg}
  }
  return {padY,pad,tipY,tip}
}

const [ky,kz]=gear.knee,[fy,fz]=gear.socket
const projection=(ky-fy)/Math.hypot(ky-fy,kz-fz)
const stiffness=350254
const softLoad=20017,hardLoad=42358
const softStroke=.254

/** Reduced vertical impact estimate. Each nominal support shares a
 * quarter of gross mass. Work first compacts the soil, then crushes
 * each stage of the primary cartridge at its plateau load. Geometry
 * determines first contact independently of this equal-load estimate.
 * NASA HLS touchdown reconstruction, tables 2 and 4 (NTRS 20260000331). */
export function impact(mass:number,sinkRate:number){
  const m=mass*.25,weight=m*MOON_G,speed=Math.max(0,sinkRate)
  const energy=.5*m*speed*speed
  const soil=(work:number)=>(weight+Math.sqrt(weight**2+2*stiffness*work))/stiffness
  const soilWork=(h:number)=>.5*stiffness*h*h-weight*h
  let sink=soil(energy),stroke=0
  const low=softLoad/(projection*stiffness),high=hardLoad/(projection*stiffness)
  const net=softLoad-weight*projection
  if(sink>low){
    sink=low
    stroke=(energy-soilWork(low))/net
    if(stroke>softStroke){
      const remaining=energy-softStroke*net
      sink=Math.min(high,soil(remaining))
      stroke=softStroke+Math.max(0,remaining-soilWork(high))/(hardLoad-weight*projection)
    }
  }
  const omega=Math.sqrt(stiffness/m)
  const seconds=(Math.PI/2+Math.atan2(MOON_G,omega*speed))/omega+2*stroke*projection/Math.max(.1,speed)
  return {sink,stroke,seconds,drop:sink+projection*stroke,exhausted:stroke>fullStroke}
}
export type LandingImpact=ReturnType<typeof impact>&{firstY:number,leg:number}
