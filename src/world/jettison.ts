import {M,X,Y,type Frame} from '../gpu/geometry.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {exitCrawl} from '../flight/ladder.ts'
import {porchTime} from '../flight/firstStep.ts'
import {ground} from '../flight/terrain.ts'
import type {State} from '../flight/state.ts'
import {loose,type LooseSpec} from './loose.ts'

// Lunar Surface Journal 109:18:51 to 109:19:16. The pilot passed out a
// bag of rubbish, the commander said "Got it" at 109:18:53 and dropped it
// to the surface before reporting himself on the porch. AS11-40-5850, his
// first picture, shows it on sunlit ground beside the descent stage, on
// his own side of the ladder. Where it first landed and when he pushed
// it there are not recorded, so it falls straight to that place here.
const gotIt=109*3600+18*60+53,onPorch=109*3600+19*60+16
export const bagAt=exitCrawl*(gotIt-porchTime)/(onPorch-porchTime)
// Site frame, metres: +x to the ladder, +z to the pilot's side.
const from={x:3.12,y:3.86,z:-.5},rest={x:3.22,z:-2.34}
const radius=.225,roll=.42,rollTime=1.1,bounce=.17
// Once down, a boot can kick it (loose.ts). Soft: a sack of rubbish
// takes up little of a kick and does not bounce. Its weight is not
// recorded: 4 kg is the game's guess.
export const bagSpec:LooseSpec={mass:4,mesh:'jettBag',friction:.9,restitution:0,damping:2.5,spin:1,soft:.6}
export function jettisonBag(s:State,f:Frame){
  const a=s.astronaut,d=s.descent
  if(a.exitTime<bagAt)return
  const age=a.exitTime-bagAt+(a.ladder>=1?60:0)
  // Loose once it has landed, not in its fall from the porch.
  const frame=loose({key:'jettisonBag',spec:bagSpec,age,frame:t=>bagFrame(d,t),from:drop(d).fall})
  f.draw('jettBag',frame)
  return frame
}
function drop(d:State['descent']){
  const floor=ground(d.x+rest.x,d.z+rest.z)+radius
  const height=d.floor+from.y-floor
  return {floor,height,fall:Math.sqrt(2*height/MOON_G)}
}
function bagFrame(d:State['descent'],t:number){
  const {floor,height,fall}=drop(d),u=clamp(t/fall)
  const after=Math.max(0,t-fall)
  // One low rebound, then a short roll that dies away in the dust.
  const up=bounce*MOON_G*fall,hop=clamp(after,0,2*up/MOON_G)
  const settle=smooth(0,rollTime,after)
  const land=1-roll/Math.abs(rest.z-from.z)
  const along=after>0?mix(land,1,settle):land*u
  const y=floor+height*(1-u*u)+up*hop-.5*MOON_G*hop*hop
  const turn=2.2*Math.min(t,fall)+1.9*settle
  const frame=M(d.x+mix(from.x,rest.x,along),y,d.z+mix(from.z,rest.z,along))
    .multiply(Y(.7)).multiply(X(-turn+2.2*fall+1.9-1.38)).multiply(M(0,-radius,0))
  return frame
}
