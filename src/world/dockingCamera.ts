import {composeView} from './firstCamera.ts'
import type {Vector3,Matrix4} from 'three'
import g from '../data/spacecraft.json'
import {V} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {mix,smoother as ease,clamp} from '../flight/math.ts'
import {turnEnd,captureTime} from '../flight/docking.ts'

export type Shot={at:Vector3,eye:Vector3,fov:number,shadow:number,guard?:number}

export function separationView(lm:Matrix4,aspect:number) {
  return {
    at:V(0,2.6,0).applyMatrix4(lm),
    eye:V(-.189,.767,.613).normalize().multiplyScalar(37.3*Math.max(1,1.21/Math.max(.78,aspect))),
    fov:46,shadow:48
  }
}

// All shots use offsets from the look point, in the local flight frame.
// Follow the actual boom and cone, even if the player backs away or
// slides off axis. Distance is measured between the two mating faces.
export function dockingCamera(s:State,cm:Matrix4,lm:Matrix4,aspect:number,wide:Shot,linger:number):Shot {
  const d=s.docking
  const outbound=['transpose','extract','outward'].includes(s.phase)
  const captured=s.phase==='extract'||s.phase==='link'||s.phase==='outward'||s.phase==='tei'
  const turning=s.phase==='transpose'&&d.roll>0
  const atCM=V(0,g.commandRing,0).applyMatrix4(cm)
  const atLM=V(0,g.landerRing,0).applyMatrix4(lm)
  const miss=atCM.distanceTo(atLM)
  const gap=Math.max(0,miss-g.extension)
  const pads=Math.max(1,1.21/Math.max(.78,aspect))
  let {at,eye,fov,shadow}=wide
  if(outbound&&!captured){
    // Keep both craft visible throughout back-away. Leave the spent
    // stage behind the frame as the pilot finishes the 180-degree turn.
    if(s.age===0)return separationView(lm,aspect)
    const away=ease(.8,37,s.age)
    const turn=ease(18,turnEnd,s.age)
    const travel=clamp((d.range+.14)/31.7)
    const cmCentre=V(0,-g.csmCentre,0).applyMatrix4(cm)
    const lmCentre=V(0,3.24,0).applyMatrix4(lm)
    at=lmCentre.clone().lerp(cmCentre,.52)
    at.lerp(V(0,2.6,0).applyMatrix4(lm),1-away)
    const side=V(-.189,.767,.613).lerp(V(.051,.895,.442),away).lerp(V(.32,.813,.496),turn)
    eye=side.normalize().multiplyScalar((mix(37.3,24.4,turn)+travel*27.6)*pads)
    fov=mix(46,41,turn)
    shadow=48+travel*34
    if(turning)return {at,eye,fov,shadow}
  }
  const close=captured?1:ease(outbound?24:17.98,3.5,gap)
  if(!close)return {at,eye,fov,shadow}
  const draw=ease(4.8,.55,gap)
  const seat=ease(.95,0,gap)
  const slide=captured?1:ease(.05,captureTime(s.phase),d.contactAge)
  // At soft capture the probe is already inside the cone. Travel along
  // the metal collars for the final ten inches of probe retraction.
  const focus=atCM.clone().lerp(atLM,.5)
  // Hold Columbia's side of the joint steady through the brief
  // measured yaw of the ascent stage at capture.
  const axis=outbound?V(0,1,0).transformDirection(lm):V(0,-1,0).transformDirection(cm)
  const sideways=V(0,0,outbound?1:-1)
  const above=V().crossVectors(sideways,axis).normalize()
  if(above.y<0)above.negate()
  // For lunar rendezvous the tracking target stands 1.65 m from
  // the port on the -X,-Z diagonal of Eagle's roof. Look across
  // the opposite shoulder, between that target and the dish on +X.
  // Stay slightly above the roof to see both rims as the faces meet.
  const along=outbound?.435-.347*seat-.204*slide:.44-.248*draw-.087*seat
  const elevation=outbound?.185+.225*draw+.078*slide:1.93+.171*draw
  const radial=sideways.clone().multiplyScalar(Math.cos(elevation)).addScaledVector(above,Math.sin(elevation))
  const forward=radial.clone().addScaledVector(axis,along).normalize()
  const height=mix(1.93,1.5,seat)-(outbound?.32:.18)*slide
  const lens=mix(37,26,draw)-3.8*slide
  const coverage=height+gap*(outbound?.83:1.32)
  const radius=coverage/(2*Math.tan(lens*Math.PI/360))
  if(!outbound)focus.addScaledVector(axis,-.06*ease(.76,1.15,aspect)*coverage*(1-slide))
  // A gentle move towards the near edge brings the latch hardware into
  // the centre as it obscures the extended probe.
  focus.addScaledVector(radial,(outbound?.268:.443)*slide)
  // An explicit time jump can also put the released LM hundreds
  // of metres away before the screen-space linger has expired.
  const gone=s.phase==='tei'?ease(2.2,14,s.age):s.phase==='outward'?ease(4,30,s.age):0
  const weight=close*(captured?1-ease(1.05,6.15,linger):1)*(1-gone)
  if(!weight)return {at,eye,fov,shadow}
  // A normalized linear blend sweeps fastest in the middle of an
  // obtuse pan. Ease azimuth, elevation and log distance independently.
  const view={eye:eye.clone().add(at),at:at.clone(),fov}
  composeView(view,focus,forward.multiplyScalar(radius*pads),lens,weight)
  shadow=mix(shadow,Math.max(4.5,4.6+gap*2.06),weight)
  return {at:view.at,eye:view.eye.sub(view.at),fov:view.fov,shadow,guard:ease(0,.59,weight)}
}
