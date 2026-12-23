import type {Matrix4,Vector3} from 'three'
import {V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import {DEG,clamp,mix,smooth,smoother} from '../flight/math.ts'
import {leaving,restSeconds,windowPass} from '../flight/pace.ts'
import {lensRange} from './lensLimits.ts'
import type {CrewMember} from './astronaut.ts'

// Armstrong in Eagle after the walk, helmet off, from where Aldrin stood when he took
// AS11-37-5528. Metres in the frame of the panel lettering: the commander on the left,
// at x<0, forward at z<0. Where he stands and what he does are read off that picture and
// its neighbours by eye.
const floor=-1.682
export const stands={x:-.56,z:.16,turn:133*DEG} // from straight aft, round to Aldrin's side
const from=V(.66,.07,.42),to=V(.27,.02,-.06),aim=V(-.5,0,.1) // the lens goes slowly nearer
const wide=52,close=34    // degrees
// His own window is behind him. A photographer opens the lens for the cabin.
const opened=1.8
// What he looks at through his window: near its inner edge, or the lens would see only the white of his eye.
export const outside=V(-.31,.12,-2.2)
// He is looking out as the camera comes in, turns to it, looks out once more and back.
// Seconds at which the head starts and ends a turn; the eyes go first.
const turns=[[4.3,5.2],[9.2,10],[11.6,12.5]] as const,eyesLead=.25
const atCamera=(t:number)=>smoother(...turns[0],t)-smoother(...turns[1],t)+smoother(...turns[2],t)
const share=.62,most=.85  // of a turn that the neck makes, the eyes make the rest; radians
const drift=.026          // radians, he does not hold his head still
const tired=.07           // radians, the head hangs a little
export const restLens=(t:number)=>smooth(.3*windowPass,windowPass,t)*(1-smooth(leaving,restSeconds-.3*windowPass,t))

export function restCamera(f:Frame,body:Matrix4,aspect:number,t:number,yaw:number,pitch:number,zoom:number){
  const u=smoother(windowPass*.7,leaving,t),{cam}=f
  cam.eye.copy(from).lerp(to,u)
  const way=aim.clone().sub(cam.eye).applyMatrix4(X(pitch)).applyMatrix4(Y(yaw))
  cam.target.copy(cam.eye).add(way).applyMatrix4(body)
  cam.eye.applyMatrix4(body)
  cam.vertical.set(0,1,0).transformDirection(body)
  cam.fov=2*Math.atan(Math.tan(mix(wide,close,u)*DEG/2)*clamp(zoom,...lensRange))/DEG
  cam.near=.012
  cam.build(aspect)
  f.exposure*=mix(1,opened,restLens(t))
}
export function restingCommander(f:Frame,man:CrewMember,body:Matrix4,t:number){
  const base=child(body,stands.x,floor,stands.z,0,stands.turn)
  const lens=from.clone().lerp(to,smoother(windowPass*.7,leaving,t)),face=V(stands.x,.02,stands.z)
  const bearing=(p:Vector3)=>{
    const d=p.clone().sub(face),a=Math.atan2(d.x,d.z)-stands.turn
    return Math.atan2(Math.sin(a),Math.cos(a))
  }
  const q=atCamera(t),seen=atCamera(t+eyesLead)
  const look=clamp(mix(bearing(outside),bearing(lens),q)*share,-most,most)
  const level=(p:Vector3)=>Math.hypot(p.x-face.x,p.z-face.z)
  // The eyes sweep round with the turn, and the neck follows them (body.ts).
  const [a,b]=[bearing(outside),bearing(lens)],way=mix(a,b,seen)+stands.turn,far=mix(level(outside),level(lens),seen)
  const sees=V(Math.sin(way),0,Math.cos(way)).multiplyScalar(far).add(face)
  sees.y=mix(outside.y,lens.y,seen)
  man.render(f,base,{
    step:0,move:0,eva:false,deck:true,clothing:'open',
    look:look+drift*Math.sin(.53*t),neckPitch:tired+drift*Math.sin(.71*t+1),
    gaze:sees.applyMatrix4(body)
  })
}
