import {M,X,Y,Z} from '../gpu/geometry.ts'
import {ground} from '../flight/terrain.ts'
import {mix,smooth} from '../flight/math.ts'
import type {Placement,Stride,Tread} from '../flight/steps.ts'
import type {State} from '../flight/state.ts'

/** Fit a support plane to the tread, whose centre is 50 mm ahead of
 * the ankle. Four samples on the lug rows and a centre sample capture
 * both pitch and roll. Positions are in the terrain's world frame. */
function contact(d:State['descent'],p:Placement){
  const co=Math.cos(p.yaw),si=Math.sin(p.yaw)
  const x=d.x+p.x+.05*si,z=d.z+p.z+.05*co
  const u=.056,v=.106
  const at=(i:number,j:number)=>ground(x+i*u*co+j*v*si,z-i*u*si+j*v*co)
  const a=at(-1,-1),b=at(1,-1),c=at(-1,1),e=at(1,1)
  const horizontal=(b+e-a-c)/(4*u),forward=(c+e-a-b)/(4*v)
  const height=.13*(a+b+c+e)+.48*ground(x,z)-.05*forward
  const roll=Math.atan(horizontal)
  const pitch=-Math.atan(forward*Math.cos(roll))
  return {height,pitch,roll}
}
type Swing=Pick<Stride['pads'][0],'origin'|'target'|'u'|'moving'>
type Support=Placement&{clearance:number,swing?:Swing}&Partial<Tread>
export function bootContact(s:State,p:Support,i:number,g?:Stride,air=0){
  const d=s.descent,x=d.x+p.x,z=d.z+p.z
  const pad=p.swing??g?.pads[i]
  const release=g?.liftoff?.feet[i]
  const from=release&&s.astronaut.dy>0?release.from:p
  let h,r,b
  if(pad?.moving&&(!release||release.swing&&s.astronaut.dy>0)){
    // A swinging boot has no contact normal. Interpolate between the
    // departing and landing planes, so crossing a crater in flight
    // doesn't drag the sole under the surface then kick it back up.
    const first=contact(d,pad.origin)
    // Planned steps have fixed destinations. Only free navigation can
    // alter the touchdown while the leg is swinging.
    const settling=p.swing?0:smooth(.64,.979,pad.u)
    const target=contact(d,pad.target),tread=settling>0?contact(d,from):target
    const last={height:mix(target.height,tread.height,settling),pitch:mix(target.pitch,tread.pitch,settling),roll:mix(target.roll,tread.roll,settling)}
    const u=smooth(0,1,pad.u)
    h=mix(first.height,last.height,u)
    r=mix(first.roll,last.roll,u)
    b=mix(first.pitch,last.pitch,u)
  }else{
    const plane=contact(d,from)
    h=plane.height;r=plane.roll;b=plane.pitch
  }
  if(air>0){
    const tuck=smooth(0,.235,air)
    h=mix(h,ground(d.x+s.astronaut.x,d.z+s.astronaut.z),tuck)+air
    b*=1-tuck;r*=1-tuck
  }
  const m=M(x,h+p.clearance,z).multiply(Y(p.yaw)).multiply(Z(r)).multiply(X(b+(p.pitch??0)))
  if(p.bank)m.multiply(Z(p.bank))
  return m
}
