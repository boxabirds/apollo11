import {lunarSurface} from './rocks.ts'
import {discContact,sweepDisc} from './surfaceSweep.ts'
import type {Collider,Horizontal} from './staticSurface.ts'
import {footWidth} from './locomotion.ts'
import {clamp,mix,smooth} from './math.ts'
import {footing} from './soleSupport.ts'
import type {Placement,Stride} from './steps.ts'

// A rock below the working step is handled by ankle support and knee
// flexion. Larger obstacles need either a detour or a jump. The limit is
// an estimate, a little above the 23 cm rungs the crew climbed. The moving
// cylinder encloses turning room for a pair of planted overboots.
export const stepRise=.3,suitRadius=.465
// In the air the knees are drawn up and the boots are together, so only
// the legs have to pass over a rock. Match the tuck drawn in leap.ts.
const legRadius=.21,tuckLift=.068,fullTuck=.406
export const bootHeight=(air:number)=>air+tuckLift*smooth(0,fullTuck,air)
export const barrier=(s:Collider)=>s.top>s.bed+stepRise

/** The common constraint on player, pilot and guided displacements.
 * The body may overfly a barrier only once the feet actually clear it.
 * A landing already on top must still allow a step down from the rim. */
export function travel(site:Horizontal,from:Horizontal,dx:number,dz:number,rise=0,air=0){
  if(!dx&&!dz)return {x:0,z:0,blocked:false}
  const surface=lunarSurface(),x=site.x+from.x,z=site.z+from.z,radius=air>0?legRadius:suitRadius
  const blocks=rise>0||air>0?(s:Collider)=>{
    if(!barrier(s))return false
    if(air>0&&surface.ground(x,z)+bootHeight(air)+rise>=s.top)return false
    // Beside the face, however close, it is still a wall. Only someone
    // within a step of the top is standing on it.
    return discContact(s,x,z,radius).gap>=-.00001||surface.ground(x,z)+rise+Math.max(0,air)<s.top-stepRise
  }:barrier
  return sweepDisc(surface,x,z,dx,dz,radius,blocks)
}

/** A swing can reach much farther than the torso. Keep the complete
 * prospective landing on the near side of a steep face. Start from
 * the corresponding neutral ankle to preserve the spacing of the feet. */
export function reachFoot(site:Horizontal,c:Placement,p:Placement,k:number,rise=0){
  const x=c.x+.171*k*Math.cos(c.yaw),z=c.z-.171*k*Math.sin(c.yaw)
  const blocks=rise>0?(s:Collider)=>barrier(s)&&discContact(s,site.x+c.x,site.z+c.z,suitRadius).gap>=-.00001:barrier
  const d=sweepDisc(lunarSurface(),site.x+x,site.z+z,p.x-x,p.z-z,.283,blocks,false)
  if(d.blocked){p.x=x+d.x;p.z=z+d.z}
}

/** Local navigation graph clearance is deliberately a little wider
 * than physical collision. Expose the same silhouette bound to both
 * crew without adding distant obstacles to the visibility graph. */
export function barriers(site:Horizontal,from:Horizontal){
  const x=site.x+from.x,z=site.z+from.z
  const distance=4.84
  const obstacles=[]
  for(const s of lunarSurface().nearby(x,z,distance)){
    if(!barrier(s)||(x-s.x)**2+(z-s.z)**2>(s.radius+distance)**2)continue
    obstacles.push({x:s.x-site.x,z:s.z-site.z,r:s.radius+suitRadius+.158})
  }
  return obstacles
}

function footRise(site:Horizontal,p:Placement){
  const x=site.x+p.x,z=site.z+p.z
  for(const s of lunarSurface().nearby(x,z))if((x-s.x)**2+(z-s.z)**2<(s.radius+.3)**2)
    return footing(site,p).solidRise
  return 0
}

// The leg solver absorbs the difference between a pair of supports.
// Follow their mean rise, interpolating between the two stationary
// endpoints. The height of a swinging toe cannot hoist the torso.
export function settleStride(site:Horizontal,g:Stride,dt:number){
  let h=0
  for(const p of g.pads){
    const q=p.moving?mix(footRise(site,p.origin),footRise(site,p.target),smooth(.025,.975,p.u)):footRise(site,p.sole)
    h+=.5*q
  }
  const before=g.relief??0
  if(h===0&&before===0)return
  const next=before+clamp((h-before)*(1-Math.exp(-dt*17)), -dt,dt)
  if(next>1e-7)g.relief=next
  else delete g.relief
}

export function landingRise(site:Horizontal,c:Placement){
  const x=footWidth*Math.cos(c.yaw),z=-footWidth*Math.sin(c.yaw)
  return .5*(footRise(site,{x:c.x-x,z:c.z-z,yaw:c.yaw-.075})+
    footRise(site,{x:c.x+x,z:c.z+z,yaw:c.yaw+.075}))
}

