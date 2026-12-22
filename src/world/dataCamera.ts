import {smooth} from '../flight/math.ts'
import {Quaternion,type Matrix4} from 'three'
import {M,V,X,child,type Frame} from '../gpu/geometry.ts'
import {cameraX} from '../flight/closeout.ts'
import glove from '../data/glove.json' with {type:'json'}

/** The 70 mm data camera on the bracket of the chest controller, lens
 * forward. The bracket stands on top of the controller's front face
 * (AS11-40-5903 shows it there). Offsets are in the chest frame, metres. */
export const chestMount=(chest:Matrix4)=>child(chest,0,.564,.391,.07)
// Leave room for the handle in front of the MESA tool rail. The
// underside of the shoe is 107.5 mm below the lens axis.
export const cameraOnTable=(table:Matrix4)=>child(table,cameraX,.133,-.0965)
export const magazineBehind=.085
/** Where the right glove closes around the trigger handle, in the camera's own frame. */
export const cameraGrip:readonly [number,number,number]=[0,-.174,.017]
/** The left glove closes on the case above the other hand. */
export const leftGrip:readonly [number,number,number]=[.094,-.031,.013]

/** `other` is where the camera rests when it is not worn. It leaves that
 * place pinned to the glove (held) and ends locked on the bracket (mount). */
export interface WornCamera{mount:number,held:number,hand:number,turn:number,other?:Matrix4,magazine:boolean,exposure?:number,physical?:Matrix4}

function blend(a:Matrix4,b:Matrix4,u:number){
  if(u<=0)return a.clone()
  if(u>=1)return b.clone()
  const p=V().setFromMatrixPosition(a).lerp(V().setFromMatrixPosition(b),u)
  const q=new Quaternion().setFromRotationMatrix(a).slerp(new Quaternion().setFromRotationMatrix(b),u)
  return M().makeRotationFromQuaternion(q).setPosition(p)
}
// Raise the shoe vertically until the trigger clears the tool rail.
// Withdraw under the flats and carry beyond the clips before turning
// towards either shoulder. Both operators use the same clearance.
export function railPath(holder:Matrix4,other:Matrix4,u:number,packing=false){
  if(packing){
    const turn=smooth(0.225,1,u)
    const body=blend(holder,other,turn)
    const point=V().setFromMatrixPosition(body)
    point.y+=.165*smooth(.073,.236,u)*(1-turn)+0.083*smooth(.168,.355,u)*(1-smooth(.73,1,u))
    const edge=V(0,0,1).transformDirection(holder)
    const z=point.clone().sub(V().setFromMatrixPosition(holder)).dot(edge)
    const out=smooth(0.156,.46,u)*(1-smooth(.72,1,u))
    point.addScaledVector(edge,-out*Math.max(0,z+0.312))
    return body.setPosition(point)
  }

  if(u<=0)return holder.clone()
  if(u>=1)return other.clone()
  const edge=V(0,0,1).transformDirection(holder)
  const up=V(0,1).transformDirection(holder)
  const foot=V().setFromMatrixPosition(holder)
  const lift=smooth(.035,.274,u),withdraw=smooth(.231,.565,u)
  const clear=foot.clone().addScaledVector(up,.168*lift).addScaledVector(edge,-.267*withdraw)
  const turn=smooth(.437,1,u)
  const body=blend(holder,other,turn)
  const point=clear.lerp(V().setFromMatrixPosition(other),turn)
  return body.setPosition(point)
}
export function cameraFrame(c:WornCamera,chest:Matrix4,gloves:{k:number,glove:Matrix4}[]){
  if(c.physical)return c.physical
  const worn=chestMount(chest)
  if(!c.other)return worn
  // Attitude is planned. Position comes from the glove that carries it.
  const turned=blend(c.other,worn,c.turn)
  const palm=gloves.find(g=>g.k===c.hand)
  if(palm){
    const anchor=V(...glove.anchor).applyMatrix4(palm.glove)
    const point=c.hand>0?leftGrip:cameraGrip
    const grip=V(...point).transformDirection(turned).multiplyScalar(Math.hypot(...point))
    turned.setPosition(anchor.sub(grip))
  }
  return blend(blend(c.other,turned,c.held),worn,c.mount)
}
export function drawCamera(f:Frame,body:Matrix4,magazine:boolean,exterior=false){
  f.draw('filmBody',body,1,0,true,0,exterior)
  if(!magazine)return
  drawMagazine(f,child(body,0,0,-magazineBehind),0,0,1,exterior)
}
// Top bend of the clip in filmBack. Its hinge and keeper move during
// the drop and recovery but stay fixed while the magazine is on the body.
export const cameraHook=[0,.011,-magazineBehind-.0485] as const
// Both the moving mesh and its collision shapes pivot on the upper bend.
export const magazineGate=(q:number)=>child(M(0,.011,-.053).multiply(X(q*Math.PI)),0,-.011,.053)
export function drawMagazine(f:Frame,back:Matrix4,open:number,locked:number,ao=1,exterior=false){
  const gate=open?back.clone().multiply(magazineGate(open)):back
  f.draw('filmSnap',gate,1,0,true,0,exterior)
  f.draw('filmLock',child(gate,.012-.009*locked,-.027,-.053,1.57*locked),1,0,true,0,exterior)
  f.draw('filmBack',back,ao,0,true,0,exterior)
}
