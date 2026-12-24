import {M,V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {bagOffer,bagRelease,bagTaken} from '../flight/firstStep.ts'
import {ground} from '../flight/terrain.ts'
import type {State} from '../flight/state.ts'
import {loose,type LooseSpec} from './loose.ts'
import {between,pos,type Actor} from './fieldKit.ts'
import {surfaceFrame} from './lander.ts'
import {attitude} from './gripJoint.ts'

// ALSJ 109:18:51–109:19:16. In the cabin the pilot offers the bag.
// The commander takes it and drops it before reporting on the porch.
// No film of the pass. Glove choice, stowage and release are estimates.
// https://apollojournals.org/alsj/a11/a11.step.html#1091851
export const bagAt=bagRelease
// In the first photograph, AS11-40-5850, it is on the commander's
// side. The journal suggests he later pushed it under the stage. We
// don't know where it first struck, so let the bounce and roll take
// it there. After landing, loose.ts lets a boot move it again.
const spinOver=1/60 // s, over which its first turn is measured
const rest={x:3.22,z:-2.34},radius=.225,roll=.42,rollTime=1.1,bounce=.17
export const bagSpec:LooseSpec={mass:4,mesh:'jettBag',friction:.9,restitution:0,damping:2.5,spin:1,soft:.6}

// Local to the lander. Through the pressure frame first, then clear
// of the aft end of the handrail before swinging over it.
// His elbow is out to the side at the height of the shoulder, and the hand
// comes round it from in front of him. The path bends a little to leave the
// forearm its room: past the elbow at .13 m the whole arm had to turn over.
const outward=[bagTaken,9.378],overRail=[9.065,9.82],raised=[8.973,9.605] // s
const bend={x:-.048,z:-.084,lean:-.046} // m and rad, halfway from taken to dropped
function carried(d:State['descent'],t:number){
  const low=smooth(5.728,7.556,t),pass=smooth(7.39,bagOffer,t)
  const out=smooth(outward[0],outward[1],t)
  const over=smooth(overRail[0],overRail[1],t)
  const bent=Math.sin(Math.PI*clamp((t-bagTaken)/(bagRelease-bagTaken)))**2
  const x=-.154+.224*low+.049*pass+.55*over+bend.x*bent
  const y=4.864-.764*low-.049*pass+.37*smooth(raised[0],raised[1],t)
  const z=1.524+.241*low+.403*pass+.311*out+.239*over+bend.z*bent
  // The neck leads the weight as the arm swings outboard.
  const tilt=-.68*smooth(8.848,9.345,t)
  return child(surfaceFrame(d.x,d.floor,d.z),x,y,z,bend.lean*bent,0,tilt).multiply(M(0,-radius,0))
}
export function jettisonBag(s:State,f:Frame,commander?:Actor,pilot?:Actor){
  const a=s.astronaut,d=s.descent,t=a.exitTime
  if(s.phase!=='eva'&&t<bagAt)return
  const age=t-bagAt+(a.ladder>=1?60:0)
  const falling=dropped.get(s)
  dropped.set(s,age<clearOfGlove)
  const frame=age<0?carried(d,t):released(d,age,falling&&age>=clearOfGlove)
  if(pilot&&t<9.67){
    const support=carried(d,Math.min(t,bagTaken))
    const hold=1-smooth(bagTaken,9.657,t)
    pilot.pose.left!.lerp(pos(support,0,.226,-.224),hold)
    pilot.pose.gripLeft=.216
    pilot.pose.leftAxis!.lerp(V(1,0,0).transformDirection(support),hold).normalize()
  }
  if(commander&&t>7.948&&t<10.19){
    const neck=carried(d,Math.min(t,bagRelease))
    const hold=smooth(7.948,bagTaken,t)*(1-smooth(bagRelease,10.19,t))
    commander.pose.right!.lerp(pos(neck,0,.442,0),hold)
    commander.pose.gripRight=1-.723*smooth(7.948,8.35,t)*(1-smooth(8.51,bagTaken,t))-.672*smooth(bagRelease,9.92,t)*(1-smooth(10.019,10.19,t))
    commander.pose.rightAxis!.lerp(V(0,1,0).transformDirection(neck),hold).normalize()
    commander.pose.radiusRight=.041
  }
  f.draw('jettBag',frame)
  return frame
}
// It falls this long before the solver has it, s: until then his open glove is still round its neck.
const clearOfGlove=.3
// The bag was that near his glove in the last picture of this walk.
const dropped=new WeakMap<State,boolean>()
function released(d:State['descent'],age:number,letGo=false){
  const floor=ground(d.x+rest.x,d.z+rest.z)+radius
  const start=carried(d,bagAt),from=pos(start,0,radius,0)
  const height=from.y-floor,fall=Math.sqrt(2*height/MOON_G)
  const land=1-roll/Math.abs(d.z+rest.z-from.z)
  function frame(t:number){
    const u=clamp(t/fall),after=Math.max(0,t-fall)
    const up=bounce*MOON_G*fall,hop=clamp(after,0,2*up/MOON_G)
    const settle=smooth(0,rollTime,after)
    const along=after>0?mix(land,1,settle):land*u
    const y=floor+height*(1-u*u)+up*hop-.5*MOON_G*hop*hop
    const turn=between(start,Y(.7).multiply(X(-1.38)),Math.min(1,u*.76+.24*settle))
    return turn.setPosition(mix(from.x,d.x+rest.x,along),y,mix(from.z,d.z+rest.z,along)).multiply(M(0,-radius,0))
  }
  // It leaves his glove at the speed of the fall that ends beside the stage. All that comes after is up to
  // the bag and the ground. After a jump in time it lies where the script has it.
  const early=attitude(frame(age+spinOver)).multiply(attitude(frame(age)).invert()).normalize()
  const initial=letGo?{center:V(0,radius),velocity:V((d.x+rest.x-from.x)*land/fall,-MOON_G*age,(d.z+rest.z-from.z)*land/fall),
    angular:V(early.x,early.y,early.z).multiplyScalar(2*Math.sign(early.w)/spinOver)}:undefined
  return loose({key:'jettisonBag',spec:bagSpec,age,frame,from:fall,initial})
}
