import {clamp,mix,smooth} from '../flight/math.ts'
import {launchWind} from '../flight/launchWind.ts'
import {ignition,RELEASE} from '../flight/launchPropulsion.ts'

// Exhaust and steam leaving Pad 39A, in site axes: +X north, +Y up from
// the launcher deck, +Z east, metres. The flow was solved once, offline
// (scripts/launch-smoke.py), and is kept as a sequence of small volumes of
// smoke, heat and velocity. The cloud at any mission time is read from the
// two nearest, so a pause, a scrub or a chapter start gives the same cloud
// as playing through. The inflow and the buoyancy are fitted to film
// 255-S-4655 and to KSC-69PC-442, S69-39526 and KSC-69PC-399.
export const padGround=-31.95        // grade under the mound, as in sky.wgsl
export const padTop=-14.31           // hardstand surface, models/complex.mjs
export const trenchMouth=68.6        // half of the 450 ft trench, press kit p.171
export const trenchHalfWidth=8.84    // 58 ft wide
const trenchDepth=12.8                // 42 ft
export const trenchNorth=92          // where the trench floor runs out at the foot of the berm
const bermToe=trenchNorth,apronNorth=135,apronFoot=-32.5,apronEnd=-135,rampEnd=-420,rampGrade=.0494
// Surface the trench exhaust runs along: the trench floor, level ground to
// the north and the estimated apron and crawlerway ramp to the south.
export function trenchFloor(x:number){
  const floor=padTop-trenchDepth
  if(x>=-trenchMouth)return x<bermToe?floor:Math.max(padGround,mix(floor,apronFoot,(x-bermToe)/(apronNorth-bermToe)))
  const crest=(at:number)=>Math.max(padGround,padTop-(-59.5-at)*rampGrade)
  if(x>apronEnd)return mix(floor,crest(apronEnd),(-trenchMouth-x)/(-trenchMouth-apronEnd))
  return x>rampEnd?crest(x):padGround
}
export const cloudStart=-6.4         // gas generators and LOX prefill, AS-506 table 2-2
export const cloudEnd=540            // the last of it has thinned out
// The local ground view hands over to the orbital one at 20 km (world.ts).
export const cloudCeiling=20000
// Above this the default camera cannot reach the ground at any zoom.
export const padCameraCeiling=2700
// The plume falls through the launcher's 45 ft opening into the trench until
// it has spread wider than that. Film 255-S-4655 shows bare flame and hardly
// any smoke on the deck until some 5 s after release, and fire at both ends
// of the trench until about 10 s. Then it reaches the pad no longer.
const struckFrom=4.5,struckMost=9     // s, when part of it begins to strike the deck, and when half does
const feedFade=[6,13],padFade=[10,15]
const lingerFrom=150,lingerTo=cloudEnd-40
// Film 255-S-4655 (US National Archives) shows a bright bank of smoke along
// the ground within a second of the first flash, some three seconds before
// the thrust of AS-506 fig.5-2 leaves 1%. Its volume is an estimate.
const prestart=.8,prestartRise=.6    // share of the full flow, seconds to reach it

// Height of the vehicle above the pad while the plume still feeds the
// cloud. Power law through the simulated ascent: 22.8 m at 5 s, 63.9 m
// at 8 s and 154 m at 12 s.
export const earlyClimb=(t:number)=>.8896*Math.max(0,t-RELEASE)**2.096

/** Mean thrust level of the five engines at a mission time, 0 to 1. */
export function thrustLevel(t:number){
  let sum=0
  for(let i=0;i<5;i++)sum+=ignition(t,i)
  return clamp(sum/5)
}
// Trench exhaust while the jet enters the deflector, then the share that
// strikes the deck and hardstand as the vehicle climbs. The solver takes
// both from here (scripts/launch-smoke-feeds.mts).
export const trenchFeed=(t:number)=>Math.max(thrustLevel(t),prestart*smooth(cloudStart,cloudStart+prestartRise,t))*(1-smooth(feedFade[0],feedFade[1],t))
export const padFeed=(t:number)=>smooth(struckFrom,struckMost,t)*(1-smooth(padFade[0],padFade[1],t))

/** Unsteadiness of the flames' light, about 1, by mission time. Rates and depth are estimates. */
export const flameFlicker=(t:number)=>1+.07*Math.sin(52.7*t)+.05*Math.sin(81.5*t)+.07*Math.sin(17.3*t+1)
/** One solved instant: when, the box it fills, the fastest flow in it and its image in the file.
 * Measured when it was packed: how far the smoke reaches south and north, how high it stands,
 * whether it stands on the ground and what share of it is not joined to the rest. */
export type SmokeFrame={t:number,lo:[number,number,number],size:[number,number,number],speed:number,at:number,bytes:number,
  south:number,north:number,top:number,grounded:boolean,loose:number,
  /** Outside the trench and the foot of the plume, where there has been smoke for a second: mean
   * vertical speed, the same within 45 m of the launcher, m/s, and the largest joined region that
   * sinks faster than 1 m/s as a mean over a billow, in billows of 16 m. */
  rise:number,riseNear:number,sinking:number,
  /** From the default outside camera, where one was given: its place, the share of the light of
   * the engine section and of the open flame that smoke takes, and the share of the picture
   * covered by smoke that reaches neither the ground nor the foot of the picture. */
  eye?:[number,number,number],engines?:number,flame?:number,adrift?:number}
export type SmokeHeader={version:number,dims:[number,number,number],flow:[number,number,number],columns:[number,number],rows:[number,number],start:number,frames:SmokeFrame[],source:string}
/** Split the packed file into its header and the offset of the first image. */
export function smokeHeader(file:ArrayBuffer):{header:SmokeHeader,images:number}{
  const length=new DataView(file).getUint32(0,true)
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,length))) as SmokeHeader
  if(header.version!==2||!header.frames.length)throw Error('Unknown launch smoke file')
  return {header,images:4+length}
}
// After the last solved frame the cloud is carried by the wind aloft,
// spreads at a walking pace and thins.
const spread=1.1                     // m/s outward at the edge of the box, sideways
const lift=3.2,liftTime=60           // m/s the top goes on rising, as the solved cloud does, and s over which that runs out
const settle=240                     // s over which that spreading runs down
export type SmokeState={
  /** Frames either side of the time and the share of the later one. */
  a:number,b:number,mix:number
  /** Seconds from the earlier frame and to the later one. */
  since:number,until:number
  /** Box the cloud fills now, site metres. */
  lo:[number,number,number],size:[number,number,number]
  /** Where the last frame's box has gone since it was solved, and how far its smoke has thinned. */
  drift:[number,number,number],grown:[number,number,number],thin:number
  /** Overall optical strength, 0 when nothing is left to draw. */
  strength:number
}
const state:SmokeState={a:0,b:0,mix:0,since:0,until:0,lo:[0,0,0],size:[0,0,0],drift:[0,0,0],grown:[1,1,1],thin:1,strength:0}
/** The cloud at mission time t from the solved frames. Reuses one state object. */
export function launchCloud(frames:readonly SmokeFrame[],t:number):SmokeState{
  const out=state,last=frames.length-1
  out.strength=0;out.drift[0]=out.drift[1]=out.drift[2]=0;out.grown[0]=out.grown[1]=out.grown[2]=1;out.thin=1
  if(!(t>cloudStart)||t>=cloudEnd||last<0||t<frames[0].t)return out
  let a=0,b=last
  if(t>=frames[last].t)a=last
  else{
    // Frames are in order: halve the interval.
    while(b-a>1){const m=(a+b)>>1;if(frames[m].t<=t)a=m;else b=m}
  }
  const A=frames[a],B=frames[b]
  out.a=a;out.b=b
  out.since=t-A.t;out.until=Math.max(0,B.t-t)
  out.mix=b>a?out.since/(B.t-A.t):0
  for(let i=0;i<3;i++){out.lo[i]=mix(A.lo[i],B.lo[i],out.mix);out.size[i]=mix(A.size[i],B.size[i],out.mix)}
  if(a===last){
    const late=out.since,aged=settle*(1-Math.exp(-late/settle))
    const air=launchWind(Math.max(0,A.lo[1]+.5*A.size[1]-padGround))
    out.drift[0]=air.north*late;out.drift[2]=air.east*late
    out.grown[0]=1+2*spread*aged/A.size[0];out.grown[1]=1+lift*liftTime*(1-Math.exp(-late/liftTime))/A.size[1];out.grown[2]=1+2*spread*aged/A.size[2]
    out.thin=1/(out.grown[0]*out.grown[1]*out.grown[2])
    // The box keeps its foot on the ground and widens about its middle.
    out.size[0]=A.size[0]*out.grown[0];out.size[1]=A.size[1]*out.grown[1];out.size[2]=A.size[2]*out.grown[2]
    out.lo[0]=A.lo[0]+out.drift[0]-.5*(out.size[0]-A.size[0]);out.lo[2]=A.lo[2]+out.drift[2]-.5*(out.size[2]-A.size[2])
  }
  out.strength=1-smooth(lingerFrom,lingerTo,t)
  return out
}
// Photographs of the liftoff are exposed for the flame: the sky goes deep
// blue and the cloud keeps its colour (KSC-69PC-442). The outside cameras
// stop down the same way while the column is near and bright.
const stopDown=.3
export const flameExposure=(t:number)=>1-stopDown*thrustLevel(t)*(1-smooth(22,55,t))

/** How far mission time may move before the site grid is solved again:
 * every frame while the cloud forms, then only as fast as it changes. */
export const bakeInterval=(t:number)=>t<70?0:t<150?.1:.25
