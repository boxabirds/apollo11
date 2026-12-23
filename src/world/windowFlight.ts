import {Quaternion,type Matrix4,type Vector3} from 'three'
import {Camera,M,V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import {angle,clamp,mix,smoother} from '../flight/math.ts'
import {between,type State} from '../flight/state.ts'
import {cabinSeats} from '../flight/clothing.ts'
import {ESCAPE} from '../flight/saturn.ts'
import {restTime,windowPass as passage} from '../flight/pace.ts'
import layout from '../../models/lm-layout.json' with {type:'json'}
import geometry from '../data/spacecraft.json'
import type {World} from './world.ts'
import {cabinView,inCabin,wardrobe} from './cabin.ts'
import {drawCapped,drawHead} from './heads.ts'
import {neckBase} from './neckRing.ts'
import {inEagle,lmView} from './lmCabin.ts'

type Lens=Pick<World,'mode'|'yaw'|'pitch'|'zoom'|'panX'|'panY'>
export type Port='left'|'forward'|'eagle'|'pilot'
export type Sight={eye:Vector3,orientation:Quaternion,fov:number,near:number,range:number}
type Vehicle='cm'|'lm'
// onward marks the first half of the trip from Eagle's cabin to Columbia's.
type Passage={port:Port,elapsed:number,seconds:number,inside:Lens,outside:Lens,longitude?:number,vehicle:Vehicle,onward?:boolean,
  /** This pass shows the commander's face, at this share of its full pace. */
  portrait?:boolean,pace?:number}
// The way past the launch escape tower to the round window is longer.
const forwardPassage=4.4
// The Director's way in at the commander's pane slows almost to a drift where his
// face fills the most of the picture before the glass, and flows on.
// Shares of the pass, its pace there and the lens (degrees).
const nearing=[.34,.43] as const,leaving=[.46,.56] as const
const drift=.06,portraitLens=36
const lingering=(u:number)=>smoother(...nearing,u)*(1-smoother(...leaving,u))
// How quickly the pace may change when the player calls the camera on, e-foldings a second.
const callOn=5
const tracking=():Lens=>({mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
const apertureAt=.62
const pane=()=>{
  // The left pane is tilted in both axes. Use a point between the scale
  // and the triangular jamb, avoiding the physical gold strokes on the glass.
  const n=V(...layout.normal).normalize(),u=V(1,.184,-(n.x+.184*n.y)/n.z).normalize()
  const v=n.clone().cross(u)
  const [x,y,z]=layout.eye
  return V(x,0,-layout.distance).addScaledVector(u,-layout.neutral[0])
    .addScaledVector(v,.05-layout.neutral[1]).applyMatrix4(child(M(),0,y,z,0,Math.PI))
}
const [x,y,z]=layout.eye
function gateway(eye:Vector3,point:Vector3,up:Vector3,across:Vector3){
  const outward=point.clone().sub(eye).normalize()
  return {point,outward,up,across:across.normalize(),depth:eye.distanceTo(point)}
}
const commanders=gateway(V(-x,y,z),pane(),V(0,1,0),V(-.889,-.48,.04))
/** The same way in on the other side of Eagle, at Aldrin's window. */
const across=(v:Vector3)=>V(-v.x,v.y,v.z)
const pilots={...commanders,point:across(commanders.point),outward:across(commanders.outward),across:across(commanders.across)}
// Spacecraft coordinates, metres. Before cover jettison the side window
// is masked. Its neighbour, the #2 rendezvous window, has a round opening.
export const portals={
  left:gateway(V(-.61,.924,.675),V(-.966,.924,.675),V(0,0,1),V(.063,.91,-.41)),
  forward:gateway(V(-.61,.861,.713),V(-.61,1.242,.857),V(0,0,1),V(.91,-.09,-.57)),
  eagle:commanders,pilot:pilots
}
const orientation=(forward:Vector3,up:Vector3)=>new Quaternion().setFromRotationMatrix(M().lookAt(V(),forward,up))
export function sight(c:Camera,inverse?:Matrix4):Sight{
  const eye=c.eye.clone(),target=c.target.clone(),up=c.up.clone()
  if(inverse){eye.applyMatrix4(inverse);target.applyMatrix4(inverse);up.transformDirection(inverse)}
  const range=eye.distanceTo(target)
  return {eye,range,orientation:orientation(target.sub(eye),up),fov:c.fov,near:c.near}
}
export function project(cam:Camera,pose:Sight,aspect:number,vehicle?:Matrix4){
  const {eye,range,orientation:q}=pose
  cam.eye.copy(eye)
  cam.target.set(0,0,-range).applyQuaternion(q).add(eye)
  cam.vertical.set(0,1,0).applyQuaternion(q)
  if(vehicle){
    cam.eye.applyMatrix4(vehicle);cam.target.applyMatrix4(vehicle)
    cam.vertical.transformDirection(vehicle)
  }
  cam.near=pose.near;cam.fov=pose.fov;cam.shift=0
  cam.build(aspect)
}
// Hermite with endpoints specified in metres and first derivatives
// with respect to normalized travel, continuous even through the panes.
function segment(u:number,x0:number,x1:number,y0:number,y1:number,v0:number,v1:number){
  const span=x1-x0,t=clamp((u-x0)/span)
  return y0+(y1-y0)*(3-2*t)*t*t+span*t*(1-t)*(v0*(1-t)-v1*t)
}
const direction=(az:number,el:number)=>new Quaternion().setFromRotationMatrix(Y(az).multiply(X(-el)))
// A dolly first orbits outside the stack, then runs along the sight
// through the chosen glass. Only after clearing the inboard frame does
// the camera move off this axis to meet the current head/strafe offset.
export function crossWindow(port:Port,outer:Sight,inner:Sight,progress:number,history?:{longitude?:number,portrait?:boolean}):Sight{
  if(progress<=0)return outer
  if(progress>=1)return inner
  const u=progress,g=portals[port],n=g.outward
  const radial=outer.eye.clone().sub(g.point)
  const initial=Math.max(.001,radial.length())
  const az=Math.atan2(n.x,n.z),el=Math.asin(n.y)
  let delta=angle(Math.atan2(radial.x,radial.z)-az)
  if(history){
    if(history.longitude!=null)delta=history.longitude+angle(delta-history.longitude)
    history.longitude=delta
  }
  const elevation=Math.asin(clamp(radial.y/initial,-1,1))
  // Move laterally before approaching any stack along its long axis.
  const turn=smoother(0,.395,u),alignment=smoother(.2,.468,u)
  const spin=direction(az+delta*(1-turn),elevation*(1-smoother(0,.292,u))+el*alignment)
  const normal=direction(az,el),initialFrame=direction(az+delta,elevation)
  const trim=initialFrame.invert().multiply(outer.orientation)
  const face=orientation(n.clone().negate(),g.up)
  const align=normal.invert().multiply(face)
  const eye=V(0,0,1).applyQuaternion(spin)
  const run=.48,approach=.85,entryRate=-6.8,glassRate=-3.45
  const offset=u<run?Math.exp(segment(u,0,run,Math.log(initial),Math.log(approach),0,entryRate/approach)):
    u<apertureAt?segment(u,run,apertureAt,approach,0,entryRate,glassRate):
      segment(u,apertureAt,.862,0,-g.depth,glassRate,0)
  eye.multiplyScalar(offset).add(g.point)
  // Swing toward the middle panel while the seat is in view, then
  // lean back to take up the sight. Clear the face on the inboard
  // side of the helmet before entering first-person space.
  const arc=smoother(.635,.748,u)*(1-smoother(.758,.922,u))
  if(port==='eagle'){eye.x-=arc*.133;eye.z+=arc*.044}
  if(port==='forward'){eye.x+=arc*.12;eye.y+=arc*.038}
  const parallax=smoother(apertureAt+.016,.916,u)
  if(parallax){
    const head=g.point.clone().addScaledVector(n,-g.depth)
    eye.addScaledVector(inner.eye.clone().sub(head),parallax)
  }
  // Keep looking through the frame while the outer shell fills the view.
  // Turn across the flight deck before taking up the pilot's sightline.
  const q=spin.multiply(trim.slerp(align,smoother(0,.455,u)))
  const traverse=orientation(g.across,g.up)
  q.slerp(traverse,smoother(.486,.754,u))
  q.slerp(inner.orientation,smoother(.654,.988,u))
  const aperture=smoother(.176,.548,u),settle=smoother(.636,.985,u)
  const opened=mix(outer.fov,78,aperture),portrait=history?.portrait?smoother(.2,nearing[1],u)*(1-smoother(leaving[0],.62,u)):0
  const fov=mix(mix(opened,portraitLens,portrait),inner.fov,settle)
  const near=mix(mix(outer.near,.006,aperture),inner.near,settle)
  const range=mix(Math.max(.01,outer.range)*Math.max(.01,offset/initial),inner.range,smoother(.15,.55,u))
  return {eye,orientation:q,fov,near,range}
}

function lens(w:Lens):Lens{
  const {mode,yaw,pitch,zoom,panX,panY}=w
  return {mode,yaw,pitch,zoom,panX,panY}
}

// The matrix is exactly the one submitted for the shell. This also
// follows roll, jettison, deck flex, touchdown tilt and ocean motion.
function hullPose(f:Frame,start:number,lm:boolean){
  for(let i=start;i<f.count;i++){
    const id=f.names[i]
    if(lm?id==='upper':id==='command'||id==='recovered'||id==='service')return M().fromArray(f.instances,i*24)
  }
  if(!lm)for(let i=start;i<f.count;i++){
    if(f.names[i]==='third')return child(M().fromArray(f.instances,i*24),0,geometry.commandDatum,0,0,Math.PI/2)
  }
  return undefined
}
function exterior(w:World,f:Frame,s:State){
  if(between(s.phase,'arm','separate'))w.launch(f,s)
  else if(between(s.phase,'service','complete'))w.reentry(f,s)
  else if(between(s.phase,'pdi','rise'))w.descent(f,s)
  else w.orbit(f,s)
  w.frameCamera(f,s)
}

/** The head of the man whose eyes are the view from the seat, on the
 * same animated skeleton, for as long as the camera is outside it. */
export function ownHead(w:World,f:Frame,s:State,lm=false){
  const role=lm||!cabinSeats(s).pilot?0:2
  const crew=w.crew[role]?.skeleton
  const suit=lm?'sealed':wardrobe.men[role].clothing
  if(!crew)return
  const {helmet,chest}=crew
  // Columbia's men wear their helmets on the ring of the suit, which may still be turning.
  const ring=lm?child(chest,0,neckBase,0):w.crew[role].neckRing.at
  if(suit==='sealed'){
    if(!lm)f.draw('pressureHelmet',ring)
    f.draw('bubble',ring,1,0,false)
  }
  if(suit!=='coveralls')return drawCapped(f,w.crew[role].head,helmet)
  drawHead(f,w.crew[role].head,helmet,true)
  f.draw(role?'headsetClip':'headset',helmet)
}
const aboard=(s:State,mode:number)=>mode===2||s.phase==='hatch'&&!mode

export class WindowFlight{
  bypass=false
  /** Set by the Director for a pass that he makes of his own accord (cockpit.ts). */
  portrait=false
  /** Set by the Director before he goes in to see Armstrong at rest (restShot.ts). It
   * lasts until the camera is outside again. */
  visit=false
  private last?:{vehicle:Vehicle,lens:Lens,state:State}
  private motion?:Passage
  private rendered?:Frame
  private clock=0
  private tick=0
  get progress(){return this.motion?this.motion.elapsed/this.motion.seconds:undefined}
  get port(){return this.motion?.port}
  reset(){this.motion=this.last=this.rendered=undefined;this.visit=false}
  /** Seconds into that scene, for the cabin to draw. */
  resting(s:State){return this.visit&&s.phase==='return'?restTime(s):undefined}
  framed(f:Frame){
    if(this.rendered!==f)return false
    this.rendered=undefined
    return true
  }
  draw(w:World,f:Frame,s:State,aspect:number){
    this.rendered=undefined
    if(this.bypass)return false
    const vehicle=inCabin(s,2)?'cm':inEagle(s,2)?'lm':undefined
    if(!vehicle){this.reset();return false}
    if(this.last?.vehicle!==vehicle||this.last.state!==s){
      const from=this.last
      this.reset()
      // The player leaves Eagle to fly Columbia. Go out through Eagle's
      // window, across the gap and in at the left couch.
      if(from?.state===s&&from.vehicle==='lm'&&s.phase==='dock'&&from.lens.mode===2&&w.mode===2)
        this.motion={port:'eagle',vehicle:'lm',elapsed:passage,seconds:passage,inside:from.lens,outside:tracking(),onward:true}
    }
    const chosen=lens(w),was=this.last?.lens,onboard=aboard(s,w.mode)
    const now=performance.now(),time=f.clock-this.clock
    const dt=time>0?time:(now-this.tick)*.001
    this.clock=f.clock;this.tick=now
    // Before launch the normal view is already from the couch.
    const current=onboard?{...lens(w),mode:2}:lens(w)
    this.last={vehicle,lens:current,state:s}
    if(!this.motion&&was&&onboard!==(was.mode===2)){
      const port=vehicle==='lm'?(this.visit?'pilot':'eagle'):s.time<ESCAPE+.56?'forward':'left'
      const seconds=port==='forward'?forwardPassage:passage
      this.motion={port,vehicle,elapsed:onboard?0:seconds,seconds,inside:onboard?current:was,outside:onboard?was:current,
        portrait:port==='eagle'&&onboard&&this.portrait}
    }
    const move=this.motion
    if(!move)return false
    if(move.onward&&!onboard)move.onward=false
    if(!move.onward){
      if(onboard)move.inside=current
      else move.outside=current
    }
    const step=clamp(dt,0,.12)
    if(move.portrait){
      const from=move.pace??1,asked=this.portrait&&onboard?drift**lingering(move.elapsed/move.seconds):1
      move.pace=clamp(asked,from*Math.exp(-callOn*step),from*Math.exp(callOn*step))
    }
    move.elapsed+=step*(move.pace??1)*(onboard&&!move.onward?1:-1)
    if(move.onward&&move.elapsed<=0)Object.assign(move,{port:'left',vehicle,elapsed:.001,inside:current,onward:false,longitude:undefined})
    const progress=move.elapsed/move.seconds
    if(progress<=0||progress>=1){
      this.motion=undefined
      if(progress<=0)this.visit=false
      return false
    }
    try{
      const human=move.inside
      const lm=move.vehicle==='lm',entering=lm?undefined:w.boarding?.progress(f,s)
      if(!lm){
        Object.assign(w,human)
        cabinView(f,s,w.crew,aspect,human.yaw,human.pitch,human.zoom,w.shake,w.boardingNow(f,s),
          // Called away before the eye had reached the couch.
          entering!=null?()=>w.boarding.place(f.cam,sight(f.cam),entering,aspect):undefined)
        w.frameCamera(f,s)
      }
      const out=lm?f:f.beginOutside(),first=out.count
      Object.assign(w,move.outside)
      exterior(w,out,s)
      const pose=hullPose(out,first,lm)
      if(!pose){
        this.motion=undefined
        f.reset()
        return false
      }
      const inverse=pose.clone().invert()
      const outside=sight(out.cam,inverse)
      if(lm){
        Object.assign(w,human)
        lmView(f,s,pose,w.crew,aspect,human.yaw,human.pitch,human.zoom,w.shake,this.resting(s))
        w.frameCamera(f,s)
      }
      const inside=sight(f.cam,lm?inverse:undefined)
      const path=crossWindow(move.port,outside,inside,progress,move)
      project(f.cam,path,aspect,lm?pose:undefined)
      if(!lm){
        if((s.phase==='outward'||s.phase==='inward')&&!out.params[139])out.params[138]=smoother(.15,.66,progress)
        f.exposure=mix(out.exposure,f.exposure,smoother(.40,.78,progress))
        f.finishOutside(pose)
      }
      // The direct view normally omits its own face. Keep the head on
      // the same animated skeleton through the approach. The change to
      // first person happens during the interval in which the entire
      // head is behind the turning camera, before the eye is seated.
      if(move.port!=='pilot'&&progress<(move.port==='left'?.695:.749)||entering!=null&&w.boarding.outside(entering))ownHead(w,f,s,lm)
      this.rendered=f
    }finally{Object.assign(w,chosen)}
    return true
  }
}
