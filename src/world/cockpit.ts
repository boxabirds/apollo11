import type {State} from '../flight/state.ts'
import type {Mission} from '../flight/mission.ts'
import {transit,fromEarth,fromMoon} from '../flight/journey.ts'
import {departureSight,portZoom} from './coastAttitude.ts'
import {coastCrossing,coastWindowHalf,leaving,restTime} from '../flight/pace.ts'
import {smoother,mix} from '../flight/math.ts'
import type {World} from './world.ts'
import {insideJob} from './cabinAim.ts'
import {inCabin} from './cabin.ts'
import {inEagle} from './lmCabin.ts'

type Lens=Pick<World,'mode'|'yaw'|'pitch'|'zoom'|'panX'|'panY'>
type Camera=Lens&Pick<World,'reset'>&{windows?:Pick<World['windows'],'portrait'|'visit'>}

export function hasCockpit(s:State){
  return s.phase!=='hatch'&&(inCabin(s,2)||inEagle(s,2)||s.phase==='eva')
}

const frame=(yaw:number,pitch:number,zoom:number):Lens=>({mode:2,yaw,pitch,zoom,panX:0,panY:0})
const tracking:Lens={...frame(0,0,1),mode:0}
// Move the picture by the director's own change. The player's offset stays on top.
function follow(w:Lens,from:Lens,to:Lens){
  w.yaw+=to.yaw-from.yaw;w.pitch+=to.pitch-from.pitch;w.zoom*=to.zoom/from.zoom
}
function same(w:Lens,t:Lens){
  return w.mode===t.mode&&w.yaw===t.yaw&&w.pitch===t.pitch&&w.zoom===t.zoom&&w.panX===t.panX&&w.panY===t.panY
}

// Only the sightline changes. Both cabins use the same vehicle attitude,
// terrain, ground track and exterior lighting as the tracking camera.
function look(s:State,t:number){
  if((s.phase==='outward'||s.phase==='inward')&&s.path){
    const out=s.phase==='outward',shot=out?fromEarth:fromMoon
    if(s.time<=shot.end){
      const ray=departureSight(s)
      // Inverse of cabinView's two look rotations. Pan with the body
      // as the changing transfer angle moves it across the aperture.
      const yaw=.218+Math.atan2(-ray.x,ray.y),pitch=.461+Math.asin(ray.z)
      return frame(yaw,pitch,mix(out?.798:.907,portZoom(out),t))
    }
  }
  if(s.phase==='park'){
    // The local vertical is on the commander's left on this pass.
    return frame(mix(1.592,1.749,t),mix(.524,.458,t),mix(.784,.612,t))
  }
  if(s.phase==='approach'||s.phase==='final'||s.phase==='landed'){
    return frame(mix(-.064,.152,t),mix(-.243,-.157,t),mix(.96,.795,t))
  }
  if(s.phase==='return'&&restTime(s)<leaving)return frame(0,0,1)
  if(s.phase==='rise'||s.phase==='return'){
    // Follow the landing site as the crew pitch over into orbit.
    return frame(mix(.158,.034,t),mix(-.17,.139,t),mix(.882,.981,t))
  }
  return frame(0,0,1)
}

function interval(s:State){
  switch(s.phase){
    case 'park':return s.order?(s.time-coastCrossing+coastWindowHalf)/(2*coastWindowHalf):-1
    // Both begin with the slow pass by the commander's face (windowFlight.ts), which
    // takes about nine seconds, and leave two or three to look out from his place.
    case 'approach':return (s.age-8)/80
    case 'rise':return (s.age-6.5)/157
    // From Aldrin's place, to see Armstrong with his helmet off (restShot.ts).
    case 'return':return restTime(s)/leaving
    default:return -1
  }
}

/** The automatic camera can borrow a neutral tracking view. The player's
 * look around rides on top of the director's sightline and is elastic
 * (leash.ts). Only a choice of camera with C or V ends the pass. */
export class CockpitDirector{
  private last?:Lens
  private back?:Lens
  private declined=false
  private glance?:Lens
  // The window shot chosen with V. The player's offsets return to it.
  private chosen?:Lens
  private elapsed=0
  private restore(w:Camera){
    w.reset()
    // The chosen camera stays. Offsets belong to the picture they were made in.
    if(this.back)w.mode=this.back.mode
    this.back=this.last=this.glance=this.chosen=undefined
  }
  changePhase(w:Camera){
    if(this.last)this.restore(w)
    this.back=this.last=this.glance=this.chosen=undefined
    this.declined=false
  }
  /** The director is flying the window view at the moment. */
  get active(){return !!this.last||!!this.glance}
  /** The director's sightline from the seat, if it has one. */
  get sight():Lens|undefined{return this.glance??this.last??this.chosen}
  manual(){
    this.back=this.last=this.glance=this.chosen=undefined
    this.declined=true
  }
  /** L hands the framing of the checklist back to the Director.
   * A restored panel is a working position, never its own destination
   * when the burn sends the camera back out to Columbia. */
  findPanel(w:Camera){
    if(!this.last)this.back=w.mode===2?{...tracking}:
      {mode:w.mode,yaw:w.yaw,pitch:w.pitch,zoom:w.zoom,panX:w.panX,panY:w.panY}
    this.declined=false
    this.chosen=this.glance=undefined
    this.last=frame(0,0,1)
    Object.assign(w,this.last)
  }
  toggle(w:Camera,s:State){
    if(!hasCockpit(s))return false
    this.declined=true
    if(w.mode===2)this.restore(w)
    else{
      const {mode,yaw,pitch,zoom,panX,panY}=w
      this.back={mode,yaw,pitch,zoom,panX,panY}
      w.reset()
      const initial=look(s,s.phase==='final'?.94:.62)
      Object.assign(w,initial)
      this.chosen=initial
      if(s.phase==='park'){this.glance=initial;this.elapsed=0}
    }
    return true
  }
  update(w:Camera,m:Mission,dt=0){
    // Manual cockpit selection stays aboard. After the short window
    // glance, open up the field of view to include the flight panel.
    // Use viewing time here, even when a Medium crew is awaiting a GO.
    if(this.glance){
      if(m.s.phase!=='park'||w.mode!==2)this.glance=undefined
      else{
        this.elapsed+=dt
        const t=smoother(3.45,5.96,this.elapsed)
        const start=look(m.s,.62)
        const next=frame(mix(start.yaw,.878,t),mix(start.pitch,-.146,t),mix(start.zoom,1.21,t))
        follow(w,this.glance,next)
        this.glance=this.chosen=next
        if(t>=1)this.glance=undefined
      }
    }
    if(w.windows)w.windows.portrait=!this.declined
    if(this.declined)return false
    const s=m.s
    if(s.cabin&&insideJob(s.cabin)){
      if(this.last)return false
      this.findPanel(w)
      return true
    }
    const departure=m.travelling&&!m.fast?transit(s).departure:undefined
    const t=departure??((m.guided||m.autoPlay)&&!m.rate&&!m.fast&&!s.hold&&s.running?interval(s):-1)
    if(t<0||t>=1){
      if(!this.last)return false
      this.restore(w)
      return true
    }
    const entering=!this.last
    if(entering&&!same(w,tracking))return false
    if(entering&&w.windows&&s.phase==='return')w.windows.visit=true
    const next=look(s,smoother(0,1,t))
    if(this.last)follow(w,this.last,next)
    else Object.assign(w,next)
    this.last=next
    return entering
  }
}
