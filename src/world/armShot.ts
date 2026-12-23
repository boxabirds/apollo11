import {V} from '../gpu/geometry.ts'
import type {Vector3} from 'three'
import {hatchDistance} from '../flight/state.ts'
import {DEG,mix,smoother} from '../flight/math.ts'
import {armLevel} from './access.ts'
import {spline} from './boardingMove.ts'

// The Director's picture of the walk along the access arm. It begins in Armstrong's
// eyes. Then the camera goes on ahead of him, turns round to his face, and keeps in
// front of him through the door of the White Room and up the steps, back through the
// hatch of Columbia. As he bends to come in it looks round towards his couch, and the
// boarding move goes on from there (boardingMove.ts). All of it follows his place on
// the arm, so it stops when he stops and goes back when he goes back.

/** Metres walked at which the camera leaves his eyes. */
export const leavesHim=4.6
/** By here he has gone out of the picture behind the camera, which may look round. */
export const pastHim=5.9
/** From here to `lookIn` the camera is in front of him and he is in the picture. */
export const facingHim=9.6
export const lookIn=14.3
/** By here he is out of the picture: higher up the steps his head is above the lamps, and his face is dark. */
export const awayFrom=14.85
const nearlyIn=15.2,quick=.85 // most of the way to his couch is behind the camera here, and it goes on slowly to the hatch
const steps=14.8
const turned=[5.4,facingHim] as const
// Its way: metres walked, metres towards the hatch from him, height above the arm, metres to his right.
const way=[
  {at:0,ahead:0,up:0,side:0},
  {at:leavesHim,ahead:0,up:0,side:0},
  {at:7.4,ahead:1.25,up:1.66,side:.4},
  {at:facingHim,ahead:2.25,up:1.66,side:.12},
  {at:12.6,ahead:2.45,up:1.72,side:.1},
  {at:14.3,ahead:2.14,up:1.7,side:.02},
  {at:steps,ahead:1.62,up:1.68,side:.02},
  {at:hatchDistance,ahead:1.6,up:1.65,side:.1},
]
const key=(k:'ahead'|'side')=>spline(way.map(w=>w.at),way.map(w=>w[k]))
const ahead=key('ahead'),side=key('side')
const height=spline(way.slice(3).map(w=>w.at),way.slice(3).map(w=>w.up))
const portrait=44,inside=56  // degrees
// Half way round neither the door nor he is ahead. From his right side of the arm, with a wider
// lens tipped down across it, the walkway stays in the picture until he comes into it.
const wider=10,down=20*DEG
const closer=[7.8,10.4] as const // metres walked while the lens narrows to the portrait
const couch=-102*DEG,level=-.1 // the way to his couch: from straight in, to the right, and up
const stand=1.6,bend=.86      // m, his face above his boots, and how far it comes down at the hatch
const least=1.2               // m: nearer than this the aim does not follow him

export type ArmView={eye:Vector3,yaw:number,pitch:number,fov:number}
/** `eyes` is the view from his own head. Yaw is to the left of the way to the hatch. */
export function armShot(p:number,him:{x:number,y:number,duck:number},eyes:ArmView):ArmView{
  if(p<=leavesHim)return eyes
  const own=smoother(leavesHim,facingHim,p),half=smoother(...turned,p),inwards=mix(smoother(lookIn,hatchDistance,p),smoother(lookIn,nearlyIn,p),quick)
  const eye=V(mix(eyes.eye.x,him.x,own)-ahead(p),mix(eyes.eye.y,armLevel+height(p),own),mix(eyes.eye.z,0,own)-side(p))
  // Round by his right, which is a turn to the left as he walks.
  const dx=Math.max(least,him.x-eye.x),dy=him.y+stand-bend*him.duck-eye.y
  const face=Math.PI+Math.atan2(eye.z,dx),tilt=Math.atan2(dy,dx)
  const round=4*half*(1-half),close=smoother(...closer,p)
  return {
    eye,yaw:mix(mix(eyes.yaw,face,half),2*Math.PI+couch,inwards),
    pitch:mix(mix(eyes.pitch,tilt,half)-down*round,level,inwards),
    fov:mix(mix(eyes.fov+wider*round,portrait,close),inside,inwards)
  }
}
