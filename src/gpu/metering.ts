import {smooth} from '../flight/math.ts'

/* A light meter for the shots of the moonwalk. Each shot opens the lens for its own subject, often far, for the
 * shade beside Eagle. Sunlit cloth in the same picture then turns to flat white. The meter counts how much of the
 * picture that would be and closes the lens as far as needed. It looks at the scene before any exposure, so its
 * own correction never comes back to it, and the picture cannot pump. */

/** The picture's brightness is counted in steps of an eighth of a stop, from 2^-3.5 up. */
export const bins=56,perStop=8,darkest=-3.5
/** Exposed light above which the film curve of post.wgsl leaves no folds in cloth: 240 of 255. */
export const burnt=1.48
/** The walk's exposure for sunlit subjects (World). The meter never closes the lens further than that. */
export const sunlit=1.14
/** The furthest the lens closes, as a part of the shot's exposure: a little over one stop. The shot was opened for
 * something in the shade, and that has to stay readable. */
export const most=.48
const allowed=.02           // share of the picture that may burn out: glints and edges
const disturbing=.1         // share from which the lens closes until only `allowed` is left
// s, time constants, estimates. The lens closes soon and opens slowly, so that an arm that crosses the picture
// does not make it brighten and darken again.
const settling=.2,closing=.25,opening=1.2
const jump=1                // s between frames, beyond which the scene has changed

const edge=(bin:number)=>2**(darkest+bin/perStop)
/** Share of the picture that burns out at an exposure. */
export function burning(share:ArrayLike<number>,exposure:number){
  // The step that holds the limit counts in part, so that the share changes without steps.
  const at=(Math.log2(burnt/exposure)-darkest)*perStop
  let sum=0
  for(let i=Math.max(0,Math.floor(at));i<bins;i++)sum+=share[i]*Math.min(1,i+1-at)
  return sum
}
/** The exposure of a shot, closed as far as the sunlit part of the picture asks for. */
export function limited(share:ArrayLike<number>,exposure:number){
  const lost=burning(share,exposure)
  if(exposure<=sunlit||lost<=allowed)return exposure
  const least=Math.max(sunlit,exposure*most)
  let low=least,high=exposure
  if(burning(share,low)<allowed)for(let i=0;i<12;i++){
    const middle=Math.sqrt(low*high)
    if(burning(share,middle)>allowed)high=middle;else low=middle
  }
  return exposure*(low/exposure)**smooth(allowed,disturbing,lost)
}

/** Follows the picture a little late, and at once after a scrub or a new scene. */
export class Meter{
  private readonly count=new Float32Array(bins)
  readonly share=new Float32Array(bins)
  /** Logarithm of the part of the shot's exposure that is left. */
  private shut=0
  private counted=false
  private settled=false
  private last=-Infinity
  /** Goes up when the scene changes. A reading of an earlier scene is of no use. */
  scene=0
  read(count:ArrayLike<number>,scene=this.scene){
    if(scene!==this.scene)return
    let sum=0
    for(let i=0;i<bins;i++)sum+=count[i]
    if(!sum)return
    for(let i=0;i<bins;i++)this.count[i]=count[i]/sum
    this.counted=true
  }
  limit(exposure:number,clock:number){
    const dt=clock-this.last
    this.last=clock
    if(dt<0||dt>jump){this.counted=this.settled=false;this.scene++}
    if(!this.counted&&!this.settled)return exposure
    const k=this.settled?1-Math.exp(-dt/settling):1
    for(let i=0;i<bins;i++)this.share[i]+=(this.count[i]-this.share[i])*k
    const goal=Math.log(limited(this.share,exposure)/exposure)
    this.shut=this.settled?this.shut+(goal-this.shut)*(1-Math.exp(-dt/(goal<this.shut?closing:opening))):goal
    this.settled=true
    // The shot itself may close the lens meanwhile. Together they go no further than sunlight asks for.
    return Math.max(Math.min(exposure,sunlit),exposure*Math.exp(this.shut))
  }
}
