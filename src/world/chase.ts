import {angle,clamp,smooth} from '../flight/math.ts'
import {EVA_WALK} from '../flight/locomotion.ts'
import {landingYaw} from '../flight/eagle.ts'
import type {State} from '../flight/state.ts'
import type {Vector3} from 'three'
import {nearest} from './lensLimits.ts'
import {FrontSide} from './frontSide.ts'
import {eagleBetween} from './crewCamera.ts'
import {V} from '../gpu/geometry.ts'

/** The director's walking shot on the Moon: the commander from a rear
 * quarter. While he walks the camera swings in behind him, at a pace that
 * grows with his speed. Standing still it stays where it is, so turning on
 * the spot or a look round never drags it. When nobody steers him, the lens
 * goes ahead of him instead and shows his face. Only the picture depends on it. */
// The walking shot's offset from the subject before any turn (world.ts), m.
export const walkOffset={x:-2.48,y:1.23,z:4.59}
const range=Math.hypot(walkOffset.x,walkOffset.z)
const offsetBearing=Math.atan2(walkOffset.x,walkOffset.z)
// Off his back by this much, so he does not hide the way ahead, rad.
const quarter=.3
// Turn rate of the swing at walking speed, per second. Most of a turn
// is made up in about a second and a half of walking.
const swing=1.6
// Ignore the sway of a planted stance, m/s.
const still=.05
const longestFrame=.1 // s
const mostSwing=1.5 // rad, between a composed shot and the walking shot
export class Chase{
  /** The turn applied to walkOffset, rad. */
  turn?:number
  private last=-1
  readonly front=new FrontSide()
  private readonly man={at:V(),facing:0}
  private nominal?:number
  private ending=false
  // The turn before a composed shot drew it nearer, and whether that shot
  // still has the picture.
  private own?:number
  private hidden=false
  /** While a composed shot at this bearing, rad, has the whole picture: come
   * near enough that the way back does not lead across the men, and no nearer.
   * The shot goes round them too, so this is measured afresh from the start. */
  within(bearing:number,lm:{x:number,z:number}){
    if(this.turn===undefined)return
    this.hidden=true
    const turn=this.own??this.turn,off=angle(turn+offsetBearing-bearing)
    if(Math.abs(off)<=mostSwing){this.turn=turn;return}
    const next=bearing+Math.sign(off)*mostSwing
    if(eagleBetween(this.man.at,next,range,lm))return
    this.own=turn
    this.turn=angle(next-offsetBearing)
    this.front.reset();this.nominal=undefined;this.ending=false
  }
  /** The turn for this frame. `clock` is wall-clock seconds, `boots` where he stands in the scene. */
  follow(s:State,clock:number,boots?:Vector3){
    const a=s.astronaut,dt=clamp(clock-this.last,0,longestFrame)
    this.last=clock
    if(!this.hidden||a.move&&!a.work)this.own=undefined
    this.hidden=false
    if(s.phase!=='eva'||a.ladder<1||this.turn===undefined){this.turn=landingYaw;return this.turn}
    const speed=Math.hypot(a.dx,a.dz)
    if(boots)this.man.at.copy(boots)
    else this.man.at.set(s.descent.x+a.x,0,s.descent.z+a.z)
    if(a.move&&!a.work){
      // He finds his own way: round to where he can be seen from in front.
      if(this.ending){this.front.reset();this.nominal=undefined;this.ending=false}
      this.man.facing=a.heading
      this.nominal??=this.turn+offsetBearing
      this.turn=angle(this.nominal+this.front.turn('walk',this.nominal,this.man.at,range,[this.man],s.descent,clock,true)-offsetBearing)
      return this.turn
    }
    if(this.nominal!==undefined&&(a.work||speed<still)){
      // He has arrived: the lens ends its move and does not stop dead.
      this.ending=true
      this.turn=angle(this.nominal+this.front.finish(clock)-offsetBearing)
      return this.turn
    }
    this.front.reset();this.nominal=undefined;this.ending=false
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
