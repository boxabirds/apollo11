import {MOON_G} from './dynamics.ts'
import {clamp,smooth} from './math.ts'
import type {Stride} from './steps.ts'

// Allton, JSC-23454, pp. 48–49. Box plus packing mesh varied by
// serial number, 6.89–8.9 kg. We use 7.6 kg before adding the samples.
export const packedBoxMass=7.6
const armHz=5
/** `hands` is the previous tick's carryHands, for the rate it moves at. */
export type Suspension={q:number[],rate:number[],yawRate:number,hands?:number[]}
export const supported=():Suspension=>({q:[0,0,0,0,0,0],rate:[0,0,0,0,0,0],yawRate:0})

// Where the two gloves would be with no load between them.
export function carryHands(g:Stride){
  const drive=smooth(.055,.88,g.cadence)
  return [.052*g.balance,.041*(g.load-.431)*drive+g.rise,.019*g.load*drive,
    .097*(g.load-.5)*drive+.026*g.forward,-.068*g.balance,.113*g.roll]
}
/** Effective six-axis spring at the midpoint between the gloves.
 * Translation relative to the upper body, then pitch/yaw/roll in rad.
 * Forces arise from stance loading, horizontal acceleration and the
 * handle's 0.48 m offset when turning. No motion is driven by wall time.
 * Stiffness and damping approximate two compliant, actively held arms. */
export function carryStep(g:Stride,dt:number,mass:number){
  const b=g.carriage??=supported(),q=b.q,d=b.rate
  const co=Math.cos(g.previous.yaw),si=Math.sin(g.previous.yaw)
  const angular=clamp((g.turn-b.yawRate)/dt,-7,7)
  b.yawRate=g.turn
  const x=g.ax*co-g.az*si+.482*angular
  const z=g.az*co+g.ax*si-.482*g.turn*g.turn
  const hands=carryHands(g),before=b.hands??hands
  b.hands=hands
  // Moments for a rectangular load about its centre of mass. The hands
  // apply supporting forces 0.219 m from that centre, one on each side.
  const w=.46,h=.21,l=.277
  const inertia=[mass,mass,mass,mass*(l*l+h*h)/12,mass*(w*w+l*l)/12,mass*(w*w+h*h)/12]
  // Two arms braced on a box hold it stiffly: about 5 Hz, an estimate,
  // well above the two steps a second of a walk. Nearer the pace of a
  // stride the box would rise as the shoulders fell and seem to float.
  const brace=mass*(2*Math.PI*armHz)**2
  const springs=[brace,brace,brace,8.45,15.4,10.82]
  const beyond=[.123,.112,.072,.203,.223,.236]
  const force=[-mass*x*.71,0,-mass*z*.67,-mass*.029*z-inertia[3]*MOON_G*.128,-inertia[4]*angular,mass*.029*x]
  const n=Math.max(1,Math.ceil(dt*120)),step=dt/n
  for(let k=0;k<n;k++)for(let j=0;j<6;j++){
    const c=1.41*Math.sqrt(inertia[j]*springs[j])
    // The arms damp the load's motion relative to the gloves, not to the
    // ground. Damped against the ground, the load trailed half a bob
    // behind the gloves at the pace of a stride and seemed to float.
    const a=(springs[j]*(hands[j]-q[j])+force[j]-c*(d[j]-(hands[j]-before[j])/dt))/inertia[j]
    d[j]+=a*step
    q[j]+=d[j]*step
    if(Math.abs(q[j])>beyond[j]){
      q[j]=Math.sign(q[j])*beyond[j]
      d[j]*=.14
    }
  }
}
