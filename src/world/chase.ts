import type {Vector3} from 'three'
import {angle,clamp,smooth} from '../flight/math.ts'
import {EVA_WALK} from '../flight/locomotion.ts'
import {landingYaw} from '../flight/eagle.ts'
import type {State} from '../flight/state.ts'
import {nearest} from './lensLimits.ts'

/** The director's walking shot on the Moon: the commander from a rear
 * quarter. While he walks the camera swings in behind him, at a pace that
 * grows with his speed. Standing still it stays where it is, so turning on
 * the spot or a look round never drags it. Only the picture depends on it. */
// The walking shot's offset from the subject before any turn (world.ts), m.
export const walkOffset={x:-2.48,y:1.23,z:4.59}
const offsetBearing=Math.atan2(walkOffset.x,walkOffset.z)
// Off his back by this much, so he does not hide the way ahead, rad.
const quarter=.3
// Turn rate of the swing at walking speed, per second. Most of a turn
// is made up in about a second and a half of walking.
const swing=1.6
// Ignore the sway of a planted stance, m/s.
const still=.05
const longestFrame=.1 // s
export class Chase{
  /** The turn applied to walkOffset, rad. */
  turn?:number
  private last=-1
  /** The turn for this frame. `clock` is wall-clock seconds. */
  follow(s:State,clock:number){
    const a=s.astronaut,dt=clamp(clock-this.last,0,longestFrame)
    this.last=clock
    if(s.phase!=='eva'||a.ladder<1||this.turn===undefined){this.turn=landingYaw;return this.turn}
    const speed=Math.hypot(a.dx,a.dz)
    if(a.work||speed<still)return this.turn
    const behind=a.heading+Math.PI+quarter-offsetBearing
    const k=1-Math.exp(-swing*dt*clamp(speed/EVA_WALK,0,1))
    this.turn=angle(this.turn+angle(behind-this.turn)*k)
    return this.turn
  }
}

/** The player's zoom on the Moon closes in on the commander and not on the
 * point the director happens to aim at, which during a job can be a tool or
 * the ground beside him. It stops short of the suit. */
// Closest the lens comes to the middle of his chest, m. The suit and
// backpack reach about 0.45 m from it.
export const standoff=.8
// Suit and backpack reach about 0.45 m from the middle of his chest. The
// player's turn or zoom never brings the lens closer than this, m.
export const suitClear=.55
/** Keep the lens out of the suit: as far as the zoom has closed in, and never
 * nearer than the director's own lens (`own`, m) or suitClear. */
export function standClear(eye:Vector3,body:Vector3|undefined,zoom:number,own:number){
  if(!body)return
  const least=Math.max(standoff*closeIn(zoom),Math.min(suitClear,own))
  const off=eye.clone().sub(body),r=off.length()
  if(r<least)eye.copy(body).addScaledVector(r>1e-6?off.divideScalar(r):off.set(0,1,0),least)
}
/** How far the centre of the picture has moved onto the commander, 0 to 1. */
export const closeIn=(zoom:number)=>smooth(1,nearest,zoom)
/** Centre and distance of the camera for the player's zoom. */
export function dolly(at:Vector3,body:Vector3|undefined,distance:number,zoom:number){
  const pull=body?closeIn(zoom):0
  if(body&&pull)at.lerp(body,pull)
  return Math.max(distance*zoom,standoff*pull)
}

/** On the Moon the player's pan keeps the subject in the middle part of the
 * picture: a soft limit, in frame heights, so the elastic return stays smooth. */
export const panReach=.2
export const softPan=(pan:number,reach=panReach)=>reach*Math.tanh(pan/reach)
