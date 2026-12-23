import {clamp,smooth} from './math.ts'
import type {State} from './state.ts'
import {GET,moonAt,type VectorState} from './transfer.ts'
import {dot,magnitude,unit,velocity,times,plus,cross} from './ephemeris.ts'
import {mapTurn,orbitWindow,shadowStart,shadowEnd,shadowRate,shadowSeconds,closingSeconds,windowPass} from './pace.ts'

export const transitSeconds=5.85
export const clearanceSeconds=7.2
export function travelStart(s:State){
  return Math.max(s.approvedAt||0,s.time-s.age+(s.phase==='outward'?14:2.7))
}
export function travelEnd(s:State){return s.phase==='outward'?GET.loi:GET.sm}
export function transferReady(s:State){
  return (s.phase==='outward'||s.phase==='inward')&&!!(s.order||s.leg)&&s.time>=travelStart(s)-1e-6
}
// The direct view takes over while Earth is still above the lunar limb.
// Nominal centre crossing near GET 075:41:25. This only paces the clock.
// The observer's position, the body radii and relief decide what is seen.
export const approachAt=GET.loi-847
export const earthsetAt=GET.loi-505
const toLimb=3.45,toBurn=4.1
export const approachSeconds=toLimb+toBurn
const limbRate=39
const mapExitRate=2*(earthsetAt-approachAt)/toLimb-limbRate

// A stretch of the clock with a set start, end and screen time. The value
// is GET, its slope is the displayed rate, and both ends have zero
// acceleration. Adjacent shots share both rates. The rate rises to a level
// and falls again by an even factor a second, as in pace.ts: a polynomial
// from 1x to thousands did nearly all of its change in the first few frames.
// The level is the one that covers the distance in the time.
const steepest=4 // e-foldings a second, if the time allows it
const panels=240
const gauss=[[.5-Math.sqrt(.15),5/18],[.5,4/9],[.5+Math.sqrt(.15),5/18]] as const
const smoothPeak=1.5 // the steepest slope of smooth(0,1,u)
function makeLeg(start:number,end:number,seconds:number,a:number,b:number){
  const la=Math.log(a),lb=Math.log(b),mean=(end-start)/seconds
  let level=la,up=0,down=0
  function shape(l:number){
    level=l
    up=smoothPeak*Math.abs(l-la)/steepest/seconds;down=smoothPeak*Math.abs(l-lb)/steepest/seconds
    const crowd=Math.max(1,up+down)
    up/=crowd;down/=crowd
  }
  const rate=(u:number)=>Math.exp(u<up?la+(level-la)*smooth(0,1,u/up):1-u<down?lb+(level-lb)*smooth(0,1,(1-u)/down):level)
  const panel=(i:number)=>{let sum=0;for(const [x,w] of gauss)sum+=w*rate((i+x)/panels);return sum/panels}
  const average=()=>{let sum=0;for(let i=0;i<panels;i++)sum+=panel(i);return sum}
  if(a!==b||Math.abs(mean/a-1)>1e-9){
    let lo=Math.log(Math.min(a,b,mean))-3,hi=Math.log(Math.max(a,b,mean))+9
    for(let i=0;i<52;i++){
      const mid=(lo+hi)*.5
      shape(mid)
      if(average()<mean)lo=mid
      else hi=mid
    }
    shape((lo+hi)*.5)
  }
  // Seconds of flight from the start and to the end, at each panel. Reading
  // from the nearer end keeps the precision on final approach, where even a
  // single frame of clock error would be visible.
  const since=new Float64Array(panels+1),left=new Float64Array(panels+1)
  const exact=mean/average()
  for(let i=0;i<panels;i++)since[i+1]=since[i]+panel(i)*seconds*exact
  for(let i=panels;i--;)left[i]=left[i+1]+panel(i)*seconds*exact
  const h=seconds/panels
  function time(u:number){
    const i=Math.min(panels-1,Math.floor(u*panels)),t=u*panels-i,r=1-t
    const early=u<.5,from=early?since[i]:-left[i],to=early?since[i+1]:-left[i+1]
    const v=from+(to-from)*t*t*(3-2*t)+h*t*r*(rate(i/panels)*r-rate((i+1)/panels)*t)
    return (early?start:end)+v
  }
  function position(t:number){
    if(t<=start)return 0
    if(t>=end)return 1
    let lo=0,hi=1
    for(let i=0;i<43;i++){
      const mid=(lo+hi)*.5
      if(time(mid)<t)lo=mid
      else hi=mid
    }
    return (lo+hi)*.5
  }
  return {time,rate,position,seconds,end,start,a,b}
}
// A flight keeps to the same few legs, and transit() asks for them every frame.
const legs:ReturnType<typeof makeLeg>[]=[],mostLegs=24
function leg(start:number,end:number,seconds:number,a:number,b:number){
  for(const l of legs)if(l.start===start&&l.end===end&&l.seconds===seconds&&l.a===a&&l.b===b)return l
  if(legs.length>=mostLegs)legs.shift()
  const made=makeLeg(start,end,seconds,a,b)
  legs.push(made)
  return made
}
const closing=leg(approachAt,earthsetAt,toLimb,mapExitRate,limbRate)
const approach=leg(earthsetAt,GET.loi,toBurn,limbRate,1)
// The wide map returns to the ship inside the Moon's shadow and stays with it.
const shadow=leg(shadowStart,shadowEnd,shadowSeconds,shadowRate,shadowRate)
const fall=leg(shadowEnd,approachAt,closingSeconds,shadowRate,mapExitRate)
export const eclipseSeconds=shadowSeconds+closingSeconds
// Below this the map has no room for both of its camera turns before the shadow.
const shadowLead=1800
// AS11-36-5355. The centre of the observed disk fits this point on
// the outgoing trajectory. This is an estimated epoch, not an EXIF time.
// The camera moves out through the actual window and keeps following
// Earth until the African frame. Only then does it leave for the map.
export const earthPhotoAt=23*3600+2*60+50
export const portraitSeconds=2.4
export const portraitRate=12
export const portraitStart=earthPhotoAt-portraitSeconds*portraitRate/2
export const portraitEnd=earthPhotoAt+portraitSeconds*portraitRate/2
export const lookBackSeconds=5.6
const portrait=leg(portraitStart,portraitEnd,portraitSeconds,portraitRate,portraitRate)

// Stay at 1× until the eye is safely inside, then accelerate into
// each pre-roll interval. The last two seconds pass through the port.
const enterSeconds=windowPass,rampSeconds=2.8,watchSeconds=5.4
export const departureSeconds=enterSeconds+rampSeconds+watchSeconds
function departure(start:number,end:number,rate:number){
  return {start,end,rate,view:leg(start,end,watchSeconds,rate,rate)}
}
export const fromEarth=departure(5*3600+6*60,10*3600+43*60,2870)
export const fromMoon=departure(136*3600+17*60,137*3600+34*60,690)
const follow=leg(fromEarth.end,portraitStart,lookBackSeconds,fromEarth.rate,portraitRate)
const wideSeconds=transitSeconds
// On the way home the first part of this is the pass out through the window.
export const pullbackSeconds=windowPass+1.1,returnSeconds=4.25
export const navigationSeconds=pullbackSeconds+wideSeconds+returnSeconds

export function transit(s:State,wall=0,fast=false){
  const outbound=s.phase==='outward'
  const start=travelStart(s),end=travelEnd(s)
  const shot=outbound?fromEarth:fromMoon
  const window=!fast&&start<shot.start-(outbound?1900:560)
  const enter=window?leg(start,start+enterSeconds,enterSeconds,1,1):undefined
  const ramp=enter?leg(enter.end,shot.start,rampSeconds,1,shot.rate):undefined
  const parts:ReturnType<typeof leg>[]=[]
  if(enter&&ramp){
    parts.push(enter,ramp,shot.view)
    if(outbound)parts.push(follow,portrait)
  }
  const mapOffset=parts.length,after=parts.at(-1)
  const a=after?.end??start,eclipse=outbound&&!fast&&a<shadowStart-shadowLead
  const b=eclipse?shadowStart:outbound?approachAt:end
  const entryRate=after?.rate(1)??1,exitRate=eclipse?shadowRate:outbound?mapExitRate:1
  // The wide part still lasts 5.85 seconds. Travel into and out of it
  // is distinct, with the same first derivative on both sides of every
  // boundary. Fast limits both camera turns to short flight intervals so that
  // a rotation never chases many hours of attitude changes.
  const full=window&&b-a>18e3
  const quick=!window&&b-a>1800
  const pullTime=full?pullbackSeconds:2,arrivalTime=full?returnSeconds:2.18
  const duration=full?navigationSeconds:transitSeconds
  const hold=duration-pullTime-arrivalTime
  if(quick){
    const pre=a+(outbound?14:26),post=b-(outbound?352:210)
    parts.push(leg(a,pre,pullTime,entryRate,12),
      leg(pre,post,hold,12,96),leg(post,b,arrivalTime,96,exitRate))
  }else if(full){
    const pre=a+8300,post=b-(outbound?615:420)
    parts.push(leg(a,pre,pullbackSeconds,entryRate,2100),
      leg(pre,post,wideSeconds,2100,110),leg(post,b,returnSeconds,110,exitRate))
  }else parts.push(leg(a,b,transitSeconds,entryRate,exitRate))
  if(eclipse)parts.push(shadow,fall)
  if(outbound)parts.push(closing,approach)
  let i=0
  while(i+1<parts.length&&s.time>=parts[i].end-1e-8)i++
  const current=parts[i],u=current.position(s.time),rate=current.rate(u)
  const departure=current===enter||current===ramp?0:current===shot.view?u:undefined
  const lookBack=current===follow?u:current===portrait?1:undefined
  const mapIndex=i-mapOffset
  const position=clamp(s.time<a?0:s.time>=b?1:full||quick?
    (mapIndex===0?u*pullTime:pullTime+(mapIndex===1?u*hold:hold+u*arrivalTime))/duration:u)
  const pull=clamp(position*duration/pullTime)
  const arrive=clamp(1-(1-position)*duration/arrivalTime)
  // Carry wall time across joins. Mission applies each actual impulse at
  // its own epoch even if one display frame straddles the burn.
  let left=u*current.seconds+wall
  while(i+1<parts.length&&left>=parts[i].seconds-1e-8)left-=parts[i++].seconds
  const part=parts[i]
  const stop=left>=part.seconds-1e-8?end:part.time(clamp(left/part.seconds))
  return {position,rate,start,end,stop,departure,lookBack,portrait:current===portrait?u:undefined,pull,arrive,full,eclipse}
}

// A synodic projection keeps both planetary centres stationary. Each
// sample uses the instantaneous direction and length of the Earth-Moon line.
export function projectPath(p:VectorState,t:number){
  const m=moonAt(t)
  const r=magnitude(m),axis=times(m,1/r),v=velocity(m)
  const tangent=unit(plus(v,axis,-dot(axis,v)))
  return {x:dot(p,axis)/r,y:dot(p,tangent)/r,z:dot(p,cross(axis,tangent))/r,time:t}
}
export type Point=ReturnType<typeof projectPath>

// The way to the map is from metres to ten thousand kilometres in 2.5 s. An
// ordinary ease goes nearly twice the mean speed in the middle. This one takes a
// share of the time to get up to speed, keeps it, and slows down in the same way.
const mapEase=.3 // of the way, at each end
function steady(t:number){
  const x=clamp(t<.5?t:1-t),u=Math.min(1,x/mapEase)
  const part=(mapEase*u*u*u*(1-u/2)+Math.max(0,x-mapEase))/(1-mapEase)
  return t<.5?part:1-part
}

export function orbitMap(s:State){
  const window=orbitWindow(s)
  if(!window||s.time<window.a||s.time>=window.b)return
  return steady(Math.min(s.time-window.a,window.b-s.time)/mapTurn)
}
