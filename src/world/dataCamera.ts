import {Quaternion,type Matrix4} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import glove from '../data/glove.json' with {type:'json'}

/** The 70 mm data camera on the bracket of the chest controller, lens
 * forward. The bracket stands on top of the controller's front face
 * (AS11-40-5903 shows it there). Offsets are in the chest frame, metres. */
export const chestMount=(chest:Matrix4)=>child(chest,0,.479,.356,.07)
export const magazineBehind=.085
/** Where the right glove closes on the body, in the camera's own frame. */
export const cameraGrip=[-.052,-.03,0] as const
/** The left glove closes on the other side. */
export const leftGrip=[-cameraGrip[0],cameraGrip[1],cameraGrip[2]] as const

/** `other` is where the camera rests when it is not worn. It leaves that
 * place pinned to the glove (held) and ends locked on the bracket (mount). */
export interface WornCamera{mount:number,held:number,hand:number,turn:number,other?:Matrix4,magazine:boolean}

function blend(a:Matrix4,b:Matrix4,u:number){
  if(u<=0)return a.clone()
  if(u>=1)return b.clone()
  const p=V().setFromMatrixPosition(a).lerp(V().setFromMatrixPosition(b),u)
  const q=new Quaternion().setFromRotationMatrix(a).slerp(new Quaternion().setFromRotationMatrix(b),u)
  return M().makeRotationFromQuaternion(q).setPosition(p)
}
export function cameraFrame(c:WornCamera,chest:Matrix4,gloves:{k:number,glove:Matrix4}[]){
  const worn=chestMount(chest)
  if(!c.other)return worn
  // Attitude is planned. Position comes from the glove that carries it.
  const turned=blend(c.other,worn,c.turn)
  const palm=gloves.find(g=>g.k===c.hand)
  if(palm){
    const anchor=V(...glove.anchor).applyMatrix4(palm.glove)
    const grip=V(...c.hand>0?leftGrip:cameraGrip).transformDirection(turned).multiplyScalar(Math.hypot(...cameraGrip))
    turned.setPosition(anchor.sub(grip))
  }
  return blend(blend(c.other,turned,c.held),worn,c.mount)
}
export function drawCamera(f:Frame,body:Matrix4,magazine:boolean,exterior=false){
  f.draw('filmBody',body,1,0,true,0,exterior)
  if(!magazine)return
  const back=child(body,0,0,-magazineBehind)
  f.draw('filmSnap',child(back,0,.061,.018),1,0,true,0,exterior)
  f.draw('filmLock',child(back,0,.064,.018),1,0,true,0,exterior)
  f.draw('filmBack',back,1,0,true,0,exterior)
}
