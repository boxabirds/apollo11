import {lensRange} from './lensLimits.ts'
import type {Matrix4} from 'three'
import {Frame, M, V, X, Z, child} from '../gpu/geometry.ts'
import {DEG, clamp, mix, smooth, smoother} from '../flight/math.ts'
import {EARTH, MOON, speed} from '../flight/dynamics.ts'
import {GET, LB, SPS} from '../flight/transfer.ts'
import {entryPropellant} from '../flight/entry.ts'
import {recoveryAir} from '../flight/entryMotion.ts'
import {between, isMoon, type State} from '../flight/state.ts'
import {smRcs,turnEnd} from '../flight/docking.ts'
import {cabinSeats,columbiaClothes, type Seat} from '../flight/clothing.ts'
import {ESCAPE} from '../flight/saturn.ts'
import {boostPose} from './discard.ts'
import {coastRoll} from './coastAttitude.ts'
import geometry from '../data/spacecraft.json'
import type {CrewMember} from './astronaut.ts'
import layout from '../../models/console-layout.json' with {type:'json'}

// All dimensions in this table are in mm on the face of the console.
// Group consecutive instances by fitting to avoid a draw per switch.
const selectors=layout.switches.flatMap(([x,y,dx,names,kind])=>{
  const row=String(names).split('|')
  return row.map((name,i)=>({
    x:(+x+(i+.5-row.length*.5)*(+dx))*.001, y:+y*.001,
    mesh:({guard:'guard',knob:'selector',switch:'toggle'} as Record<string,string>)[kind],
    name
  }))
}).sort((a,b)=>a.mesh.localeCompare(b.mesh))
const warnings=layout.annunciators.flatMap(([x,y,names])=>String(names).split('|').map((name,i)=>({
  x:(+x+(i-2.5)*63)*.001, y:(+y+8)*.001,name
})))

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
  const meters:Record<string,number[]>={
    SPS:afterSeparation?[0,0]:[s.sps/SPS.load,s.sps/SPS.load],
    RATE:[.5+s.trim/30,.5+s.trimTarget/30],
    RCS:[remaining,remaining],
    CABIN:[pressure,.51],
    'H₂':afterSeparation?[0,0]:[w.hydrogen/(54.1*LB),w.hydrogen/(54.1*LB)],
    'O₂':afterSeparation?[0,0]:[w.oxygen/(615*LB),w.oxygen/(615*LB)],
    'DC AMPS':[w.amps/200,w.amps/200],
    'DC VOLTS':[volts/40,volts/40]
  }
  const warnings=new Set<string>()
  if(!afterSeparation&&w.stacks.some(v=>!v))warnings.add('FUEL CELL')
  if(w.main<25.5){warnings.add('MAIN A');warnings.add('MAIN B')}
  if(!afterSeparation&&w.oxygen<.08*615*LB)warnings.add('OXYGEN')
  if(s.heat.bank>100)warnings.add('GIMBAL')
  if(s.smRcs<rcsWarning)warnings.add('SM RCS')
  // Display 62 (inertial speed, altitude rate, altitude) is the boost monitor, so the data rows
  // stay blank in coast, in entry and before launch. The crew read their splash fix from the display on the drogues.
  const display=between(p,'sic','sivb')||p==='tli'?'boost':p==='drogue'||p==='mains'?'position':'blank'
  // The coasts are a slow roll about the long axis (0.3 deg/s, mission report p. 32), which the ball shows as roll.
  const roll=p==='outward'||p==='inward'?-coastRoll(s,s.time):0
  return {program,display,velocity,vertical:o.u,height,pitch,roll,meters,powered,warnings}
}

// Armstrong read 13.30 and 169.15 west from the display at 195:12:53 (Flight Journal, day 9).
const splashFix={lat:13.30,lon:-169.15}
// Lens centres of the two master alarm lamps on the panel (m), and the stretch that fills the lens with the annunciator strip.
const lensTop=.0115 // height of the lens box above the panel face in models/cabin.mjs
const masterAlarm=[[-.928,-.172],[.928,-.136]],lampWidth=1.5,lampHeight=3
const seats=[-.61,0,.61]
/** How far the pilot has leaned up to the docking sight: during the last of
 * the turn toward Eagle, for the whole lunar docking, and until the latches. */
export function atSight(s:State){
  const p=s.phase
  return p==='dock'?1:p==='transpose'?smoother(turnEnd-50,turnEnd-8,s.age):
    p==='extract'||p==='link'?smoother(45,.3,s.age):0
}
export function drawCabin(f:Frame,s:State,m:Matrix4,crew?:CrewMember[]){
  const r=panelReadings(s),w=s.power
  const postSM=s.time>=GET.sm
  f.params.set([r.pitch*DEG,r.velocity,r.height,s.time,
      r.powered,Number(w.cabinLight)*r.powered,w.stacks.filter(Boolean).length,Number(postSM)],120)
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
  for(const [x,y] of layout.fdai)f.draw('flightBall',child(b,x/1000,y/1000,0),1,r.pitch*DEG,false,r.roll)
  for(const {name,mesh,x,y} of selectors){
    let setting= !['START','STOP','TEST','ABORT','SXT','SPS','VENT','PURGE','FREE','DIRECT','MAN','OPT','DIR'].includes(name)
    if(name.startsWith('FC '))setting=!postSM&&w.stacks[+name.slice(-1)-1]
    if(name==='CMC'||name==='IMU')setting=!!r.powered
    if(name==='LAMP'||name==='FLOOD')setting=w.cabinLight
    if(name==='LV'||name==='TVC')setting=between(s.phase,'arm','separate')
    if(name==='SPS')setting=between(s.phase,'capture','depart')
    const rotation=mesh==='selector'?(setting?(.497+Math.sin(x*93)*.912):-2.28):setting?0:Math.PI
    f.draw(mesh,child(b,x,y,0,0,0,rotation),1,0,false)
  }
  for(const [x,y,width,title] of layout.meters) {
    const data=r.meters[title]
    for(const i of [0,1]){
      const offset=(i?1:-1)*.211*(+width)
      f.draw('meterNeedle',child(b,(+x+offset)/1000,+y/1000+.078*(clamp(data[i])*r.powered-.5),0),1,0,false)
    }
  }
  for(const {x,y,name} of warnings)f.draw('warningLight',child(b,x,y,0),1,r.powered*Number(r.warnings.has(name)),false)
  // Master alarm glows with any caution lamp. The abort lens stays dark: no abort is flown.
  for(const [x,y] of masterAlarm)f.draw('warningLight',child(b,x,y,lensTop).scale(V(lampWidth,lampHeight,1)),1,r.powered*Number(r.warnings.size>0),false)
  const dsky=child(b,-.337,.092,0)
  function digit(u:number,v:number,code:number){
    f.draw('dskyDigit',child(dsky,u/1000,v/1000,.003),r.powered,code,false)
  }
  function pair(u:number,v:number,n:number) {
    digit(u-7,v,Math.floor(n/10)%10)
    digit(u+7,v,n%10)
  }
  pair(59,85,r.program)
  if(r.display!=='blank'){
    pair(5,54,6); pair(59,54,r.display==='boost'?62:43)
    // Boost: speed and altitude rate in ft/s, altitude in tenths of a nautical mile. Position: latitude and longitude in hundredths of a degree.
    const registers=r.display==='boost'?[r.velocity/.3048,r.vertical/.3048,r.height/185.2]:[splashFix.lat*100,splashFix.lon*100,r.height/185.2]
    registers.forEach((value,j)=>{
      const v=34-22*j
      const n=clamp(Math.round(Math.abs(value)),0,99999)
      digit(-7,v,value<0?10:11)
      for(let i=0;i<5;i++)digit(7+14*i,v,Math.floor(n/10**(4-i))%10)
    })
  }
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
  f.draw('hatchDoor',door,1,0,false)
  const {solo,pilot}=cabinSeats(s)
  const assignment:readonly Seat[]=pilot?[2,1,0]:[0,1,2]
  for(const i of [0,1,2]){
    const role=assignment[i]
    if(solo&&role!==2)continue
    const clothing=columbiaClothes(s.time,role)
    const seat=child(m,seats[i],0,0)
    const light=clothing==='coveralls'
    // Take up the slack over the much thinner flight clothing.
    const belt=light?child(seat,0,.086,0).scale(V(.871,.861,1)):seat
    f.draw('harness',belt,1,0,false)
    crew[role].render(f,seat,{
      direct:i===0,seated:true,centerSeat:i===1,clothing,clipMic:role===2,
      variant:[.453,.088,.61][role],step:0,move:0,eva:false,phase:role*2.3
    })
  }
}

const sightField=.44 // half the view angle at the docking sight, in radians
export function cabinView(f:Frame,s:State,crew:CrewMember[],aspect:number,yaw:number,pitch:number,zoom:number,shake:boolean){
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
  const fit=mix(Math.max(1,Math.min(1.56,.85/aspect)),Math.max(1,1/aspect),lean)
  cam.fov=2*Math.atan(Math.tan(mix(.506+.091*opening+.067*glance,sightField,sight))*clamp(zoom,...lensRange)*fit)/DEG
  cam.near=.012
  cam.build(aspect)
  drawCabin(f,s,M(),crew)
}

export function inCabin(s:State,mode:number){
  return (s.phase==='hatch'&&mode===0)||
    (mode===2&&(between(s.phase,'hatch','undock')||between(s.phase,'dock','splash')))
}
