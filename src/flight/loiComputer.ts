// Comanche 055, P40. The memory map, units, gimbal commands and sensor
// approximations are documented in docs/audit/guidance-computer.md.
import {bank,put} from '../agc/erasable.ts'
import {advanceComputer,enter,processor,startComputer,type Computer} from '../agc/computer.ts'
import {type Orbit} from './dynamics.ts'
import {lunarCoast,siteDatum} from './lunarGravity.ts'
import {GET,LM} from './transfer.ts'
import {DEG,G0} from './math.ts'
import {type Burn,powerStep} from './guidance.ts'

const signed=(n:number)=>n>16383?n-32767:n
const impulse=.0585 // m/s per PIPA pulse, SERVICER207, KPIP1
const stroke=85.41/3600 // degrees per TVC pulse
export const engineOn=(c:Computer)=>!!(c.core.channels[0o11]&0o10000)
export const programAlarm=(c:Computer)=>c.core.ram[0o375].toString(8).padStart(5,'0')

type Vector=[number,number,number]
export interface Insertion{
  computer:Computer
  nominal:Vector
  pitch:number
  yaw:number
  pitchWord:number
  yawWord:number
  pulses:Vector
  velocity:Vector
  basis:number[]
}

function vector(o:Orbit,base:number,velocity:boolean){
  const d=o.theta-base
  const radial=velocity?o.u/100:o.r,forward=velocity?o.v/100:0
  return [-Math.sin(d)*radial-Math.cos(d)*forward,0,Math.cos(d)*radial-Math.sin(d)*forward]
}

// Components in an inertial frame with X retrograde at ignition, Z up.
// The propulsive increment excludes lunar gravity, as an accelerometer does.
// The orbit solver carries speed in the instantaneous orbital plane.
// Yaw changes the direction of that plane by dV_normal / v. Transport
// the radial, forward and normal vectors for the three accelerometers.
// Keeping the normal fixed would add a spurious lateral speed at cutoff.
const frame=()=>[0,0,1, -1,0,0, 0,1,0]
function turn(b:number[],i:number,j:number,angle:number){
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let k=0;k<3;k++){
    const x=b[i+k],y=b[j+k]
    b[i+k]=x*c+y*s
    b[j+k]=y*c-x*s
  }
}
function addVelocity(v:Vector,b:number[],orbitAngle:number,speed:number,pitch:number,yaw:number,dv:number){
  const roll=dv*Math.sin(yaw)/speed
  const up=dv*Math.cos(yaw)*Math.sin(pitch),forward=dv*Math.cos(yaw)*Math.cos(pitch),cross=dv*Math.sin(yaw)
  turn(b,0,3,orbitAngle/2)
  turn(b,3,6,roll/2)
  for(let k=0;k<3;k++)v[k]+=up*b[k]+forward*b[k+3]+cross*b[k+6]
  turn(b,3,6,roll/2)
  turn(b,0,3,orbitAngle/2)
}
function plannedChange(at:Orbit,burn:Burn,mass:number){
  const o={...at},basis=frame(),change:Vector=[0,0,0],exhaust=burn.isp*G0
  let last=mass
  for(let t=0;t<burn.duration;t++){
    const dt=Math.min(1,burn.duration-t)
    const before=o.theta,speed=o.v,a=powerStep(o,burn,mass,t,dt)
    addVelocity(change,basis,o.theta-before,(speed+o.v)*.5,a.pitch*DEG,(burn.yaw??0)*DEG,exhaust*Math.log(last/a.mass))
    last=a.mass
  }
  return change
}
/** Restore a training start just after P30. Initialise the AGC's erasable
 * registers, including both copies of the navigation solution. No changes
 * are made to flight software. The real P40 computes the steering commands. */
export function insertion(at:Orbit,burn:Burn,mass:number,start:number,prepared:boolean):Insertion{
  const c=startComputer('cm'),r=c.core.ram
  const nominal=plannedChange(at,burn,mass),dv=Math.hypot(...nominal)
  // Allow for the preceding crew keypresses when preparing the Medium job.
  const now=start-(prepared?5.4:0)
  const initial={...at}
  lunarCoast(initial,GET.loi,now,4)
  processor(c).input(0o30,0o37377) // IMU operating
  r[0o1320]&=~0o400 // IMODES30
  r[0o77]|=0o10000 // REFSMMAT valid
  r[0o76]|=0o200 // external delta V
  r[0o104]|=0o4000 // CSM vector is Moon-centred
  r[0o74]|=0o4000 // current body is Moon
  put(r,0o24,[now*100],28)
  put(r,0o1204,[now*100],28)
  for(const offset of [0o1554,0o1606]){
    put(r,bank(3,offset),vector(initial,at.theta,false),27)
    put(r,bank(3,offset+6),vector(initial,at.theta,true),5)
    put(r,bank(3,offset+12),[now*100],28)
  }
  // R30 subtracts the magnitude of RLS for a lunar height. This
  // reference is the landing site's radius used by the flight model.
  put(r,bank(4,0o1425),[0,0,siteDatum],27)
  put(r,bank(3,0o1735),[1,0,0,0,1,0,0,0,1],1)
  put(r,bank(7,0o1412),[GET.loi*100],28) // TIG
  put(r,bank(7,0o1631),vector(at,at.theta,false),29)
  put(r,bank(7,0o1637),vector(at,at.theta,true),7)
  const cross=nominal[1]/100,retro=Math.sqrt((dv/100)**2-cross**2)
  // Undo S40.1's finite burn turn to supply the impulsive target
  // expected at the P30 interface. FENG in Comanche is 20,500 lbf.
  const turn=.5*at.v/at.r*dv*mass/91188.544
  const angle=Math.atan2(nominal[2],nominal[0])-turn
  const x=retro*Math.cos(angle),z=retro*Math.sin(angle)
  put(r,bank(7,0o1645),[x,cross,z],7) // inertial impulse
  put(r,bank(7,0o1404),[-x,cross,-z],7) // local vertical impulse
  r[0o110]=Math.round(burn.thrust/(G0*burn.isp)*.01*2**11) // EMDOT
  put(r,bank(3,0o1767),[burn.thrust/100],23)
  r[bank(3,0o1773)]=Math.round(burn.thrust/1e4*32)
  r[bank(3,0o1774)]=Math.round(burn.thrust/1e4*128)
  r[bank(6,0o1413)]=4 // gimbal test command increment
  r[bank(6,0o1474)]=Math.round((mass-LM)/4)
  r[bank(6,0o1473)]=Math.round(LM/4)
  r[bank(6,0o1475)]=Math.round(mass/4)
  r[bank(6,0o1466)]=0o31102 // docked DAP
  r[bank(6,0o1467)]=0o01111
  if(prepared){
    enter(c,['VERB','3','7','ENTR','4','0','ENTR'])
    advanceComputer(c,1)
    enter(c,['ENTR']) // finish F 50 18
    advanceComputer(c,2)
  }
  return {computer:c,nominal,pitch:0,yaw:0,pitchWord:0,yawWord:0,
    pulses:[0,0,0],velocity:[0,0,0],basis:frame()}
}
export function steering(i:Insertion,dt:number){
  advanceComputer(i.computer,dt)
  // Command bursts replace the preceding count in these registers.
  // The gimbal actuator integrates them, retaining its angle between bursts.
  const r=i.computer.core.ram,p=signed(r[0o54]),y=signed(r[0o53])
  if(p!==i.pitchWord){i.pitchWord=p;i.pitch+=p*stroke}
  if(y!==i.yawWord){i.yawWord=y;i.yaw+=y*stroke}
}

export function accelerate(i:Insertion,dt:number,pitch:number,arc:number,speed:number,yaw:number,delta:number){
  const v=i.velocity,r=i.computer.core.ram
  addVelocity(v,i.basis,arc,speed,pitch*DEG,yaw*DEG,delta)
  for(let j=0;j<3;j++){
    const count=Math.round(v[j]/impulse)
    const change=count-i.pulses[j]
    if(change){
      r[0o37+j]=(r[0o37+j]+change+32767)%32767
      i.pulses[j]=count
    }
  }
  advanceComputer(i.computer,dt)
}
