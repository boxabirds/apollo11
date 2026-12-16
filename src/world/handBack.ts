import {angle} from '../flight/math.ts'
import type {State} from '../flight/state.ts'

export interface View{yaw:number;pitch:number;zoom:number;panX:number;panY:number}
// Seconds, time constant of the return to the director's view.
const handBack=.9
// Below this the remaining offset cannot be seen.
const settled=.002
const offset=(v:View)=>Math.abs(v.yaw)+Math.abs(v.pitch)+Math.abs(v.panX)+Math.abs(v.panY)+Math.abs(Math.log(v.zoom))

/** Give the picture back to the director at each new scene. Whatever the
 * player did to the camera eases away over the next seconds, without a cut.
 * As soon as the player touches the camera again, it is theirs until the
 * following scene. */
export class HandBack{
  private shot=''
  private returning=false
  private yaw=0
  private pitch=0
  private zoom=1
  private panX=0
  private panY=0
  private moved(v:View){
    return v.yaw!==this.yaw||v.pitch!==this.pitch||v.zoom!==this.zoom||v.panX!==this.panX||v.panY!==this.panY
  }
  private note(v:View){
    this.yaw=v.yaw;this.pitch=v.pitch;this.zoom=v.zoom;this.panX=v.panX;this.panY=v.panY
  }
  update(v:View,s:State,dt:number){
    const a=s.astronaut,shot=s.phase+(s.phase==='eva'?'/'+a.work+'/'+a.done:'')
    if(shot!==this.shot){this.returning=this.shot!=='';this.shot=shot}
    else if(this.moved(v))this.returning=false
    if(this.returning){
      const keep=Math.exp(-dt/handBack)
      v.yaw=angle(v.yaw)*keep;v.pitch*=keep;v.panX*=keep;v.panY*=keep
      v.zoom=Math.pow(v.zoom,keep)
      if(offset(v)<settled){
        v.yaw=v.pitch=v.panX=v.panY=0;v.zoom=1;this.returning=false
      }
    }
    this.note(v)
  }
}
