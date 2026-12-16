import {footprint} from './terrain.ts'
import { DEG, G0, TAU, clamp, mix, smooth } from './math.ts'
import { type Orbit, MOON, fly } from './dynamics.ts'
import {GET,LB,propagate,SPS,type VectorState} from './transfer.ts'
import {earthTarget,lunarTarget} from './transferFrame.ts'
import {magnitude,type XYZ} from './ephemeris.ts'
import {descend,descentProgram,DPS,dpsAuxiliary,P64,PDI,pitchTable,powerTable,SURFACE_V,throttleBand} from './eagle.ts'
import {reference,localDatum,lunarPerturbation,lunarCoast} from './lunarGravity.ts'
export {returnVector} from './transferFrame.ts'

export interface Burn { duration: number, startAngle: number, endAngle: number, thrust: number, isp: number, vertical: number, turnover?: number, auxiliary?: number, yaw?:number, epoch?:number, pad?:{pitch:number,bank:number} }
// APS is fixed to the cabin. Resolve its initial attitude from the four
// supporting footpads, relative to the local vertical at the flown site.
// Signs match the mounting order Rz(pitch) Rx(bank) in the scene.
export function launchAttitude(x:number,z:number){
  const bed=footprint(x,z)
  return {pitch:(Math.atan(bed.dx)+x/MOON.radius)/DEG,bank:(-Math.atan(bed.dz)-z/MOON.radius)/DEG}
}
export const leveling={start:0,end:6}
// An initially tipped fixed engine imparts lateral speed. Counter-steer
// gently before pitch-over. Integral of the quintic approach is 1/2,
// of u³(1−u)³ is 1/140. Their combination cancels the first-order drift
// velocity without a rate or acceleration step at either end.
export function padWeight(time:number){
  if(time>=leveling.end)return 0
  const u=clamp(time/leveling.end)
  return (1-u)**3*(1+3*u+6*u*u-70*u**3)
}
export const burnBank=(burn:Burn,time:number)=>burn.pad?burn.pad.bank*padWeight(time):0
export function burnPitch(burn: Burn, mid: number, trim=0) {
  const target=mix(burn.startAngle,burn.endAngle,clamp((mid-burn.vertical)/(burn.duration-burn.vertical)))
  // Report §5.6 describes a ten-second vertical clearance followed by
  // roughly 50 degrees of pitch. Approximate the finite attitude slew and
  // include it in the shooting solution as well as the flown thrust axis.
  const turn=burn.vertical>0?smooth(burn.vertical,burn.vertical+13,mid):1
  return mix(90,target+trim,turn)+(burn.pad?burn.pad.pitch*padWeight(mid):0)
}
// Integral of a throttle command rising from 13% to 40% over one
// second. Analytic integration keeps the impulse independent of how
// an input frame or a prediction step straddles the ramp.
function engineTime(t:number,turnover:number) {
  const ramp=t-turnover+.5
  return t*.13+.27*(ramp<=0?0:ramp<1?.5*ramp*ramp:ramp-.5)
}
export function powerStep(s: Orbit, burn: Burn, mass0: number, t: number, dt: number, trim=0) {
  const mid = t + .5*dt
  const base = burn.thrust/(G0*burn.isp)
  const elapsed=burn.turnover===undefined?t:engineTime(t,burn.turnover)
  const end=burn.turnover===undefined?t+dt:engineTime(t+dt,burn.turnover)
  const throttle=burn.turnover===undefined||dt===0?1:(end-elapsed)/dt
  const flow=base*throttle,thrust=burn.thrust*throttle
  const other=burn.auxiliary??0
  const mass=mass0-base*end-other*(t+dt)
  // Project the tilted APS into the planar integrator. As for SPS yaw,
  // cross-track impulse is lost to the plane rather than added to speed.
  const bank=burn.pad?burnBank(burn,mid):(burn.yaw??0)
  const a = thrust*Math.cos(bank*DEG)/(mass + (flow+other)*dt*.5)
  const pitch=burnPitch(burn,mid,trim)
  const p=burn.epoch==null?null:lunarPerturbation(s.r+.5*dt*s.u,s.theta+.5*dt*s.v/s.r,burn.epoch+mid)
  fly(s,MOON.mu,dt,a*Math.sin(pitch*DEG)+(p?.radial??0),a*Math.cos(pitch*DEG)+(p?.forward??0))
  return { pitch, mass, flow, thrust }
}
export function predictBurn(s: Orbit, burn: Burn, mass0: number) {
  const p = {...s}
  const step=burn.epoch==null ? .5 : .125
  const n = Math.ceil(burn.duration/step)
  const dt = (burn.duration - burn.vertical)/n
  if (burn.vertical>0) for(let i=0;i<20;++i)powerStep(p,burn,mass0,i*burn.vertical/20,burn.vertical/20)
  for(let i=0;i<n;++i)powerStep(p,burn,mass0,burn.vertical+i*dt,dt)
  return p
}
// Newton shooting with partial pivoting. The program fits cutoff time and the
// two end pitches to a target state. It does not replace the flown state.
export function shoot(seed: number[], error: (x:number[])=>number[], limits: number[], steps=9, tolerance=1e-5) {
  const x = [...seed]
  for (let k=0; k<steps; ++k) {
    const f = error(x)
    if (Math.max(...f.map(Math.abs)) < tolerance) break
    const J = f.map(()=>new Array(x.length+1).fill(0))
    for(let j=0;j<x.length;j++){
      const shift = x.slice()
      const d = 1e-4
      shift[j] += d
      const g = error(shift)
      for(let i=0;i<x.length;i++) J[i][j] = (g[i]-f[i])/d
      J[j][x.length] = -f[j]
    }
    for(let j=0;j<x.length;j++) {
      for(let m=j+1;m<x.length;m++) if(Math.abs(J[m][j]) > Math.abs(J[j][j])) [J[j],J[m]]=[J[m],J[j]]
      const scale = J[j][j]
      if(Math.abs(scale)<1e-12) return x
      for(let i=j;i<=x.length;++i) J[j][i] /= scale
      for(let m=0;m<x.length;++m) if(m!==j) {
        const a = J[m][j]
        for(let i=j;i<=x.length;++i) J[m][i] -= a * J[j][i]
      }
    }
    for(let i=0;i<x.length;++i)x[i] += clamp(J[i][x.length],-limits[i],limits[i])
  }
  return x
}
export function targetBurn(initial: Orbit, target: Orbit, mass: number, seed: number[], engine:Pick<Burn,'thrust'|'isp'|'pad'> = {thrust:SPS.thrust,isp:SPS.isp}, vertical=0) {
  const make = ([duration,startAngle,endAngle]:number[]):Burn=>({duration,startAngle,endAngle,...engine,vertical})
  const err = (x: number[])=>{
    const p = predictBurn(initial,make(x),mass)
    return [(p.r-target.r)/1000,p.u-target.u,p.v-target.v]
  }
  return make(shoot(seed,err,[20,15,15]))
}

// Mission report 7-III, 7-VI, 8.6-II and A-I. Reconstructed impulse
// directions in the same inertial frame as the transfer solver.
export const ejection={x:.1862710463,y:-.0912967524,z:-.0499048086}
export const clearance={at:GET.clearance,span:2.9,x:3.0096460148,y:-4.5170101519,z:-2.5677599084}
// Midcourse seeds for steering before ignition. The actual command
// below is solved from the reached state, including pilot corrections.
export const courseSeed=(lunar:boolean)=>lunar?
  {x:4.36421733,y:-3.95525106,z:-2.42705027}:{x:-.59505233,y:.93745672,z:.95281373}
export function coursePulse(impulse:XYZ,lunar:boolean){
  const span=magnitude(impulse)*(lunar?3.1/(20.9*.3048):10/(4.8*.3048))
  return {x:impulse.x,y:impulse.y,z:impulse.z,at:lunar?GET.outboundFix:GET.inboundFix,span}
}
export function correction(initial:VectorState,lunar:boolean){
  const target=lunar?lunarTarget:earthTarget,end=lunar?GET.loi:GET.entry
  const seed=courseSeed(lunar)
  function evalDv([x,y,z]:number[]){
    const pulse=coursePulse({x,y,z},lunar)
    const q=propagate({...initial,pulse},pulse.at,end)
    return [(q.x-target.x)*.001,(q.y-target.y)*.001,(q.z-target.z)*.001]
  }
  const solve=(scale:number,limit:number,steps:number)=>{
    const [x,y,z]=shoot([seed.x*scale,seed.y*scale,seed.z*scale],evalDv,[limit,limit,limit],steps,1e-8)
    return {x,y,z,mag:Math.hypot(x,y,z),miss:Math.hypot(...evalDv([x,y,z]))}
  }
  let best=solve(1,30,12)
  // Two seconds of error at the Moon need a correction too far from the usual
  // one for this search. Start again from larger ones, in both directions.
  for(const scale of [25,-25,-40,-10,40,10])if(best.miss<=.1)break;else best=solve(scale,15,30)
  return best
}

// During the major SPS burns the flight solver tracks altitude, speed
// and downrange motion. The unused lateral component of each fitted
// steering angle changes the orbital plane. Keep full thrust and the
// measured propellant debit, then reorient the plane at handoff.
function serviceBurn(before:number,after:number,span:number,feet:number,yaw:number){
  const ve=feet*.3048/Math.log(before/after)
  return {thrust:(before-after)*LB*ve/span,isp:ve/G0,yaw}
}
export const shortIsp=20.9*.3048/(G0*Math.log(96418.2/96204.2))
export const circularEngine={...serviceBurn(72019.9,70905.9,16.88,158.8,0),epoch:GET.loi2}
export const captureEngine={...serviceBurn(96061.6,72037.6,357.53,2917.5,-9.58002737),epoch:GET.loi}
export const teiEngine=serviceBurn(36965.7,26792.7,151.4,3279,5.61876228)
export function injectionTarget(){
  const v=8589.2784477135*.3048,g=5.1299090213*DEG
  return {r:MOON.radius+58.1*1852,theta:0,u:v*Math.sin(g),v:v*Math.cos(g)}
}
// Table A-I. The 268 lb loss during the 30 s burn includes 2.3 lb
// of auxiliary expenditure. The integrated throttle at the stepped
// 13% to 40% profile is .4*30 - .27*turnover seconds.
// Effective specific impulse of this short ignition. The long P63 burn
// uses a separate duty-cycle average, documented in the landing audit.
const doiIsp=299.781955
export const nominalChange=(30*.40-265.7*LB*G0*doiIsp/DPS.thrust)/.27
const makeDoi=(angle:number):Burn=>({
  duration:30,thrust:DPS.thrust,isp:doiIsp,epoch:GET.doi,
  startAngle:angle,endAngle:angle,vertical:0,turnover:nominalChange,auxiliary:2.3*LB/30
})
function pdiPrediction(o:Orbit) {
  const q={...o}
  lunarCoast(q,GET.doi+30,GET.pdi)
  return q
}
const heightError=(q:Orbit)=>(q.r-localDatum-PDI)*.001
const climbError=(q:Orbit)=>q.u-q.v*Math.tan(.03*DEG)
// The braking program can start from this much climb or sink, m/s. The flight is stopped at 12.
const climbLimit=11
export function pdiError(o:Orbit) {
  const q=pdiPrediction(o)
  return [heightError(q),climbError(q)]
}
export function captureTarget():Orbit{
  const v=5479*.3048
  return {r:reference+60.1*1852,theta:0,u:v*Math.sin(-.20*DEG),v:v*Math.cos(-.20*DEG)}
}
export function captureBurn(initial:Orbit,target:Orbit,mass:number){
  const make=([startAngle,endAngle,yaw]:number[]):Burn=>({...captureEngine,duration:357.53,startAngle,endAngle,yaw,vertical:0})
  // Effective yaw sets the in-plane projection of the total impulse.
  const residual=(x:number[])=>{
    const q=predictBurn(initial,make(x),mass)
    return [(q.r-target.r)*.001,q.u-target.u,q.v-target.v]
  }
  const control=shoot([163,187,-9],residual,[12,12,4],12,1e-7)
  if(!control.every(Number.isFinite)||Math.max(...residual(control).map(Math.abs))>.001)return targetBurn(initial,target,mass,[358,163,187],captureEngine)
  return make(control)
}
export function circularization(s:Orbit,mass:number):Burn{
  // Preserve both measured propellant debits and burn durations. Choose
  // the two in-plane angles for a given powered-descent height and
  // longitude. The two orbit shapes and terminal speeds are outputs.
  const arc=(11*360+170.09-39.39)*DEG-MOON.omega*(GET.pdi-GET.loi2)
  const make=(pitch:number)=>({duration:16.88,startAngle:pitch,endAngle:pitch,...circularEngine,vertical:0})
  // A pitch perturbation alone changes the long arc. Reuse that arc
  // for trial DOI attitudes and take 60 s predictor steps, within 5 cm
  // downrange of the 1 s solution over eleven revolutions.
  const states=new Map<number,Orbit>()
  const error=([angle,dps]:number[])=>{
    let q=states.get(angle)
    if(!q){
      const burn=make(angle)
      q=predictBurn(s,burn,mass)
      lunarCoast(q,GET.loi2+burn.duration,GET.doi,60)
      states.set(angle,q)
    }
    const end=pdiPrediction(predictBurn(q,makeDoi(dps),DPS.beforeDOI))
    return [heightError(end),(end.theta-s.theta-arc)/DEG]
  }
  const solution=shoot([152.3,194.2],error,[6,12],10,1e-7)
  const arrive=(angle:number,dps:number)=>pdiPrediction(predictBurn(states.get(angle)!,makeDoi(dps),DPS.beforeDOI))
  if(Math.max(...error(solution).map(Math.abs))<solved&&Math.abs(climbError(arrive(solution[0],solution[1])))<climbLimit)return make(solution[0])
  return repairOrbit(s,mass,arc)??make(NaN)
}
const solved=1e-3
// Phase of the assisted flight at the second burn (the fix at GET.loi2 in
// lunar.ts) and the mean radius of the orbit it leaves, 99 by 120 km.
const loi2Phase=209.891080008*DEG,meanRadius=MOON.radius+109.5e3
// Climb rates to try for the new orbit, m/s. The first that works is the cheapest.
const climbs=[0,5,-5,10,-10,16,-16,24,-24,34,-34]
/** A first burn stopped by hand leaves another orbit. The second burn then
 * needs its own length and direction. With the attitude of the descent burn
 * these are three unknowns, for the recorded height, place and climb rate at
 * powered descent. Start from the impulse that gives the planned period. */
function repairOrbit(s:Orbit,mass:number,arc:number):Burn|undefined{
  const goal=loi2Phase+Math.round((s.theta-loi2Phase)/TAU)*TAU+arc
  const make=([duration,pitch]:number[]):Burn=>({...circularEngine,duration,startAngle:pitch,endAngle:pitch,vertical:0})
  const error=(x:number[])=>{
    const burn=make(x),q=predictBurn(s,burn,mass)
    lunarCoast(q,GET.loi2+burn.duration,GET.doi,60)
    const end=pdiPrediction(predictBurn(q,makeDoi(x[2]),DPS.beforeDOI))
    return [heightError(end),(end.theta-goal)/DEG,climbError(end)*.1]
  }
  const along=Math.sqrt(MOON.mu*(2/s.r-1/meanRadius)),exhaust=circularEngine.isp*G0
  let best:Burn|undefined
  for(const climb of climbs){
    const du=climb-s.u,dv=Math.sqrt(along**2-climb**2)-s.v
    const duration=mass*(1-Math.exp(-Math.hypot(du,dv)/exhaust))*exhaust/circularEngine.thrust
    if(best&&duration>best.duration)continue
    const x=shoot([duration,(Math.atan2(du,dv)/DEG+360)%360,194.2],error,[3,8,8],16,1e-6)
    if(x.every(Number.isFinite)&&x[0]>1&&x[0]<=longestRepair&&Math.max(...error(x).map(Math.abs))<solved&&!(best&&best.duration<x[0]))best=make(x)
  }
  return best
}
/** The second lunar burn can repair a poor first one up to this length, in seconds. */
export const longestRepair=45
export function descentOrbitBurn(s:Orbit,mass:number){
  const error=([angle]:number[])=>[heightError(pdiPrediction(predictBurn(s,makeDoi(angle),mass)))]
  const solve=(seed:number)=>shoot([seed],error,[12],9,1e-10)[0]
  const pitch=solve(194),climb=(angle:number)=>Math.abs(climbError(pdiPrediction(predictBurn(s,makeDoi(angle),mass))))
  if(climb(pitch)<climbLimit)return makeDoi(pitch)
  // After a repaired orbit the right height can be reached at two angles.
  const others=[160,175,210,225,240,255].map(solve).filter(a=>Math.abs(error([a])[0])<solved)
  return makeDoi(others.reduce((a,b)=>climb(b)<climb(a)?b:a,pitch))
}

// The guided braking arc responds to the actual state. Retarget four
// commands that have authority before high gate. The engine remains at
// 13% then full until throttle recovery. No changes to position or speed.
// Ground speed and range to go at high gate, from the fitted approach.
const gate={speed:151.9408882008,range:8160.8858788138}
export function brakingProgram(o:Orbit,mass:number,range:number){
  const make=([a,b,c,w]:number[])=>{
    const pitch=pitchTable.slice(),power=powerTable.slice()
    pitch[2]+=clamp(a,-4,4)
    pitch[4]+=clamp(b,-4,4)
    pitch[6]+=clamp(c,-4,4)
    power[1]=clamp(power[1]+w,throttleBand.minimum,throttleBand.maximum)
    return {pitch,power}
  }
  const residual=(correction:number[])=>{
    const {pitch,power}=make(correction),q={...o}
    const {jets,other}=dpsAuxiliary(0)
    let m=mass
    for(let i=0;i<20+(P64-1)*4;i++){
      const dt=i<20?.05:.25,t=i<20?i*.05:1+(i-20)*.25
      const cmd=descentProgram(t+dt*.5,pitch,power)
      m=descend(q,m,cmd.throttle,cmd.tilt,0,dt,jets+other).mass
    }
    const x=range+(q.theta-o.theta)*localDatum-SURFACE_V*P64
    // Measured gate height and descent rate. The tangential rate and
    // remaining range come from the fitted approach profile.
    return [(q.r-localDatum-7129*.3048)*.001,q.u+125*.3048,q.v-SURFACE_V-gate.speed,(x+gate.range)*.001]
  }
  const solution=shoot([0,0,0,0],residual,[2,2,2,.035],5,4e-5)
  return make(solution)
}
