import {buddyReturn,stationSite,tableYaw,blanketStand} from './mesa.ts'
import {tvSite,tvAim} from './television.ts'
import {walkPath,type Station} from './operations.ts'
import {angle,clamp,mix,smooth} from './math.ts'

// The commander takes the television camera off the equipment bay and sets
// it up on its tripod, 109:53:40 to 110:02:53. Lunar Surface Journal, "One
// Small Step" (a11.step.html), with the times of each call below, and the
// Mission Report (MSC-00171, section 11): he was to "remove the tripod and
// camera from the compartment, and move the tripod-mounted camera to a
// remote location". The tripod was stowed in the bay itself, over the
// gnomon (S69-31569); the camera came off its support once two pins were
// pulled (S69-31573). Training photographs S69-38462 and S69-33922 show the
// camera mounted on the tripod at the bay and then carried upright on it.
// The pilot pulled the cable out of its stowage on the bay's right-hand
// side (ALSJ 109:54:40) while the commander walked out with it. AS11-40-5872
// shows the commander's footprints to the right of the cable's track "as he
// moved sideways out from the LM". At the end he turned to his left, "I don't
// want to go into the Sun" (109:57:53), set it down, aimed it at the bay on
// Houston's word, took two views of a panorama and gave it its final aim.
// Where the record is silent (how he held it, the paths, which hand, and
// every second between the calls) the choices are ours.
//
// Start while the equipment job waits at tvHold. As soon as the pilot
// runs out of cable the table and collector proceed in parallel with
// the panorama and the walk back. See windTimes.ts and windCrew.ts.
export {tv,tvHold,tvSeconds,offBay,onHead,setDown,pilotTv,tvClock,tvStart,tvEnd,tvTime,deployingTv,tvStage} from './tvTimes.ts'
import {tv,tvSeconds,offBay,onHead,setDown,pilotTv} from './tvTimes.ts'
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
// Places at the bay, in the bench's own measure (mesa.ts stationSite: u
// along the table away from the ladder, v towards Eagle).
const site=(u:number,v:number)=>stationSite(u,v)
/** The commander's place at the bay, where the job left him. */
export const bayStance=()=>({...blanketStand,heading:tableYaw})
/** In front of the camera's bin, and where the pilot waits beside the bay. */
const atCamera={...site(-.53,-.99),heading:tableYaw}
// Where the pilot waits after the ladder (mesa.ts buddyReturn), as the job has him.
const ladderFoot={...buddyReturn,heading:-Math.PI/2}
// The cable comes out of the bay's right-hand side (in the spacecraft's
// sense, towards +Y, north): the pilot stands there to pull it.
export const atCable={...site(.72,-.62),heading:tableYaw-.25}
/** How far in front of him he holds the tripod, and how high its feet are. */
export const liftStand=tv.pickUp[0]+.373
export const holdAhead=.42,carryLift=.3
/** Behind the standing tripod, close enough for both gloves on the mast. */
export const standOff=.5
// The pads are down before he relaxes his fingers and turns.
export const padsDown=tv.down[1]-.134
const initialHold=.464
// The carry is a few degrees off his line, so that he moves a little
// sideways with the camera ahead and to his left (AS11-40-5872).
const sideways=30*Math.PI/180

/** The carry: from where the tripod first stands at the bay to its place. */
export const tripodStart=site(.7,-2.3)
const route=(()=>{
  const from=tripodStart,to=tvSite
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz)
  const nx=-dz/length,nz=dx/length
  // Gentle bends: the cable's track in AS11-40-5872 is not a straight line.
  const bend=[[0,0],[.25,.35],[.55,-.3],[.8,.2],[1,0]]
  const points=bend.map(([q,b])=>({x:from.x+dx*q+nx*b,z:from.z+dz*q+nz*b}))
  const lengths=[0]
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z))
  return {points,lengths,length:lengths.at(-1)!}
})()
export const carryLength=route.length
/** A point on the carry, metres from its start. */
export function along(d:number){
  const {points,lengths}=route,q=clamp(d,0,route.length)
  let i=1
  while(i<points.length-1&&lengths[i]<q)i++
  const u=(q-lengths[i-1])/(lengths[i]-lengths[i-1]),a=points[i-1],b=points[i]
  return {x:mix(a.x,b.x,u),z:mix(a.z,b.z,u)}
}
const chord=1.2 // m either side, for the heading through a bend
const routeHeading=(d:number)=>{
  const a=along(d-chord),b=along(d+chord)
  return Math.atan2(b.x-a.x,b.z-a.z)
}
// Eased start and stop, as walkPath moves: the top speed is 1.28 times
// the mean. Both legs keep under Apollo 11's 1.04 m/s (eva.ts).
const ramp=.221
function eased(t:number,from:number,to:number){
  const u=clamp((t-from)/(to-from))
  return (u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)**2/(2*ramp):u-ramp/2)/(1-ramp)
}
const craterAt=(tv.crater[0]-tv.carry[0])/(tv.carry[1]-tv.carry[0]-(tv.crater[1]-tv.crater[0]))
/** Metres of the carry covered at a time in the scene. */
export function carried(u:number){
  const L=route.length,first=L*craterAt
  if(u<tv.crater[1])return first*eased(u,tv.carry[0],tv.crater[0])
  return first+(L-first)*eased(u,tv.crater[1],tv.carry[1])
}
const deg=Math.PI/180
// Headings in Eagle's frame (terrain.ts fromCompass): due west and due south.
const dueWest=1.339,dueSouth=-.231+Math.PI
/** Facing the bay from the tripod: "pointed at the MESA area". */
export const aimHeading=Math.atan2(tvAim.x-tvSite.x,tvAim.z-tvSite.z)
const carryFacing=(d:number)=>routeHeading(d)+sideways
// The lens looks out to the right of the man holding the tripod, as in
// S69-33922; he stands at its left side to turn and aim it.
const lensRight=Math.PI/2
const endLens=carryFacing(route.length)-lensRight
// Round to his left, through west and south, never through east and the
// Sun: "Turn around to your right, would be better." "I don't want to go
// into the Sun if I can avoid it." (109:57:50).
const TAU=2*Math.PI
const turnTo=endLens+((aimHeading+6*deg-endLens)%TAU+TAU)%TAU
const A=turnTo-6*deg
// The tripod's heading after each adjustment: Houston's "a little bit more
// to the right", "back left about 4 or 5 degrees", the two panorama views,
// and the final "left about 5 degrees... back to the right about half as much".
const westView=A-angle(A-dueWest)
const yawKeys:readonly (readonly [number,number,number])[]=[
  [tv.around[0],tv.around[1],turnTo],
  [60,61.2,A-4*deg],
  [62.2,63.4,A+.5*deg],
  [64.6,67.6,westView],
  [70,72.6,westView+angle(dueSouth-dueWest)],
  [73.6,76.6,A-2.5*deg],
  [77,78.2,A+2.5*deg],
  [79.2,80,A]
]
/** Which way the tripod, and the lens on it, faces. */
export function tripodYaw(u:number){
  let yaw=endLens
  if(u<tv.around[0])return carryFacing(carried(u))-lensRight
  for(const [a,b,to] of yawKeys)yaw=mix(yaw,to,smooth(a,b,u))
  return yaw
}
/** How much the yaw is changing: he lifts it a little to turn it,
 * "I haven't set it down yet" (109:59:28). */
export const turning=(u:number)=>yawKeys.slice(1).reduce((m,[a,b])=>Math.max(m,smooth(a-.2,a+.15,u)*(1-smooth(b-.15,b+.2,u))),0)
const turnLift=.03 // m

/** Where the tripod's feet are, which way it faces, and how high it is held. */
export function tripodPlace(u:number):{x:number,z:number,yaw:number,lift:number}{
  if(u<tv.carry[0]){
    // At the bay: in front of him, then down on the soil.
    const p=tvSpot(u),f=fwd(p.heading)
    const held={x:p.x+f.x*initialHold,z:p.z+f.z*initialHold}
    if(u<tv.pickUp[0]){
      const down=smooth(tv.place[1]-.9,tv.place[1]-.4,u)
      const at=u>=tv.place[1]-.4?{x:tripodStart.x,z:tripodStart.z}:held
      return {...at,yaw:(u>=tv.place[1]-.4?startFacing:p.heading)-lensRight,lift:carryLift*(1-down)}
    }
    return {...tripodStart,yaw:startFacing-lensRight,lift:carryLift*smooth(liftStand,tv.pickUp[1],u)}
  }
  if(u<tv.around[0]){
    const d=carried(u),p=along(d)
    return {...p,yaw:carryFacing(d)-lensRight,lift:carryLift}
  }
  return {x:tvSite.x,z:tvSite.z,yaw:tripodYaw(u),lift:carryLift*(1-smooth(tv.down[0],padsDown,u))+turnLift*turning(u)}
}
const fwd=(h:number)=>({x:Math.sin(h),z:Math.cos(h)})
const startFacing=carryFacing(0)
/** Where he stands to put the camera on the tripod and to pick it up. */
const approach=(ahead:number)=>({x:tripodStart.x-fwd(startFacing).x*ahead,z:tripodStart.z-fwd(startFacing).z*ahead,heading:startFacing})
const atTripod=approach(holdAhead),placeTripod=approach(initialHold)
// Round the outside of the pilot on his way to the camera's bin.
const outside=site(-.1,-1.75)

/** The commander's place and heading through the scene, from his place
 * at the bay (operations.ts setupCrew at tvHold). */
export function tvSpot(u:number):Station{
  const start=bayStance()
  if(u<tv.carry[0]){
    const toward=Math.atan2(tripodStart.x-start.x,tripodStart.z-start.z)
    return walkPath(u,start,start.heading)
      .turn(toward,...tv.turn)
      .move(placeTripod,tv.place[0],tv.place[1]-.4)
      .turn(startFacing,tv.place[0],tv.place[1]-.4)
      .turn(Math.atan2(outside.x-atTripod.x,outside.z-atTripod.z),tv.toCamera[0],tv.toCamera[0]+.6)
      .move(outside,tv.toCamera[0],tv.toCamera[0]+1.8)
      .move(atCamera,tv.toCamera[0]+1.6,tv.toCamera[1])
      .turn(atCamera.heading,tv.toCamera[0]+2,tv.toCamera[1])
      .turn(Math.atan2(atTripod.x-atCamera.x,atTripod.z-atCamera.z),tv.toTripod[0],tv.toTripod[0]+1.5)
      .move(atTripod,tv.toTripod[0]+.625,tv.toTripod[1]-.2)
      .turn(startFacing,tv.toTripod[1]-.9,tv.toTripod[1])
      .result()
  }
  const ahead=holdAhead+.044*smooth(tv.carry[0],tv.carry[0]+1.2,u)-.022*smooth(tv.around[0]-1,tv.around[0],u)
  if(u<tv.around[0]){
    const t=tripodPlace(u),f=fwd(t.yaw+lensRight)
    return {x:t.x-f.x*ahead,z:t.z-f.z*ahead,heading:t.yaw+lensRight}
  }
  const t=tripodPlace(u)
  // Round the tripod with it as he turns it, the lens to his right.
  // "I'll just leave it sit like that and walk around it": from its side
  // round to behind it, where he stands to aim it, his arms clear of the lens.
  const reach=mix(ahead,standOff,smooth(tv.down[0],tv.down[1],u))+.018*smooth(...tv.look,u)
  // Take up a stance behind the sweep of the lens. Turn the mast
  // between the gloves, moving the feet only for the larger turns.
  const sweep=(A+westView)*.5
  const pivot=mix(sweep,t.yaw,.043)
  const facing=mix(t.yaw+lensRight,pivot,smooth(tv.look[0],tv.look[1],u))
  const behind={x:t.x-fwd(facing).x*reach,z:t.z-fwd(facing).z*reach,heading:facing}
  if(u<tv.back[0])return behind
  // Back to the bay: a step back from the tripod, then a straight walk,
  // turning to the bench at the end.
  const aside={x:tvSite.x+fwd(A+lensRight).x*.9,z:tvSite.z+fwd(A+lensRight).z*.9}
  const home=bayStance()
  const toward=Math.atan2(home.x-aside.x,home.z-aside.z)
  return walkPath(u,behind,behind.heading)
    .turn(Math.atan2(aside.x-behind.x,aside.z-behind.z),tv.back[0],tv.back[0]+1)
    .move(aside,tv.back[0]+.3,tv.back[0]+2.4)
    .turn(toward,tv.back[0]+1.6,tv.back[0]+3)
    .move(home,tv.back[0]+2.4,tv.back[1]-.6)
    .turn(home.heading,tv.back[1]-2.4,tv.back[1])
    .result()
}
/** The pilot's place: from the foot of the ladder, where he waited
 * through the plaque, along the front of the bay to the cable; then back
 * out of the commander's way once it is all out ("I'll start working on
 * the solar wind", 109:58:32: here the collector comes after the camera). */
export function tvPilotSpot(u:number):Station{
  const start=ladderFoot,front=site(-.3,-.62)
  return walkPath(u,start,start.heading)
    .turn(Math.atan2(front.x-start.x,front.z-start.z),pilotTv.walk[0]-.6,pilotTv.walk[0]+.4)
    .move(front,pilotTv.walk[0],pilotTv.walk[0]+4)
    .turn(Math.atan2(atCable.x-front.x,atCable.z-front.z),pilotTv.walk[0]+3.2,pilotTv.walk[0]+4.2)
    .move(atCable,pilotTv.walk[1]-2.2,pilotTv.walk[1])
    .turn(atCable.heading,pilotTv.walk[1]-1,pilotTv.walk[1])
    .turn(Math.atan2(front.x-atCable.x,front.z-atCable.z),pilotTv.back[0],pilotTv.back[0]+.8)
    .move(front,pilotTv.back[0],pilotTv.back[0]+2)
    .turn(Math.atan2(start.x-front.x,start.z-front.z),pilotTv.back[0]+1.4,pilotTv.back[0]+2.4)
    .move(start,pilotTv.back[0]+1.8,pilotTv.back[1])
    .turn(start.heading,pilotTv.back[1]-1.2,pilotTv.back[1])
    .result()
}
/** The pilot's hands on the cable, 0 to 1. */
export const pulling=(u:number)=>smooth(pilotTv.pull[0]-.278,pilotTv.pull[0]+.262,u)*(1-smooth(pilotTv.pull[1]-.4,pilotTv.pull[1]+.2,u))

/** The radio through the scene, Lunar Surface Journal, words as spoken.
 * No recordings yet: shown as text while they are current. */
export const tvRadio:readonly {at:number,who:string,words:string}[]=[
  {at:met(109,54,40),who:'Armstrong',words:'Would you pull out some of my cable for me, Buzz?'},
  {at:met(109,55,2),who:'Houston',words:'We can see Buzz’s right hand. It is somewhat out of focus.'},
  {at:met(109,55,21),who:'Aldrin',words:'How’s the temperature look on there?'},
  {at:met(109,55,25),who:'Armstrong',words:'Temperature of the camera is showing cold.'},
  {at:met(109,56,35),who:'Armstrong',words:'I got plenty of cable?'},
  {at:met(109,56,38),who:'Aldrin',words:'You’ve got plenty. Plenty more.'},
  {at:met(109,56,51),who:'Armstrong',words:'Something interesting in the bottom of this little crater here.'},
  {at:met(109,57,4),who:'Aldrin',words:'Getting a little harder to pull out, here.'},
  {at:met(109,57,30),who:'Armstrong',words:'How far would you say I am, Buzz?'},
  {at:met(109,57,33),who:'Aldrin',words:'Forty, fifty feet. Why don’t you turn around and let them get a view from there?'},
  {at:met(109,57,53),who:'Armstrong',words:'I don’t want to go into the Sun if I can avoid it.'},
  {at:met(109,57,59),who:'Armstrong',words:'I’ll just leave it sit like that and walk around it.'},
  {at:met(109,58,15),who:'Houston',words:'The field-of-view is okay. We’d like you to aim it a little bit more to the right.'},
  {at:met(109,58,32),who:'Aldrin',words:'Okay. That’s all the cable we have.'},
  {at:met(109,58,40),who:'Houston',words:'A little bit too much to the right. Can you bring it back left about 4 or 5 degrees? Okay. That looks good, Neil.'},
  {at:met(109,59,5),who:'Armstrong',words:'Let’s try it like that for a while. I’ll get a couple of panoramas with it here.'},
  {at:met(110,0,29),who:'Armstrong',words:'Now, this one is right down-Sun, straight west.'},
  {at:met(110,1,42),who:'Armstrong',words:'This is straight south.'},
  {at:met(110,2,22),who:'Armstrong',words:'How’s that for a final...'},
  {at:met(110,2,26),who:'Houston',words:'For a final orientation, we’d like it to come left about 5 degrees. Now back to the right about half as much.'},
  {at:met(110,2,53),who:'Houston',words:'Okay. That looks good there, Neil.'}
]
// A line stays up this long in mission time, or until the next one.
const shown=24
/** The line being said at a mission time in the scene, if any. */
export function tvLine(time:number){
  let line:(typeof tvRadio)[number]|undefined
  for(const l of tvRadio)if(l.at<=time)line=l
  return line&&time-line.at<shown?line:undefined
}
/** What the guide says the commander is doing. */
export function tvGuide(u:number,time:number):string{
  const line=tvLine(time)
  if(line)return line.who+': “'+line.words+'”'
  return u<tv.legs[0]?'Taking the television tripod out of the equipment bay.':u<tv.place[1]?'Opening the tripod’s legs and standing it on the soil.':
    u<offBay?'Pulling the pins that hold the TV camera.':u<onHead?'Turning the camera upright and setting it on the tripod.':
    u<tv.carry[0]?'Picking up the camera on its tripod.':u<tv.around[0]?'Carrying the camera out as the pilot pays out its cable.':
    u<tv.aim[0]?'Setting the camera down, facing the equipment bay.':u<tv.pan[0]?'Aiming the camera as Houston asks.':
    u<tv.final[0]?'A panorama: straight west, then straight south.':u<tv.back[0]?'The final aim, on Houston’s word.':'Walking back to the equipment bay.'
}
