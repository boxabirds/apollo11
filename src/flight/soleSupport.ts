import {Matrix4} from 'three'
import {clamp,smooth} from './math.ts'
import type {Placement} from './steps.ts'
import {ground,terrainRevision} from './terrain.ts'
import {lunarSurface} from './rocks.ts'
import {discContact} from './surfaceSweep.ts'
import {SupportVolume} from './surfaceContact.ts'

type Position={x:number,z:number}
type Location={side:number,along:number}
type Plane={height:number,pitch:number,roll:number,solidRise:number}
const cos=Math.cos,sin=Math.sin

// Rounded-end prisms enclose the neutral tread, moulded rubber, sling
// hardware and bound collar from models/overshoe.mjs. Keep the fitted
// width of the tread at ground level, under the wider sides.
// Each row gives lower and upper heights, cap centres and radius.
export const overboot=[
  [0,.024,-.0389,.1389,.0768],
  [.020,.064,-.039,.139,.082],
  [.059,.154,-.029,.125,.094],
  [.129,.254,-.039,.039,.1085]
] as const
const shoe=new SupportVolume(overboot)

/** If a knee flexion stop trims the swing, the sole must still clear
 * the hard surface. All inputs are in the fixed terrain frame. */
export function supportLimit(m:Matrix4,min=-Infinity,point?:Location){
  // Keep the world-space float32 transforms apart by a few ULPs
  // even at the edge of the walkable region, 275 m from Eagle.
  const skin=.00015
  const limit=shoe.limit(lunarSurface(),m,min-skin,point)
  return limit>min-skin?limit+skin:min
}

const axis=new Matrix4()
export function soleFrame(x:number,y:number,z:number,yaw:number,roll:number,pitch:number,bank=0){
  const m=new Matrix4().makeRotationY(yaw)
    .multiply(axis.makeRotationZ(roll)).multiply(axis.makeRotationX(pitch))
  if(bank)m.multiply(axis.makeRotationZ(bank))
  return m.setPosition(x,y,z)
}

/** Keep the established five-point DTM fit on regolith. At an edge
 * contact rotate toward the higher support, then solve for the lowest
 * allowable heel elevation against the inclined facets once more. */
function supportPlane(site:Position,p:Placement):Plane{
  const co=cos(p.yaw),si=sin(p.yaw),ox=site.x+p.x,oz=site.z+p.z
  const x=ox+.05*si,z=oz+.05*co
  const u=.056,v=.106
  const at=(i:number,j:number)=>ground(x+i*u*co+j*v*si,z-i*u*si+j*v*co)
  const a=at(-1,-1),b=at(1,-1),c=at(-1,1),e=at(1,1)
  const horizontal=(b+e-a-c)/(4*u),forward=(c+e-a-b)/(4*v)
  const height=.13*(a+b+c+e)+.48*ground(x,z)-.05*forward
  const roll=Math.atan(horizontal)
  const pitch=-Math.atan(forward*cos(roll))
  const soil={height,pitch,roll,solidRise:0}
  for(const s of lunarSurface().nearby(ox,oz)){
    if((ox-s.x)**2+(oz-s.z)**2>(s.radius+.30)**2)continue
    const hit={side:0,along:0}
    const high=supportLimit(soleFrame(ox,height,oz,p.yaw,roll,pitch),height,hit)
    if(high<=height)return soil
    const dx=hit.side/.0762,dz=(hit.along-.05)/.1651,r=Math.hypot(dx,dz)
    const deflection=high-height
    // Prefer support near the middle of the sole. Keep the opposite
    // end on the bed where possible, with finite ankle travel.
    const response=smooth(.145,.652,r)*deflection/Math.max(.01,r*(1+r))
    const side=clamp(Math.atan(horizontal+response*dx/.0762),-.323,.323)
    const toe=clamp(-Math.atan((forward+response*dz/.1651)*cos(side)),-.461,.461)
    const slopeX=Math.tan(side)-horizontal,slopeZ=-Math.tan(toe)/cos(side)-forward
    const bedHeight=height-.05*slopeZ+.0889*Math.abs(slopeZ)+.0762*Math.hypot(slopeX,slopeZ)
    const fit=supportLimit(soleFrame(ox,height,oz,p.yaw,side,toe),bedHeight)
    if(fit+.05*slopeZ<high)return {height:fit,pitch:toe,roll:side,solidRise:Math.max(.00001,fit+.05*slopeZ-height)}
    return {height:high,pitch,roll,solidRise:deflection}
  }
  return soil
}

// An unchanged planted foot needs just one solve, including across
// frames rendered between ticks. The gait also reuses a moving object
// for its next plant, so compare the full pose, site and terrain epoch.
type Sample={x:number,z:number,yaw:number,revision:number,plane:Plane}
const held=new WeakMap<Placement,Sample>()
export function footing(site:Position,p:Placement):Plane{
  const x=site.x+p.x,z=site.z+p.z
  const last=held.get(p)
  if(last&&last.x===x&&last.z===z&&last.yaw===p.yaw&&last.revision===terrainRevision)return last.plane
  const plane=supportPlane(site,p)
  held.set(p,{x,z,yaw:p.yaw,revision:terrainRevision,plane})
  return plane
}

const tall=[.25,.31] as const // m above his soles
const passing=.1 // m of room beside it
/** Raise the arc before the leading edge reaches a fragment and keep
 * the added clearance through heel release. The true standing planes
 * still fix the two ends, with no alteration to planted footprints. */
export function obstacleLift(site:Position,from:Placement,to:Placement,start:number,end:number,u:number){
  const x=site.x+from.x,z=site.z+from.z,dx=to.x-from.x,dz=to.z-from.z
  const den=dx*dx+dz*dz
  const mid=.5*(start+end)
  let lift=0
  const bins=lunarSurface().nearby(x+dx*.5,z+dz*.5,.401+.5*Math.sqrt(den))
  for(const s of bins){
    const t=clamp(((s.x-x)*dx+(s.z-z)*dz)/Math.max(.000001,den))
    const distance=Math.hypot(s.x-x-t*dx,s.z-z-t*dz)-s.radius
    if(distance>.401)continue
    // He does not lift a boot over a tall stone that it passes. The place where he will put it down
    // still moves while he swings it, so this comes in by degrees, or the boot drops at once.
    const past=smooth(...tall,s.top-mid)*smooth(0,passing,discContact(s,x+t*dx,z+t*dz,.283).gap)
    const k=(1-past)*(1-smooth(.052,.401,distance))
    lift=Math.max(lift,k*(s.top-mid-.056))
  }
  return Math.min(.215,lift)*smooth(0,.313,u)*smooth(1,.687,u)
}
