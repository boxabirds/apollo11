import {lensRange} from './lensLimits.ts'
import type {Matrix4,Vector3} from 'three'
import {Frame,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {DEG,clamp,smoother} from '../flight/math.ts'
import {MOON,MOON_G,speed} from '../flight/dynamics.ts'
import {lunarHeight} from '../flight/lunar.ts'
import {GET} from '../flight/transfer.ts'
import {cabinAxes,P66,throttleBand} from '../flight/eagle.ts'
import {between,type State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import {computerAim} from '../flight/landingRun.ts'
import {turning} from '../flight/rendezvous.ts'
import type {CrewMember} from './astronaut.ts'
import {restCamera,restingCommander} from './restShot.ts'
import {glass,neckBase} from './neckRing.ts'
import panel from '../../models/lm-layout.json' with {type:'json'}

const switches=panel.switches.flatMap(([x,y,spacing,row,type])=>{
  const group=String(row).split('|')
  return group.map((name,i)=>({name,type:String(type),x:(+x+(i+.5-group.length/2)*(+spacing))*.001,y:+y*.001}))
}).sort((a,b)=>a.type.localeCompare(b.type))
const lights=panel.alerts.flatMap(([x,y,row])=>String(row).split('|').map((name,i)=>({name,x:(+x+(i-2.5)*47)*.001,y:(+y-8)*.001})))
// The lamps on the face of the computer. The lens shader (cabin.wgsl) cuts each legend out of the picture
// of the console, from its size and its place there, packed as whole mm.
const {lamps:bank,activity}=panel.computer
const lensColour={yellow:2,white:3,green:4},consoleCorner=[780,695] // mm from the lower left corner of the picture to the panel's origin
const lens=(name:string,[x,y]:number[],[w,h]:number[],colour:number)=>
  ({name,x:x*.001,y:y*.001,w:w*.001,h:h*.001,colour,size:w*64+h,spot:(x+consoleCorner[0])*1024+y+consoleCorner[1]})
const computerLamps=[lens('COMP ACTY',activity.at,activity.size,lensColour.green),
  ...bank.names.flatMap((row,j)=>row.flatMap((name,i)=>name?
    [lens(name,[bank.x[i],bank.top-j*bank.pitch],bank.size,i?lensColour.yellow:lensColour.white)]:[]))]
const computerFace=.1 // m, the front of its plate ahead of the panel (consoleLM in models/lmCabin.mjs)
const [eyeX,eyeY,eyeZ]=panel.eye
const face=panel.faceZ
export const inEagle=(s:State,mode:number)=>mode===2&&s.phase!=='eva'&&between(s.phase,'doi','rendezvous')

export function sightTarget(s:State){
  const d=s.descent,auto=between(s.phase,'pdi','approach')
  return {x:d.aimX+(auto?computerAim.x:0),z:d.aimZ+(auto?computerAim.z:0)}
}
// Mission Report table 5-I, seconds after ignition at 102:33:05, and the code of each.
// Five seconds of lamp dwell is a reading aid.
const programAlarms=[[317,1202],[357,1202],[553,1201],[578,1202],[593,1202]] as const,alarmDwell=5
const lowLevel=683 // 102:44:28, red-line low-level sensor light (table 5-I)
// V06 N63, N64 and N60 as in the April 1969 users' guide to Luminary 1A.
// The boresight is the LM +Z axis. LPD is the angle *below that axis*,
// not the elevation angle to the landing site from a level horizon.
export function lmReadings(s:State){
  const p=s.phase,d=s.descent,o=s.orbit,e=s.telemetry
  const descent=between(p,'pdi','landed')
  const landed=p==='landed'||p==='return'
  const h=landed?0:Math.max(0,descent?d.h:lunarHeight(s))
  const height=h/.3048,rate=landed?0:o.u/.3048
  const pitch=descent?90-d.tilt:landed?90:e.pitch
  const thrust=e.thrust/Math.max(1,e.mass*MOON_G)
  // Attitude hold came nine seconds before program 66 (report table 5-I).
  const program=p==='brake'||p==='pdi'?63:p==='approach'?64:p==='final'?d.manual?67:s.time<GET.pdi+P66?64:66:p==='landed'?68:p==='rise'||p==='return'?12:p==='doi'?40:0
  const display=program===64?64:program===66||program===67?60:program===63?63:62
  // The aim point and the cabin are in the site frame. Before the final
  // turn to the left the windows still face along the track.
  // Until takeover the sight is on the computer's target, short of the
  // landing among the boulders, moved by any redesignation. After it the
  // mark is the spot the commander is flying to.
  const target=sightTarget(s)
  const {forward:range,right:cross}=cabinAxes(target.x-d.x,target.z-d.z,landed?d.yaw??0:p==='final'?d.yaw:0)
  // Rotate the target into the cabin frame before subtracting the
  // pilot eye offset. The eye rotates with the craft. Range to the
  // aim point uses the survey datum, not the height under one foot.
  const drop=lunarHeight(s)-ground(target.x,target.z)+(range*range+cross*cross)/(2*MOON.radius)
  const tilt=(90-pitch)*DEG
  const fwd=range*Math.cos(tilt)-drop*Math.sin(tilt)-eyeZ
  const below=drop*Math.cos(tilt)+range*Math.sin(tilt)+eyeY
  const lpd=Math.atan2(below,fwd)/DEG
  const crossAngle=Math.atan2(cross+eyeX,Math.hypot(below,fwd))/DEG
  const available=clamp(Math.ceil(GET.pdi+P66-s.time-1e-5),0,99)
  const top=display===64?available*1000+clamp(Math.round(lpd),0,99):
    display===60?Math.hypot(d.vx,d.dz)/.3048:speed(o)/.3048
  const registers=[top,rate*10,height]
  const contact=landed||p==='final'&&!!d.probe
  const electric=Number(s.power.batteryBus>22)
  // The radar validity windows replay the observed dropouts of table 5-I
  // but do not replace the flight solution.
  const t=s.time-GET.pdi
  const shown=p==='brake'||p==='approach'?programAlarms.find(([at])=>t>=at&&t<at+alarmDwell):undefined
  const alarm=!!shown,alarmCode=shown?shown[1]:0
  // Aldrin keyed Verb 05 Noun 09 to read each code (D. Eyles, "Tales from the
  // Lunar Module Guidance Computer", 2004). Register 1 holds the code.
  const verb=alarm?5:6,noun=alarm?9:display
  const lost=t<286||(t>=666&&t<676)||(t>=714&&t<718)
  const warning=new Set<string>()
  if(contact)warning.add('LUNAR')
  if(alarm){warning.add('MASTER');warning.add('PROG')}
  // The low-level sensor latched early on slosh and the lamp stayed lit to touchdown.
  if(between(p,'brake','final')&&t>=lowLevel)warning.add('DES QTY')
  if(descent&&!landed&&lost){warning.add('ALT');warning.add('VEL')}
  if(!electric)warning.add('DC BUS')
  if(s.rcs<31.5)warning.add('RCS A')
  if(s.power.descent<210&&p!=='rise'&&p!=='rendezvous')warning.add('BATTERY')
  // The computer's own lamps, as its programs lit them (Luminary 1B in the Apollo 12 crew's guidance manual, page LM-2,
  // ibiblio.org/apollo/Documents/apollo12_delco.pdf, and the listing of Luminary 099).
  const computer=new Set<string>()
  if(alarm)computer.add('PROG')
  // Steady while the landing radar's "data good" is missing: Aldrin saw them come on as the engine was
  // armed, go out at lock-on and return at 102:44:13 (Lunar Surface Journal).
  if(descent&&!landed&&lost){computer.add('ALT');computer.add('VEL')}
  // Lit whenever the computer is not idle. Under thrust it was idle for some 15% of the time at most
  // (Eyles, "Tales"), too briefly to follow here, so the lamp stays on.
  if(e.thrust>0)computer.add('COMP ACTY')
  // Past 70° on the middle gimbal, which Armstrong called at 127:53:21. He went over to the abort guidance. Past 85° the
  // computer let the platform go and lit NO ATT. That second lamp follows from the manual. No one reported it.
  if(p==='rendezvous'&&s.time>=turning.pitched){computer.add('GIMBAL LOCK');computer.add('NO ATT')}
  return {program,verb,noun,registers:alarm?[alarmCode]:registers,lpd,crossAngle,height,rate,pitch,thrust,warning,computer,electric,contact,alarm,alarmCode}
}

// TN D-7884, fig. 12. Register the physical soft stop to the upper
// end of the simulation's throttleable DPS range. Overtravel changes
// the handle position even when the engine is at fixed thrust.
export function throttleThrow(request:number){
  const {minimum,maximum}=throttleBand
  const fine=clamp((request-minimum)/(maximum-minimum))
  const coarse=clamp((request-maximum)/(1-maximum))
  return (53*fine+10*coarse)*DEG
}

export function handControls(body:Matrix4,x:number,lever:number,pitch:number,roll:number){
  const c=panel.controllers
  const leftAxis=child(body,x-c.offset,c.left[0],c.left[1])
  const pitchAngle=(c.headTilt+33)*DEG-throttleThrow(lever)
  const shaft=leftAxis.clone().multiply(X(pitchAngle))
  // The crank ends in a short crosshead. Its stem passes between
  // the middle and ring fingers as the hand moves with the T.
  const tip=child(shaft,0,0,c.lever,c.headTilt*DEG-pitchAngle)
  const left=child(tip,0,0,c.stem)
  // TN D-7884, appendix A. Roll about the pedestal, pitch about
  // the palm. Neither axis is allowed through the soft stop.
  const gimbal=child(body,x+c.offset,c.right[0],c.right[1])
    .multiply(Z(9*DEG*clamp(roll,-1,1))).multiply(X(c.rake*DEG))
  const right=child(gimbal,0,c.grip,0,9*DEG*clamp(pitch,-1,1))
  const stick=child(right,0,-c.grip,0)
  return {left,right,shaft,stick,gimbal}
}

// Shift-drag is a small translation inside the pressure helmet. Intersect
// that motion with the bubble ellipsoid in the actual breathing chest
// frame (models/pressure.mjs) and reserve space for the near plane.
const headDip=(pitch:number)=>smoother(.308,.824,-pitch)
const offTheGlass=.012 // m, the camera's near plane
// To look down at the hand controllers he leans from the waist, and the helmet comes along with his eyes:
// there is no room in it for this. m
const leaning={low:.018,ahead:.063}
/** The middle of the glass round the player's eye, for how far he looks down. */
export function glassAt(chest:Matrix4,pitch:number){
  const [x,y,z]=glass.middle,down=headDip(pitch)
  return child(chest,x,neckBase+y-leaning.low*down,z+leaning.ahead*down)
}
export function lmParallax(eye:Vector3,offset:Vector3,chest?:Matrix4,pitch=0){
  const length=offset.length()
  if(length<1e-9)return
  // A nod already uses some of the head travel inside the bubble.
  let travel=.056-.033*headDip(pitch)
  if(chest){
    const inverse=glassAt(chest,pitch).invert()
    const radii=V(...glass.half).subScalar(offTheGlass)
    const p=eye.clone().applyMatrix4(inverse).divide(radii)
    const d=offset.clone().transformDirection(inverse).divide(radii)
    const a=d.lengthSq(),b=p.dot(d)
    const exit=(Math.sqrt(Math.max(0,b*b+a*(1-p.lengthSq())))-b)/a
    travel=Math.min(travel,Math.max(0,exit))
  }
  offset.multiplyScalar(travel>0?travel/length*Math.tanh(.24*length/travel):0)
}

// Smooth entry into the limits of a helmeted gaze, with zero velocity
// and acceleration at the stops and no change in the normal sight.
function gaze(value:number,low:number,high:number,span:number){
  const gap=Math.min(value-low,high-value)
  if(gap>=span)return value
  const u=clamp(.5-.5*gap/span)
  const end=span*(1-u)**3*(1+u)
  return value<(low+high)/2?low+end:high-end
}

// A separate high-detail Sculta cabin takes over from the opaque outer
// insulation and pressure shell. It shares the rigid transform, the camera
// and the surface depth buffer, so the sight observes the actual terrain.
export function lmView(f:Frame,s:State,lm:Matrix4,crew:CrewMember[],aspect:number,yaw:number,pitch:number,zoom:number,shake:boolean,rest?:number){
  const r=lmReadings(s),e=s.telemetry,d=s.descent
  const body=child(lm,0,eyeY,eyeZ,0,Math.PI)
  const {cam,clock}=f
  const shudder=shake?clamp(e.thrust/42000)*.00058:0
  const sway=shake?Math.sin(clock*1.67)*.00103:0
  // The LPD requires the design eye. Only after looking below the
  // last scale mark does the pilot nod toward the two hand controls.
  const down=headDip(pitch)
  const az=gaze(yaw-.028,-1.552,1.302,.129)
  const lateral=-(.012+.034*down)*Math.sin(az+.028)
  const offset=V(eyeX+sway+lateral+shudder*Math.sin(clock*79),shudder*Math.cos(clock*88)-leaning.low*down,-leaning.ahead*down)
  cam.eye.copy(offset).applyMatrix4(body)
  // A portrait lens already includes more of the downward view.
  // Stop the nod at the hand controls, before staring into the collar.
  const nod=1.146+.215*smoother(.43,.966,aspect)
  const look=V(0,0,-1).applyMatrix4(X(gaze(-.457+pitch,-nod,.123,.128))).applyMatrix4(Y(az))
  cam.target.copy(cam.eye).add(look.transformDirection(body))
  cam.vertical.set(0,1-.88*down,-down).transformDirection(body)
  // Keep both gloved hands in the resting downward frame on a phone.
  // Once the pilot zooms in, normal optical control still applies.
  const wide=Math.tan(38*DEG)*clamp(zoom,...lensRange)*clamp(.73/aspect,1,1.321)
  const near=Math.max(.642,Math.min(1.296,.592/aspect))*clamp(zoom,...lensRange)
  cam.fov=2*Math.atan(wide+(Math.min(near,1.46)-wide)*down)/DEG
  cam.near=.012
  if(rest!=null)restCamera(f,body,aspect,rest,yaw,pitch,zoom)
  else cam.build(aspect)
  f.params.set([r.electric,r.electric*Number(s.power.cabinLight),r.lpd,2],124)
  f.enterRoom('eagle',body,r.electric*Number(s.power.cabinLight),r.electric)
  f.draw('lmFront',body,1,0,false)
  f.draw('lmPanes',body,1,0,false)
  f.draw('lpd',body,1,0,false)
  f.draw('consoleLM',body,1,0,false)
  f.draw('cabinLM',body,1,0,false)
  for(const [x,y] of panel.fdai){
    const m=child(body,x*.001,y*.001,face,0,0,-d.roll*DEG)
    f.draw('flightBall',m.scale(V(.555,.555,.555)),1,(r.pitch-90)*DEG,false)
  }
  const tapes=[r.height,r.rate]
  for(const [i,[x,y]] of panel.tapes.entries()){
    f.draw('lmTape',child(body,x*.001,y*.001,face+.021),1,tapes[i],false,i)
  }
  f.draw('meterNeedle',child(body,-.226,-.181+clamp(r.thrust/6)*.124,face+.015).scale(V(.736,.88,1)),1,0,false)
  for(const {x,y,type,name} of switches){
    let active=!['AGS','TEST','SLEW','VHF B','SUIT','ANT','THR TEST','RNG/ALT','GYRO TEST'].includes(name)
    if(name==='LIGHTS')active=s.power.cabinLight
    if(name==='ENG ARM')active=e.thrust>0||s.phase==='pdi'||s.phase==='return'
    if(name==='ASC')active=between(s.phase,'return','rendezvous')
    if(name==='DESC')active=between(s.phase,'doi','final')
    if(name==='THR CONT')active=!d.manual
    const z=y<-.55?.436:y<-.346?.091:y<-.267?.018:0
    const a=type==='selector'?Math.round(2.57*Math.sin(x*371+y*19))*.76:active?0:Math.PI
    f.draw(type,child(body,x,y,face+z,0,0,a).scale(V(.764,.764,.764)),1,0,false)
  }
  for(const k of [-1,1]){
    f.draw('lmPointer',child(body,.059*k+.036*clamp(d.dz/6,-1,1),-.091,face+.027),1,0,false)
    f.draw('lmPointer',child(body,.059*k,-.091+.036*clamp(d.vx/6,-1,1),face+.029,0,0,Math.PI/2),1,0,false)
    f.draw('lmContact',child(body,.36*k,-.579,face+.357),1,r.electric*Number(r.contact),false)
  }
  for(const {x,y,name} of lights)f.draw('warningLight',child(body,x,y,face).scale(V(.677,.492,1)),1,r.electric*Number(r.warning.has(name)),false)
  if(r.electric)for(const v of computerLamps)if(r.computer.has(v.name)){
    f.draw('lens',child(body,v.x,v.y,face+computerFace).scale(V(v.w,v.h,1)),v.size,v.colour,false,v.spot)
  }
  const dsky=child(body,0,-.45,face+.104).scale(V(.78,.78,.78))
  function digit(x:number,y:number,code:number){
    f.draw('dskyDigit',child(dsky,x/1e3,y/1e3,0),r.electric,code,false)
  }
  for(const [x,y,n] of [[59,85,r.program],[5,54,r.verb],[59,54,r.noun]]){
    digit(x-7,y,Math.floor(n/10)%10);digit(x+7,y,n%10)
  }
  for(const [j,value] of r.registers.entries()){
    const y=34-j*22,n=clamp(Math.round(Math.abs(value)),0,99999)
    // Noun 09 is octal and unsigned, the other two registers blank.
    if(!r.alarm)digit(-7,y,value<0?10:11)
    for(let i=0;i<5;i++){
      if(r.noun===64&&j===0&&i===2)continue
      digit(7+14*i,y,Math.floor(n/10**(4-i))%10)
    }
  }
  // The floor supplies support on the surface. In flight, gravity
  // accelerates the suit and cabin equally. Keep only the main thrust.
  const specificForce=s.phase==='landed'||s.phase==='return'?MOON_G:e.thrust/Math.max(1,e.mass)
  // Both crew stand restrained. The commander has the active throttle
  // and attitude controllers. The pilot monitors the guidance panel.
  for(let j=0;j<2;j++){
    const x=j?-eyeX:eyeX
    const active=!j&&(s.phase==='approach'||s.phase==='final')
    const controls=handControls(body,x,active?(d.lever??0):0,active?(d.stickPitch??0):0,active?(d.stickRoll??0):0)
    f.draw('lmLever',controls.shaft,1,0,false)
    f.draw('lmThrottle',controls.left,1,0,false)
    f.draw('lmGimbal',controls.gimbal,1,0,false)
    f.draw('lmStick',controls.stick,1,0,false)
    if(rest!=null){
      // Aldrin has the camera, so nobody is drawn in his place.
      if(!j)restingCommander(f,crew[0],body,rest)
      continue
    }
    crew[j].render(f,child(body,x,-1.682,panel.controllers.stanceZ,0,Math.PI),{
      deckLean:panel.controllers.lean,
      direct:j===0,eva:false,move:0,step:0,look:j?-.36-.198*Math.sin(.31*clock):0,variant:.12,
      controls:{...controls,specificForce}
    })
  }
}
