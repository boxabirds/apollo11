import {cmJets} from '../data/cmJets.ts'
import {DEG} from './math.ts'

// Report table A-I at EI, with CM axes converted to the model frame.
const cg=[-.2*.0254,40.5*.0254-.321,-5.9*.0254]
export const cmInertia=[5463,6253,4994].map(v=>v*1.355817948) as [number,number,number]
export const cmThrust=93.3*4.448221615
export const jetFlow=.341*.45359237
export const minimumOn=1.5/93.3
export const cmPorts=cmJets.map(j=>{
  const [x,y,z]=j.exit.map((q,i)=>q-cg[i])
  const [u,v,w]=j.axis // exhaust direction. F on the body is opposite
  const torque=[v*z-w*y,w*x-u*z,u*y-v*x].map(q=>q*cmThrust) as [number,number,number]
  return {...j,torque,acceleration:torque.map((q,i)=>q/(cmInertia[i]*DEG))}
})
export const rollPlus=cmPorts[0].acceleration[1],rollMinus=cmPorts[1].acceleration[1]
export const dumps=cmPorts.filter(port=>port.id%10!==3) // AOH 2.5.6.3. +P off

// One active system at EI. Time stamps in mission seconds keep the
// visual record independent of time warps and deterministic after saves.
export function initFirings(){
  return {start:-2,first:0,second:0,stop:0,sign:1,brake:1,manual:false,starts:Array<number>(6).fill(-100),ends:Array<number>(6).fill(-100),
    on:Array<number>(6).fill(0),counts:Array<number>(6).fill(0),damper:0}
}
type Control=ReturnType<typeof initFirings>
function record(c:Control,index:number,time:number,seconds:number){
  if(seconds<=0)return
  if(c.ends[index]+1e-7<time){
    c.counts[index]++
    c.starts[index]=time
  }
  c.ends[index]=time+seconds
  c.on[index]+=seconds
}

// R-577 §3.4.8, figures 3.4.34–37, constants in table 3.4-III.
// The two-second roll DAP predicts thrust, drift and braking intervals.
// It assumes dual-ring acceleration for the first firing, single-ring
// for the second. The vehicle below actually responds to the active
// ring and port. This distinction governs its convergence.
export const rollCycle=2
const dual=9.1,single=4.55,cap=20
const cosTrim=Math.cos(20*DEG)
const centis=(t:number)=>t<.03?0:t>1.97?2:Math.round(t*100)*.01
export function planRoll(c:Control,error:number,rate:number,time:number){
  c.start=time;c.first=0;c.second=c.stop=rollCycle
  let x=error*cosTrim,v=rate
  // Reflect the left half plane across the origin. The buffer follows
  // a signed stopping-distance parabola, not just the sign of error.
  const stop=Math.sign(v)*(v*v/(2*single)-2)
  if(stop-x>=2){c.sign=-1;x=-x;v=-v}
  else if(stop>=x-2){
    if(Math.abs(v)<=2)return
    c.sign=-Math.sign(v);c.first=centis(Math.abs(v)/single)
    return
  }else c.sign=1
  if(Math.abs(v)<2&&x-4-v*rollCycle<0)return
  const direction=c.sign
  const intercept=x+v*v/(2*dual)
  const commanded=.25*(intercept-2)
  const drift=commanded>=cap?cap:Math.max(v,commanded)
  let thrust=(drift-v)/dual
  if(thrust<0){c.sign=-c.sign;thrust=-thrust}
  const brake=Math.abs(drift)/single
  const coast=Math.abs(drift)<1e-8?4:Math.max(0,(2*x-thrust*(v+drift)-brake*drift)/(2*drift))
  c.brake=-Math.sign(drift)*direction
  c.first=centis(thrust)
  c.second=centis(c.first+centis(coast))
  c.stop=centis(c.second+centis(brake))
}

// Integrate the overlap of a physics step with the two valve windows.
// A centisecond cut can fall between two 60 Hz samples. Split there,
// conserving impulse and the angular distance covered while coasting.
export function rollChannel(c:Control,rate:number,error:number,dt:number,time:number,limit:number,manual=false){
  if(manual){
    // Hand commands can take effect before the next guidance cycle.
    if(!c.manual||time>=c.start+.1-1e-8){
      c.start=time;c.first=0;c.second=c.stop=rollCycle
      const wanted=4*error-3.5*rate
      c.sign=Math.sign(wanted)
      if(Math.abs(wanted)>.25)c.first=Math.max(minimumOn,Math.min(.1,.1*Math.abs(wanted/(wanted>0?rollPlus:rollMinus))))
    }
  }else if(c.manual||time>=c.start+rollCycle-1e-8)planRoll(c,error,rate,time)
  c.manual=manual
  let t=Math.max(0,time-c.start),used=0,angle=0
  const end=t+dt
  while(t<end-1e-10){
    const sign=t<c.first?c.sign:t>=c.second&&t<c.stop?c.brake:0
    const next=Math.min(end,t<c.first?c.first:t<c.second?c.second:t<c.stop?c.stop:end)
    const a=sign>0?rollPlus:rollMinus
    const span=next-t
    const width=sign===0?0:Math.max(0,Math.min(span,limit-used,(cap*sign-rate)/a))
    record(c,sign>0?0:1,c.start+t,width)
    angle+=rate*span+a*width*(span-.5*width)
    rate+=width*a;used+=width;t=next
  }
  return {rate,angle:angle/cosTrim,used}
}

// The entry model prescribes aerodynamic trim. It cannot resolve the
// pitch and yaw oscillations. Apportion the fitted stability-control duty
// as alternate impulse-balanced corrections in each axis, for display.
// The equivalent time is accounted for once by the caller.
export function distributeDamping(c:Control,seconds:number,time:number){
  c.damper+=seconds
  const count=c.counts[2]+c.counts[3]+c.counts[4]+c.counts[5]
  const index=2+count%4
  const axis=index<4?0:2
  const a=Math.abs(cmPorts[index].torque[axis]),b=Math.abs(cmPorts[index^1].torque[axis])
  const width=.24*b/(a+b)
  if(c.damper<width)return
  record(c,index,time,width)
  c.damper-=width
}
