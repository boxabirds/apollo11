import {snagGuide} from './cableSnags.ts'
import {exchangingFilm,filmGuide} from './goldFilm.ts'
import {mobilityGuide} from './mobility.ts'
import {clockGuide} from './trueClock.ts'
import {surveyActive,surveyGuide as documentation} from './scienceSurvey.ts'
import {elapsedOutside,firstMinutes,outsideGuide} from './firstMinutes.ts'
import records from '../data/collection.json' with {type:'json'}
import {tableEnd,kitGate,flagSeconds,flagHolds,spreadAt} from './flagProgram.ts'
import {ceremonyEnd,photoAt,calledAt,presidentAt,thanksAt} from './ceremonyTimes.ts'
import {plaque,plaqueTime,unveiling} from './plaque.ts'
import {takingWind,windGuide} from './windTimes.ts'
import {deployingTv,tvGuide,tvTime,tvLine} from './tvDeploy.ts'
import {exitCrawl,firstPad,pilotStep,repeatAt} from './ladder.ts'
import {sealSeconds,boardTime,closeoutGuide,recoverFilm,lockFilm} from './closeout.ts'
import {inspectionEnd,nearTable,surveyStops,surveyGuide} from './inspection.ts'
import {bulkGuide,bulkStops,bulkSeconds} from './bulk.ts'
import {waitingAtBay,bulkStation,boardSite,cdrStation,lmpStation,tableYaw,windSite,stationSite} from './mesa.ts'
export {buddyReturn,boardSite,cdrStation,lmpStation,tableYaw,stationSite,windSite} from './mesa.ts'
export {ladderTime,padApproach,pilotPorch,crawlTime,pilotInside,secondExit,secondPorch,secondLanding,sealedAt,boardTime} from './closeout.ts'
import {fieldPath} from './tableRoute.ts'
import {job} from './jobs.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import type {State} from './state.ts'
import {bayObserver,laserObserver,levelAt,unloadGuide,deployGuide,unloadStops,deployStops,unloadSeconds,deploySeconds,traverseSeconds} from './science.ts'

export {job}
export const isCore=(id:number)=>id===job.coreA||id===job.coreB
export const isMesa=(id:number)=>id===job.station||id===job.bulk||id===job.inspection||id===job.tools||isCore(id)||id===job.seal
// Pustynski, Apollo 11 photogrammetric map (24 January 2012).
// Digitised in Eagle’s frame using the 20 m scale and +Z/+Y struts.
// Game +x points toward the ladder and +z toward the north strut.
export {seismicSite,reflectorSite} from './science.ts'
export const flagSite={x:6.52,z:8.47}
// The exact second position and 10072 find spot are unknown. Use the
// reported 10–15 ft offset and an area within walking distance of the LM.
export const basaltSite={x:8.51,z:-5.8}
export const coreSites=[{x:2.194,z:7.775},{x:-2.194,z:8.807}]
export const fieldSite={x:5.39,z:3.74}
export const coreMass=[.0534,.0448]
export const coreColumns=[.1,.135]
// Allow time to handle the latch, lift clear of the opening and change
// grip, while preserving the spacing of the five traverses on the film.
export const scoopTime=(t:number)=>t-.5*Math.min(8,t)
export const samplerStops=[8.055,21.863,30.65] as const
export const sweepCenters=[5.23,7.706,10.187,13.35,15.84]
export const samplerTime=39.44
// The five traverses span almost two minutes of GET. Slow the loaded
// hoop to retain the clasts against lunar gravity. Preserve the three
// procedural action gates and the existing clock/checkpoint coordinates.
const sweepStart=samplerStops[0],sweepEnd=23.55,rate=2.32
export const samplerSeconds=(t:number)=>t+(rate-1)*clamp(t-sweepStart,0,sweepEnd-sweepStart)
export const samplerPosition=(s:number)=>s-(1-1/rate)*clamp(s-sweepStart,0,(sweepEnd-sweepStart)*rate)
export const samplerTimeStep=(t:number,dt:number)=>samplerPosition(samplerSeconds(t)+dt)
// The 100 mm hoop has a 3.5 mm round edge. Bite is the distance of
// its inner edge below the undisturbed surface at the deepest point.
export const hoopRadius=.0465
export const bites=[.00901,.00803,.00963,.0094,.00925]
export function hoopLayer(i:number,x:number,u:number){
  const d=bites[i]*Math.sin(Math.PI*clamp(u))
  return Math.max(0,Math.sqrt(Math.max(0,hoopRadius**2-x*x))-hoopRadius+d)
}
export const samplerLength=.893
// Positions of the five scoops are approximate. The reconstruction is
// based on the crew's 16 mm record starting at GET 109:33:35.
export function samplerPath(t:number){
  const first=.353*smooth(6.23,7.05,t)
  const out=1.035*smooth(11.107,12.558,t)
  const home=smooth(17.637,19.787,t)
  const heading=.393+1.434*smooth(8.579,9.664,t)+.674*smooth(14.246,15.22,t)+1.961*smooth(16.543,18.569,t)
  const x=fieldSite.x+.384*first+.964*out
  const z=fieldSite.z+.923*first-.266*out
  return {x:mix(x,5.946,home),z:mix(z,2.629,home),heading}
}
export const earlyMass=records.early.received
export const rockMass=.447
export const coreSeconds=34.41
export const strokesAt=8.5
export const strokeTime=1.15
export const strokeCount=6
export const pullAt=strokesAt+strokeCount*strokeTime
export const closeAt=3.14
export const inspectAt=8.86
export const dropAt=13.49
export const rockSeconds=17.83

export const tasks=[
  {name:'Contingency sample',icon:'Layers3',...fieldSite,reach:1.24,action:'Unfold sampler',walk:'first sample',seconds:samplerTime,hint:'Use the folding sampler before the pilot comes down.'},
  {name:'Equipment bay',icon:'PanelTop',...waitingAtBay,reach:1.24,action:'Photograph the descent',walk:'equipment bay',seconds:tableEnd,hint:'Lift the thermal cover while the pilot climbs down.'},
  {name:'Mission flag',icon:'Flag',...flagSite,reach:1.3,action:'Plant flag',walk:'flag site',seconds:ceremonyEnd,hint:'Join the pilot and unfold the flag clear of Eagle.'},
  {name:'Bulk collection',icon:'Layers3',...bulkStation,reach:1.31,action:'Prepare the scoop',walk:'large scoop',seconds:bulkSeconds,hint:'Collect the first box of rock and soil in sunlight.'},
  {name:'Inspect Eagle',icon:'Camera',...nearTable,reach:1.24,action:'Begin inspection',walk:'equipment table',seconds:inspectionEnd,hint:'Meet the pilot to photograph the sample area, then use the stereo camera.'},
  {name:'Science package',icon:'Layers3',...bayObserver,reach:1.33,action:'Inspect science bay',walk:'science bay',seconds:unloadSeconds,hint:'Photograph the pilot unloading two experiments from Eagle’s rear bay.'},
  {name:'Laser reflector',icon:'Satellite',...laserObserver,reach:1.38,action:'Deploy reflector',walk:'reflector site',seconds:deploySeconds,hint:'Aim the laser array while the pilot deploys the seismometer.'},
  {name:'First core',icon:'Layers3',...cdrStation,reach:1.24,action:'Start first core',walk:'sample table',seconds:coreSeconds,hint:'Send the pilot out with the first drive tube.'},
  {name:'Second core',icon:'Layers3',...cdrStation,reach:1.24,action:'Start second core',walk:'sample table',seconds:coreSeconds,hint:'Repeat the sampling about four metres from the first hole.'},
  {name:'Sampling kit',icon:'PanelTop',...cdrStation,reach:1.24,action:'Take tongs and bag',walk:'sample table',seconds:4.93,hint:'Carry the tongs in your right hand and the bag in your left.'},
  {name:'Vesicular basalt',icon:'Disc',...basaltSite,reach:1.38,action:'Lower the tongs',walk:'basalt',seconds:rockSeconds,hint:'Look for the angular rock with open gas bubbles.'},
  {name:'Sample return box',icon:'Layers3',...cdrStation,reach:1.24,action:'Stow the samples',walk:'sample table',seconds:sealSeconds,hint:'Seal the cores and bag. Bring the bulk box and film to Eagle.'},
  {name:'Eagle ladder',icon:'Rocket',...boardSite,reach:1.37,action:'Board Eagle',walk:'Eagle',seconds:boardTime,hint:'The pilot boards first. Send both boxes up the transfer line.'}
] as const
export const route=[job.contingency,job.flag,job.bulk,job.reflector,job.coreA,job.coreB,job.basalt,job.board] as const
export const aligning=(s:State)=>s.phase==='eva'&&s.astronaut.work===job.reflector&&s.astronaut.workAt===levelAt&&s.hold
export const sampling=(s:State)=>s.phase==='eva'&&s.astronaut.work===job.basalt
export const inspecting=(s:State)=>sampling(s)&&s.astronaut.workAt===inspectAt&&s.hold
export const rockFocus=(t:number)=>smooth(inspectAt-2.49,inspectAt,t)*(1-smooth(inspectAt,inspectAt+2.34,t))
export const inMacro=(s:State)=>sampling(s)&&s.astronaut.workAt>inspectAt-2.49&&s.astronaut.workAt<inspectAt+2.34

// Catch every gate on the exact simulated instant even with time compression.
export function nextStop(s:State){
  const {work,workAt:t}=s.astronaut
  if(work===job.inspection)return surveyStops.find(h=>t<h)??Infinity
  if(work===job.bulk)return bulkStops(s,t)
  if(work===job.board&&!s.astronaut.legacyTransfer)return [recoverFilm,lockFilm].find(h=>t<h)??Infinity
  if(work===job.fetch)return unloadStops.find(h=>t<h)??Infinity
  if(work===job.reflector)return deployStops.find(h=>t<h)??Infinity
  if(work===job.flag)return flagHolds.find(h=>t<h)??Infinity
  if(work===job.station)return [8.18,kitGate].find(h=>t<h)??Infinity
  if(work===job.contingency)return samplerStops.find(h=>t<h)??Infinity
  if(work===job.basalt)return t<closeAt?closeAt:t<inspectAt?inspectAt:Infinity
  if(isCore(work)){
    for(let j=0;j<=strokeCount;j++){
      if(s.level==='easy'&&j!==0&&j!==2&&j!==strokeCount)continue
      const gate=strokesAt+j*strokeTime
      if(t<gate)return gate
    }
  }
  return Infinity
}
export function fieldGuide(s:State):[string,string,boolean?]{
  const {work,workAt:t,staging}=s.astronaut
  const target=tasks[work-1]
  if(staging&&work===job.reflector&&s.astronaut.carryTime<traverseSeconds)return ['','Waiting for the pilot to bring the instruments.']
  if(staging)return ['',work===job.board?'Gather at the ladder.':'Getting into position.']
  const snag=snagGuide(s.astronaut)
  if(snag)return ['',snag]
  if(firstMinutes(s))return ['',outsideGuide(elapsedOutside(s))]
  if(work===job.reflector&&s.astronaut.gold)return ['','Returning for the close-up camera while the pilot walks back to Eagle.']
  if(work===job.inspection)return surveyGuide(t,s.hold)
  if(work===job.bulk){
    const note=clockGuide(s)??mobilityGuide(s.astronaut)
    return note?['',note]:bulkGuide(s)
  }
  if(!s.hold&&surveyActive(s.astronaut)){
    const note=documentation(s.astronaut)
    if(note)return ['',note]
  }
  if(work===job.fetch)return unloadGuide(s)
  if(work===job.reflector)return deployGuide(s)
  if(isCore(work)){
    if(s.hold){
      if(t===pullAt)return ['Extract core','Turn the tube upside down to keep the soil inside.']
      const count=Math.round((t-strokesAt)/strokeTime)
      const tag=count<2?'Tap':'Strike'
      return [tag+' · '+(count+1)+' of '+strokeCount,'One press is one blow. '+(count<2?'Start with light taps.':'It is getting harder. Swing from helmet height.')]
    }
    if(work===job.coreA&&s.astronaut.boxPrep!=null&&t<3.05)return ['','The pilot has the first tube ready.']
    return ['',work===job.coreA&&s.astronaut.boxPrep==null&&t<4.21?'Opening the sample box while the pilot takes the first tube.':t<2.87?'Pilot taking hammer and tube.':t<6.5?'Heading to the core site.':t<strokesAt?'Pressing the cutter into the soil.':t<pullAt?'Driving the tube.':t<18.9?'Withdrawing and inverting the tube.':t<24.6?'Returning to the sample table.':t<28?'Removing the extension and cutter.':'Capping and stowing the core.']
  }
  if(work===job.basalt){
    if(s.hold)return t===closeAt?['Close the tongs','The wire jaws are either side of the rock.']:['Place in bag','Drag to turn the view. Pinch or scroll to inspect the surface.']
    return ['',t<closeAt?'Lowering the jaws over the rock.':t<inspectAt?'Lifting the rock for inspection.':t<dropAt?'Bringing the bag under the sample.':'Securing the rock in the bag.']
  }
  if(exchangingFilm(s.astronaut))return ['',filmGuide(s.astronaut.filmAt!)]
  if(work===job.seal)return ['',t<5.26?'Packing the samples and solar wind collector.':
    t<7.46?'Pressing the lid against the seal.':t<8.13?'Locking both cam levers.':
    s.astronaut.legacyTransfer?'Lifting the documented samples.':
    t<10.577?'Moving to the bulk sample box.':t<11.617?'Removing the film from the camera.':
    t<12.88?'Attaching the magazine to the first load.':'Lifting the bulk sample.']
  if(work===job.board)return closeoutGuide(s)
  if(work===job.flag){
    if(s.hold)return t<flagHolds[1]?['Raise the crossbar','Swing the support up until the hinge locks.']:t<flagHolds[2]?
      ['Pull the rod','Hold the upper pole as the pilot tries the sliding rod.']:['Plant the flag','Twist and press the lower tube into the soil.']
    return ['',t<2.4?'Taking hold of the hinged support.':t<5.62?'Raising the support past the catch.':t<7.8?'Pulling on the sliding rod.':t<spreadAt?'Trying again. The rod is stuck.':t<13.9?'Lifting the upper staff clear of the socket.':t<16.42?'Joining both sections.':t<20.21?'Twisting the tube into the soil.':t<flagSeconds?'The flag is standing.':
      t<photoAt[0]+.6?'Stepping back to photograph the pilot’s salute.':s.astronaut.mobility||t<calledAt?'A second picture from further back.':
      t<presidentAt?'Houston asks for both of you in the television picture.':t<thanksAt?'The President is on the line from the White House.':
      'The call is over. The bulk sample is next.']
  }
  if(work===job.station){
    if(s.hold)return t<10?['Deploy collector','The pilot will unroll the foil and point it toward the Sun.']:['Release flag kit','Remove the shroud from the left ladder rail.']
    if(t===4.21&&s.astronaut.pilotAt>=0){
      const elapsed=s.age-s.astronaut.pilotAt
      if(elapsed<pilotStep)return ['',elapsed<exitCrawl?'Watch the pilot clear the hatch.':
        elapsed<firstPad?'The pilot is descending the ladder.':
        elapsed<repeatAt?'The pilot is checking the return jump.':'The pilot is trying the bottom rung again.']
    }
    if(takingWind(s.astronaut)&&!tvLine(s.time))return ['',windGuide(s.astronaut)]
    if(deployingTv(s.astronaut))return ['',tvGuide(tvTime(s.astronaut),s.time)]
    if(unveiling(s.astronaut)){
      const u=plaqueTime(s.astronaut)
      return ['',u<plaque.up[1]?'To the ladder, to uncover the plaque.':u<plaque.read[0]?'Opening the cover over the plaque.':
        u<plaque.read[1]?'Reading the plaque on the ladder leg.':'Back to the equipment bay.']
    }
    return ['',t<3.92?'Rolling back the thermal blanket.':t<8.18?'The pilot is joining you at the equipment bay.':
      t<8.48?'Lifting the folded weigh bag.':t<11.56?'Swing the table level and secure the bag.':t<13.24?'Releasing the lower hoop.':
      t<16.47?'Peeling back both collector straps.':t<20.2?'Lifting the collector from its cradle.':
      t<25.1?'Extend the staff until each red band shows.':t<27.31?'Pull the reel out and turn it toward the red index.':
      t<29.28?'Draw the foil to the lower hook.':t<30.74?'Press the staff into the soil, foil facing the Sun.':
      t<kitGate?'Meet the pilot at the ladder for the flag.':t<kitGate+1.23?'Releasing the shroud pin.':t<kitGate+3.25?'Pulling the assembly pin.':t<kitGate+6.67?'Lifting off the thermal shroud.':t<kitGate+11?'Peeling back the insulation.':t<kitGate+14.35?'Freeing the upper section.':t<kitGate+18.7?'Taking the lower section.':'Passing the lower staff to the pilot.']
  }
  if(work===job.contingency&&s.hold){
    if(t<9)return ['Scoop the samples','Sweep the open ring through the topsoil.']
    if(t<22)return ['Detach the handle','Plant the shaft, release the ring and seal the bag.']
    return ['Stow the sample','The pilot can see the opening. Press the bag all the way in, then secure the flap.']
  }
  if(work===job.contingency)return ['',t<2?'Lifting the pocket tab with the left glove.':t<8?'Removing the folded sampler.':t<20?'Collecting rocks and fine soil.':t<25?'Releasing the shaft and ring.':t<28?'Closing the sample bag.':t<31?'Securing the flap against the hip.':t<36?'Feeling for the pocket and pressing the bag down.':'Closing the flap and checking the seal.']
  return ['',target.hint]
}

// Start the pilot's prescribed walk at the table. Each station is fixed
// in local survey coordinates, independent of the player's approach angle.
const coreRoutes=coreSites.map((p,i)=>{
  const h=Math.atan2(p.x-lmpStation.x,p.z-lmpStation.z)
  const x=p.x-.213*Math.cos(h)-.478*Math.sin(h)
  const z=p.z+.213*Math.sin(h)-.478*Math.cos(h)
  const path=fieldPath(lmpStation,{x:5.564,z:3.99},i?{x:4.41,z:6.96}:{x:4.327,z:6.21},{x,z})
  return {...path,h}
})
// Limit the travelling portions to the measured lunar lope. Pickup,
// driving, handover and cap timing remain in the tool coordinates.
export function coreTimeStep(second:boolean,t:number,dt:number){
  const route=coreRoutes[+second]
  const length=route.length
  const rate=Math.min(1,3.25*(1-.184)*1.04/length)
  for(const start of [3.05,20.1]){
    const end=start+3.25
    if(t<start&&t+dt>start)return start+(t+dt-start)*rate
    if(t>=start&&t<end)return t+dt*rate<=end?t+dt*rate:end+dt-(end-t)/rate
  }
  return t+dt
}
export function pilotRoute(second:boolean,t:number){
  const {along,h}=coreRoutes[+second]
  const travel=(from:number)=>{
    const q=clamp((t-from)/3.25),acc=.184
    return (q<acc?q*q/(2*acc):q>1-acc?1-acc-(1-q)**2/(2*acc):q-acc/2)/(1-acc)
  }
  const u=travel(3.05)-travel(20.1)
  const {x,z,heading:bearing}=along(u)
  const out=tableYaw+angle(bearing-tableYaw)*smooth(2.031,3.05,t)
  const heading=t<18.82?out+angle(h-out)*smooth(5.768,6.39,t)
    :h+angle(bearing+Math.PI-h)*smooth(18.82,20.1,t)
  const step=smooth(.017,.832,t)*(1-smooth(1.731,2.933,t))+smooth(23.373,24.233,t)*(1-smooth(29.775,30.843,t))
  return {x:x-.327*step*Math.cos(tableYaw),z:z+.327*step*Math.sin(tableYaw),
    heading:heading+angle(tableYaw-heading)*smooth(23.29,24.346,t)}
}
