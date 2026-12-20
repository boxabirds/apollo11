import type {Matrix4} from 'three'
import {child,V,X,Y,Z,type Frame} from '../gpu/geometry.ts'
import {closeups,liftGold} from '../flight/inspection.ts'
import {bayObserver} from '../flight/science.ts'
import {job} from '../flight/jobs.ts'
import {smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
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
export function stereoCamera(f:Frame,s:State,table:Matrix4,actor?:Actor){
  const a=s.astronaut
  if(a.legacyTransfer||a.done>=job.fetch)return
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
