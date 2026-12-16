import {clamp,smooth,mix,TAU,wrap} from './math.ts'
import anatomy from '../data/anatomy.json' with {type:'json'}

export const body=anatomy.dimensions
export const limits=anatomy.limits
export const mass=anatomy.masses
export const EVA_WALK=3*.3048
export const EVA_LOPE=1.52
export const EARTH_STRIDE=1.429
export const EARTH_WALK=EARTH_STRIDE/anatomy.walk.period
export const footWidth=.152

// The Apollo 16 time and motion study measured 4.56 ft per stride at
// 3 ft/s during a walking traverse. Interpolate to shorter working steps
// and to the bounding gait. Gravity decides the airborne part of a hop.
export function gaitParameters(speed:number,eva=true){
  if(!eva)return {stride:EARTH_STRIDE,stance:anatomy.walk.stance,lope:0}
  const lope=smooth(EVA_WALK,EVA_LOPE,speed)
  const stride=mix(.398,.782,smooth(.08,.42,speed))+(4.56*.3048-.782)*smooth(.42,EVA_WALK,speed)+.256*lope
  const stance=mix(.69,.514,smooth(.42,EVA_WALK,speed))-.193*lope
  return {stride,stance,lope}
}
export function legPhase(step:number,k:number,speed:number,eva=true){
  const {stride,stance,lope}=gaitParameters(speed,eva)
  const phase=wrap(step/TAU+(k===1?0:.5),1)
  const reach=stride*stance*.5
  const swing=clamp((phase-stance)/(1-stance))
  // A smooth sinusoidal clearance envelope multiplies the sampled ankle
  // trajectory. A planted boot moves backwards in the local frame.
  const z=phase<stance?reach-phase*stride:reach*(2*smooth(.017,.976,swing)-1)
  const lift=Math.sin(Math.PI*swing)**2
  const unit=(t:number)=>phase<stance?phase*t/stance:t+swing*(1-t)
  return {z,lift,phase,swing,lope,walk:unit(anatomy.walk.stance),run:unit(anatomy.run.stance)}
}

type Channel=Exclude<keyof typeof anatomy.walk,'period'|'stance'>
// Interpolate periodic motion, including the transition through heel strike,
// with the fitted harmonics of the reference trials. Reuse the same sine and
// cosine basis across all marker curves in a pose.
function basis(phase:number){
  const t=TAU*phase,c=Math.cos(t),s=Math.sin(t)
  const coeff=[1,c,s]
  let x=c,y=s
  for(let i=2;i<=6;i++){
    const a=x*c-y*s
    y=x*s+y*c;x=a
    coeff.push(x,y)
  }
  return coeff
}
function project(channel:number[],b:number[]){
  let value=channel[0]
  for(let j=1;j<13;j++)value+=b[j]*channel[j]
  return value
}
export function markers(p:ReturnType<typeof legPhase>){
  const w=basis(p.walk),r=basis(p.run)
  return (key:Channel)=>mix(project(anatomy.walk[key],w),project(anatomy.run[key],r),p.lope)
}
