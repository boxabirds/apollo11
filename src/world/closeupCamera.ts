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
// See models/equipment.mjs for the grip and the square foot of the hood.
const bar=[0,.725,-.045],half=.075
function onSoil(frame:Matrix4){
  const hood=child(frame,-.307,0,.443)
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
const mapped=fromCompass(alsccRock[0],alsccRock[1])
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
  const left=withBody(actor,child(frame,.337,.284,.356),1)
  const middle=withBody(actor,child(frame,0,.378,.475),0)
  const swap=smooth(.09,.83,t),out=smooth(1.43,2.13,t)
  let model=between(between(right,middle,swap),left,out)
  // Keep the hood upright and the handle clear of the suit. Lower
  // through the last few centimetres after crossing the edge of the rock.
  if(a.done===job.fetch&&u>3.44){
    const rest=onBoulder(s),above=rest.clone()
    above.elements[13]+=.164
    model=between(between(model,above,smooth(3.44,4.42,u)),rest,smooth(4.42,5.02,u))
    pose.reach=.236*smooth(3.48,4.5,u)*(1-smooth(5.1,5.68,u))
  }
  grasp(actor,true,model,[-.056*swap,.725,-.045],V(1,0,0),1-smooth(1.14,1.41,t),.013)
  grasp(actor,false,model,[.056*(1-out),.725,-.045],V(1,0,0),smooth(.62,1.035,t)*(1-smooth(5.07,5.56,u)),.013)
  return model
}
export function stereoCamera(f:Frame,s:State,table:Matrix4,actor?:Actor){
  const a=s.astronaut
  if(a.legacyTransfer||a.done>job.fetch||a.done===job.fetch&&!a.survey)return
  const t=phase(s,job.inspection),u=phase(s,job.fetch)
  const rack=child(table,.57,.049,-.125)
  const reach=smooth(liftGold[0],liftGold[0]+.85,t)
  if(!actor||!reach){
    f.draw('closeupCamera',rack)
    return
  }
  const {pose,frame}=actor
  const lift=smooth(liftGold[0]+.91,liftGold[1],t)
  const carry=withBody(actor,child(frame,-.328,.286,.38),-1)
  if(a.survey&&(a.work===job.fetch||a.done===job.fetch)){
    const model=fieldCarry(s,actor,carry)
    f.draw('closeupCamera',model)
    return model
  }
  // Draw the hood clear of the table edge before lowering it to his side.
  const outside=child(frame,.137,.908,.291)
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
  grasp(actor,true,model,bar,V(1,0,0),grip,.013)
  f.draw('closeupCamera',model)
  return model
}
