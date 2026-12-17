// The 2012 Apollo 11 map gives ~6.55,−27.72 and ~7.13,−20.36 m.
// Move <0.7 m within those 2 m terrain samples to keep the support tabs
// clear of synthetic subpixel pits. Reconstruct paths between photos
// using the procedures in EASEP Crew Handbook §§3.2 and 4.
import type {Input,State} from './state.ts'
import {clamp,DEG,smooth} from './math.ts'
import {SITE,siteBearing} from './terrain.ts'

export const seismicSite={x:6.83,z:-27.09}
export const reflectorSite={x:7.2,z:-20.605}
// Both packages were turned until the gnomon's shadow lay on the index
// mark, which put the reflector's centreline on the Earth's mean place
// (EASEP Crew Handbook §3.2.4): the centre of the near side, seen from the
// site a little south of west. The deployment, its crew and its views
// were built facing compass west, before Eagle got its true heading.
// Turn them as a whole about each package onto that bearing.
const lat=SITE.lat*DEG,lon=SITE.lon*DEG
export const earthBearing=siteBearing(Math.PI/2+Math.atan2(Math.sin(lat)*Math.cos(lon),Math.sin(lon)))
export const deployTurn=earthBearing-Math.PI/2
const turnCos=Math.cos(deployTurn),turnSin=Math.sin(deployTurn)
/** A direction in the frame the deployment was built in, turned onto the site. */
export const turned=(x:number,z:number)=>({x:turnCos*x+turnSin*z,z:turnCos*z-turnSin*x})
/** The inverse: a site direction in the frame the deployment was built in. */
export const unturned=(x:number,z:number)=>({x:turnCos*x-turnSin*z,z:turnCos*z+turnSin*x})
/** A place built around one package, turned with it. */
export function aboutSite(site:{x:number,z:number},p:{x:number,z:number}){
  const d=turned(p.x-site.x,p.z-site.z)
  return {x:site.x+d.x,z:site.z+d.z}
}
export const scienceBearing=Math.PI/4
export function seqSpot(u:number,r:number){
  return {x:-(r+u)*Math.SQRT1_2,z:-(r-u)*Math.SQRT1_2}
}
export const bayObserver={...seqSpot(1.997,5.693),heading:1.406}
export const bayPilot={...seqSpot(.511,5.137),heading:scienceBearing}
// Stations as built, facing compass west. scienceCrew turns them.
export const built={
  observer:{x:reflectorSite.x-1.136,z:reflectorSite.z+.057,heading:Math.PI/2},
  carryEnd:{x:reflectorSite.x+.096,z:reflectorSite.z-.218,heading:0},
}
export const laserObserver={...aboutSite(reflectorSite,built.observer),heading:built.observer.heading+deployTurn}
export const carryEnd={...aboutSite(reflectorSite,built.carryEnd),heading:built.carryEnd.heading+deployTurn}
// Both crews wait on fixed footing while the pilot removes each
// restraint. Stretch only those quiet intervals in presentation time.
// The inverse also restores the deployed clock from old checkpoints.
const delays=(t:number,a:number,b:number)=>clamp((t-a)/(b-a))
export const unloadTime=(old:number)=>old+3.6*delays(old,7.934,9.07)+4.4*delays(old,16.68,17.93)
export const unloadClock=(t:number)=>t-3.6*delays(t,7.934,12.67)-4.4*delays(t,20.28,25.93)
export const unloadSeconds=38.72
// Both instruments add 27.4 lbf to the pilot’s lunar load. The 20 m
// traverse includes the start, the turn around the rim and a careful stop.
export const traverseSeconds=28.32
// The solar panels, catch and strap project over a metre to the
// seismometer side. Include the approaching suit, the turn and sway.
export const crossingSpace=1.742
// A pilot held up this long says so, then finds a way around.
export const waitNotice=1.2,waitPatience=8
export const observerHold=aboutSite(reflectorSite,{x:built.observer.x-1.01,z:built.observer.z+.112})
// Stop the observer short of the instrument site while the pilot turns.
// Once the bars are level at rest the stationary envelope extends
// further left (+X, seismic package) than right (reflector).
export function loadedClearance(a:Pick<State['astronaut'],'carryTime'|'partnerX'|'partnerZ'>){
  if(a.carryTime<traverseSeconds)return {x:a.partnerX,z:a.partnerZ,r:crossingSpace}
  const d=turned(.207,.107)
  return {x:a.partnerX+d.x,z:a.partnerZ+d.z,r:1.414}
}
export const deploySeconds=34.42
export const levelAt=18.271
// The reflector stands on end with its base towards the Earth (EASEP Crew
// Handbook: "Place LR3 with base toward Earth"), so the cover and the tilt
// handle face the Sun side, where the commander works them. The long
// handle lies on the Earth side in AS11-40-5952, so here he goes round and
// pulls the pallet down towards himself by it. Where he stood, the walk and
// these times are ours: the record gives only the order of the steps.
export const reflectorWalk={from:13.65,to:16}
export const reflectorTip={from:16.75,to:17.95}
// Where the field clock reaches 111:02:08, when Aldrin reported the seismometer flipped over (ALSJ).
export const seismicFlipAt=11.804
export const unloadStops=[2.835,7.934,unloadTime(16.68),23.302,unloadTime(25.925)]
export const deployStops=[4.557,7.846,10.763,13.612,levelAt,24.723,28.42]
export const laserElevation=23.47*DEG
export const tolerance=5*DEG
export const leveled=(a:State['astronaut'])=>Math.max(Math.abs(a.reflectorYaw),Math.abs(a.laserSlope))<=tolerance
export const registered=(s:State)=>leveled(s.astronaut)
// The pallet comes down clearly off at every level, so that there is
// something to line up. An estimate: the record gives no figure.
const startYaw=-9.4*DEG,startSlope=8.3*DEG
export function setLaser(s:State){
  const a=s.astronaut
  // The two axes describe the error of the pallet, independent of the
  // built-in site detent.
  a.reflectorYaw=startYaw
  a.laserSlope=startSlope
  a.crewAligns=false
}
export function trimLaser(s:State,wall:number,i:Input){
  if(!s.running||s.failure)return
  const a=s.astronaut,rate=clamp(wall,0,.09)*9*DEG
  const trim=(v:number,delta:number)=>clamp(v+delta*rate,-12*DEG,12*DEG)
  a.reflectorYaw=trim(a.reflectorYaw,i.x)
  a.laserSlope=trim(a.laserSlope,i.z)
  if(leveled(a))s.notice=''
}
// Let the player see the shadow and the bubble come to rest before anything
// else happens. Seconds of play for the first 1.3 s after the confirmation.
const settleWork=1.3,settlePlay=4.2
export function alignTimeStep(t:number,dt:number){
  const end=levelAt+settleWork
  return t>=levelAt&&t<end?Math.min(end,t+dt*settleWork/settlePlay):t+dt
}
export function aimError(s:State,t:number){
  const a=s.astronaut
  // The error shows as the pallet settles on its feet.
  const k=smooth(reflectorTip.from+.25,reflectorTip.to+.25,t)
  return {yaw:a.reflectorYaw*k,slope:a.laserSlope*k}
}
export function unloadGuide(s:State):[string,string]{
  const t=s.astronaut.workAt
  if(s.hold){
    if(t<3)return ['Open science bay','Have the pilot pull the white tape clear of the folding door.']
    if(t<8)return ['Release seismometer','The carrying handle is on the lower edge. Pull the pallet straight out.']
    if(t<21)return ['Release reflector','Pull the package out a little. Free the hook and pull the spring link.']
    if(t<24)return ['Push the pin through','The spring slipped off. Use the right glove to push the pin clear.']
    return ['Carry both packages','Follow the pilot south to the reflector site.']
  }
  return ['',t<3?'Peeling the thermal cover off the door lanyard.':t<6?'The side hatch opens before the folding door.':
    t<8?'Taking the seismometer handle.':t<10?'Unhooking the lowering tape.':t<12.67?'Pulling the pin clear of the boom.':
    t<17.2?'Setting the seismometer on end.':t<20.28?'Checking the reflector handle.':
    t<22.6?'Freeing the reflector hook.':t<23.302?'The wire link has sprung open.':
    t<25.93?'Pressing the pin through by hand.':t<30?'Unloading the reflector.':
    t<33?'Pulling the striped tape to close the bay.':'The pilot will carry both instruments.']
}
export function seismicDeployment(t:number){
  const mast=smooth(25.039,26.38,t)
  const right=smooth(25.251,27.137,t)
  const jam=.038*smooth(25.413,25.809,t)*(1-smooth(26.25,26.931,t))
  const left=jam+smooth(28.766,30.731,t)
  return {mast,right,left,wings:Number(right>=1)+Number(left>=1)}
}
export function deployGuide(s:State):[string,string,boolean?]{
  const t=s.astronaut.workAt
  if(s.hold){
    if(t<5)return ['Detach boom','Hold the boom and pull the pin inside the carrying handle.']
    if(t<8)return ['Lift dust cover','Pull the red ring and throw the cover clear of the optics.']
    if(t<11)return ['Set tilt angle','Push, turn 45° and extend the aiming handle to its stop.']
    if(t<14)return ['Lower array','Go round to the Earth side, extend the handle and pull the pallet down onto its feet.']
    if(t===levelAt){
      const a=s.astronaut,done=leveled(a)
      const say='Its mirrors must face Earth. Turn it with A and D until the pin’s thin shadow lies on the red line. Tip it with W and S until the bubble is in the ring.'
      if(done)return ['Confirm it is lined up',say]
      if(a.crewAligns)return ['The crew is lining it up',say,true]
      // In Hard there is no one to hand it to: confirm once it is lined up.
      return s.level==='hard'?['Confirm it is lined up',say,true]:['Let the crew line it up',say]
    }
    if(t<25)return ['Deploy antenna','The ball stays on the rim. Accept the visual check and pull the lanyard.']
    return ['Free left wing','The panel is hung up. Check its support and release the latch.']
  }
  return ['',t<3?'The pilot is setting down the reflector.':t<6?'Removing the retaining pin and boom.':t<8?'Extending the deployment handle.':
    t<10.77?'Removing the dust cover.':t<reflectorWalk.from+.3?'Tilting the array to the landing site setting.':
    t<reflectorWalk.to?'Going round to the Earth side.':t<reflectorTip.from?'Taking the long handle.':t<levelAt?'Lowering the pallet.':t>levelAt&&t<levelAt+settleWork?'Lined up. The reflector now points at Earth.':
    t<20?'Checking the level and Sun compass.':t<23?'Checking the passive seismic station.':
    t<25?'The cup appears bowed. The ball runs to the rim.':t<26.4?'Raising the antenna.':t<27.14?'The west wing is opening.':
    t<28.45?'Only one wing opened.':
    t<30.731?'Releasing the second wing.':'Checking both solar arrays.']
}
