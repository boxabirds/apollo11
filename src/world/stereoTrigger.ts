import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {ground} from '../flight/terrain.ts'
import {closeups} from '../flight/inspection.ts'
import {pistol,shutter as key,hoodRadius} from '../data/alscc.ts'
import {block,locate} from './contactGeometry.ts'
import {fingerParts} from './limbContact.ts'
import {setPart,type Hands} from './handling.ts'
import type {Workpiece} from './workpiece.ts'
import type {HandSpace} from './handSpace.ts'

const button=block(key.width/2,key.height/2,key.length/2)
const seat=M(key.x,pistol.y-key.depth,pistol.z)
const samples=Array.from({length:16},(_,i)=>V(hoodRadius*Math.sin(i*Math.PI/8),0,hoodRadius*Math.cos(i*Math.PI/8)))

/** The photographic procedure calls for contact with the ground
 * before firing the switch on the handle. Timing, the acceptable
 * motion during exposure and the spring travel are estimates.
 * https://www.nasa.gov/wp-content/uploads/static/history/alsj/apollo.photechnqs.pdf#page=100 */
export class Shutter{
  travel=0
  readonly exposed=new Set<number>()
  update(dt:number,t:number,load:Workpiece,hands:Hands,space:HandSpace,f:Frame,paused=false){
    const camera=load.frame
    const at=camera.clone().multiply(seat)
    const part=(q:number)=>child(at,0,q,0)
    const glove=load.joints[0].holding&&hands[0]?.limbs[0]
    const index=closeups.findIndex(time=>t>=time&&t<time+.32)
    let demand=0
    if(glove&&index>=0&&!this.exposed.has(index)){
      const rim=V().setFromMatrixPosition(camera)
      let gap=Infinity
      for(const p of samples){
        const v=p.clone().applyMatrix4(camera)
        gap=Math.min(gap,v.y-ground(v.x,v.z))
      }
      if(gap<.002&&load.body.at(rim).length()<.09&&load.body.spin.length()<.16){
        // Test the fingers' unobstructed squeeze against the switch.
        // Once it moves, limit each digit against its new position.
        const start=locate(button,at)
        for(const finger of fingerParts(glove)){
          const hit=space.query(finger,start)
          if(hit)demand=Math.max(demand,Math.min(hit.depth,key.travel))
        }
      }
    }
    if(dt>0){
      const delta=demand-this.travel
      this.travel+=Math.sign(delta)*Math.min(.117*dt,Math.abs(delta))
      if(index>=0&&this.travel>=key.travel*.81&&demand>=this.travel)this.exposed.add(index)
    }
    const frame=part(this.travel)
    setPart(f,'stereoTrigger',frame)
    if(paused)return
    for(const grip of load.active){
      const id=grip.id!,hand=hands[id>>1]?.limbs[id&1]
      if(hand&&'faces' in hand)hand.faces=[...(hand.faces??[]),locate(button,frame)]
    }
  }
}
