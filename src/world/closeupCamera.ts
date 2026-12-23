import {shadeMark} from '../flight/goldFilm.ts'
import {recoverStereo} from './goldFilm.ts'
import {carry as stereoGrip} from './stereoWork.ts'
import {drawStereo} from './stereoParts.ts'
import {panHeading,panSeconds,posing,returningForCamera} from '../flight/crater.ts'
import type {Matrix4} from 'three'
import {child,V,X,Y,Z,type Frame} from '../gpu/geometry.ts'
import {closeups,liftGold} from '../flight/inspection.ts'
import {bayObserver} from '../flight/science.ts'
import {job} from '../flight/jobs.ts'
import {smooth} from '../flight/math.ts'
import {alsccRock} from '../data/siteMap.ts'
import {lunarSurface} from '../flight/rocks.ts'
import {bayElapsed,deploymentElapsed,rockStance} from '../flight/scienceSurvey.ts'
import {fromCompass,ground} from '../flight/terrain.ts'
import type {State} from '../flight/state.ts'
import {withBody} from './carried.ts'
import {between,grasp,phase,place,poseAt,pos,type Actor} from './fieldKit.ts'

// ALSJ 110:42:39–110:52:20. The Gold camera's hood rests on the ground
// for each stereo pair. The handle stays in the right glove, leaving the
// left free for the data camera. Rack position and shot sites are estimates.
// See models/equipment.mjs for the grip and the footprint of the hood.
const bar=[0,.725,-.045],half=.075
function onSoil(frame:Matrix4,x=-.307,z=.443){
  const hood=child(frame,x,0,z)
  // Use the grade across the whole foot, then seat the highest corner.
  // A centre sample alone lets the lower edge bury itself on a slope.
  const height=(x:number,z:number)=>{
    const p=pos(hood,x,0,z)
    return ground(p.x,p.z)
  }
  const a=height(-half,-half),b=height(half,-half)
  const c=height(-half,half),d=height(half,half)
  hood.multiply(Z(Math.atan((b+d-a-c)/(4*half)))).multiply(X(Math.atan((a+b-c-d)/(4*half))))
  let h=-Infinity
  for(const x of [-half,half])for(const z of [-half,half]){
    const p=pos(hood,x,0,z)
    h=Math.max(h,ground(p.x,p.z)-p.y)
  }
  hood.elements[13]+=h
  return hood
}
export const stereoStand=(s:State)=>onSoil(poseAt(place(s.descent,bayObserver)).multiply(Y(bayObserver.heading)))
// AS11-40-5952. Use the measured ALSCC rock, including the height of
// its rendered top. A different landing may put the station off the map.
// In that case keep the camera within reach and seat it on the local grade.
const rock=fromCompass(alsccRock[0],alsccRock[1])
// The flat place on its top, as measured from its middle. Only one corner of the hood is over the edge there.
const flatPlace={x:-.09,z:-.03} // m
const mapped={x:rock.x+flatPlace.x,z:rock.z+flatPlace.z}
export function onBoulder(s:State){
  const d=s.descent,p=place(d,mapped)
  if(Math.hypot(d.x,d.z)<.16){p.x=mapped.x;p.z=mapped.z}
  const stone=poseAt(p).multiply(Y(rockStance.heading)),surface=lunarSurface()
  for(const x of [-half,0,half])for(const z of [-half,0,half]){
    const corner=pos(stone,x,0,z)
    stone.elements[13]=Math.max(stone.elements[13],surface.height(corner.x,corner.z))
  }
  return stone
}

// Armstrong carried both cameras (ALSJ 110:57:50–110:59:28). Place
// the stereo handle in his left glove so the right can reach the data
// camera. Side, changeover and exact approach to the boulder are estimates.
function fieldCarry(s:State,actor:Actor,right:Matrix4){
  const a=s.astronaut,{pose,frame}=actor
  const t=bayElapsed(phase(s,job.fetch))
  const u=deploymentElapsed(phase(s,job.reflector))
  const left=withBody(actor,child(frame,0.41,.284,0.372),1)
  const middle=withBody(actor,child(frame,0,0.236,0.538),0)
  const swap=smooth(.09,.83,t),out=smooth(1.43,2.13,t)
  const hands=actor.control?.bench.items.get('stereo')?.joints
  const move=hands&&hands[0].holding?0:out
  let model=between(between(right,middle,swap),left,move)
  // Keep the hood upright and the handle clear of the suit. Lower
  // through the last few centimetres after crossing the edge of the rock.
  if(a.done===job.fetch&&u>3.44){
    const rest=onBoulder(s),above=rest.clone()
    above.elements[13]+=.164
    model=between(between(model,above,smooth(3.44,4.42,u)),rest,smooth(4.42,5.02,u))
    pose.reach=.236*smooth(3.48,4.5,u)*(1-smooth(5.1,5.68,u))
  }
  stereoGrip(actor,actor,model,[[0,actor.control?-.043:-.056*swap,1-smooth(1.14,1.41,t)],
    [1,actor.control?0.057:.056*(1-out),smooth(0.245,1.035,t)*(1-smooth(5.07,5.56,u))]])
  return model
}
// Visible at the left of AS11-40-5954. The Journal describes the
// camera in his trailing left glove on the way out and underneath
// the table by 111:22:34. Placement between those sightings is estimated.
// https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/images11.html#5954
export const underTable=(table:Matrix4)=>onSoil(table,.693,-.159)
function afterSurvey(s:State,actor:Actor|undefined,table:Matrix4){
  const a=s.astronaut,gold=a.gold!
  const returning=returningForCamera(a),at=gold.lift
  const t=a.boxPrep==null?gold.lower:phase(s,job.coreA)
  if(t>=2.69||a.done>=job.coreA)return underTable(table)
  if(!actor||returning&&at<=18.92)return onBoulder(s)
  const {frame,pose}=actor
  const held=withBody(actor,child(frame,0.36,.309,0.39),1)
  let model=held,grip=1,lean=0
  if(returning){
    const stone=onBoulder(s),above=stone.clone()
    above.elements[13]+=.143
    model=between(between(stone,above,smooth(19.65,20.18,at)),held,smooth(20.18,20.96,at))
    grip=smooth(18.92,19.6,at)
    lean=.238*grip*(1-smooth(19.71,20.86,at))
  }else if(posing(s)){
    const u=a.tripAt
    const resting=onSoil(poseAt(place(s.descent,a)).multiply(Y(panHeading(0))),.308,.489)
    const reach=smooth(-1.95,-.81,u)*(1-smooth(panSeconds+3.59,panSeconds+4.63,u))
    grip=1-smooth(-.77,-.11,u)+smooth(panSeconds+2.85,panSeconds+3.57,u)
    model=between(held,resting,reach,.044)
    lean=reach*grip
  }else if(t>0){
    const reach=smooth(.14,1.91,t)
    model=between(held,underTable(table),reach)
    grip=1-smooth(1.93,2.69,t)
    lean=reach*grip
  }
  if(grip){
    pose.reach=.327*lean
    pose.crouch=.39*lean
    pose.neckPitch=.291*lean
  }
  stereoGrip(actor,actor,model,[[1,0,grip]])
  return model
}
export function stereoCamera(f:Frame,s:State,table:Matrix4,actor?:Actor,pilot?:Actor){
  const a=s.astronaut
  if(a.filmAt!=null){
    const spot=poseAt(place(s.descent,shadeMark)).multiply(Y(shadeMark.heading))
    return recoverStereo(f,s,table,underTable(table),onSoil(spot,-.316,.53),spot,actor,pilot)
  }
  if(a.gold){
    const model=afterSurvey(s,actor,table)
    drawStereo(f,model)
    return model
  }
  if(a.legacyTransfer||a.done>job.fetch||a.done===job.fetch&&!a.survey)return
  const t=phase(s,job.inspection),u=phase(s,job.fetch)
  const rack=child(table,0.653,0.053,-.178)
  const reach=smooth(liftGold[0],liftGold[0]+.85,t)
  if(!actor||!reach){
    drawStereo(f,rack)
    return
  }
  const {pose,frame}=actor
  const lift=smooth(liftGold[0]+.91,liftGold[1],t)
  const carry=withBody(actor,child(frame,-.312,.286,0.325),-1)
  if(a.survey&&(a.work===job.fetch||a.done===job.fetch)){
    const model=fieldCarry(s,actor,carry)
    drawStereo(f,model)
    return model
  }
  // Draw the hood clear of the table edge before lowering it to his side.
  const outside=child(table,.711,.084,-0.236)
  let model=between(between(rack,outside,smooth(0,.39,lift),.038),carry,smooth(.29,1,lift))
  const photo=closeups.find(time=>Math.abs(t-time)<1.41)
  const lower=photo?1-smooth(.22,1.41,Math.abs(t-photo)):smooth(.44,2,u)
  const grip=reach*(1-smooth(2.07,2.68,u))
  if(lower>0){
    model=between(model,u?stereoStand(s):onSoil(frame),lower)
    pose.crouch=.49*lower*grip
    pose.reach=.75*lower*grip
    pose.neckPitch=.47*lower*grip
  }
  stereoGrip(actor,actor,model,[[0,actor.control?-.043:0,grip]])
  drawStereo(f,model)
  return model
}
