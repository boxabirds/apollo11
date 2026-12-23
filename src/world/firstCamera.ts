import {V,type Frame} from '../gpu/geometry.ts'
import {angle,clamp,DEG,mix,smooth as transferWeight,smoother as smooth} from '../flight/math.ts'
import {firstFocus,leftAt,lineAt,offAt,padAt,rightAt,testAt,bothAt} from '../flight/firstStep.ts'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import type {Vector3} from 'three'

/** `full`: the bearing of the last composed shot that had the whole picture, rad. */
export interface Tracking {at:Vector3,eye:Vector3,fov:number,full?:number}
// Interpolate angular bearing and the logarithm of the range. Keep a
// positive camera radius, even between opposite ends of an orbit.
export function composeView(view:Tracking,goal:Vector3,offset:Vector3,lens:number,q:number,via?:number){
  if(q<=0)return
  const v=view.eye.clone().sub(view.at)
  const u=Math.atan2(v.x,v.z)
  // Bearings almost 180° apart can trade places across the shortest
  // arc as the actor turns. A fixed intermediate bearing chooses one
  // continuous winding, including when a seek starts mid-manoeuvre.
  const end=Math.atan2(offset.x,offset.z)
  const turn=via===undefined?angle(end-u):angle(via-u)+angle(end-via)
  const az=u+turn*q
  const el=mix(Math.asin(clamp(v.y/v.length(),-1,1)),Math.asin(clamp(offset.y/offset.length(),-1,1)),q)
  const r=Math.exp(mix(Math.log(v.length()),Math.log(offset.length()),q))
  view.at.lerp(goal,q)
  view.eye.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(r).add(view.at)
  view.fov=mix(view.fov,lens,q)
  if(q>=1)view.full=end
}

export function stepCamera(f:Frame,s:State,view:Tracking,aspect:number,center:Vector3){
  const a=s.astronaut,t=a.exitTime,d=s.descent
  const scale=Math.max(1,.79/Math.max(.48,aspect))
  if(a.ladder<1){
    const station=1-smooth(bothAt+.9,offAt,t)
    const side=smooth(.5,padAt-1,t)
    const wide=center.clone().add(V(-.18,.972,0))
    composeView(view,wide,V(2.15-1.06*side,.63,3.37-.54*side).multiplyScalar(scale**.35),49,station)
    const left=smooth(testAt-1.27,leftAt-1.2,t)
    const listen=smooth(leftAt+.35,lineAt+2.9,t)
    const next=smooth(lineAt+2.9,rightAt,t)*(1-smooth(rightAt,rightAt+1.62,t))
    // Follow the transfer from the pad to the soil. A fixed aim between
    // them loses the cuff over the top edge at the apex of the step.
    const transfer=transferWeight(testAt+.62,leftAt,t)
    const lift=Math.sin(Math.PI*transfer)
    const aim=V(d.x+4.556+.268*transfer,d.floor+.499-.055*transfer+.096*lift,d.z+.112)
    const r=1.15-.159*smooth(leftAt-1,leftAt+1,t)
    const zoom=left*(1-listen)+.51*next
    composeView(view,aim,V(.60,.501,1.05).multiplyScalar(r*scale**.65),38,zoom)
    f.shadowWidth=mix(16,6.2,zoom)
  }
  const q=firstFocus(s)
  const mark=a.prints[0]
  if(q>0&&mark){
    const x=d.x+mark.x+.05*Math.sin(mark.yaw),z=d.z+mark.z+.05*Math.cos(mark.yaw)
    const center=V(x,ground(x,z)-.002,z)
    const slide=smooth(.1,5.4,s.age-a.printAt)
    const az=mix(1.514,.21,smooth(.59,1.5,aspect))+.094*(1-2*slide)
    const el=(58+9*slide)*DEG
    const eye=V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
    const r=mix(.686,.521,smooth(.79,1.64,aspect))
    composeView(view,center,eye.multiplyScalar(r),31,q)
    f.shadowAt.lerp(center,q)
    f.shadowWidth=mix(f.shadowWidth,3.6,q)
    f.exposure=mix(f.exposure,16.4,smooth(.5,1,q))
  }
}
