import {clamp,smooth,mix,TAU,wrap} from './math.ts'
import anatomy from '../data/anatomy.json' with {type:'json'}

export const body=anatomy.dimensions
export const limits=anatomy.limits
export const mass=anatomy.masses
export const EVA_WALK=3*.3048
// The fastest Apollo 11 run measured: Aldrin, 1.04 m/s at 110:15:46.
// Armstrong ran to Little West crater at 0.89 m/s. Carr and McGee 2009,
// PLoS ONE 4:e6614, table S1, after Fordham 1970. The "more than 5 km/h"
// in the Journal's mobility commentary was on later missions.
export const EVA_LOPE=1.04
// Seconds between footfalls. The Apollo 16 time and motion study timed
// 35 to 52 strides a minute, two steps each. The share of a stride that
// each boot spends down is an estimate: no source gives time aloft.
// A hurried walk with tools in hand only takes on part of the lope.
const hurriedWalk=1.52
const hopTime=.6,lopeTime=.714,lopeStance=.275
// Speed by which short hops have become the long lope. Timed routes in
// scripted work still reach it, so it stays above the player's lope.
const fullLope=1.4
export const EARTH_STRIDE=1.429
export const EARTH_WALK=EARTH_STRIDE/anatomy.walk.period
export const footWidth=.152

// The Apollo 16 time and motion study measured 4.56 ft per stride at
// 3 ft/s during a walking traverse. Interpolate to shorter working steps
// and to the bounding gait. Gravity decides the airborne part of a hop.
// bound is the wearer's intent to lope, 0 to 1. It brings in short hops
// before there is enough speed to float between full strides.
export function gaitParameters(speed:number,eva=true,bound=0){
  if(!eva)return {stride:EARTH_STRIDE,stance:anatomy.walk.stance,lope:0,float:0}
  const hurry=smooth(EVA_WALK,hurriedWalk,speed),float=bound*smooth(.1,.45,speed)
  const walk=mix(.398,.782,smooth(.08,.42,speed))+(4.56*.3048-.782)*smooth(.42,EVA_WALK,speed)+.256*hurry
  const stride=mix(walk,2*speed*mix(hopTime,lopeTime,smooth(.3,fullLope,speed)),float)
  const stance=mix(mix(.69,.514,smooth(.42,EVA_WALK,speed))-.193*hurry,lopeStance,float)
  return {stride,stance,lope:Math.max(hurry,float),float}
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
