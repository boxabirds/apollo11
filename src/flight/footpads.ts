import g from '../data/spacecraft.json'
import {landingYaw} from './eagle.ts'
import {fullStroke} from './gear.ts'
import {ground,footprint} from './terrain.ts'
import {clamp,TAU} from './math.ts'
import type {State} from './state.ts'

type Point={x:number,y:number,z:number}
export type Support={sink:number,settled?:number}
const [py,pz]=g.knee,[fy,fz]=g.socket

/** From unloaded piston and local compression direction to the seated ball
 * joint and the two tilt angles of the swivelling footpad. All in metres. */
export function seat(contact:Point,dir:Point,support?:Support|null){
  const settled=support?.settled??1,sink=(support?.sink??.019)*settled
  let stroke=0
  for(let j=0;j<3;j++){
    const y=ground(contact.x+stroke*dir.x,contact.z+stroke*dir.z)-sink
    stroke=clamp((y-contact.y)/dir.y,-.246*settled,fullStroke)
  }
  return stroke
}
export function angles(x:number,z:number){
  const dx=(ground(x+.32,z)-ground(x-.32,z))/.64
  const dz=(ground(x,z+.32)-ground(x,z-.32))/.64
  return {bank:Math.atan(dx),pitch:-Math.atan(dz)}
}

export type Dish=Point&{nx:number;ny:number;nz:number}
type Landing=State['descent']
// Equivalent to Rz(bank) Rx(pitch) Ry(yaw) in surfaceFrame. The physics
// worker does not depend on any matrix or WebGPU display classes.
function axes(bank:number,pitch:number){
  const a=Math.sin(bank),b=Math.cos(bank),c=Math.sin(pitch),d=Math.cos(pitch)
  return (x:number,y:number,z:number)=>({x:b*x-a*(d*y-c*z),y:a*x+b*(d*y-c*z),z:c*y+d*z})
}
export function footprints(d:Landing){
  const bed=footprint(d.x,d.z)
  const frame=axes(Math.atan(bed.dx),-Math.atan(bed.dz))
  const length=Math.hypot(py-fy,pz-fz)
  const dishes:Dish[]=[]
  for(let k=0;k<4;k++){
    const yaw=landingYaw+k*TAU/4
    const u=Math.sin(yaw),v=Math.cos(yaw)
    const support=frame(fz*u,0,fz*v)
    const contact={x:d.x+support.x,y:d.floor+support.y,z:d.z+support.z}
    const dir=frame((pz-fz)*u/length,(py-fy)/length,(pz-fz)*v/length)
    const stroke=seat(contact,dir,d.impact)
    const axis=frame(0,fy,0)
    const x=contact.x+stroke*dir.x+axis.x
    const y=contact.y+stroke*dir.y+axis.y
    const z=contact.z+stroke*dir.z+axis.z
    const {bank,pitch}=angles(x,z)
    const n=axes(bank,pitch)(0,1,0)
    dishes.push({x:x-fy*n.x,y:y-fy*n.y,z:z-fy*n.z,nx:n.x,ny:n.y,nz:n.z})
  }
  return dishes
}
// Inside and outside of the revolved dish in models/landingGear.mjs.
// The small radial ribs and fittings do not participate in interception.
export function padHit(p:Dish,x:number,y:number,z:number){
  const a=x-p.x,b=y-p.y,c=z-p.z
  if(Math.abs(a)>.55||Math.abs(c)>.55)return false
  const h=a*p.nx+b*p.ny+c*p.nz
  const r2=a*a+b*b+c*c-h*h
  if(h>.177||h<.002||r2>.48*.48)return false
  const r=Math.sqrt(Math.max(0,r2))
  const top=r<.096?.134:r<.288?.094:r<.388?.091+.18*(r-.288):.109+.056*clamp((r-.388)/.072)
  const base=r<.289?.002:r<.358?.002+.025*(r-.289)/.069:r<.413?.027+.040*(r-.358)/.055:.067+.070*(r-.413)/.056
  return h<=top&&h>=base
}
