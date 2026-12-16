import settling from '../data/settling.json'
import type {Matrix4} from 'three'
import {M,Y,Z} from '../gpu/geometry.ts'
import {DEG,clamp,mix,smooth} from '../flight/math.ts'
import {launchPropulsion} from '../flight/launchPropulsion.ts'
import {ESCAPE,SEP1,RING,SEP2,PERFORMANCE,pitchProgram} from '../flight/saturn.ts'

// Relative motion in the rotating flight plane. The two bodies start
// together with matching velocity. Gravity is common at staging, so the
// gap grows from their difference in specific force. Use the active
// stage's actual thrust and mass curves, including its ignition delay.
// Detached velocities are estimates from the nearby SA-507 flight
// manual §1 and CSM News Reference pp.142–143, not AS-506 tracking data.
export const discarded={
  first:{at:SEP1,pivot:13,rate:.000406,lag:.08,duration:.541,kick:-8.8,visible:24},
  interstage:{at:RING,pivot:44.81,rate:.000424,lag:0,duration:0,kick:0,visible:22},
  escape:{at:ESCAPE,pivot:105.7,rate:.000444,lag:0,duration:1.08,kick:37.39,visible:25},
  second:{at:SEP2,pivot:53,rate:.00106,lag:.03,duration:1.52,kick:-19.74,visible:30},
  skirt:{at:settling.skirt.release,pivot:73.16,rate:.00106,lag:0,duration:0,kick:0,visible:25}
}
type Part=keyof typeof discarded
const hz=60
const curves=new Map<Part,Float64Array>()
const roll=Math.PI/2 // roll program completed by 31.1 s
const unroll=Y(-roll),reroll=Y(roll)

function path(part:Part){
  const {at,rate,duration,visible,kick,lag}=discarded[part]
  const list=new Float64Array(5*(1+visible*hz))
  const aim=(d:number)=>(pitchProgram(at+d)-pitchProgram(at))*DEG-rate*d
  const angularRate=(aim(.05)-aim(-.05))/.1
  const tower=part==='escape'
  let x=0,y=0,z=0,vx=0,vy=0,vz=0
  for(let i=1;i<=visible*hz;i++){
    const start=(i-1)/hz,end=i/hz,t=(start+end)/2
    const angle=aim(t)
    const run=launchPropulsion(at+t,0,PERFORMANCE)
    const active=run.thrust/run.mass
    // Partial cells at ignition and burnout preserve the full impulse.
    const impulse=duration?kick*(clamp((end-lag)/duration)-clamp((start-lag)/duration)):0
    const coast=angularRate*t
    // Four-degree cant of the tower pull. Approximate the short
    // attitude transient as constant angular acceleration while driven.
    const cant=tower?4*DEG*(1+(Math.min(t/duration,1))**2):0
    const dV=impulse*Math.cos(cant)
    const dx=active*Math.sin(angle)/hz-dV*Math.sin(coast)
    const dy=dV*Math.cos(coast)-active*Math.cos(angle)/hz
    const dz=-impulse*Math.sin(cant)
    x+=(vx+dx*.5)/hz;y+=(vy+dy*.5)/hz;z+=(vz+dz*.5)/hz
    vx+=dx;vy+=dy;vz+=dz
    const a=aim(end),c=Math.cos(a),s=Math.sin(a),j=5*i
    list[j]=c*x+s*y
    list[j+1]=c*y-s*x
    list[j+2]=z
    list[j+3]=(angularRate*end-a)*smooth(0,.15,end)
    list[j+4]=tower?-4*DEG*(end<duration?(end/duration)**2:2*end/duration-1):0
  }
  return list
}
/** Matrix in active stack coordinates. Time is seconds since release.
 * Cache on first encounter so seek, photo mode and replay agree. */
export function discardPose(base:Matrix4,part:Part,elapsed:number){
  if(elapsed<=0)return base.clone()
  const {pivot,visible}=discarded[part]
  let list=curves.get(part)
  if(!list){list=path(part);curves.set(part,list)}
  const f=hz*Math.min(elapsed,visible),n=Math.min(Math.floor(f),hz*visible-1)
  const at=(i:number)=>mix(list[5*n+i],list[5*n+i+5],f-n)
  return base.clone().multiply(unroll).multiply(M(at(0),pivot+at(1),at(2))).multiply(Z(at(3)))
    .multiply(reroll).multiply(Z(at(4))).multiply(M(0,-pivot,0))
}
// The BPC is also visible through the cabin windows.
export const boostPose=(base:Matrix4,dt:number)=>discardPose(base,'escape',dt)

