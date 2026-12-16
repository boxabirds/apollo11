import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V,M,Y,child,type Frame} from '../gpu/geometry.ts'
import {smooth,mix} from '../flight/math.ts'
import {topRung} from '../flight/ladder.ts'
import {pullAt,deployedAt,resumeAt} from '../flight/firstStep.ts'
import type {Pose} from './body.ts'
import {composeView,type Tracking} from './firstCamera.ts'

// Quad IV pivots out from the lower rim. The marked shield is the
// *back* of the carrier. The equipment points into the bay in flight,
// up towards the sky half way through and outwards when lowered.
const pivotY=1.389,pivotZ=-2.973
const offset=M(0,-.478,-.983)
const quadrant=Y(.75*Math.PI)
const p=(frame:Matrix4,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(frame)
const hinge=(a:number)=>child(quadrant,0,pivotY,pivotZ,Math.PI*(1-a)).multiply(offset)
const stowed=hinge(0).invert()
export const swing=(t:number)=>smooth(pullAt+.493,deployedAt-.14,t)
export function carrier(craft:Matrix4,level:Matrix4,t:number){
  const w=swing(t)
  if(w===1)return level.clone()
  const frame=craft.clone().multiply(hinge(w))
  // Let the adjustable stays take the last few centimetres of load as
  // the crew's level work surface settles over the local ground slope.
  const q=smooth(.62,1,w)
  if(q===0)return frame
  const turn=new Quaternion().setFromRotationMatrix(frame)
  turn.slerp(new Quaternion().setFromRotationMatrix(level),q)
  return M().makeRotationFromQuaternion(turn).setPosition(p(frame).lerp(p(level),q))
}

const ringRadius=.012
export function ringAt(craft:Matrix4,t:number){
  const pull=smooth(pullAt,pullAt+.647,t)
  const recoil=smooth(pullAt+1.475,pullAt+2.304,t)
  const tension=pull-recoil
  const sway=Math.sin((t-pullAt-1.475)*7.87)*recoil*(1-smooth(pullAt+2.484,pullAt+4.561,t))
  return child(craft,-.611+.024*tension,3.584-.168*tension-.216*recoil,
    2.729+.240*tension+.025*sway,-.069-.119*tension-1.019*recoil+.116*sway)
}

export function releaseGrip(pose:Pose,craft:Matrix4,t:number){
  if(t<=topRung||t>=resumeAt||!pose.left||!pose.leftAxis)return
  const reach=smooth(topRung+.265,pullAt-.363,t)*(1-smooth(pullAt+1.463,pullAt+2.597,t))
  const open=(a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
  const release=open(topRung+.045,topRung+.405,pullAt-.416,pullAt-.103)
    +open(pullAt+.984,pullAt+1.412,pullAt+2.498,pullAt+2.813)
  const ring=ringAt(craft,t)
  const hand=pose.left.lerp(p(ring),reach)
  hand.addScaledVector(V(0,0,1).transformDirection(craft),Math.sin(Math.PI*reach)*.11)
  const axis=pose.leftAxis.lerp(V(0,1,0).transformDirection(ring),reach).normalize()
  pose.radiusLeft=mix(.018,ringRadius,reach)
  pose.gripLeft=1-.876*release
  if(reach>0||release>0){
    pose.shaftLeft=reach===1&&release<.23?
      {a:hand.clone().addScaledVector(axis,-.07),b:hand.clone().addScaledVector(axis,.07),r:ringRadius}:undefined
  }
  pose.look=.078+.184*smooth(topRung,topRung+.65,t)*(1-smooth(deployedAt-.09,resumeAt,t))
  pose.neckPitch=.167*smooth(pullAt-.51,pullAt+1.28,t)*(1-smooth(deployedAt,resumeAt,t))
}

function span(f:Frame,a:Vector3,b:Vector3,r:number,shade=1){
  const y=b.clone().sub(a),length=y.length()
  if(length<.0001)return
  const turn=new Quaternion().setFromUnitVectors(V(0,1,0),y.normalize())
  const mid=a.clone().lerp(b,.5)
  f.draw('cable',M().makeRotationFromQuaternion(turn).setPosition(mid).scale(V(r,length,r)),shade)
}
export function mesaLatch(f:Frame,craft:Matrix4,t=0){
  // The outer strip gathers into its upper seam. The inner restraint
  // and worktable remain locked to the rack until the station task.
  const hem=.597-.582*smooth(pullAt+.268,pullAt+.878,t)
  const top=child(craft,0,3.041,0,0,-Math.PI*.25).multiply(M(0,0,2.641))
  f.draw('mesaApron',top.scale(V(1,hem,1)))
  const ring=ringAt(craft,t)
  f.draw('mesaPull',ring)
  span(f,p(craft,-.611,3.535,2.594),p(ring,0,0,-.117),.006)
}

export function mesaRig(f:Frame,craft:Matrix4,level:Matrix4,t:number){
  const frame=carrier(craft,level,t)
  f.draw('mesaCase',frame.clone().multiply(stowed))
  mesaLatch(f,craft,t)
  const root=craft.clone().multiply(quadrant)
  for(const k of [-1,1]){
    const pin=p(root,.716*k,pivotY,pivotZ)
    const pivot=p(frame,.716*k,.478,.983)
    // Height-setting sleeve and fold-down tubular structure.
    span(f,pin,pivot,.025,.52)
    span(f,pivot,p(frame,k*.716,.992,.214),.016,.58)
    span(f,pivot,p(frame,k*.716,.596,.222),.022,.79)
    span(f,pivot,p(frame,k*.716,-.436,.207),.019,.7)
    span(f,pivot,p(frame,k*.676,.772,.17),.008,.53)
    span(f,pivot,p(frame,k*.712,.677,.146),.018,.51)
    span(f,p(frame,k*.692,-.38,.356),p(root,.906*k,3.072,-2.177),.008)
  }
  return frame
}

// Frame.draw snapshots each pose. Transform ONLY this batch; changing
// Frame's global origin would move Eagle or the natural sample sites.
// Apply the same matrix to the three dynamic cloth roots separately.
export function carryTools(f:Frame,start:number,delta:Matrix4){
  const m=M()
  for(let i=start;i<f.count;i++){
    const id=f.names[i]
    if(id==='basalt'||id==='breccia'||id==='scoria'||id==='sample10072')continue
    const slot=24*i
    m.fromArray(f.instances,slot).premultiply(delta)
    f.instances.set(m.elements,slot)
  }
}

export function bayView(view:Tracking,craft:Matrix4,t:number,aspect:number){
  const weight=smooth(topRung-1.87,topRung+.783,t)*(1-smooth(deployedAt-.096,resumeAt+1.137,t))
  if(weight<=0)return
  const out=smooth(pullAt-.113,pullAt+2.334,t)
  const grip=p(ringAt(craft,t))
  const reveal=p(craft,-1.68,2.53,3.204)
  const portrait=smooth(1.08,.53,aspect)
  const wide=V(-1.524,1.561,4.019).multiplyScalar(1.42+.427*portrait)
  const eye=V(-1.398,.517,1.711).multiplyScalar(1+.429*portrait).lerp(wide,out).transformDirection(craft)
  const length=mix(Math.hypot(1.398,.517,1.711)*(1+.429*portrait),wide.length(),out)
  composeView(view,grip.lerp(reveal,out),eye.multiplyScalar(length),mix(41,49,out),weight)
}
