import {Quaternion,type Matrix4,type Vector3} from 'three'
import access from '../data/egress.json' with {type:'json'}
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {job} from '../flight/jobs.ts'
import {dataCamera,lineDown,mountAfter,sinceStepOff} from '../flight/dataCamera.ts'
import type {State} from '../flight/state.ts'
import {surfaceFrame} from './lander.ts'
import {chestOf} from './carried.ts'
import {drawCamera} from './dataCamera.ts'
import {grasp,pos,type Actor} from './fieldKit.ts'

// Lunar Surface Journal 109:15:55 to 109:26:16 and "Apollo 11 LEC used as
// a Safety Tether". The conveyor strap ran from the cabin through the
// hatch to a snap hook on the commander's neck-ring tiedown strap. The
// 16 mm frame at 109:24:12 shows it with little sag. He unhooked it at
// about 109:26:16 and brought the camera down on it. The plan then has
// it stowed "on gear strut or ladder". Which one he used is not recorded,
// nor how the camera hung on the way down.
const sill=[.171,4.438,2.183] as const // where the strap leaves the hatch
const strapWidth=.012,strapThickness=.0025 // half-widths of one-inch webbing
const sag=.03 // of the span, read from the 16 mm frame
/** The tiedown strap hangs from the neck ring over the controller. */
export const tiedownHook=(chest:Matrix4)=>pos(chest,.03,.535,.262)
const stowed=(cabin:Matrix4)=>pos(cabin,-access.railHalfWidth-.02,1.86,access.railBaseZ-(1.86-access.railBase)*access.railSlope+.03)
const leftHand=[.13,1.19,.4] as const

function strap(f:Frame,from:Vector3,to:Vector3,slack=sag,parts=6){
  const span=from.distanceTo(to)
  let last=from
  for(let i=1;i<=parts;i++){
    const u=i/parts,p=from.clone().lerp(to,u)
    p.y-=4*slack*span*u*(1-u)
    const run=p.clone().sub(last),length=run.length()
    const turn=new Quaternion().setFromUnitVectors(V(0,1,0),run.normalize())
    f.draw('cable',M().makeRotationFromQuaternion(turn).setPosition(last.clone().lerp(p,.5)).scale(V(strapWidth,length,strapThickness)))
    last=p
  }
}
/** Where the camera hangs as it comes down, and the strap's lower end. */
function lowerEnd(actor:Actor){return pos(actor.frame,...leftHand)}
export function cameraOnLine(s:State,cabin:Matrix4,actor:Actor){
  const u=smooth(...lineDown,sinceStepOff(s))
  const top=pos(cabin,...sill),end=lowerEnd(actor)
  const p=top.lerp(end,.12+.88*u)
  // It hangs below its hook, facing the man who takes it.
  return actor.frame.clone().setPosition(p).multiply(M(0,-.09+.03*u,.02))
}
export function tether(s:State,f:Frame,actor?:Actor){
  const a=s.astronaut,d=s.descent
  if(s.phase!=='eva'||a.legacyTransfer||a.done>=job.seal)return
  const cabin=surfaceFrame(d.x,d.floor,d.z)
  const top=pos(cabin,...sill)
  const plan=dataCamera(s)
  if(!actor||plan.to==='chest'&&plan.from!=='line'||plan.to==='table'||a.done>0||a.work>0){
    // Tied off beside the ladder until the boxes go up.
    strap(f,top,stowed(cabin),.012)
    return
  }
  const since=sinceStepOff(s)
  if(a.ladder<1||since<lineDown[0]-.9){
    const hook=tiedownHook(chestOf(actor))
    strap(f,top,hook)
    f.draw('lecHook',child(actor.frame,0,0,0).setPosition(hook).multiply(M(0,-.104,0)))
    return
  }
  // Unhook with the left glove, hold the end while the camera rides
  // down, then tie the strap off once the camera is on the bracket.
  const take=smooth(lineDown[0]-.9,lineDown[0]-.2,since)
  const away=smooth(mountAfter[0]+.5,mountAfter[1]+.4,since)
  const hook=tiedownHook(chestOf(actor)),end=lowerEnd(actor)
  const low=hook.lerp(end,smooth(lineDown[0]-.25,lineDown[0]+.5,since)).lerp(stowed(cabin),away)
  strap(f,top,low,sag+.05*away)
  const hold=take*(1-smooth(mountAfter[0]+.2,mountAfter[0]+.7,since))
  if(hold>0){
    grasp(actor,false,actor.frame.clone().setPosition(low),[0,0,0],V(0,1,0),hold,.006)
    actor.pose.gripLeft=.9
  }
  if(plan.to==='line')drawCamera(f,cameraOnLine(s,cabin,actor),true)
}
