import {clamp,mix,smooth,random} from '../flight/math.ts'
import {launchWind} from '../flight/launchWind.ts'
import {ignition,RELEASE} from '../flight/launchPropulsion.ts'

// Exhaust and steam leaving Pad 39A, as parcels in site axes: +X north,
// +Y up from the launcher deck, +Z east, metres. Every parcel is a closed
// function of mission time, so a pause, a scrub or a chapter start gives
// the same cloud as playing through. Shapes are fitted to KSC-69PC-442
// (about T+4 s), S69-39526 (about T+12 s) and KSC-69PC-399 (minutes later).
// No flow is solved: reach, rise and growth are estimates.
export const padGround=-31.95        // grade under the mound, as in sky.wgsl
export const padTop=-14.31           // hardstand surface, models/complex.mjs
export const trenchMouth=68.6        // half of the 450 ft trench, press kit p.171
export const trenchHalfWidth=8.84    // 58 ft wide
const trenchDepth=12.8                // 42 ft
const launcherEdge=25                 // half of the 160 ft launcher base
const bankFan=2.1                     // radians across which a mouth spreads its ground bank
const bermFoot=80                     // where the berm meets grade, east and west
const bermToe=92,apronNorth=135,apronFoot=-32.5,apronEnd=-135,rampEnd=-420,rampGrade=.0494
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
export const cloudEnd=540            // last parcel has thinned out
export const maxParcels=192
// The local ground view hands over to the orbital one at 20 km (world.ts).
export const cloudCeiling=20000
// Above this the default camera cannot reach the ground at any zoom.
export const padCameraCeiling=2700
const mainStart=-3.4                 // first F-1 leaves 1% thrust, AS-506 fig.5-2
const feedEnd=10,padFeedEnd=14       // tower clear near T+9.5 s; plume leaves the pad by ~150 m
const riseTime=30,ceiling=520        // S69-39526: tops past 250 m some 15 s after ignition
const lingerFrom=150,lingerTo=cloudEnd-40
// A parcel is at full strength before it has left the mouth, so the cloud
// grows from its source and nothing fades in out in the open.
const emerge=.1
const earlyFan=.3                     // share of the bank's spread before liftoff
const trenchOnset=2                   // s, when smoke starts to rise from the open trench beside the launcher
const bermOnset=4                     // s, when the pad-top flow reaches the berm and its bank has company
const padOnset=.6                     // share of the pad-top flow at which its parcels start
const glowTime=.7                    // seconds a fresh parcel still glows of its own
export const warpReach=34            // metres the solved field may be displaced, launchCloudBake.wgsl
const prestart=.22                   // smoke before mainstage, relative to full flow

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
// spills across the deck and hardstand as the vehicle climbs.
export const trenchFeed=(t:number)=>Math.max(thrustLevel(t),prestart*smooth(cloudStart,mainStart,t))*(1-smooth(4,feedEnd,t))
export const padFeed=(t:number)=>smooth(RELEASE,4,t)*(1-smooth(9,padFeedEnd,t))
// The low bank that spreads over the ground around the mound from both.
const bankFeed=(t:number)=>Math.max(trenchFeed(t),.8*padFeed(t))
// Seconds over which a parcel keeps its foot on the ground before it lifts clear.
const rooted=[45,170]

// kind: 0 trench head, 1 pad top, 2 ground bank. side: +1 north, -1 south, 0 all round.
type Seed={kind:0|1|2,start:number,born:number,side:number,fan:number,lift:number,speed:number,size:number,steam:number,offset:number}
const seeds:Seed[]=[]
{
  const rnd=random(390169)
  // Stratified in lift, so each exit always has parcels on the ground
  // and in the rising head. One per side in each interval.
  let k=0
  for(let born=cloudStart;born<feedEnd-.3;born+=born<mainStart?.6:.36,k++){
    for(const side of [1,-1]){
      const lift=((k*.618034+(side>0?0:.37))%1)
      seeds.push({kind:0,start:rnd()*rnd(),born:born+rnd()*.36,side,fan:(rnd()-.5)*.95,lift,speed:.62+.7*rnd(),size:.8+.5*rnd(),
        steam:born<-.4?.5+.45*rnd():.2*rnd(),offset:(rnd()-.5)*trenchHalfWidth})
    }
  }
  for(let born=RELEASE+.4,j=0;born<padFeedEnd-.5;born+=.5,j++){
    seeds.push({kind:1,start:0,born:born+rnd()*.3,side:1,fan:j*2.39996+rnd()*.5,lift:((j*.618034)%1),speed:.55+.6*rnd(),size:.75+.5*rnd(),
      steam:.3+.5*rnd(),offset:0})
  }
  // The bank: small parcels that leave the mouths and the pad edge in
  // every direction and stay on the ground. They join the rising heads
  // into one mass, as in S69-40640, where no gap shows along the pad.
  for(let born=mainStart,j=0;born<padFeedEnd-1.5;born+=.24,j++){
    const side=j%3===0?0:j%3===1?1:-1
    seeds.push({kind:2,start:rnd(),born:born+rnd()*.24,side,fan:side?(rnd()-.5)*bankFan:j*2.39996,lift:rnd()*rnd(),speed:.35+.65*rnd(),size:.75+.5*rnd(),
      steam:born<.3?.35+.4*rnd():.25*rnd(),offset:(rnd()-.5)*2*trenchHalfWidth})
  }
  if(seeds.length>maxParcels)throw Error('Too many launch cloud parcels')
}
export const parcelCount=seeds.length

export type CloudState={
  /** Eight floats per parcel: x,y,z,radius, weight,steam,heat,rooted share. */
  parcels:Float32Array
  count:number
  min:[number,number,number]
  max:[number,number,number]
  /** Site-frame drift of fine structure, metres, and its slow churn phase. */
  drift:[number,number,number]
  churn:number
  /** Overall optical strength, 0 when nothing is left to draw. */
  strength:number
}
const state:CloudState={parcels:new Float32Array(maxParcels*8),count:0,min:[0,0,0],max:[0,0,0],drift:[0,0,0],churn:0,strength:0}

// Momentum front of a jet that entrains as it goes: speed falls as
// scale/(scale+distance). The cap keeps old parcels near the pad.
const front=(speed:number,scale:number,age:number,cap:number)=>{
  const s=Math.sqrt(2*speed*scale*age+scale*scale)-scale
  return cap*Math.tanh(s/cap)
}
/** The cloud at mission time t. Reuses one state object. */
export function launchCloud(t:number):CloudState{
  const out=state,p=out.parcels
  let n=0
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  const linger=1-smooth(lingerFrom,lingerTo,t)
  if(t>cloudStart&&linger>0)for(const s of seeds){
    const age=t-s.born
    if(age<=0)continue
    const level=s.kind===0?trenchFeed(s.born):s.kind===1?padFeed(s.born):bankFeed(s.born)
    // The first wisps over the hardstand would stand alone as small balls: wait for the flow.
    if(level<(s.kind===1?padOnset:.05))continue
    // So would the first of the bank at the foot of the berm, far from either mouth.
    if(s.kind===2&&!s.side&&s.born<bermOnset)continue
    let x:number,z:number,base:number,travel:number,r0:number
    if(s.kind===0){
      // Up out of the open trench beside the launcher, then out of its
      // mouth along the ground, fanning to about 20 degrees.
      travel=front(230*s.speed*Math.sqrt(level),30,age,470)
      // The weak early flow shows only at the mouths, and so does all of it until the hardstand has smoke of
      // its own. Along the open trench it would rise as lone puffs beside the launcher.
      const start=mix(1,s.start,smooth(.15,.6,level)*smooth(trenchOnset,bermOnset,s.born))
      x=s.side*(launcherEdge+start*(trenchMouth-launcherEdge)+travel*Math.cos(s.fan));z=s.offset+travel*Math.sin(s.fan)
      base=trenchFloor(x);r0=9
    }else if(s.kind===1){
      // Radially over the hardstand from the jet striking the deck.
      // It starts at the edge of the launcher, clear of the flame.
      travel=launcherEdge+front(24*s.speed,14,age,125)
      x=travel*Math.cos(s.fan);z=travel*Math.sin(s.fan)
      base=travel<62?padTop:mix(padTop,padGround,smooth(62,96,travel));r0=12
    }else if(s.side){
      // Sideways and back from a mouth, along the foot of the mound.
      travel=front(95*s.speed*Math.sqrt(level),22,age,300)
      // Narrow at first, so the early bank stays with the head at its mouth.
      const fan=s.fan*mix(earlyFan,1,smooth(0,bermOnset,s.born))
      x=s.side*(trenchMouth+travel*Math.cos(fan));z=s.offset+travel*Math.sin(fan)
      base=mix(trenchFloor(x),padGround,smooth(trenchHalfWidth,trenchHalfWidth+40,Math.abs(z)));r0=11
    }else{
      // Down the berm from the pad top, all round.
      // It stays low and close: the cameras east and west of the pad keep their view.
      travel=bermFoot+front(22*s.speed,12,age,34)
      x=travel*Math.cos(s.fan);z=travel*Math.sin(s.fan)
      base=padGround;r0=9
    }
    const buoyant=Math.max(0,age-.6)
    // The mouths throw the jet upward as well as outward, then buoyancy takes over.
    const thrown=s.kind===0?travel*(.05+.3*s.lift)*smooth(0,60,travel):0
    const rise=thrown+(s.kind===2?(s.side?.1:.012):s.kind===1?.45:1)*ceiling*s.lift**1.5*(1-Math.exp(-buoyant/riseTime))+.35*s.lift*Math.min(buoyant,240)
    // A weak source makes a small parcel, not a faint one: thin exhaust
    // spread over a full-size volume would hang as fog.
    const r=s.size*mix(.5,1,Math.sqrt(level))*(r0+(s.kind===2?(s.side?.11:.03):s.kind===1?.1:.17)*travel+.25*rise+(s.kind===2&&!s.side?.8:2.1)*Math.sqrt(age))
    const y=base+.45*r+rise
    // AS-506 wind profile. Height above the pad's 14.6 m elevation.
    const air=launchWind(Math.max(0,y-padGround+2))
    const k=n*8
    const carried=age*.85
    p[k]=x+air.north*carried;p[k+1]=y;p[k+2]=z+air.east*carried;p[k+3]=r
    // Keep the optical depth across a parcel high while it spreads, then
    // let the whole cloud thin over minutes.
    const dilute=clamp(30/r,.3,.62)
    p[k+4]=Math.min(1,2.5*Math.sqrt(level))*dilute*smooth(0,emerge,age)*linger
    p[k+5]=s.steam*(1-.55*smooth(20,90,age))
    p[k+6]=s.kind===1?0:Math.exp(-age/glowTime)*level*(s.kind===2?.6:1)
    // How firmly it is rooted: the grid draws each parcel down to the
    // ground under it, so a rising head keeps its stem until it is old
    // enough to drift free.
    p[k+7]=1-smooth(rooted[0],rooted[1],age)
    if(p[k+4]<.004)continue
    lo[0]=Math.min(lo[0],p[k]-r);hi[0]=Math.max(hi[0],p[k]+r)
    lo[1]=Math.min(lo[1],p[k+7]>0?padGround:y-r);hi[1]=Math.max(hi[1],y+r)
    lo[2]=Math.min(lo[2],p[k+2]-r);hi[2]=Math.max(hi[2],p[k+2]+r)
    n++
  }
  out.count=n
  out.strength=n?linger:0
  if(n){
    lo[1]=Math.max(lo[1],padGround-1)
    for(let i=0;i<3;i++){
      // Room for the grid to fold the outline outwards.
      const pad=.04*(hi[i]-lo[i])+warpReach
      out.min[i]=lo[i]-(i===1?0:pad);out.max[i]=hi[i]+pad
    }
  }
  const age=Math.max(0,t-cloudStart),aloft=launchWind(120)
  out.drift=[aloft.north*age*.85,18*(1-Math.exp(-age/20))+.5*Math.min(age,240),aloft.east*age*.85]
  out.churn=age
  return out
}

// Photographs of the liftoff are exposed for the flame: the sky goes deep
// blue and the cloud keeps its colour (KSC-69PC-442). The outside cameras
// stop down the same way while the column is near and bright.
const stopDown=.3
export const flameExposure=(t:number)=>1-stopDown*thrustLevel(t)*(1-smooth(22,55,t))

/** How far mission time may move before the site grid is solved again:
 * every frame while the cloud forms, then only as fast as it changes. */
export const bakeInterval=(t:number)=>t<40?0:t<120?.1:.25
