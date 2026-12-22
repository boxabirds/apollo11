import {settlingMotors} from './settling.ts'
import {SEP2} from '../flight/saturn.ts'
import {padSky} from './celestial.ts'
import {coupler,stowedAntenna} from './vehicles.ts'
import g from '../data/spacecraft.json'
import {swingArm} from "./access.ts"
import {Frame, M, Y, V, child} from '../gpu/geometry.ts'
import { DEG, TAU, mix, smooth } from '../flight/math.ts'
import { stageVfx, iceShower,flameGlow, trenchLight, deckSpray } from './plumes.ts'
import {earlyClimb,flameExposure,padGround} from './launchCloud.ts'
import type { Matrix4 } from 'three'

// Apollo 11 press kit, pp.164–165 and SA-507 fig.8-8. Arms
// 1–3 clear during the count. Exact time of access-only arm 3
// withdrawal is unspecified. The five flight arms follow initial
// motion and carrier release. The flight arms are parked by 20 m of climb (T+4.7 s), because KSC-69PC-442
// shows no arm reaching toward the rocket at that height. The manual's upper bounds were slower than the photograph.
const services=[20,38,43,49,63,73.32,83,95]
const armStart=[-30,-16.5,-3600,.48,.48,.48,.48,.48]
const armTravel=[13,6,9,3.6,3.75,3.9,4.05,4.2]
export const serviceAngle=(index:number,t:number)=>
  -84*DEG*smooth(armStart[index],armStart[index]+armTravel[index],t)

// North, up and east of the vehicle, metres. Pad 39B stood empty in July
// 1969. The assembly building's position is computed from its published
// coordinates, and 39B's is read from the 1969 photograph (scripts/cape1969.py).
const vehicleAssembly=[-2478,padGround-2,-4597] as const
const padB=(origin:Matrix4)=>child(origin,2090,-.4,-1643)
export function complex(f:Frame,origin:Matrix4,time:number){
  const tower=child(origin,24.38,0,0)
  f.draw('pad',origin,.94,0,false)
  f.draw('deck',origin)
  f.draw('base',tower)
  for(let i=0;i<19;i++)f.draw(i===16?'entryBay':'bay',child(tower,0,6.096*i,0))
  f.draw('crane',child(tower,0,115.824,0,0,51*DEG))
  services.forEach((y,i)=>{
    const angle=serviceAngle(i,time)
    f.draw('umbilical',child(origin,y>85?15.36:y>72?16.75:18.4,y,0,0,angle))
  })
  swingArm(f,origin,time)
  // Last, so that everything standing on the ground hides it first.
  f.draw('padYard',origin,1,0,false)
  f.draw('capePlants',origin,1,0,false)
  f.draw('capeRoads',origin,1,0,false)
  f.draw('pad',padB(origin),.94,0,false)
  f.draw('assembly',child(origin,...vehicleAssembly),1,0,false)
  f.draw('capeLand',origin,1,0,false)
}
export function engines(f:Frame,base:Matrix4,first:boolean){
  const y=first?0:44.32
  const id=first?'f1':'j2',r=first?4.26:2.79
  f.draw(id,child(base,0,y,0))
  for(let j=0;j<4;j++){
    const a=j*TAU/4+TAU/8
    f.draw(id,child(base,r*Math.sin(a),y,r*Math.cos(a),0,a))
  }
}
export function hatch(f:Frame,matrix:Matrix4,open=false,scorch=0){
  const frame=child(matrix,0,1.125,open?1.556:1.521,(open?-26.5:-28.8)*DEG)
  // Both outside panels carry the capsule's tape, even before entry.
  const finish=open?0:81
  f.draw('hatchFrame',frame,1,finish,true,scorch)
  if(open)f.draw('groundCollar',frame)
  const door=child(frame,-.445,0,.061,0,open?-118*DEG:0)
  f.draw('unifiedHatch',child(door,.445,0,-.061),1,finish,true,scorch)
}
// Frost on the cold tanks, 0 to 1. It is there through the loaded count,
// most of it falls between ignition and tower clear (KSC-69PC-442) and
// the rest goes in the first minute of flight. The decay is an estimate.
export const tankFrost=(t:number)=>mix(1,.22,smooth(-3.2,11.5,t))*(1-smooth(25,70,t))
export function stack(f:Frame,base:Matrix4,t:number,boarding=false){
  const frost=tankFrost(t)
  if(t<162.3){f.draw('first',base,1,0,true,frost);engines(f,base,true)}
  if(t<192.3)f.draw('interstage',base)
  if(t<SEP2){
    f.draw('second',base,1,0,true,frost)
    if(t>=162.3||t<0)engines(f,base,false)
  }
  f.draw('third',base,1,0,true,frost)
  settlingMotors(f,base,t)
  if(t>=SEP2)f.draw('j2',child(base,0,68.81,0))
  for(let k=0;k<4;k++)f.draw('petal',base.clone().multiply(Y(k*TAU/4)))
  const cm=child(base,0,g.commandDatum,0,0,Math.PI*.5)
  if(t>=197.9){f.draw('command',cm);hatch(f,cm);coupler(f,cm)}
  if(boarding){f.draw('openTower',base);hatch(f,cm,true)}
  f.draw('service',cm)
  if(t>=SEP2)stowedAntenna(f,cm,0)
  if(t<197.9&&!boarding)f.draw('escape',base)
}
export function padLight(f:Frame,time=0){
  padSky(f,time)
  f.skyYaw=.10-Math.atan2(f.sun.x,-f.sun.z)/TAU
  f.mode=0
  f.air=1
}
// Title screen: the stack about 45 m up, flame and ice in frame (compare KSC-69PC-442, S69-40640).
const showTime=7
export function showroom(f:Frame,aspect:number){
  padLight(f)
  const cam=f.cam
  cam.eye.set(-23.8,14,62)
  cam.target.set(0,66,0)
  cam.fov=64
  cam.shift=.373
  if(aspect<=1){
    cam.eye.set(-56,15,143)
    cam.target.set(0,46,0)
    cam.fov=74
    cam.shift=.552
  }
  cam.build(aspect)
  // One instant of the real launch: the same cloud, flame and ice as in flight.
  const root=M(0,earlyClimb(showTime),0),site=M()
  stack(f,root,showTime)
  complex(f,site,showTime)
  f.altitude=earlyClimb(showTime)
  f.cloud={time:showTime,matrix:site}
  f.site=site
  f.exposure=flameExposure(showTime)
  stageVfx(f,root,showTime,101325)
  trenchLight(f,site,showTime)
  f.late=deckSpray(f,site,showTime)+iceShower(f,site,showTime)+flameGlow(f)
}
