import {footing,soleFrame,supportLimit,obstacleLift} from '../flight/soleSupport.ts'
import {ground} from '../flight/terrain.ts'
import {mix,smooth} from '../flight/math.ts'
import type {Placement,Stride,Tread} from '../flight/steps.ts'
import type {State} from '../flight/state.ts'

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
    const first=footing(d,pad.origin)
    // Planned steps have fixed destinations. Only free navigation can
    // alter the touchdown while the leg is swinging.
    const settling=p.swing?0:smooth(.64,.979,pad.u)
    const target=footing(d,pad.target),tread=settling>0?footing(d,from):target
    const last={height:mix(target.height,tread.height,settling),pitch:mix(target.pitch,tread.pitch,settling),roll:mix(target.roll,tread.roll,settling)}
    const u=smooth(0,1,pad.u)
    h=mix(first.height,last.height,u)+obstacleLift(d,pad.origin,pad.target,first.height,last.height,pad.u)
    r=mix(first.roll,last.roll,u)
    b=mix(first.pitch,last.pitch,u)
  }else{
    const plane=footing(d,from)
    h=plane.height;r=plane.roll;b=plane.pitch
  }
  if(air>0){
    const tuck=smooth(0,.235,air)
    h=mix(h,ground(d.x+s.astronaut.x,d.z+s.astronaut.z),tuck)+air
    b*=1-tuck;r*=1-tuck
  }
  const m=soleFrame(x,h+p.clearance,z,p.yaw,r,b+(p.pitch??0),p.bank)
  if(pad?.moving||air>0||p.pitch||p.bank)m.elements[13]=supportLimit(m,m.elements[13])
  return m
}
