import {Quaternion,type Matrix4,type Vector3} from 'three'
import {M,V,child,type Camera,type Frame} from '../gpu/geometry.ts'
import {DEG,clamp,smoother} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {project,sight,type Sight} from './windowFlight.ts'

// From the White Room into the left couch. The access arm and the cabin
// are drawn in different frames, so the path is kept in the cabin's own
// coordinates and the pad is drawn until the eye is through the hatch.
export const padCabin=child(M(),0,98.28,0,0,Math.PI*.5)
const inward=padCabin.clone().invert()
// In at the hatch and round to Armstrong, who is in his couch already, then back
// over Aldrin and Collins and down into Armstrong's own seat. The other two climb
// in along the middle of the cabin (ingressOrder.ts), close to any eye above the
// couches. The camera looks away from them until they lie down: a boot or a chest
// that near fills the picture with white cloth.
const men={collins:V(.62,.72,.73),aldrin:V(.01,.72,.73),armstrong:V(-.6,.72,.73)} // faces, once strapped in
type Key={at:number,eye?:Vector3,aim?:Vector3,yaw?:number,pitch?:number,fov?:number}
// Seconds, cabin coordinates in metres, and the lens in degrees. A turn is
// measured from the view from the seat. The first and last are the arm and the seat.
const way:Key[]=[
  {at:0,yaw:0,pitch:0},
  {at:1.35,eye:V(-.05,1.13,1.27),yaw:-26,pitch:-8,fov:66},
  {at:2.4,eye:V(-.24,1.24,.45),yaw:-102,pitch:-6,fov:56},
  {at:3.6,eye:V(-.46,1.3,.36),aim:men.armstrong,fov:41},
  {at:4.5,eye:V(-.47,1.29,.39),aim:men.armstrong,fov:31},
  {at:5.4,eye:V(-.43,1.28,.39),aim:men.armstrong,fov:36},
  {at:6.8,eye:V(-.33,1.29,.43),aim:men.aldrin,fov:37},
  {at:7.8,eye:V(-.21,1.34,.45),aim:men.aldrin,fov:43},
  {at:9.1,eye:V(-.1,1.33,.46),aim:men.collins,fov:43},
  {at:9.8,eye:V(-.11,1.27,.49),aim:men.collins,fov:47},
  {at:10.7,eye:V(-.36,1.06,.55),yaw:-55,pitch:0,fov:54},
  {at:12,yaw:0,pitch:0},
]
export const boardingSeconds=way[way.length-1].at
const sill=1.5      // m along the cabin: a lens nearer than this is in the hatch already
const within=2      // and needs only the keys from this one on
/** Seconds into the move at which the eye is inside and the sealed cabin,
 * with its crew, takes over from the open one on the pad. */
export const throughHatch=1.9
/** From here the commander's head is behind the camera, which is about to take its place. */
const intoHead=10.6
// The view leans from upright on the pad to lying in the couch on the way in.
const lean=(t:number)=>smoother(.5,3.4,t)
// Input from a player who flies carries the move on at up to this many times
// its own pace, taken up at this many e-foldings a second.
const briskly=4,quicken=5

const toRight=(turn:number)=>turn>0?turn-2*Math.PI:turn
const spin=(yaw:number,pitch:number)=>new Quaternion().setFromAxisAngle(V(0,1),yaw)
  .multiply(new Quaternion().setFromAxisAngle(V(1),pitch))
/** Cubic spline, at rest at both ends, with continuous acceleration between. */
export function spline(at:number[],x:number[]){
  const n=at.length,c=Array<number>(n).fill(0),v=Array<number>(n).fill(0)
  for(let i=1;i<n-1;i++){
    const a=at[i]-at[i-1],b=at[i+1]-at[i],k=1/(2*(a+b)-b*c[i-1])
    c[i]=a*k
    v[i]=(3*(b*(x[i]-x[i-1])/a+a*(x[i+1]-x[i])/b)-b*v[i-1])*k
  }
  for(let i=n-2;i>0;i--)v[i]-=c[i]*v[i+1]
  return (t:number)=>{
    let i=0
    while(i<n-2&&t>at[i+1])i++
    const h=at[i+1]-at[i],u=clamp((t-at[i])/h),r=1-u
    return r*r*(x[i]*(1+2*u)+h*v[i]*u)+u*u*(x[i+1]*(3-2*u)-h*v[i+1]*r)
  }
}
/** The way in from a view on the arm. The seat it was planned for may move
 * under it: the player's look and the wearer's breath come from the live one. */
export function boardingPath(from:Sight,seat:Sight){
  // The Director's shot of the arm ends in the hatch already, with a look towards the couch.
  const early=from.eye.z<sill,ahead=V(0,0,-1).applyQuaternion(from.orientation)
  const keys=early?[way[0],...way.slice(within)]:way
  const upright=early?new Quaternion():from.orientation.clone()
  const start=early?[toRight(Math.atan2(-ahead.x,-ahead.z)),Math.asin(clamp(ahead.y,-1,1))]:[0,0]
  const level=seat.orientation.clone().invert(),last=keys.length-1
  const points=keys.map(({eye,aim,yaw=0,pitch=0,fov},i)=>{
    const e=eye??(i?seat:from).eye,look=i?[yaw*DEG,pitch*DEG]:start
    if(aim){
      const d=aim.clone().sub(e).applyQuaternion(level),turn=Math.atan2(-d.x,-d.z)
      look[0]=toRight(turn)
      look[1]=Math.atan2(d.y,Math.hypot(d.x,d.z))
    }
    return [e.x,e.y,e.z,...look,fov??(i?seat:from).fov]
  })
  const [x,y,z,yaw,pitch,fov]=points[0].map((_,k)=>spline(keys.map(q=>q.at),points.map(p=>p[k])))
  const planned=seat.eye.clone(),lens=seat.fov
  return (t:number,live:Sight):Sight=>{
    const settle=smoother(keys[last-1].at,keys[last].at,t)
    return {
      eye:V(x(t),y(t),z(t)).addScaledVector(live.eye.clone().sub(planned),settle),
      orientation:upright.clone().slerp(live.orientation,lean(t)).multiply(spin(yaw(t),pitch(t))),
      fov:fov(t)+(live.fov-lens)*settle,near:Math.min(from.near,live.near),range:1
    }
  }
}

/** Follows the crew aboard. It belongs to the walk along the arm, so a
 * mission that starts or is restored in the cabin opens in the seat. */
export class BoardingMove{
  private last?:{state:State,pose:Sight,clock:number}
  private start?:{state:State,pose:Sight,path?:ReturnType<typeof boardingPath>}
  private elapsed=0
  private clock=0
  private pace=1
  private brisk=false
  reset(){this.start=this.last=undefined}
  /** Remember the view from the arm, whichever camera was chosen. */
  watch(f:Frame,s:State){
    this.start=undefined
    this.last={state:s,pose:sight(f.cam,inward),clock:f.clock}
  }
  /** The player has something to do. Go on to the seat without a jump. */
  carryOn(){if(this.start)this.brisk=true}
  /** Seconds along the move, while it lasts. */
  progress(f:Frame,s:State){
    if(this.last){
      if(this.last.state===s&&f.clock-this.last.clock<.25){
        this.start=this.last;this.elapsed=0;this.clock=this.last.clock
        this.pace=1;this.brisk=false
      }
      this.last=undefined
    }
    if(this.start?.state!==s){this.start=undefined;return}
    const dt=Math.max(0,f.clock-this.clock)
    if(this.brisk)this.pace=Math.min(briskly,this.pace*Math.exp(quicken*dt))
    this.elapsed+=dt*this.pace
    this.clock=f.clock
    if(this.elapsed>=boardingSeconds){this.start=undefined;return}
    return this.elapsed
  }
  place(cam:Camera,seat:Sight,t:number,aspect:number,vehicle?:Matrix4){
    const start=this.start!
    start.path??=boardingPath(start.pose,seat)
    project(cam,start.path(t,seat),aspect,vehicle)
  }
  /** Is the commander still seen from outside his own head? */
  outside(t:number){return t>=throughHatch&&t<intoHead}
}
