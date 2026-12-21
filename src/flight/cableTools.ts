import {Matrix4,Vector3} from 'three'
import {ground} from './terrain.ts'
import {mix,smooth} from './math.ts'
import {onHandle,onScoop} from './cableSnags.ts'
import type {State} from './state.ts'

// Both the gloves and the cable solver use these contact frames. The
// gestures are in the ALSJ notes at 110:22:55 and 111:16:11. The reach,
// tool angles and loop sizes between those landmarks are estimates.
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const X=(a:number)=>new Matrix4().makeRotationX(a)
const Y=(a:number)=>new Matrix4().makeRotationY(a)
const span=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const site=(s:State,x:number,h:number,z:number)=>{
  x+=s.descent.x;z+=s.descent.z
  return V(x,ground(x,z)+h,z)
}

/** Keep the other sole planted. The first attempt lifts the toe.
 * The second kicks the heel back before the turn to the right. */
export function hookedBoot(s:State,m:Matrix4){
  const a=s.astronaut
  if(!onScoop(a)&&!onHandle(a))return m
  const w=a.wire!,kick=span(w.core,4.664,5.511,5.681,6.386)
  const up=span(w.scoop,.685,1.602,4.006,4.861)
  const out=span(w.scoop,2.235,3.091,3.185,4.154)
  if(!up&&!kick)return m
  return m.multiply(new Matrix4().makeTranslation(-.076*out,.151*up+.184*kick,.098*up-.266*kick))
    .multiply(X(-.262*up+.329*kick+.146*out))
}

// Pan below the cable, then lift it directly towards the pilot. The
// lower end stays on the open side of the scoop, short of the shaft.
export function offer(s:State){
  const t=s.astronaut.wire!.scoop
  const bend=span(t,6.113,7.931,11.315,13.622)
  const raise=smooth(8.228,10.504,t)
  const p=site(s,3.966,.036,5.378).lerp(site(s,4.21,.827,5.828),raise)
  const frame=Y(.305).multiply(X(mix(-.131,-.740,raise))).setPosition(p)
  return {frame,bend,raise,hook:V(0,.037,.018).applyMatrix4(frame)}
}
export function pull(s:State){
  const a=s.astronaut,t=a.wire!.scoop
  const grip=span(t,9.229,10.758,17.86,18.924)
  const take=smooth(11.082,12.635,t),throwing=smooth(16.39,17.914,t)
  const step=.052*Math.sin(a.partnerStep)*take
  const base=site(s,a.partnerX,a.partnerFeet?.relief??0,a.partnerZ)
  const reach=V(.238-.152*throwing,.994+.127*throwing+step,.367+.205*throwing)
  const moving=reach.applyMatrix4(Y(a.partnerAngle)).add(base)
  const hand=site(s,4.339,.846,5.814).lerp(moving,take)
  return {hand,grip,throwing}
}

// Slide the left hand down beside the coupling, so the crossbar at
// the inverted end reaches the heel. The right hand retains the hammer.
export function flick(s:State){
  const t=s.astronaut.wire!.core
  const bend=span(t,8.944,11.051,12.983,14.569)
  const slide=span(t,8.216,10.979,12.918,14.534)
  const free=smooth(12.1,12.799,t)
  const tip=site(s,3.362+.129*free,.104+.217*free,3.703+.325*free)
  const y=V(-.482,-.875,-.05+.327*free).normalize()
  const z=V(0,0,-1).cross(y).normalize()
  const frame=new Matrix4().makeBasis(y.clone().cross(z),y,z).setPosition(tip)
  return {frame,bend,slide,tip}
}
