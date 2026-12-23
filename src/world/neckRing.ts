import type {Matrix4} from 'three'
import {M,child} from '../gpu/geometry.ts'
import {DEG,mix,smooth,smoother} from '../flight/math.ts'

// The neck ring of a pressure suit. Inflated, or with the helmet latched to it, it stands level on
// the shoulders. With the helmet off the suit lies soft: on the portraits of the crew (S69-31741 to
// 31743) its back edge is 11 to 31 mm below their eyes and its front edge 166 to 186 mm, so it
// leans well forward. A level one stands 168 mm below them all round and shows the whole nape.
/** m, the base of the neck above the chest's origin, where the helmet latches. */
export const neckBase=.624
const edge={up:.009,ahead:.131}       // m, the front of its upper edge from there: it turns about that
const lean=20*DEG,yielded=-12*DEG     // estimates: the suit's own lean without the camera's and the man's
const backwards=[-.65,0] as const     // rad: over this nod of the head the nape presses the back edge down
const forwards=[.2,.5] as const       // rad: and over this the chin presses the front edge down
const set={back:.005,nape:.012,chin:.014} // m, how far it moves for them; the least that clears every head and cap
const settling=1.6                    // s, an estimate: it is turned by hand as the helmet comes off or goes on
const still=.3                        // s: after a longer pause between two drawings nothing is under way

/** Where the ring stands for a nod of the head, radians, forwards positive. `soft`: 0 level, 1 leaning. */
export function ringAt(chest:Matrix4,nod:number,soft:number,out=M()){
  if(soft<=0)return out.copy(child(chest,0,neckBase,0))
  const back=set.back+set.nape*(1-smooth(backwards[0]/2,0,nod)),drop=set.chin*smooth(...forwards,nod)
  return out.copy(child(child(chest,0,neckBase+edge.up-soft*drop,edge.ahead-soft*back,soft*mix(yielded,lean,smooth(...backwards,nod))),0,-edge.up,-edge.ahead))
}
/** The nod of a head against the chest under it. */
export function nodOf(chest:Matrix4,helmet:Matrix4){
  const c=chest.elements,h=helmet.elements,along=(i:number)=>c[i]*h[8]+c[i+1]*h[9]+c[i+2]*h[10]
  return Math.atan2(-along(4),Math.hypot(along(0),along(8)))
}
/** The ring of one man. It turns over a second or two when his helmet goes on or comes off,
 * in the seconds of the viewer, so that it never jumps, however fast the flight runs. */
export class NeckRing{
  /** Where it is, with the chest's origin moved down to the base of the neck. */
  readonly at=M()
  private soft=-1
  private last=0
  /** The next drawing finds it in its place at once: the helmet changed out of sight. */
  reset(){this.soft=-1}
  update(chest:Matrix4,helmet:Matrix4,sealed:boolean,clock:number){
    const passed=clock-this.last,goal=sealed?0:1
    this.last=clock
    if(this.soft<0||passed<0||passed>still)this.soft=goal
    else this.soft=goal>this.soft?Math.min(goal,this.soft+passed/settling):Math.max(goal,this.soft-passed/settling)
    return ringAt(chest,nodOf(chest,helmet),smoother(0,1,this.soft),this.at)
  }
}
