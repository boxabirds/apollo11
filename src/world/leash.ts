import {angle} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {keyAfter,keyLead,keyNow,keyStarts,keyTimes,linger,nextKey,returnSeconds,sceneOf,tensionOf,walking,type Tension} from './tension.ts'

/** The player's turn, zoom and pan, as held by the world or by a lens. */
export interface View{yaw:number;pitch:number;zoom:number;panX:number;panY:number}
/** What a holder returns to: the director's own picture. */
/** A rest that `rides` is itself on the move: a return under way goes along with it,
 * where it would otherwise trail behind for as long as the director turns. */
export type Rest=View&{rides?:boolean}
export type Held={view:View,rest:Rest}
export const neutral:View={yaw:0,pitch:0,zoom:1,panX:0,panY:0}

// (1+x)e^-x = 1 % at x = 6.64, so 99 % of the offset is gone in returnSeconds.
const omega=6.64/returnSeconds
// Below this the remaining offset cannot be seen. Radians, frame heights
// and the logarithm of the zoom.
const settled=.002

const offsets=({view:v,rest:r}:Held)=>[angle(v.yaw-r.yaw),v.pitch-r.pitch,Math.log(v.zoom/r.zoom),v.panX-r.panX,v.panY-r.panY]
function write({view:v,rest:r}:Held,x:number[]){
  v.yaw=r.yaw+x[0];v.pitch=r.pitch+x[1];v.zoom=r.zoom*Math.exp(x[2]);v.panX=r.panX+x[3];v.panY=r.panY+x[4]
}
export const offsetOf=(h:Held)=>offsets(h).reduce((a,x)=>a+Math.abs(x),0)

/** The director is always on duty. The player borrows the picture on an
 * elastic leash and the director takes it back without a cut: a critically
 * damped glide in wall-clock time, with no overshoot, independent of the
 * frame rate and of the mission's time scale. It never pulls while the
 * player holds the camera. How long it waits after release depends on the
 * tension of the scene and on the next key moment (see tension.ts). */
export class Leash{
  /** Wall-clock seconds of play. */
  private wall=0
  private releasedAt=-Infinity
  private keyAt=-Infinity
  private scene=''
  private phase=''
  private passed=0
  private contact=false
  // The offset belongs to an earlier picture and has to go at once.
  private stale=false
  private speed=new Map<View,number[]>()
  // Where a moving rest stood when the view was last drawn back towards it.
  private ridden=new Map<View,View>()
  tension:Tension='quiet'
  /** A key moment is on now, or about to be. */
  key=false
  /** Wall-clock seconds to the next key moment or end of the scene. */
  until=Infinity
  /** Seconds after release before the return starts in this scene. */
  get wait(){return this.stale||this.walking?0:Math.max(0,Math.min(linger[this.tension],this.until-keyLead))}
  /** The commander walks free (tension.ts): the director tracks him. */
  walking=false
  private note(s:State,dt:number,rate:number){
    this.wall+=dt
    const scene=sceneOf(s),passed=keyTimes(s).filter(t=>t<=s.time).length,contact=keyNow(s)
    if(scene!==this.scene){
      if(this.scene)this.stale=true
      if(s.phase!==this.phase&&this.phase&&keyStarts[s.phase])this.keyAt=this.wall
    }else if(passed>this.passed||contact&&!this.contact)this.keyAt=this.wall
    this.scene=scene;this.phase=s.phase;this.passed=passed;this.contact=contact
    this.until=rate>0?(nextKey(s)-s.time)/rate:Infinity
    const own=tensionOf(s)
    this.key=own==='key'||this.wall-this.keyAt<keyAfter||this.until<keyLead
    this.tension=this.key?'key':own
    this.walking=this.tension==='free'&&walking(s)
  }
  /** Paused, in Learn or waiting for a panel: the view stays where the
   * player left it, and the wait after release starts again on return. */
  hold(){this.releasedAt=this.wall;this.speed.clear();this.ridden.clear()}
  update(held:Held[],s:State,dt:number,rate:number,holding:boolean){
    this.note(s,dt,rate)
    if(holding){this.hold();return}
    if(this.wall-this.releasedAt<this.wait)return
    let left=0
    const e=Math.exp(-omega*dt)
    for(const h of held){
      const x=offsets({view:h.view,rest:h.rest.rides&&this.ridden.get(h.view)||h.rest})
      const v=this.speed.get(h.view)??[0,0,0,0,0]
      let rest=0
      for(let i=0;i<5;i++){
        // Exact step of x'' = -2ωx' - ω²x, so any frame rate gives the same curve.
        const k=(v[i]+omega*x[i])*dt,next=(x[i]+k)*e
        v[i]=(v[i]-omega*k)*e
        // Starting from rest it cannot overshoot. A change made from
        // elsewhere in the same frame must not make it either.
        if(x[i]*next<=0){x[i]=0;v[i]=0}else x[i]=next
        rest+=Math.abs(x[i])
      }
      if(rest<settled){x.fill(0);v.fill(0);rest=0}
      write(h,x)
      if(rest&&h.rest.rides)this.ridden.set(h.view,{...h.rest})
      else this.ridden.delete(h.view)
      this.speed.set(h.view,v)
      left+=rest
    }
    if(!left)this.stale=false
  }
}
