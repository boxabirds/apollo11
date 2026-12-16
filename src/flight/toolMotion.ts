import {angle,clamp,mix,smooth} from './math.ts'
import {MOON_G} from './dynamics.ts'
import type {State} from './state.ts'
import type {Stride} from './steps.ts'

type Spring={q:number[],v:number[]}
export interface ToolMotion{
  x:number;z:number;yaw:number;heading:number
  vx:number;vz:number;turn:number
  quick:Spring
  slow:Spring
  /** The undamped drives of this step. A load lags behind them. */
  now?:number[]
}
const start=(drive:number[]):Spring=>({q:drive.slice(),v:drive.map(()=>0)})

// Step response of a critically damped spring with a piecewise-constant
// support. The two response times bracket light and awkward loads. Solving
// the common drives once per crew member avoids an oscillator per prop.
function advance({q,v}:Spring,drive:number[],dt:number,omega:number){
  const e=Math.exp(-omega*dt)
  for(let j=0;j<drive.length;j++){
    const a=q[j]-drive[j],b=v[j]+omega*a
    q[j]=drive[j]+(a+dt*b)*e
    v[j]=(v[j]-omega*dt*b)*e
  }
}

// The pair of feet, including choreographed placements during EASEP
// transport, determines support and swing. Work in the astronaut's
// frame. Unwrap heading so crossing north can't unwind a load by 360°.
export function advanceTool(g:Stride,dt:number){
  if(!(dt>0))return
  const {x,z,yaw}=g.previous,b=g.tool
  const co=Math.cos(yaw),si=Math.sin(yaw)
  const step=b?angle(yaw-b.yaw):0
  const heading=b?b.heading+step:yaw
  const f=1-Math.exp(-dt*15)
  const vx=b?mix(b.vx,clamp((x-b.x)/dt,-2.4,2.4),f):0
  const vz=b?mix(b.vz,clamp((z-b.z)/dt,-2.4,2.4),f):0
  const turn=b?mix(b.turn,clamp(step/dt,-4,4),f):0
  const ax=b?clamp((vx-b.vx)/dt,-3.2,3.2):0
  const az=b?clamp((vz-b.vz)/dt,-3.2,3.2):0
  const [right,left]=g.pads
  const air=(h:number)=>smooth(.002,.046,h)
  const l=air(left.sole.clearance),r=air(right.sole.clearance)
  const planned=!g.cadence&&!g.liftoff
  const weight=planned?Math.max(l,r):smooth(.01,1.04,g.cadence)
  const sway=planned?r-l:g.balance
  const rise=planned?.021*weight:
    .033*(g.load-.41)*weight+g.rise
  const stride=(right.sole.x-left.sole.x)*si+(right.sole.z-left.sole.z)*co
  const up=(g.vertical?.reaction??MOON_G)-MOON_G
  const drive=[sway,rise,weight*clamp(stride,-.68,.68),co*ax-si*az,up,co*az+si*ax,turn,heading]
  if(!b){
    g.tool={x,z,yaw,heading,vx,vz,turn,quick:start(drive),slow:start(drive),now:drive}
    return
  }
  b.x=x;b.z=z;b.yaw=yaw;b.heading=heading;b.vx=vx;b.vz=vz;b.turn=turn;b.now=drive
  advance(b.quick,drive,dt,20)
  advance(b.slow,drive,dt,8)
}
export function advanceTools(s:State,dt:number){
  const {feet,partnerFeet}=s.astronaut
  if(feet)advanceTool(feet,dt)
  if(partnerFeet)advanceTool(partnerFeet,dt)
}
