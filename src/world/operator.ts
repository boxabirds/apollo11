import type {Vector3} from 'three'
import {angle,clamp,DEG} from '../flight/math.ts'
import {job} from '../flight/jobs.ts'
import {isDock,type State} from '../flight/state.ts'
import {unveiling} from '../flight/plaque.ts'
import {tensionOf} from './tension.ts'

/** The person behind the Director's camera. The Director (the shots in
 * launch, orbit, descent, recovery and fieldCamera.ts) says what to show and
 * from where. Each shot eases by itself, so a sequence of them used to stop
 * at every waypoint and set off again, turn a corner where two overlapped,
 * and snap when a task or the clock jumped. The operator follows what is
 * asked with a camera that has weight. Every outside shot goes through here
 * (World.look), before the player's own turn, zoom and pan, which stay direct.
 *
 * Three equal lags in a row for each axis of the rig: a step in what is asked
 * gives a move with continuous acceleration that never overshoots. They run
 * in screen time, so a faster mission clock cannot sharpen a move. */

// Seconds of screen time for each of the three lags. The look leads and the
// heavier arm of the crane follows it.
export const lookLag=.13
export const armLag=.2
/** How far the subject may stray from where the Director put it before the
 * operator hurries, in half heights of the picture. Here he is twice as quick. */
export const slack=.16
/** However far it is, a new subject gets a pan and not a snap. A lower limit
 * than this let a walker reach the edge of the picture at 20 times speed. */
const mostHaste=8
/** At a key moment every lag is this share of itself, taken up in this time. */
const firmLag=.5,firmSeconds=.6
/** Moments that nobody may miss: the first step, plaque, flag, liftoff,
 * the last of the landing and the docking. */
const landing=15 // m above the ground
const liftoff=8 // s
const contact=1 // m between the docking rings
const keyMoment=(s:State)=>tensionOf(s)==='key'||s.phase==='landed'||s.phase==='final'&&s.descent.h<landing||s.phase==='return'||
  s.phase==='rise'&&s.age<liftoff||s.phase==='sic'&&s.time<liftoff||isDock(s.phase)&&s.docking.range<contact||
  s.phase==='eva'&&(unveiling(s.astronaut)||s.astronaut.work===job.flag)
/** Without a picture for this long, or on a seek, start on the shot itself. */
const longestGap=.25 // s
const step=1/120 // s, for the same move at any frame rate
const stages=3
// Aim x, y, z, bearing, elevation, log of the distance, log of the lens.
const axes=7,aimAxes=3,bearing=3,elevation=4,distance=5,lens=6
const steepest=89*DEG

export class Operator{
  private readonly goal=new Float64Array(axes)
  private readonly from=new Float64Array(axes)
  private readonly held=new Float64Array(axes*stages)
  private state?:State
  private phase=''
  private view=0
  private time=0
  private clock=0
  private fresh=true
  private firm=0
  /** He is already on this flight or walk: the next picture is no jump. */
  follows(s:State){return !this.fresh&&s===this.state}
  /** Start the next picture on the shot itself, at rest. */
  reset(){this.fresh=true}
  /** Move `at` and `eye` to where the camera has got to. Returns the lens in
   * degrees. `ride` is the craft or ground the camera travels with. */
  follow(at:Vector3,eye:Vector3,fov:number,ride:Vector3,s:State,view:number,clock:number){
    const {goal:g,from:p,held:h}=this,dt=clock-this.clock
    const seek=this.fresh||s!==this.state||view!==this.view||dt<0||dt>longestGap||dt===0&&s.time!==this.time
    p.set(g)
    const x=eye.x-at.x,y=eye.y-at.y,z=eye.z-at.z,r=Math.hypot(x,y,z)
    g[0]=at.x-ride.x;g[1]=at.y-ride.y;g[2]=at.z-ride.z
    const az=Math.atan2(x,z)
    g[bearing]=seek?az:p[bearing]+angle(az-p[bearing])
    g[elevation]=Math.asin(clamp(y/r,-1,1));g[distance]=Math.log(r);g[lens]=Math.log(Math.tan(fov*DEG/2))
    const key=Number(keyMoment(s))
    this.firm=seek?key:clamp(this.firm+(key?dt:-dt)/firmSeconds)
    const hold=1-(1-firmLag)*this.firm
    if(seek){
      for(let k=0;k<stages;k++)h.set(g,k*axes)
      p.set(g)
    }else if(s.phase!==this.phase){
      // The next phase can count from another point of the same craft. The
      // shot is continuous across it, so carry the camera over.
      for(let i=0;i<aimAxes;i++){
        const jump=g[i]-p[i]
        p[i]=g[i]
        for(let k=0;k<stages;k++)h[k*axes+i]+=jump
      }
    }
    this.state=s;this.view=view;this.phase=s.phase;this.time=s.time;this.clock=clock;this.fresh=false
    const n=Math.ceil(dt/step-1e-6),last=(stages-1)*axes
    if(!seek)for(let j=1;j<=n;j++){
      const t=j/n,size=Math.exp(h[last+distance]+h[last+lens])
      // Hurry in proportion as the subject leaves its place in the picture.
      const off=Math.hypot(g[0]-h[last],g[1]-h[last+1],g[2]-h[last+2])/size/slack
      const haste=Math.min(mostHaste,1+off*off)
      const look=1-Math.exp(-dt/n*haste/hold/lookLag),arm=1-Math.exp(-dt/n/hold/armLag)
      for(let i=0;i<axes;i++){
        const k=i<aimAxes?look:arm
        let input=p[i]+(g[i]-p[i])*t
        for(let o=i;o<stages*axes;o+=axes)input=h[o]+=(input-h[o])*k
      }
    }
    at.set(h[last]+ride.x,h[last+1]+ride.y,h[last+2]+ride.z)
    const el=clamp(h[last+elevation],-steepest,steepest),a=h[last+bearing],d=Math.exp(h[last+distance])
    eye.set(Math.sin(a)*Math.cos(el),Math.sin(el),Math.cos(a)*Math.cos(el)).multiplyScalar(d).add(at)
    return 2*Math.atan(Math.exp(h[last+lens]))/DEG
  }
}
