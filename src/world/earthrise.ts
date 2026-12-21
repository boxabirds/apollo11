import {Quaternion,type Vector3} from 'three'
import {type Frame,M,V} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {GET} from '../flight/transfer.ts'
import {approachAt,earthsetAt} from '../flight/journey.ts'
import {firstEarthrise,shadowEnd,splitAt} from '../flight/pace.ts'
import {DEG,mix,smoother as ease} from '../flight/math.ts'
import {composeView,type Tracking} from './firstCamera.ts'
import {capturePose,place} from './cameraPath.ts'
import {adjust,lockArc,type Controls} from './navigation.ts'

const up=V(0,1,0)
const shadowIn=71.2*3600
const scale=(lens:number)=>2*Math.tan(lens*DEG*.5)

// All cues use the same parallax-corrected direction as the sky pass.
// Only the camera moves. Terrain still obscures the rays below the limb.
function projected(f:Frame,aspect:number,lens:number,side:number,above:number){
  const e=f.earth
  const yaw=Math.atan2(e.z,e.x)+Math.atan(side*scale(lens)*Math.min(1.64,Math.max(.78,aspect)))
  const pitch=Math.atan2(e.y,e.x*Math.cos(yaw)+e.z*Math.sin(yaw))-Math.atan(above*scale(lens))
  return V(Math.cos(pitch)*Math.cos(yaw),Math.sin(pitch),Math.cos(pitch)*Math.sin(yaw))
}

// Earth crosses almost directly overhead on a near-side passage.
// A northward offset eases the bearing through the zenith and through
// the opposite point on the far side. Keep the horizon in the shot
// while Earth is in occultation.
function pass(f:Frame,aspect:number,side=1){
  const e=f.earth
  const high=ease(.36,1,e.y)
  const hidden=ease(-.13,-.99,e.y)
  const width=mix(.175-.025*high,.262-.047*high,ease(.78,1.6,aspect))
  const dip=mix(e.y-.146,-.423,ease(-.15,-.53,e.y))
  return V(e.x*(1-.38*high),dip,e.z+side*(width+hidden*.72)).normalize()
}

// Earth is high over Tranquility Base. A low camera and a wider lens
// can include it with the parked lander. During ignition keep that
// composition until the cabin clears the descent stage.
export function siteEarth(view:Tracking,f:Frame,s:State,aspect:number,origin:Vector3){
  const weight=s.phase==='rise'?ease(26.5,1.52,s.age):
    ease(0,Math.max(1,GET.liftoff-s.time+s.age),s.age)
  if(!weight)return
  const bearing=Math.atan2(f.earth.z,f.earth.x)-.487
  const d=V(Math.cos(bearing),0,Math.sin(bearing))
  const range=mix(10.35,9.35,ease(.78,1.35,aspect))
  const rise=range*Math.tan(.558)
  const aim=origin.clone().addScaledVector(up,rise+.42)
  const eye=d.multiplyScalar(-range).addScaledVector(up,-rise)
  composeView(view,aim,eye,86,weight)
}

export function ascentEarth(view:Tracking,f:Frame,s:State,aspect:number,aim:Vector3){
  // Rise through the sunlit quarter before looking back under Eagle.
  composeView(view,aim,V(-14.2,5.7,8),47,ease(91,289,s.age))
  composeView(view,aim,pass(f,aspect).multiplyScalar(-13.64/scale(42)),42,ease(213,371,s.age))
}

// Follow Earth down to the limb. Stop tracking before the hidden Earth
// crosses the lower field, then look across the bell for the LOI burn.
export function arrivalEarth(view:Tracking,f:Frame,s:State,aspect:number){
  const t=s.time
  // Already in place before the view of the Moon's shadow below, so that the
  // camera leaves it in one turn.
  const leave=ease(GET.loi-8,earthsetAt-98,t),weight=ease(shadowIn-1500,shadowIn,t)*leave
  if(!weight)return
  const lens=41
  const direction=projected(f,aspect,lens,-.274,.208)
  composeView(view,view.at,direction.multiplyScalar(-39),lens,weight)
  // The camera faces the night side of the Moon before the Sun clears
  // the far horizon. Open the lens by one stop while looking into shade.
  f.exposure*=1+ease(approachAt-1700,approachAt-20,t)*leave
}

// Inside the Moon's shadow. Look past the ship at the Moon, with the hidden Sun
// behind its limb. The disk is 14 degrees wide here and the lens shows 40.
export function moonEclipse(f:Frame,s:State,aspect:number,at:Vector3,controls:Controls){
  const t=s.time
  const weight=ease(shadowIn,shadowIn+900,t)*ease(approachAt-20,shadowEnd+900,t)
  if(!weight)return
  const lens=40,side=-.23*Math.min(1.6,aspect)*scale(lens) // clear of the panel on the left
  // On a narrow screen the Moon goes above the ship instead of beside it.
  const above=mix(.27,.1,ease(.6,1.2,aspect))*scale(lens)
  // The Moon is close to straight down, so lunar north is up in this view.
  // Settle on the sightline that puts the disk in place.
  const north=V(0,0,1),direction=f.moon.clone(),right=V(),top=V()
  for(let i=0;i<4;i++){
    right.crossVectors(direction,north).normalize();top.crossVectors(right,direction)
    direction.copy(f.moon).addScaledVector(right,side).addScaledVector(top,-above).normalize()
  }
  right.crossVectors(direction,north).normalize();top.crossVectors(right,direction)
  const near=capturePose(f.cam)
  const pose=adjust({aim:at.clone(),rotation:new Quaternion().setFromRotationMatrix(M().makeBasis(right,top,direction.negate())),
    distance:44,tangent:scale(lens)/2*Math.max(1,.78/aspect),near:f.cam.near,shift:0},controls)
  // One turn about one axis. Bearings and elevations would swing round the nadir.
  place(f.cam,weight<1?lockArc(near,pose,weight,at):pose,aspect)
}

// The first horizon crossing gets a longer lens. Continue tracking on
// subsequent near-side passes. The engine, separation inspection and
// braking shots have priority at their handovers.
export function lunarEarth(view:Tracking,f:Frame,s:State,aspect:number,selected:boolean){
  const t=s.time
  if(s.phase==='orbit'&&!s.leg){
    const weight=(selected?1:ease(GET.loi+504,firstEarthrise-150,t))*ease(GET.loi2-680,GET.loi2-1870,t)
    if(!weight)return
    const reveal=ease(.55,-.11,f.earth.y)*ease(-.88,-.46,f.earth.y)
    const lens=mix(40,28,reveal)
    const frame=mix(24,28,reveal)
    const lead=projected(f,aspect,lens,.228,.175)
    const direction=pass(f,aspect).lerp(lead,reveal*ease(.1,.82,f.earth.x)).normalize()
    // Hold just below the horizon on the unseen side of the first
    // crossing. This fixes the turn sense at the antipodal bearing.
    const opening=selected?0:ease(firstEarthrise+70,firstEarthrise-280,t)
    const h=-Math.acos(f.moonSize)-.09
    direction.lerp(V(Math.cos(h)*.985,Math.sin(h),.173),opening).normalize()
    composeView(view,view.at,direction.multiplyScalar(-frame/scale(lens)),lens,weight)
  }else if(s.phase==='orbit'&&s.leg===2){
    const weight=ease(GET.loi2+580,GET.loi2+1420,t)*ease(GET.undock-140,GET.undock-1410,t)
    composeView(view,view.at,pass(f,aspect).multiplyScalar(-32),43,weight)
  }else if(s.phase==='undock'){
    const weight=ease(GET.undock+56,GET.undock+207,t)*ease(GET.doi-22,GET.doi-477,t)
    const departing=ease(splitAt-712,splitAt+30,t)
    const lens=mix(45,40,departing)
    const span=mix(34,17.8,departing)
    composeView(view,view.at,pass(f,aspect).multiplyScalar(-span/scale(lens)),lens,weight)
  }else if(s.phase==='low'){
    const weight=ease(GET.pdi-2430,GET.pdi-1370,t)*ease(GET.pdi-34,GET.pdi-799,t)
    composeView(view,view.at,pass(f,aspect,-1).multiplyScalar(-21),43,weight)
  }
}

// At GET 127:51:36 Collins reports Earth coming up. AS11-44-6632…6643
// record the roll on an 80 mm lens. The external director keeps a clear
// line from the flank of Columbia, anchored to the actual ascent stage.
export function returnEarth(view:Tracking,f:Frame,s:State,aspect:number,lander:Vector3,command:Vector3){
  const t=s.time,p=s.phase
  const arrive=p==='rendezvous'
  if(arrive)composeView(view,lander,pass(f,aspect).multiplyScalar(-13.64/scale(42)),42,1)
  const releasing=p==='tei'
  // Leave the full capture and its pullback to the unobstructed
  // port camera before directing the release toward the near side.
  const lead=arrive?ease(GET.station-485,GET.station-169,t):releasing?
    ease(GET.tei-1300,GET.tei-2350,t):p==='link'?ease(GET.dock+1200,GET.discard-530,t):1
  if(!lead)return
  const separation=command.distanceTo(lander)
  const near=arrive?ease(350,145,separation):1
  const leave=releasing?ease(16,52,s.age):0
  const portrait=ease(1.25,.78,aspect)
  const before=ease(GET.station-42,GET.station-82,t)
  const focusWeight=arrive?ease(GET.station-54,GET.station-1,t)*ease(GET.station+455,GET.station+81,t):0
  const lens=mix(42,45,near)
  const coverage=mix((14.4+1.48*separation)*(1+.036*portrait),19.67,leave)
  const far=coverage/scale(lens)
  const depth=arrive?Math.exp(mix(Math.log(17.77),Math.log(far),near)):far
  const center=arrive?(depth-17.77)/(far-17.77):1
  const focus=lander.clone().lerp(command,mix((.53-.103*portrait)*center,1,leave))
  // Return from the station-keeping close-up on the side from which
  // the probe will be visible. Earth stays clear of the command module.
  const rail=p==='dock'?1:arrive?ease(GET.station+2,GET.station+48,t):0
  const dir=projected(f,aspect,lens,(.21-.012*portrait)*(1-2*rail),.135+.04*before)
  // On the far side the Earth passes directly below the docked pair.
  // The projected bearing reverses there. Hold the limb through occultation.
  const limb=p==='link'?ease(-.18,-.78,f.earth.y):leave
  dir.lerp(pass(f,aspect),limb).normalize()
  const shot={at:focus,eye:focus.clone().addScaledVector(dir,-depth),fov:lens}
  if(focusWeight){
    // With the same 1.9 degree angular diameter as the wide shot, Earth
    // spans ~5% of the image height, as in the 80 mm square frames.
    const lens=35.6
    const aim=projected(f,aspect,lens,.009,.158)
    const right=aim.clone().cross(up).normalize()
    const top=right.clone().cross(aim)
    const center=lander.clone().addScaledVector(top,3.04).addScaledVector(right,1.03)
    composeView(shot,center,aim.multiplyScalar(-28.4),lens,focusWeight)
    // Open the exposure by about a third of a stop for the black thermal
    // blankets as the ascent stage eclipses its own illuminated roof.
    f.exposure*=1+.29*focusWeight
  }
  composeView(view,shot.at,shot.eye.sub(shot.at),shot.fov,lead)
}

