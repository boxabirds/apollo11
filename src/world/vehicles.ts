import type {Matrix4} from 'three'
import g from '../data/spacecraft.json'
import {M,V,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {DEG,TAU,smooth,clamp,mix} from '../flight/math.ts'
import {isDock,between,type State} from '../flight/state.ts'
import {GET} from '../flight/transfer.ts'
import {captureEngine,circularEngine} from '../flight/guidance.ts'
import {coastOrientation,capturePitch,rootOrientation,platform} from './coastAttitude.ts'
import {MOON} from '../flight/dynamics.ts'
import {landingYaw} from '../flight/eagle.ts'
import {inspection,reach,retract,pullback} from '../flight/docking.ts'
import {contactYaw,departureOrientation,holdRotation,rendezvousOrientation,returnPitch} from './rcs.ts'
import {dockPitch,driftAfterRelease,relativePosition,releaseSpeed} from '../flight/rendezvous.ts'
import {splitAt} from '../flight/pace.ts'
import {jet} from './plumes.ts'

export {splitAt}

export function coupler(f:Frame,m:Matrix4,compression=0){
  f.draw('ringAssembly',m)
  f.draw('probe',child(m,0,-g.extension*compression,0))
  const hinge=M(0,g.commandRing,0).scale(V(1,1-compression*g.extension/(g.probeLength-.113),1))
  f.draw('pitchArms',m.clone().multiply(hinge).multiply(M(0,-g.commandRing,0)))
}

export const panelRelease=1.05
/** Transform the panel about the lower hinge, then tumble about its own
 * centroid. The spring impulse is 5.5 mph, 110° to the stack axis.
 * CSM News Reference, pp. 66–67. All four panels use the same local axes. */
export function panelTransform(t:number){
  const y=g.adapterHinge, z=g.adapterRadius-.063
  const free=Math.max(0,t-panelRelease)
  const rate=(TAU/8)/panelRelease
  const hinge=M(0,y,z).multiply(X(clamp(t,0,panelRelease)*rate)).multiply(M(0,-y,-z))
  if(!free)return hinge
  // Integrate linear radius over the 90° shell for the centroid.
  const a=g.adapterRadius,b=1.956
  const cy=y+(g.adapterTop-y)*(a+2*b)/(3*(a+b))
  const cz=Math.SQRT2*2/Math.PI*2*(a*a+a*b+b*b)/(3*(a+b))
  const center=V(0,cy,cz).applyMatrix4(hinge)
  const v=5.5*.44704*free
  return M(0,center.y+v*Math.cos(110*DEG),center.z+v*Math.sin(110*DEG))
    .multiply(X(rate*free)).multiply(M(0,-center.y,-center.z)).multiply(hinge)
}

export function booster(f:Frame,lm:Matrix4,elapsed:number,pulled:number){
  if(pulled>260)return
  const m=child(lm,0,-g.landerDatum-pulled,0)
  f.draw('third',m)
  f.draw('j2',child(m,0,g.enginePlane,0))
  if(elapsed<110){
    const panel=panelTransform(elapsed)
    for(let k=0;k<4;k++)f.draw('petal',m.clone().multiply(Y(k*TAU/4)).multiply(panel))
  }
}

export function stowedAntenna(f:Frame,m:Matrix4,separated=90){
  const deployment=smooth(3.9,9.2,separated)
  const pivot=child(m,1.27,-4.21,0,0,0,(deployment-1)*.61)
  f.draw('antenna',pivot.multiply(M(-1.27,4.21,0)))
}

// Local orbital frame after the CMP's 2.5 ft/s inward separation pulse.
// The Hill solution is valid for the few kilometres on this half orbit.
export function splitMotion(time:number,r:number){
  const n=Math.sqrt(MOON.mu/r**3),w=n*Math.max(0,time-splitAt),k=.762/n
  return V(2*k*(1-Math.cos(w)),-k*Math.sin(w),0)
}

// Earth tangent frame, X downrange, Y radial. The service module
// leads the stack into separation. Keep this transform and view common
// to the end of the crossing and the start of the entry checklist.
// CM axes are forward +Y and cabin up +Z. The local vertical is in
// the orbital plane. Collins yawed 45° left for jettison, then brought
// Columbia back into plane (Apollo 11 technical debrief, CM/SM sep).
export function serviceAttitude(s:State,yawFraction=1){
  return Z(TAU/4+Math.atan2(s.orbit.u,s.orbit.v))
    .multiply(Y(TAU/4)).multiply(Z(TAU/8*yawFraction))
}
export function serviceView(cm:Matrix4,mode:number,aspect:number){
  const close=mode===1
  const at=V(0,close?-1.27:-2.91,0).applyMatrix4(cm)
  const eye=(close?V(5.8,4.6,5.7):V(10,9.69,9))
    .multiplyScalar(Math.max(1,.91/Math.max(.78,aspect))).add(at)
  return {at,eye,fov:close?48:47}
}

const lmCentre=3.45
export function ships(s:State){
  const p=s.phase,d=s.docking,t=s.time
  const docking=isDock(p),first=p==='transpose'
  const pull=p==='outward'?pullback(s.age):0
  const release=p==='undock'&&s.gear?inspection(s.age):{gap:0,angle:0,pitch:0,columbia:{x:0}}
  const compression=docking?retract(d.contactAge,p):p==='undock'?1-smooth(1.48,3,s.age):1
  const gap=p==='tei'?driftAfterRelease(s.age):docking?d.range+g.extension*(1-compression):release.gap+g.extension*(1-compression)
  const hull=between(p,'loi','orbit')
  // A local +Y nozzle axis expressed in the orbital tangent plane.
  // The stack and both spacecraft retain one rigid orientation while docked.
  let pitch=180,twist=0,yaw=0
  if(first||p==='extract')pitch=platform(s)
  if(hull){
    yaw=p==='loi'?captureEngine.yaw:s.burn?.yaw??captureEngine.yaw
    pitch=p==='loi'?capturePitch:p==='capture'&&!s.age||p==='orbit'&&s.leg===1&&s.time===GET.loi2?s.burn!.startAngle:s.telemetry.pitch
    if(p==='orbit'){
      yaw*=1-smooth(0,600,s.age)
      yaw+=circularEngine.yaw*smooth(GET.loi2-600,GET.loi2-30,t)*(1-smooth(GET.loi2+30,GET.loi2+630,t))
    }
    if(p==='orbit'&&s.leg!==1){
      const end=mix(s.burn?.endAngle??188,s.leg?183:s.descent.circularizePitch,smooth(0,600,t-((s.leg?GET.loi2:GET.loi)+(s.burn?.duration??0))))
      pitch=end
    }
    twist=.91
  }
  if(p==='undock'){pitch=183;twist=.91}
  if(p==='rendezvous'||p==='dock'||p==='link')pitch=dockPitch/DEG
  if(p==='tei'){
    pitch=returnPitch(t,s.leg===3?s.burn!.startAngle:0)/DEG
    if(s.leg===3)yaw=(s.burn?.yaw??0)*smooth(GET.tei-450,GET.tei-27,t)
  }
  if(p==='depart'){
    pitch=s.age?s.telemetry.pitch:s.burn!.startAngle
    yaw=s.burn!.yaw??0
  }
  const root=p==='inward'||p==='outward'?coastOrientation(s,t):rootOrientation(pitch,yaw,twist)
  // Columbia carries the separation once Eagle has nulled its own (M19).
  if(release.columbia.x)root.multiply(M(0,0,release.columbia.x))
  const pivot=first?g.csmCentre:0
  const cm=root.clone().multiply(M(docking?d.x:0,docking?d.y:0,pivot))
    .multiply(X(-TAU/4+(first?d.roll:0))).multiply(Y(first?d.roll/2:0)).multiply(M(0,pivot,0))
  if(p==='inward'&&t>GET.sm-238)cm.copy(serviceAttitude(s,smooth(GET.sm-238,GET.sm-21,t)))
  let lm=child(root,0,0,-reach-gap,TAU/4).multiply(Y(release.angle))
  // Pitch about Eagle's centre of mass to show Columbia the legs.
  if(release.pitch)lm.multiply(M(0,lmCentre,0)).multiply(X(release.pitch)).multiply(M(0,-lmCentre,0))
  if(p==='undock'&&s.leg===1){
    cm.premultiply(M().setPosition(splitMotion(t,s.orbit.r)))
    // Leave the inspection attitude. Pitch the descent bell into the
    // direction of travel, keeping the centre of mass on its own arc.
    const pivot=V(0,lmCentre,0).applyMatrix4(lm)
    lm=M().setPosition(pivot)
      .multiply(departureOrientation(t,s.descent.doiPitch))
      .multiply(M(0,-lmCentre,0))
  }
  if(p==='doi'||p==='low'){
    // Engine points into the velocity vector. Match the PDI attitude at
    // the end of the descent coast, forward windows facing the Moon.
    const doi=s.burn?.endAngle??s.descent.doiPitch
    const a=p==='doi'?(s.age?s.telemetry.pitch:s.burn!.startAngle):mix(doi,179.679695,smooth(GET.pdi-250,GET.pdi,t))
    lm=Z((a-90)*DEG).multiply(Y(-landingYaw))
  }
  if(p==='rendezvous'&&s.encounter){
    // Put the origin at Eagle's centre of mass so the pilot view retains
    // precision even when the vehicles are several hundred km apart.
    const {above,ahead}=relativePosition(s.orbit,s.encounter.columbia)
    const normal=-2.45*smooth(GET.station-85,GET.station,t)
    cm.setPosition(ahead,above,normal)
    lm=rendezvousOrientation(s,t).multiply(M(0,-4.7,0))
  }
  if(p==='dock'){
    // Eagle drifts inside its deadband about its own centre of mass. The
    // captured probe takes the last of that error out.
    const free=d.contactAge<0?1:1-smooth(0,.6,d.contactAge)
    lm.multiply(M(0,4.7,0)).multiply(holdRotation(t,free)).multiply(M(0,-4.7,0))
  }
  if(p==='dock'&&d.contactAge>=0){
    // The short right yaw excursion reported in §4.16 is damped by
    // both crews. Pivot at the captured head, not the module centre.
    const yaw=contactYaw(d.contactAge)
    const pivot=g.landerRing-g.probeLength+g.extension
    lm.multiply(M(0,pivot,0)).multiply(Z(yaw)).multiply(M(0,-pivot,0))
  }
  if(p==='tei'){
    // Keep the abandoned stage on its own short arc after release.
    // Hill drift in the local along-track / radial axes follows the
    // vent impulse. The service module's later slew cannot turn Eagle.
    const n=Math.sqrt(MOON.mu/s.orbit.r**3),w=n*gap/releaseSpeed
    const a=releaseSpeed*Math.cos(dockPitch)/n,b=releaseSpeed*Math.sin(dockPitch)/n
    const forward=(4*Math.sin(w)-3*w)*a-2*(1-Math.cos(w))*b
    const above=Math.sin(w)*b+2*(1-Math.cos(w))*a
    const frame=M(forward,above,0).multiply(Z(dockPitch)).multiply(Y(-TAU/4))
    lm=child(frame,0,0,-reach,TAU/4)
    lm.multiply(M(0,4.7,0)).multiply(Z(.0043*s.age)).multiply(Y(-.0025*s.age)).multiply(M(0,-4.7,0))
  }
  return {lm,cm,root,gap,pull,compression}
}

export function discardedRing(lm:Matrix4){
  return child(lm,0,reach,0,Math.PI)
}

export function serviceJets(f:Frame,cm:Matrix4){
  for(let i=0;i<4;i++){
    const quad=cm.clone().multiply(Y((i*90+43)*DEG))
    jet(f,V(0,-.7,2.206).applyMatrix4(quad),V(0,1,0).transformDirection(quad),.105,2.17,4,.72,51+i,1)
  }
}
