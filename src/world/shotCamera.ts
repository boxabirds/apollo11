// The camera half of the shot list in flight/trueClock.ts. The same row
// sets the playing speed. A wide shot holds everything the two men use, so
// that a fast stretch reads as men at work and not as a blur.
import {Vector3} from 'three'
import {V,type Frame} from '../gpu/geometry.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {recordTime,shotAt} from '../flight/trueClock.ts'
import type {Framing} from '../flight/novelty.ts'
import {scoops} from '../flight/bulk.ts'
import {composeView,type Tracking} from './firstCamera.ts'
import {origin,place,pos,type Actor} from './fieldKit.ts'
import type {State} from '../flight/state.ts'

type Shot={at:Vector3,offset:Vector3,fov:number}
/** Seconds of screen time to fly from one framing to the next. */
const flight=1.9
/** Where the camera stands from the pilot, clockwise from north by way of west. */
const ahead=.55,beside=1.45
/** Screen seconds to move most of the way from one to the other. */
const swing=.9
const alike=.01 // of the distance
const framings:Framing[]=['wide','pair','pilot']
// Look south across the low light from the east: shadows lie across the
// picture and Eagle stands behind the men.
const across=V(-.12,.31,.93).normalize()
/** Distance that fits a sphere of this radius in the narrower half of the lens. */
const fit=(radius:number,fov:number,aspect:number)=>radius/Math.sin(Math.atan(Math.tan(fov*Math.PI/360)*Math.min(1,aspect)))

export class ShotCamera{
  private last=-1
  private state?:State
  private flown:Record<string,number>={}
  private follow=V()
  private side=0
  /** The picture the first flight sets out from. */
  private from?:Tracking
  /** `jumped`: there is no picture before this one. Otherwise the first framing is flown to as well. */
  apply(f:Frame,s:State,view:Tracking,aspect:number,actor:Actor,buddy:Actor|undefined,jumped=true){
    const now=f.cameraClock??f.clock,fresh=this.state!==s||now<this.last||now-this.last>1
    const dt=fresh?0:now-this.last
    this.last=now;this.state=s
    const {framing}=shotAt(recordTime(s))
    for(const k of framings){
      const goal=Number(k===framing)
      this.flown[k]=fresh?jumped?goal:0:clamp((this.flown[k]??0)+(goal?dt:-dt)/flight)
    }
    if(!buddy)return
    // The clock runs up to twenty times as fast here: the job's own view swings from man to man in
    // a fifth of a second. Fly from where the lens stood until the first framing is reached.
    if(fresh)this.from=jumped?undefined:{at:view.at.clone(),eye:view.eye.clone(),fov:view.fov}
    if(framings.some(k=>this.flown[k]===1))this.from=undefined
    if(this.from){view.at.copy(this.from.at);view.eye.copy(this.from.eye);view.fov=this.from.fov}
    const pilot=origin(buddy.frame).add(V(0,.75,0))
    // Smooth the subject over a fraction of a second of screen time. At a
    // high speed the pilot would otherwise shake the picture.
    // From in front of him as he comes, from beside him as he goes.
    const a=s.astronaut,away=a.partnerSpeed>.3&&Math.cos(a.partnerAngle-ahead)<0?1:a.partnerSpeed>.3?0:this.side
    this.side=fresh?away:this.side+(away-this.side)*(1-Math.exp(-dt/swing))
    if(fresh)this.follow.copy(pilot)
    else this.follow.lerp(pilot,1-Math.exp(-dt/.35))
    // Every framing that is still in the air takes its share in turn.
    for(const k of framings){
      const q=smooth(0,1,this.flown[k])
      if(!q)continue
      const shot=this[k as 'wide'|'pair'|'pilot'](s,actor,aspect)
      // Coming out of a close-up the subject would leave the picture before the lens is far enough
      // away. Shift the aim as fast as the distance grows.
      const grows=shot.offset.length()/view.eye.distanceTo(view.at),aim=Math.abs(grows-1)<alike?q:(grows**q-1)/(grows-1)
      composeView(view,view.at.clone().lerp(shot.at,aim/q),shot.offset,shot.fov,q)
      f.shadowAt.lerp(view.at,q)
      f.shadowWidth=mix(f.shadowWidth,k==='wide'?34:k==='pair'?18:12,q)
      f.shadowDepth=mix(f.shadowDepth,60,q)
      f.exposure=mix(f.exposure,k==='wide'?2.05:1.75,q)
    }
  }
  private wide(s:State,actor:Actor,aspect:number):Shot{
    // The table, the sampling ground and the pilot wherever he has got to.
    const ground=place(s.descent,{x:3.6,z:4.7}),reach=scoops.reduce((r,p)=>Math.max(r,Math.hypot(p.x-3.6,p.z-4.7)),0)+.6
    const out=this.follow.clone().sub(ground).setY(0),far=out.length()
    const radius=clamp((reach+far+1)/2,reach,10.5),at=ground.add(out.normalize().multiplyScalar(Math.max(0,Math.min(radius-reach,far))))
    const fov=38
    at.y+=.8
    return {at,offset:across.clone().multiplyScalar(fit(radius,fov,aspect)*.86),fov}
  }
  private pair(s:State,actor:Actor,aspect:number):Shot{
    const lead=pos(actor.frame,0,.95,0),at=lead.clone().lerp(this.follow,.5),gap=lead.distanceTo(this.follow),fov=40
    return {at,offset:V(.62,.2,.76).normalize().multiplyScalar(fit(Math.max(1.35,gap/2+.9),fov,aspect)),fov}
  }
  private pilot(s:State,actor:Actor,aspect:number):Shot{
    const fov=42,bearing=mix(ahead,beside,this.side)
    return {at:this.follow.clone(),offset:V(Math.sin(bearing),.16,Math.cos(bearing)).normalize().multiplyScalar(fit(1.55,fov,aspect)),fov}
  }
}
