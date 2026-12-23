import {cm,controlById,fits} from '../flight/cabinControls.ts'
import {uncovered} from '../gpu/roomLight.ts'
import {cabinPorts} from '../gpu/ports.ts'
import type {CabinJob} from '../flight/cabinJob.ts'
import {burnPitch} from '../flight/guidance.ts'
import {readDisplay} from '../agc/computer.ts'
import {aimCabin,gimbalReadings} from './cabinAim.ts'
import {lensRange} from './lensLimits.ts'
import type {Matrix4} from 'three'
import {Frame, M, V, X, Z, child} from '../gpu/geometry.ts'
import {DEG, TAU, clamp, mix, smooth, smoother} from '../flight/math.ts'
import {fromMoon} from '../flight/journey.ts'
import {EARTH, MOON, speed} from '../flight/dynamics.ts'
import {GET, LB, SPS} from '../flight/transfer.ts'
import {entryPropellant} from '../flight/entry.ts'
import {recoveryAir} from '../flight/entryMotion.ts'
import {between, isMoon, type State} from '../flight/state.ts'
import {smRcs,turnEnd} from '../flight/docking.ts'
import {headrestPads,type Seat} from '../flight/clothing.ts'
import {ESCAPE,PERFORMANCE,pitchProgram,stack,towerYaw} from '../flight/saturn.ts'
import {OECO1,RELEASE,RING,SEP1,SEP2,ignition,launchPropulsion} from '../flight/launchPropulsion.ts'
import {boostPose} from './discard.ts'
import {coastOrientation,portAxes} from './coastAttitude.ts'
import geometry from '../data/spacecraft.json'
import type {CrewMember} from './astronaut.ts'
import {CoastCrew,couchX as seats} from './coastCrew.ts'
import {Wardrobe,bagAt} from './wardrobe.ts'
import {chestLine,drawHose} from './oxygenUnit.ts'
import {cabinGas,ports} from '../data/umbilicals.ts'
import {climbIn,seated} from './ingressOrder.ts'
import {hatchClose} from '../flight/missionTime.ts'
import type {WhiteRoomCrew} from './whiteRoomCrew.ts'
import * as desk from '../../models/console.mjs'
import type {Lamp,Switch} from '../../models/console.mjs'

// Group consecutive instances by fitting to avoid a draw per switch.
const fitting:Record<Switch['state'],string>={u:'cmToggle',c:'cmCentre',d:'cmToggle',g:'cmCover',s:'cmStripedCover',L:''}
const fittings=desk.switches.filter(v=>fitting[v.state]).map(v=>({...v,control:controlById.get(fits.get(v)!),mesh:fitting[v.state]})).sort((a,b)=>a.mesh.localeCompare(b.mesh))
const lampAt=new Map(desk.lamps.map(v=>[v.id,v]))
const tapeAt=Object.fromEntries(desk.tapes.map(v=>[v.kind,v]))
const dialAt=Object.fromEntries(desk.dials.map(v=>[v.kind,v]))

// All five lamps came on at T−4 min 10 s, as the test conductor told Armstrong at
// T−6:20 (Flight Journal). EDS power was off in orbit until 001:55:13.
const lampsOn=-250,edsPower=6913
// A lamp goes out above 90% thrust (CSM News Reference, p. 86A). The J-2 reference is
// its lowest steady setting in this flight, after the late mixture change on the S-II.
const engineReady=.9,f1Force=6.7e6,j2Force=765e3,seaLevel=101325
/** Thrust of engines 1 to 5 as a fraction of rated thrust, from the propulsion model. */
export function engineLevels(t:number){
  if(t>=edsPower)return [stack(t,0).thrust/j2Force]
  if(t<RELEASE)return [1,2,3,4,0].map(i=>ignition(t,i))
  const {inner,outer}=launchPropulsion(t,seaLevel,PERFORMANCE)
  if(t>=SEP2)return [inner/j2Force]
  const rated=t<SEP1?f1Force:j2Force,side=outer/4/rated
  return [side,side,side,side,inner/rated]
}
/** Launch vehicle lamps beside the commander's attitude ball. LV RATE, LV GUID and
 * NO AUTO ABORT report faults that this flight never has. */
export function launchLamps(s:State){
  const t=s.time,p=s.phase,lit=new Set<string>()
  const powered=between(p,'arm','sivb')?t>=lampsOn:between(p,'park','tli')&&t>=edsPower
  if(!powered)return lit
  engineLevels(t).forEach((level,i)=>{if(level<engineReady)lit.add('engine'+(i+1))})
  if(t>=RELEASE&&t<OECO1)lit.add('LIFT OFF')
  if(t>=SEP1&&t<RING)lit.add('S-II SEP')
  return lit
}

// Roll 261°, pitch 90°, yaw 0° faced the left window to Earth for the broadcast of
// 033:59 (Flight Journal, 032:25:48). That reading fixes the platform axes: pitch 90° puts
// the long axis along the ecliptic pole. Earth then lay 157.94° round the pole frame of
// coastAttitude.ts. No such reading was found for the way home, which uses the same axes.
const televised=261,earthBearing=157.94
const platformTurn=(earthBearing+televised-270)*DEG
const cabinBody=M().makeBasis(V(0,1,0),V(1,0,0),V(0,0,-1))
/** Ball angles (radians) for a spacecraft attitude, in the order pitch, yaw, roll.
 * Both matrices turn body axes (X nose, Y right, Z feet) into one common frame. */
export function ballAngles(body:Matrix4,platform:Matrix4){
  const e=platform.clone().transpose().multiply(body).elements
  // Rows of the product R = Ry(pitch) Rz(yaw) Rx(roll).
  return {pitch:Math.atan2(-e[2],e[0]),yaw:Math.asin(clamp(e[1],-1,1)),roll:Math.atan2(-e[9],e[5])}
}
// The climb on the ball. The stack leans from the tower, then rolls 18° about its long
// axis from the pad heading of 90° to the 72.058° flight azimuth (Flight Journal, launch),
// from 13.2 s to 31.1 s (AS-506), the same timing as the outside view in world.ts.
// The platform is taken as aligned to the flight azimuth, so the ball reads the 18°
// on the pad and zero after the roll. The sign of that reading is not verified.
const padTurn=(90-72.058)*DEG,rollStart=13.2,rollEnd=31.1
const climbRoll=(t:number)=>-padTurn*(1-smooth(rollStart,rollEnd,t))
const rateStep=.05 // s, half the interval for the rate needles
const slope=(f:(t:number)=>number,t:number)=>(f(t+rateStep)-f(t-rateStep))/(2*rateStep)
const climbAngles=(t:number)=>({pitch:pitchProgram(t)*DEG,yaw:towerYaw(t)*DEG,roll:climbRoll(t)})
const rcsWarning=32 // kg left in the service module tanks
export function panelReadings(s:State) {
  const t=s.time,p=s.phase,o=s.orbit,e=s.telemetry,w=s.power
  const planet=isMoon(p)?MOON:EARTH
  const height=Math.max(0,o.r-planet.radius)
  const velocity=between(p,'arm','count')?0:speed(o)
  const afterSeparation=t>=GET.sm
  const live=afterSeparation?w.entry>0:w.stacks.some(Boolean)&&w.oxygen>0&&w.hydrogen>0
  const volts=live?w.main:0
  const powered=Number(volts>22)
  const program=t<0?2:between(p,'sic','sivb')?11:between(p,'orient','mains')?s.heat.program:e.thrust>0?40:0
  const cmRcs=1-(s.heat.rollFuel+s.heat.damperFuel+s.heat.dumped)/entryPropellant
  const remaining=afterSeparation?clamp(cmRcs):clamp(s.smRcs/smRcs)
  const outside=afterSeparation?recoveryAir(height).p/101325:0
  const pressure=Math.max(mix(.99,.335,smooth(2,172,t)),outside)
  const pitch=between(p,'arm','count')?90:e.pitch
  const sps=afterSeparation?0:s.sps/SPS.load
  const reserve=(kg:number,full:number)=>afterSeparation?0:kg/(full*LB)
  const working=w.stacks.filter(Boolean).length
  // Pointers as a fraction of each vertical scale, left then right.
  const pointers:Record<string,[number,number]>={
    rcsQty:[remaining,remaining],cabinPress:[pressure,pressure],
    h2Qty:[reserve(w.hydrogen,54.1),reserve(w.hydrogen,54.1)],o2Qty:[reserve(w.oxygen,615),reserve(w.oxygen,615)]
  }
  // After separation the LV/SPS indicator switch connects the same
  // redundant meters to the gimbals. The scale runs from −4° to +4°.
  if(s.cabin&&s.cabin.control.position[cm.indicator]==='GPI'){
    const {pitch,yaw}=gimbalReadings(s.cabin)
    pointers.sii=[.5+pitch/8,.5+pitch/8]
    pointers.sivb=[.5+yaw/8,.5+yaw/8]
  }else if(s.cabin){
    pointers.sii=pointers.sivb=[0,0]
  }
  // The DC selector rests on fuel cell 1, or on a battery bus after separation.
  const dials={altimeter:isMoon(p)?planet.radius:height/.3048,g:e.g,pc:e.stage===4&&e.thrust>0&&!afterSeparation?spsPressure:0,
    amps:afterSeparation?w.amps:w.stacks[0]?w.amps/Math.max(1,working):0,volts,ac:powered?115:90}
  const warnings=new Set<string>()
  if(!afterSeparation)w.stacks.forEach((on,i)=>{if(!on)warnings.add('FC '+(i+1))})
  if(w.main<25.5){warnings.add('MN BUS A UNDERVOLT');warnings.add('MN BUS B UNDERVOLT')}
  if(!afterSeparation&&w.oxygen<.08*615*LB)warnings.add('CRYO PRESS')
  if(!afterSeparation&&s.smRcs<rcsWarning)for(const quad of 'ABCD')warnings.add('SM RCS '+quad)
  const lamps=launchLamps(s)
  // The caution system was set to BOOST for the climb, which kept the commander's
  // red lamp dark so that it could not be taken for ABORT (handbook, panel 2).
  const boost=between(p,'count','sivb')
  if(powered){
    for(const id of warnings)lamps.add(id)
    if(warnings.size)lamps.add('alarm3')
    if(warnings.size&&!boost)lamps.add('alarm')
    if(e.thrust>0&&e.stage===4&&!afterSeparation&&!s.path?.pulse)lamps.add('SPS THRUST')
    if(afterSeparation&&between(p,'entry','drogue')&&e.g>.05)lamps.add('.05 G')
  }
  // Display 62 (inertial speed, altitude rate, altitude) is the boost monitor, so the data rows
  // stay blank in coast, in entry and before launch. The crew read their splash fix from the display on the drogues.
  const display=between(p,'sic','sivb')||p==='tli'?'boost':p==='drogue'||p==='mains'?'position':'blank'
  // In the coasts the balls follow the real attitude, including the turns for corrections.
  // In the climb they follow the pitch, yaw and roll programmes. The error needles show the
  // steering offset from the pitch programme, the rate needles the turn rates in °/s.
  const climbing=between(p,'arm','sivb')
  const insertion=s.cabin&&insertionAttitude(s,s.cabin)
  const ball=insertion?insertion.ball:(p==='outward'||p==='inward')&&s.path?coastBall(s):
    {pitch:pitch*DEG,yaw:climbing?towerYaw(t)*DEG:0,roll:climbing?climbRoll(t):0}
  const error=[0,climbing?s.trim:0,0]
  const rate=insertion?insertion.rate:climbing&&t>0?(['roll','pitch','yaw'] as const).map(k=>slope(u=>climbAngles(u)[k],t)/DEG):[0,0,0]
  return {program,display,velocity,vertical:o.u,height,pitch,ball,sps,pointers,dials,powered,warnings,lamps,error,rate}
}
const spsPressure=100 // per cent chamber pressure at rated thrust

// Use the same inertial frame as the computer's accelerometers. The
// solver flies the commanded thrust axis exactly and has no axial roll
// command, so the error needles stay centred. Hold the last attitude
// after cutoff. No gyro noise or artificial steering error is added.
function insertionAttitude(s:State,j:CabinJob){
  const a=j.burn,b=j.flight.basis
  const elapsed=Math.max(0,(j.cutoff||s.time)-GET.loi)
  const pitch=burnPitch(a,elapsed)*DEG,yaw=(a.yaw??0)*DEG
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw)
  // The basis contains radial, forward and orbit normal, in that order.
  const axis=(k:number)=>cy*(sp*b[k]+cp*b[k+3])+sy*b[k+6]
  const x=axis(0),y=axis(1),z=axis(2)
  const ball={pitch:Math.atan2(-z,x),yaw:Math.asin(clamp(y,-1,1)),roll:0}
  if(j.stage!=='burn')return {ball,rate:[0,0,0]}
  const {v,r}=s.orbit
  const p=(elapsed<a.duration?(a.endAngle-a.startAngle)*DEG/a.duration:0)-v/r
  const w=a.thrust*sy/s.telemetry.mass/v
  // Differentiate the nose direction as both the orbit and its plane turn.
  const slope=(k:number)=>cy*p*(cp*b[k]-sp*b[k+3])+w*(cy*cp*b[k+6]-sy*b[k+3])
  const dp=(z*slope(0)-x*slope(2))/(x*x+z*z)/DEG
  const dy=slope(1)/Math.cos(ball.yaw)/DEG
  return {ball,rate:[dp*y,dp*Math.cos(ball.yaw),dy]}
}

function coastBall(s:State){
  const body=coastOrientation(s,s.time).multiply(X(-TAU/4)).multiply(cabinBody)
  return ballAngles(body,portAxes(s).multiply(Z(platformTurn)))
}
// Degrees clockwise from the top of a round dial.
function bearing(kind:keyof typeof desk.dialScale,value:number){
  const scale=desk.dialScale[kind]
  let j=1
  while(j<scale.length-1&&scale[j][0]<value)j++
  const [a,p]=scale[j-1],[b,q]=scale[j]
  return mix(p,q,clamp((value-a)/(b-a)))
}
// Armstrong read 13.30 and 169.15 west from the display at 195:12:53 (Flight Journal, day 9).
const splashFix={lat:13.30,lon:-169.15}
// Tapes and dials that the flight model does not drive rest at these readings.
const steady:Record<string,[number,number]>={sii:[.6,.6],sivb:[.6,.6],rcsTemp:[.45,.8],h2Press:[.6,.6],o2Press:[.85,.85],
  cabinTemp:[.4,.4],co2:[.05,.05],spsTemp:[.35,.7],spsPress:[.7,.7],fcFlow:[.35,.35],fcTemp:[.55,.5]}
const needles=['altimeter','g','pc','amps','volts','ac'] as const
const lensColour={red:1,yellow:2,white:3},capHeight=.005 // push-button lamps stand 5 mm proud
const panelEdge=[1060,460] // half width and height of the legend layer, mm
// The lens shader cuts its legend out of the panel picture. Pack its size and place as whole mm.
const lensSize=(v:Lamp)=>v.w*64+v.h,lensSpot=(v:Lamp)=>(v.x+panelEdge[0])*1024+v.y+panelEdge[1]
const ballFit=.86,ballDepth=.5 // the housing on the drawing is 177 mm across
// The last mark of each edge scale is 40 mm out on the ball model, the scale itself 81 mm.
const markReach=40*ballFit,scaleEdge=81*ballFit+4 // mm
// MDC-1, J-15. Each row is roll, pitch and yaw. The climb retains
// the previous 5/5 assumption, in degrees and degrees per second.
const wide={error:[50,15,15],rate:[50,10,10]}
const normal={error:[5,5,5],rate:[5,5,5]}
const fine={error:normal.error,rate:[1,1,1]}
export function fdaiScale(setting?:string){
  return setting==='50/15'?wide:setting==='5/1'?fine:normal
}
// Needles cross the ball between its face and the fixed symbol: the 7.5 mm orange
// pointer drawn 50 mm long and 1.5 mm wide, its tip 5 mm short of the centre.
const needleDepth=.03,indexDepth=.029,needleStretch=6.7,needleThin=.27,needleMid=33 // m, m, -, -, mm
const cmBall=3 // marks Columbia's ball for the shader, plus yaw
const scaleSpan=.9 // printed part of a vertical scale
const coastCrew=new CoastCrew()
/** What the three are seen to wear in Columbia. It can lag behind the flight (wardrobe.ts). */
export const wardrobe=new Wardrobe()
const couchTop=.545,looseStrap=.08 // metres above the couch datum, and the height left in a loose strap
// Where each man's hoses and cable leave the couch, from the seat centre, metres: off the
// outer edge of the side couches and the right side of the centre one, lying on the couch
// top (lineFloor) rather than through it. Not from a drawing.
const lineAnchor=[[-.42,.7,.45],[.3,.7,.2],[.42,.7,.45]],lineFloor=.62,hoseSlack=1.3,commRadius=.007,commOffset=.12
const lineFrom=(m:Matrix4,seat:number)=>V(seats[seat]+lineAnchor[seat][0],lineAnchor[seat][1],lineAnchor[seat][2]).applyMatrix4(m)
/** How far the pilot has leaned up to the docking sight: during the last of
 * the turn toward Eagle, for the whole lunar docking, and until the latches. */
export function atSight(s:State){
  const p=s.phase
  return p==='dock'?1:p==='transpose'?smoother(turnEnd-50,turnEnd-8,s.age):
    p==='extract'||p==='link'?smoother(45,.3,s.age):0
}
/** The crew still climbing in, and the backup pilot who helps them. */
export type Boarding={waited:number,crew:WhiteRoomCrew}
const hatchSwing=-118*DEG // open on the pad, as in launcher.ts
export function drawCabin(f:Frame,s:State,m:Matrix4,crew?:CrewMember[],boarding?:Boarding){
  const r=panelReadings(s),w=s.power
  const postSM=s.time>=GET.sm
  f.params.set([r.pitch*DEG,r.velocity,r.height,s.time,
      r.powered,Number(w.cabinLight)*r.powered,w.stacks.filter(Boolean).length,Number(postSM)],120)
  f.enterRoom('columbia',m,f.mode===5?1:Number(w.cabinLight)*r.powered,r.powered,uncovered(s.time))
  f.draw('coverLiner',m,1,0,false)
  f.draw('cabinHull',m,1,0,false)
  f.draw('portFrames',m,1,0,false)
  f.draw('commandPanes',m,1,0,false)
  if(s.time<ESCAPE+.56){
    const stack=child(M(),0,geometry.commandDatum,0,0,Math.PI/2)
    const base=m.clone().multiply(stack.clone().invert())
    f.draw('boostMasks',boostPose(base,s.time-ESCAPE).multiply(stack),1,0,false)
  }
  for(const x of seats)f.draw('couch',child(m,x,0,0),1,0,false)
  for(const x of [-.61,.61])f.draw('armrests',child(m,x,0,0),1,0,false)
  const b=child(m,0,1.57,.038,60*DEG)
  f.draw('instrumentPanel',b,1,0,false)
  const put=(x:number,y:number,z=0,turn=0)=>child(b,x/1000,y/1000,z,0,0,turn)
  const span=fdaiScale(s.cabin?.control.position[cm.scale])
  for(const {x,y} of desk.fdai){
    f.draw('flightBall',put(x,y).scale(V(ballFit,ballFit,ballDepth)),cmBall+r.ball.yaw,-r.ball.pitch,false,-r.ball.roll)
    // Roll at the top, pitch at the right, yaw at the bottom: error needles over the
    // ball and rate indices on the edge scales (CSM News Reference, p. 86B).
    const [er,ep,ey]=r.error.map((v,i)=>clamp(v/span.error[i],-1,1)*markReach)
    const [qr,qp,qy]=r.rate.map((v,i)=>clamp(v/span.rate[i],-1,1)*markReach)
    const needle=(u:number,v:number,turn:number)=>f.draw('cmPointer',put(x+u,y+v,needleDepth,turn).scale(V(needleStretch,needleThin,1)),1,0,false)
    needle(er,needleMid,-Math.PI/2);needle(needleMid,ep,Math.PI);needle(ey,-needleMid,Math.PI/2)
    const index=(u:number,v:number,turn:number)=>f.draw('cmPointer',put(x+u,y+v,indexDepth,turn),1,0,false)
    index(qr,scaleEdge,-Math.PI/2);index(scaleEdge,qp,Math.PI);index(qy,-scaleEdge,Math.PI/2)
  }
  const training=s.cabin?.control
  for(const {x,y,mesh,state,id,control} of fittings){
    if(training&&control&&control.kind!=='fixed'){
      const key=control.id
      const closed=control.kind==='guard'&&!training.open[key]
      if(closed)f.draw(mesh,put(x,y),1,0,false)
      else{
        if(control.kind==='guard'){
          // Pivot the cover about the pin just above the switch.
          const hinge=put(x,y+18,.009)
          f.draw('cmCover',child(hinge,0,.005,.017,-Math.PI/2),1,0,false)
        }
        const names=control.positions
        const position=training.releasedAt[key]>s.time?'START':training.position[key]
        const index=names.indexOf(position)
        f.draw(index===1&&names.length===3?'cmCentre':'cmToggle',put(x,y,0,index===names.length-1?Math.PI:0),1,0,false)
      }
      continue
    }
    // Main bus switches show a fuel cell taken off the line.
    const down=id?.startsWith('FC')?!w.stacks[+id.slice(-1)-1]||postSM:state==='d'
    f.draw(id&&down?'cmToggle':mesh,put(x,y,0,down?Math.PI:0),1,0,false)
  }
  for(const {x,y,angle} of desk.knobs)f.draw('cmKnob',put(x,y,0,-angle*DEG),1,0,false)
  for(const kind of needles){
    const {x,y,r:radius}=dialAt[kind],size=radius/25
    f.draw('cmNeedle',put(x,y,.001,-bearing(kind,r.dials[kind])*DEG).scale(V(size,size,1)),1,0,false)
  }
  for(const [kind,at] of Object.entries(tapeAt)){
    const [left,right]=r.pointers[kind]??steady[kind]
    for(const k of [-1,1]){
      const value=clamp(k<0?left:right)*r.powered
      f.draw('cmPointer',put(at.x+k*at.w*.4,at.y+at.h*scaleSpan*(value-.5),.001,k<0?0:Math.PI),1,0,false)
    }
  }
  // Steering input and its target, either side of the commander's ball.
  const [first]=desk.fdai
  for(const [k,value] of [[-1,s.trim],[1,s.trimTarget]])f.draw('cmPointer',put(first.x+k*68,first.y+value*2.2,.031,k<0?0:Math.PI).scale(V(1.5,1.5,1)),1,0,false)
  for(const id of r.lamps){
    const v=lampAt.get(id)
    if(v)f.draw('lens',put(v.x,v.y,!v.round&&v.h>14?capHeight:0).scale(V(v.w/1000,v.h/1000,1)),lensSize(v),lensColour[v.colour],false,lensSpot(v))
  }
  // Figures are placed on the handbook drawing, in its own pixels.
  function digit(panel:number,u:number,v:number,code:number,size=.75){
    const [x,y]=desk.place(panel,u,v)
    f.draw('dskyDigit',put(x,y,.001).scale(V(size,size,1)),r.powered,code,false)
  }
  const figures=(panel:number,places:number[],v:number,n:number,size?:number)=>
    places.forEach((u,i)=>digit(panel,u,v,Math.floor(n/10**(places.length-1-i))%10,size))
  if(s.cabin){
    const {ems}=s.cabin
    if(s.cabin.control.position[cm.ems]!=='BACKUP / VHF RNG'){
      digit(1,1449,679,ems<0?10:11,.79)
      figures(1,[1465,1481,1497,1513,1532],679,Math.round(Math.abs(ems)*10),.79)
      digit(1,1522.5,686,12,.28)
    }
    const panel=readDisplay(s.cabin.flight.computer)
    const row=(at:number[],v:number,text:string)=>{
      for(let i=0;i<at.length;i++){
        const ch=text[i]
        if(ch&&ch!==' ')digit(2,at[i],v,ch==='−'?10:ch==='+'?11:Number(ch))
      }
    }
    row([1883,1897],743,panel.program)
    if(!panel.hidden){
      row([1835,1849],775,panel.verb)
      row([1883,1897],775,panel.noun)
    }
    panel.registers.forEach((v,i)=>row([1830,1843,1856.5,1870,1883.5,1897],799+26*i,v))
    if(r.powered){
      const cells=['UPLINK ACTY','TEMP','NO ATT','GIMBAL LOCK','STBY','PROG','KEY REL','RESTART','OPR ERR','TRACKER']
      for(const name of panel.lights){
        const i=cells.indexOf(name),active=name==='COMP ACTY'
        if(i<0&&!active)continue
        const [x,y]=desk.place(2,active?1841:1730+i%2*41.5,active?735:729+Math.floor(i/2)*20.9)
        const width=active?23:28,height=active?12:13
        f.draw('lens',put(x,y).scale(V(width/1000,height/1000,1)),width*64+height,active?4:i%2?2:3,false,
          (Math.round(x)+panelEdge[0])*1024+Math.round(y)+panelEdge[1])
      }
    }
  }else figures(2,[1883,1897],743,r.program)
  if(!s.cabin&&r.display!=='blank'){
    figures(2,[1835,1849],775,6);figures(2,[1883,1897],775,r.display==='boost'?62:43)
    // Boost: speed and altitude rate in ft/s, altitude in tenths of a nautical mile. Position: latitude and longitude in hundredths of a degree.
    const registers=r.display==='boost'?[r.velocity/.3048,r.vertical/.3048,r.height/185.2]:[splashFix.lat*100,splashFix.lon*100,r.height/185.2]
    registers.forEach((value,j)=>{
      const v=799+26*j
      digit(2,1830,v,value<0?10:11)
      figures(2,[1843,1856.5,1870,1883.5,1897],v,clamp(Math.round(Math.abs(value)),0,99999))
    })
  }
  const clock=Math.floor(Math.max(0,s.time)),minutes=Math.floor(clock/60)
  figures(2,[2303,2317,2331],511,Math.floor(minutes/60),.8);figures(2,[2352,2366],511,minutes%60,.8);figures(2,[2387,2401],511,clock%60,.8)
  // This timer started itself at liftoff.
  figures(1,[1551,1563],797,minutes%60,.65);figures(1,[1578,1590],797,clock%60,.65)
  if(!postSM)for(const v of [768,792])figures(3,[233,242,251],v,Math.min(999,Math.round(r.sps*100)),.42)
  if(between(s.phase,'park','link')){
    // Collins fitted the sight in Earth orbit (debrief 4.8). Its mark shows
    // only to an eye close to the line through the glass.
    const [x,y,z]=geometry.sightEye,glass=child(m,x,y+geometry.sightRange,z)
    f.draw('coas',glass,1,0,false)
    if(atSight(s)>.97)f.draw('coasReticle',glass,1,0,false)
  }
  if(!crew)return
  const door=child(m,0,1.125,1.521,-28.8*DEG)
  f.draw('hatchFrame',door,1,0,false)
  const open=boarding&&s.time<hatchClose
  f.ports=cabinPorts(s.time,!!open)
  f.draw('hatchDoor',open?child(door,-.445,0,.061,0,hatchSwing).multiply(M(.445,0,-.061)):door,1,0,false)
  boarding?.crew.inside(f,s,m,V(0,1,1.2).applyMatrix4(m))
  coastCrew.update(s,f.clock)
  // The forward hatch, in its ring or stowed while the tunnel is open.
  f.draw('cabinHatch',child(m,...coastCrew.hatchOffset().toArray()),1,0,false)
  const seatOf=(role:Seat)=>coastCrew.roles.indexOf(role)
  wardrobe.update(s,f.clock,f.cam,m,crew,role=>coastCrew.away(seatOf(role)),role=>lineFrom(m,seatOf(role)))
  for(const role of [0,1,2] as const)if(wardrobe.men[role].helmet==='bag')f.draw('helmetBag',bagAt(m,role),1,0,false)
  for(const i of [0,1,2]){
    const role=coastCrew.roles[i]
    const headrest=headrestPads(s.time,wardrobe.men[role].clothing)
    if(headrest)f.draw('headrestPad',child(m,seats[i],0,0),1,0,false)
    // Through the tunnel in Eagle (cabinActivity.ts): he left by moving there, and
    // his straps lie slack on the empty couch.
    if(coastCrew.away(i)){
      const empty=child(m,seats[i],0,0)
      f.draw('harness',empty.clone().premultiply(child(empty,0,couchTop,0).scale(V(1,looseStrap,1)).multiply(empty.clone().invert())),1,0,false)
      continue
    }
    const clothing=wardrobe.men[role].clothing
    const entry=boarding?seated(role,s.phase,s.time,boarding.waited):1
    if(!entry)continue
    const seat=climbIn(child(m,seats[i],0,0),seats[i],entry)
    const light=clothing==='coveralls'
    // Take up the slack over the much thinner flight clothing.
    const belt=light?child(seat,0,.086,0).scale(V(.871,.861,1)):seat.clone() // a copy: the slack straps must not move the man
    const held=coastCrew.belts(i),drift=coastCrew.drift(i)
    // Undone straps settle on the couch.
    if(held<1)belt.premultiply(child(seat,0,couchTop*(1-held),0).scale(V(1,mix(looseStrap,1,held),1)).multiply(seat.clone().invert()))
    if(entry===1)f.draw('harness',belt,1,0,false)
    crew[role].render(f,seat,{
      direct:coastCrew.direct(i),seated:true,headrest,drift,centerSeat:i===1,clothing,clipMic:role===2,
      variant:coastCrew.variant(i),step:0,move:0,eva:false,phase:role*2.3
    })
    // A suited man in his couch is on the cabin's suit circuit: supply and return hoses
    // and the communication cable (Flight Journal, launch). Fixed shapes, no arm movement.
    const rig=crew[role].skeleton
    if(clothing!=='coveralls'&&entry===1&&!drift&&rig){
      const anchor=lineFrom(m,i),floor=V(0,lineFloor,0).applyMatrix4(m).y
      for(const port of cabinGas(role===2))drawHose(f,chestLine(rig,port,anchor,hoseSlack,floor))
      drawHose(f,chestLine(rig,ports.electrical,anchor.clone().add(V(0,0,commOffset).transformDirection(m)),hoseSlack,floor),commRadius)
    }
  }
}

// On the way home the line to the Moon passes almost straight below the couch and
// on to the left window. Down there the top of the picture is the side the view
// goes on to, not the front of the cabin, or the picture turns over.
const overFeet=V(-.97,.23,0),nearFeet=[.55,.9] as const // the second: share of straight down
const sightField=.44 // half the view angle at the docking sight, in radians
export function cabinView(f:Frame,s:State,crew:CrewMember[],aspect:number,yaw:number,pitch:number,zoom:number,shake:boolean,boarding?:Boarding,
  /** Moves the camera away from the seat before the crew are drawn: their heads and visors are made for it. */
  away?:()=>void){
  f.air=0; f.mode=6; f.light=0
  f.sun.set(.15,-.61,.77).normalize()
  f.shadowAt.set(0,1,0);f.shadowWidth=3.5;f.shadowDepth=6
  const cam=f.cam,clock=f.clock
  const vibration=shake?.0016*clamp(s.telemetry.thrust/3e7)+.00091*clamp(s.telemetry.q/38000):0
  cam.eye.set(-.61+vibration*Math.sin(clock*68),.861+.0026*Math.sin(2.2*clock),.713+vibration*Math.cos(clock*79))
  cam.vertical.set(0,0,1)
  const opening=smooth(-6,4,s.time)
  const glance=opening*(1-smooth(ESCAPE+6,ESCAPE+55,s.time))
  const idle=-.702+.241*opening+.224*glance
  const sight=atSight(s)
  // Look straight along Columbia's long axis through the sight.
  cam.eye.lerp(V(...geometry.sightEye as [number,number,number]),sight)
  const direction=V(0,1,0).applyMatrix4(X(clamp(idle*(1-sight)+pitch,-1.51,1.43))).applyMatrix4(Z(clamp((-.218+.066*glance)*(1-sight)+yaw,-2.38,2.38)))
  const transfer=s.phase==='outward'||s.phase==='inward'
  const lean=transfer?smooth(.77,.965,-direction.x):0
  if(lean){
    // Move the head toward the left window centre as the wearer
    // looks abeam. Side pane centre and depth are from models/ports.
    const seat=V(-1.002,.924,.675).addScaledVector(direction,-.356)
    cam.eye.lerp(seat,lean)
  }
  cam.target.copy(cam.eye).add(direction)
  if(s.phase==='inward'&&s.time<=fromMoon.end)cam.vertical.lerp(overFeet,smooth(...nearFeet,-direction.z)).normalize()
  const fit=mix(Math.max(1,Math.min(1.56,.85/aspect)),Math.max(1,1/aspect),lean)
  cam.fov=2*Math.atan(Math.tan(mix(.506+.091*opening+.067*glance,sightField,sight))*clamp(zoom,...lensRange)*fit)/DEG
  if(s.cabin&&s.cabin.stage!=='done')aimCabin(cam,s.cabin,clock,aspect,yaw,pitch,zoom)
  cam.near=.012
  cam.build(aspect)
  away?.()
  drawCabin(f,s,M(),crew,boarding)
}

export function inCabin(s:State,mode:number){
  return (s.phase==='hatch'&&mode===0)||
    (mode===2&&(between(s.phase,'hatch','undock')||between(s.phase,'dock','splash')))
}
