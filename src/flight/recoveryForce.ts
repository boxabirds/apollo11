import {clamp,smooth,smoother} from './math.ts'
import type {RecoveryState} from './flotation.ts'

// Seconds from splashdown, from ground elapsed times. NASA SP-4029 gives
// 195:18:35 for splashdown, 195:26:15 for Stable I and 195:32 for the inflated
// collar. The rest are the calls on the public affairs reel a11_1951503, which
// starts at 195:15:00, timed against the Flight Journal's transcript.
const splash=195*3600+18*60+35
const get=(m:number,s:number)=>195*3600+m*60+s-splash
export const uprightAt=get(26,15)
export const event={
  // Swim 1: "dead ahead about a mile and a half". By 195:19:16 it reports from the hover.
  swim1Seen:get(17,32),swim1Hover:get(19,10),
  photoHover:get(20,0),
  // Air Boss at 195:25:58 sends Swim 2 to take station. "Swim 2 is in position" at 195:26:43.
  swim2Called:get(25,58),swim2Station:get(26,43),
  firstSwimmer:get(27,38),seaAnchor:get(28,8),
  // "Three swimmers in the water from Swim 2" at 195:29:32.
  secondSwimmer:get(29,22),thirdSwimmer:get(29,29),
  collarHalf:get(30,36),collarOn:get(31,45),collarFull:get(32,10)
}

/** Seconds on the recorded recovery. A player who uprights the capsule late
 * makes Swim 2 wait. An early one does not move the swimmers forward. */
export function recoveryTime(b:RecoveryState){
  if(b.stableAt<0)return Math.min(b.clock,uprightAt)
  return b.clock-Math.max(0,b.stableTime-uprightAt)
}

// The assisted clock already compresses the pumping. Go on to the inflated
// collar the same way, and slow down where somebody jumps or the work ends.
const watched=[event.firstSwimmer+2,event.seaAnchor-4,event.thirdSwimmer-1,event.collarFull]
const fastest=24,gather=1.7
// Keep the arriving helicopters at a believable speed if the capsule never rolls over.
const arriving=event.photoHover+20,arrivalRate=3
export function recoveryRate(b:RecoveryState){
  const t=recoveryTime(b)
  if(t>=event.collarFull)return 1
  const start=1+gather*Math.max(0,b.clock-b.stableTime)
  return Math.min(t<arriving?arrivalRate:fastest,start,...watched.map(at=>1+gather*Math.abs(at-t)))
}
// Time to look at the finished collar before the flight report, in seconds.
const lastLook=3
export const recoveryDone=(b:RecoveryState)=>b.stableAt>=0&&recoveryTime(b)>=event.collarFull+lastLook

/** One line on what the swimmers are doing, for the player. */
export function recoveryNews(b:RecoveryState){
  const t=recoveryTime(b)
  return t<event.swim2Station?'Stable I. Radio contact with recovery.':
    t<event.seaAnchor?'A Navy swimmer jumps in to fit the sea anchor.':
    t<event.thirdSwimmer+16?'The sea anchor is out. Two more swimmers bring the flotation collar.':
    t<event.collarOn?'Swimmers are fitting the flotation collar.':
    t<event.collarFull?'The collar is on. It is filling with gas.':'The flotation collar holds Columbia up.'
}
// Swim 2 holds off from here on, and Recovery 1 comes into sight.
const swim2Holds=110,recovery1Seen=get(23,0)
export type Station=[time:number,x:number,z:number,height:number]
/** Offsets are metres from the drifting capsule in the flight frame of the
 * landing, where the wind blows towards -x. Heights are above the sea. The
 * positions are estimates that fit the photographs. Only the numbers, call
 * signs and times are recorded. */
export type Helicopter={number:number,call:string,track:Station[]}
export const helicopters:Helicopter[]=[
  // Numbers and call signs: USS Hornet Museum, "Apollo Splashdown". KSC-69PC-466 shows 53 at Stable II.
  {number:53,call:'Swim 1',track:[[event.swim1Seen-30,1500,-3700,150],[event.swim1Seen,930,-2250,120],[-8,120,-330,42],[event.swim1Hover,30,-79,13],
    [event.swim2Called,30,-79,13],[event.swim2Station,10,-150,24]]},
  {number:70,call:'Photo 1',track:[[-60,-1200,-2600,160],[10,-240,-420,60],[event.photoHover,-46,-52,12.2]]},
  {number:64,call:'Swim 2',track:[[-20,2300,-3300,150],[swim2Holds,150,-190,46],[event.swim2Called,150,-190,46],[event.swim2Station-9,16,-40,14],[event.swim2Station,-1,-27,7],
    [event.thirdSwimmer+4,-1,-27,7],[event.thirdSwimmer+40,34,-95,28]]},
  // Air Boss counted three helicopters at 195:22:45. Recovery 1 had the crew to lift later and comes into sight after that.
  {number:66,call:'Recovery 1',track:[[recovery1Seen,-500,-3000,150],[get(25,30),-100,-285,48]]}
]
const still=(a?:Station,b?:Station)=>!a||!b||a[1]===b[1]&&a[2]===b[2]
/** Position and speed along a track. A smooth curve runs through the stations
 * and stops only at the two ends of a hover. */
export function station(h:Helicopter,t:number){
  const k=h.track
  if(t<k[0][0])return undefined
  let i=1
  while(i<k.length-1&&k[i][0]<=t)i++
  const a=k[i-1],b=k[i],span=b[0]-a[0],u=clamp((t-a[0])/span)
  // Metres per second at station n, for coordinate j.
  const rate=(n:number,j:1|2|3)=>{
    if(n>0&&(still(k[n-1],k[n])||still(k[n],k[n+1])))return 0
    const from=k[Math.max(0,n-1)],to=k[n+1]
    return (to[j]-from[j])/(to[0]-from[0])
  }
  const at=(j:1|2|3)=>{
    const p=rate(i-1,j)*span,q=rate(i,j)*span,d=b[j]-a[j]
    return a[j]+u*(p+u*(3*d-2*p-q+u*(p+q-2*d)))
  }
  const speed=(j:1|2)=>{
    const p=rate(i-1,j)*span,q=rate(i,j)*span,d=b[j]-a[j]
    return u>=1?0:(p+u*(2*(3*d-2*p-q)+3*u*(p+q-2*d)))/span
  }
  const vx=speed(1),vz=speed(2)
  return {x:at(1),z:at(2),height:at(3),speed:Math.hypot(vx,vz),towards:Math.atan2(vz,vx)}
}

/** How far round the hull the collar reaches, and how full it is. */
export function collar(t:number){
  const wrapped=t<event.collarHalf?.5*smoother(event.thirdSwimmer+16,event.collarHalf,t):.5+.5*smoother(event.collarHalf,event.collarOn,t)
  return {wrapped,air:smoother(event.collarOn,event.collarFull,t)}
}
// Seven strokes of a side number: top, upper left, upper right, middle, lower left, lower right, bottom.
const digits:Record<string,string>={0:'1110111',3:'1011011',4:'0111010',5:'1101011',6:'1101111',7:'1010010'}
export function strokes(n:number){
  return [...String(n)].flatMap((c,i)=>[...digits[c]].flatMap((on,j)=>on==='1'?[{digit:i,stroke:j}]:[]))
}

/** The fastest an SH-3D flies, m/s: 144 knots. */
export const topSpeed=74
/** So near Columbia a helicopter is large enough to judge its speed by eye, m. */
export const nearby=800
/** How fast the clock may run while a helicopter flies in or out. None near by may seem to
 * fly faster than it can. Farther off it is small, and the limit rises with the distance. */
export function flyingRate(t:number){
  let rate=Infinity
  for(const h of helicopters){
    const p=station(h,t)
    if(p?.speed)rate=Math.min(rate,topSpeed/p.speed*Math.max(1,Math.hypot(p.x,p.z)/nearby)**2)
  }
  return Math.max(1,rate)
}
const settling=40 // s of the recovery
/** 1 while every helicopter hovers between those two arrivals, and 0 while one is on its way. */
export const quietSky=(t:number)=>smooth(swim2Holds,swim2Holds+settling,t)*(1-smooth(recovery1Seen-settling,recovery1Seen,t))
