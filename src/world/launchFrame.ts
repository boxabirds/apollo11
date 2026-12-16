import type {Matrix4,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {DEG,clamp,mix,smooth} from '../flight/math.ts'
import {SEP1,RING,ESCAPE,SEP2} from '../flight/saturn.ts'

// The portrait lens widens vertically. Protect the much narrower
// horizontal field while the stack turns over. Keep the director's
// distance and optical centre wherever the silhouette already fits.
// Apply this before user pan, zoom and camera-orbit offsets.
export function frameLaunch(at:Vector3,eye:Vector3,base:Matrix4,t:number,fov:number,aspect:number){
  if(aspect>1.45||t<=35||t>=10300)return
  const weight=smooth(35,90,t)*(1-smooth(10222,10300,t))
  const first=smooth(SEP1+.95,SEP1+8,t)
  const second=smooth(SEP2+.95,SEP2+8,t)
  const ring=smooth(RING,RING+4,t),tower=smooth(ESCAPE+.65,ESCAPE+5,t)
  const clearance=(t0:number)=>smooth(t0-3,t0+1.1,t)*(1-smooth(t0+1.1,t0+5,t))
  const stern=mix(first*(42.06+2.26*ring),68.81,second)
  const nose=mix(110.69,101.74,tower)
  const tail=stern-5*clearance(SEP1)-6*clearance(SEP2)
  const top=nose+7*clearance(ESCAPE)
  const forward=at.clone().sub(eye).normalize(),right=V().crossVectors(forward,V(0,1,0)).normalize()
  const axis=V(0,1,0).transformDirection(base)
  const k=.885*Math.tan(.5*fov*DEG)*Math.max(.78,aspect)
  // Support of a disk against a side plane with inward slope k.
  function edge(sign:number){
    const n=right.clone().multiplyScalar(sign).addScaledVector(forward,-k)
    const radial=Math.sqrt(Math.max(0,n.lengthSq()-n.dot(axis)**2))
    const disk=(y:number,r:number)=>n.dot(V(0,y,0).applyMatrix4(base).sub(eye))+radial*r
    return Math.max(disk(tail,6.2-2.35*first-2.73*second),disk(stern+4,6-1*first-1.7*second),
      disk(top,.36+.72*tower),disk(nose-4,2.05))
  }
  const left=edge(-1),positive=edge(1)
  const shift=clamp((positive-left)*.5,-Math.max(0,left),Math.max(0,positive))*weight
  const extra=Math.max(0,(positive+left)*.5/k)*weight
  at.addScaledVector(right,shift)
  eye.addScaledVector(right,shift).addScaledVector(forward,-extra)
}

