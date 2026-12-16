import {MOON_G} from './dynamics.ts'
import {verticalSpeedFor} from './eagle.ts'
import {annuli,cumulative,dustAngle,erosionRate,nozzle,plumeRadius,sourceAt,transport,type Source} from './erosion.ts'
import {TAU,mix} from './math.ts'
import {bedFrame,traceTips,type Marks,type Prints} from './scuffs.ts'
import type {State} from './state.ts'

// Compact impulses in the common survey frame. No camera, renderer time,
// display rate or random seed enters a flight's cumulative soil budget.
export type Pulse=[x:number,z:number,range:number,normal:number,kg:number,when:number,span:number]
export type Scour=Marks&{pulses:Pulse[],elapsed:number}
export type BedView=Prints&{history:Scour,at:number}
export const pulseLimit=384

// Same rotation as the visible nozzle before contact. Its axis is local
// −Y, independent of the final yaw about that axis. Curvature matters for
// off-centre touchdowns. Evaluate before the orbit switches datum.
export function jetAtBed(s:State,frame=bedFrame(s)){
  const {x,y,z,align}=frame,axis=align(0,-1,0)
  return sourceAt({x:x-nozzle*axis.x,y:y-nozzle*axis.y,z:z-nozzle*axis.z},axis,s.telemetry.thrust,s.age)
}

function combine(a:Pulse,b:Pulse):Pulse{
  const kg=a[4]+b[4],t=b[4]/kg
  return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t),
    kg,mix(a[5],b[5],t),a[6]+b[6]]
}

// When a long hover fills the history, consolidate the most nearly
// interchangeable neighbouring impulses. Retain the mass and its first
// moments exactly. Leave the recent, still airborne tail intact.
function condense(pulses:Pulse[]){
  let best=Infinity,pair=0
  for(let i=0;i<pulses.length-12;i++){
    const a=pulses[i],b=pulses[i+1]
    const dx=a[0]-b[0],dz=a[1]-b[1],dh=a[2]-b[2],dn=(a[3]-b[3])/12000
    const cost=a[4]*b[4]/(a[4]+b[4])*(.002+dx*dx+dz*dz+.16*dh*dh+dn*dn)
    if(cost<best){best=cost;pair=i}
  }
  pulses.splice(pair,2,combine(pulses[pair],pulses[pair+1]))
}

export function recordPlume(h:Scour,q:Source|undefined,dt:number){
  if(!q||!(dt>0&&q.mass>0))return
  const pulses=h.pulses,last=pulses.at(-1)
  const pulse:Pulse=[q.x,q.z,q.height,q.normal,q.mass*dt,h.elapsed-dt*.5,dt]
  if(last&&last[6]+dt<.501&&h.elapsed-last[5]<.55&&
    Math.hypot(last[0]-q.x,last[1]-q.z)<.099*q.radius&&Math.abs(last[2]-q.height)<.34){
    // Replace rather than mutate. The map cache keys sealed rows by identity.
    pulses[pulses.length-1]=combine(last,pulse)
  }else{
    pulses.push(pulse)
    if(pulses.length>pulseLimit)condense(pulses)
  }
}

// Earlier saves did not record a ground track. Approximate just the
// missing approach as a vertical guided descent over the saved position.
// No synthetic history is added to flights with a measured track.
function previous(d:State['descent'],at:number):Scour{
  const pulses:Pulse[]=[]
  let when=at
  for(let h=Math.max(0,d.h);h<36.576;h+=.5){
    const mid=h+.25,dt=-.5/verticalSpeedFor(mid)
    const kg=erosionRate(nozzle+mid,12000)*dt
    if(kg>0)pulses.push([d.x,d.z,mid+nozzle,12000,kg,when-dt*.5,dt])
    when-=dt
  }
  return {pulses:pulses.reverse(),elapsed:at}
}
export function sweepBed(s:State,dt:number){
  if(!(dt>0))return
  const d=s.descent
  if(d.scour===undefined)d.scour=previous(d,s.age-dt)
  const track=d.scour??={pulses:[],elapsed:0}
  track.elapsed=s.age
  const body=bedFrame(s)
  recordPlume(track,jetAtBed(s,body),dt)
  traceTips(s,track,body)
}
const earlier=new WeakMap<State['descent'],Scour>()
export function bedView(s:State,elapsed:number):BedView|undefined{
  const d=s.descent
  let history=d.scour
  if(history===undefined){
    history=earlier.get(d)??previous(d,s.phase==='final'?s.age:0)
    earlier.set(d,history)
  }
  if(!history?.pulses.length)return
  const since=s.phase==='final'?0:s.phase==='landed'?Math.max(s.age,elapsed,s.time-(s.stats.touchdown||s.time)):settlingTime
  return {history,at:history.elapsed+Math.min(settlingTime,since)}
}

// The visible sheet has an initially uniform distribution from zero
// vertical velocity up to v tan(2.6°). On a tangent bed, a particle at
// speed v lands uniformly in [0,2 v² tan(2.6°)/g] from its release point.
// At observation time t only the part inside v*t has returned. The
// longest possible local settling time is attained where both limits meet.
export const radialBins=640,radialRange=112,ringWidth=radialRange/radialBins
const rangePerV2=2*Math.tan(dustAngle)/MOON_G
export const settlingTime=Math.sqrt(radialRange*rangePerV2)
const captured=cumulative(3)
export const newProfile=()=>new Float32Array(2*radialBins)

// Integrate a uniform release within each finite source shell against
// the uniform ballistic range. Their convolution has a trapezoidal rate
// and a piecewise quadratic CDF. Add four quadratic starts per speed,
// then evaluate once along the radius. No per-frame particle storage.
export function returnProfile(pulse:Pulse,age:number,out=newProfile()){
  const [,,height,normal,kg]=pulse,radius=plumeRadius(height)
  const sizes=transport(height,normal,kg)
  if(!sizes)throw Error('Empty sieve in recorded lunar dust source')
  const curve=new Float64Array((radialBins+1)*3)
  function ramp(x:number,w:number){
    const i=Math.ceil(x/ringWidth)*3
    if(i>=curve.length)return
    curve[i]+=w
    curve[i+1]-=2*w*x
    curve[i+2]+=w*x*x
  }
  let aloft=0
  for(const {start,end,weight,speed} of annuli){
    const a=start*radius,b=end*radius
    for(const size of sizes){
      if(!size.fraction)continue
      const v=size.v*speed,max=rangePerV2*v*v,range=Math.min(max,Math.max(0,age)*v)
      const mass=kg*weight*size.fraction/captured
      aloft+=mass*(1-range/max)
      if(range<=0||a>=radialRange)continue
      const w=.5*mass/((b-a)*max)
      ramp(a,w);ramp(a+range,-w);ramp(b,-w);ramp(b+range,w)
    }
  }
  // The first annulus starts exactly on the axis. Its initial quadratic
  // coefficient already contributes at the first non-zero radius.
  let a=curve[0],b=curve[1],c=curve[2],eroded=0,landed=0
  for(let i=1;i<=radialBins;i++){
    const q=i*3,r=i*ringWidth,area=TAU*(r-ringWidth*.5)*ringWidth
    a+=curve[q];b+=curve[q+1];c+=curve[q+2]
    const moved=r>=radius*3?kg:kg*cumulative(r/radius)/captured
    const returned=Math.max(landed,Math.min(kg-aloft,(a*r+b)*r+c))
    out[2*i-2]=(moved-eroded)/area
    out[2*i-1]=(returned-landed)/area
    eroded=moved;landed=returned
    if(r>=radius*3&&returned>=kg*(1-1e-12)){
      out.fill(0,2*i)
      break
    }
  }
  return {out,eroded,landed,aloft:Math.min(kg,aloft),far:Math.max(0,kg-aloft-landed)}
}
