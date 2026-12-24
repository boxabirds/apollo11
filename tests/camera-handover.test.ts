import test from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Vector3,type Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {job} from '../src/flight/fieldwork.ts'
import {exchanges} from '../src/flight/inspection.ts'
import {Bench} from '../src/world/handling.ts'
import {joints,watch} from './jointTrace.ts'

// Twice the pilot hands the commander the camera. Whether that went well hung on centimetres: with the
// men up to 10 cm off their marks it was lost in 7 of 18 trials, and hung up to 180 degrees askew.
const aside=.1 // m that a man stands off his mark
// How far off: the pilot away from the commander and to his side, then the commander the same way.
const starts:Record<string,[number,number,number,number]>={
  'both on their marks':[0,0,0,0],'the pilot too far':[1,0,0,0],'the pilot too near':[-1,0,0,0],
  'the pilot to one side':[0,1,0,0],'the pilot to the other':[0,-1,0,0],'both too near':[-1,0,1,0],
  'both too far':[1,0,-1,0],'sideways, apart':[0,1,0,-1],'sideways, the other way':[0,-1,0,1]
}
const strain=.015 // m between a glove and its place on the camera. It was up to 112 mm
const askew=20*Math.PI/180 // of the camera from the way it is held. It was up to 180 degrees
const usual=4.5 // m/s of an elbow past the chest, as in elbow-travel.test.ts
const lead=3.5 // s before he offers it: they are still on their way to their marks
const after=.6 // s, until his hand is back
const elbows=[4,10].map(i=>{assert(joints[i].startsWith('elbow'));return i})
const clipped='chest0' // the commander's bracket
const turned=(m:Matrix4)=>new Quaternion().setFromRotationMatrix(m)
type Spot={x:number,z:number}
for(const [n,{offer,take,pilot,commander}] of exchanges.entries())test(`handover ${n+1}: the camera is in a hand all the way, wherever the men stand`,async()=>{
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.phase==='eva'&&!(m.s.astronaut.work===job.inspection&&!m.s.astronaut.staging&&m.s.astronaut.workAt>=offer[0]-lead))m.advance(1/60,neutral())
  const marks:Spot[]=[pilot,commander],home=marks.map(({x,z})=>({x,z}))
  const span=Math.hypot(pilot.x-commander.x,pilot.z-commander.z),x=(pilot.x-commander.x)/span,z=(pilot.z-commander.z)/span
  const {prototype}=Bench,run=prototype.run,wrong:string[]=[]
  try{for(const [what,off] of Object.entries(starts)){
    for(const [i,at] of marks.entries()){
      const along=aside*off[2*i],over=aside*off[2*i+1]
      at.x=home[i].x+along*x+over*z;at.z=home[i].z+along*z-over*x
    }
    const s=structuredClone(m.s),a=s.astronaut
    let pull=0,swing=0,lost=0,fast=0,stand:string|undefined,last:{wall:number,at:(Vector3[]|undefined)[]}|undefined
    prototype.run=function(this:Bench,...of:Parameters<Bench['run']>){
      const load=run.apply(this,of)
      if(of[0].name!=='camera')return load
      stand=load.stand?.key
      if(stand||a.workAt<=offer[0])return load
      if(!load.joints.some(j=>j.holding))lost++
      pull=Math.max(pull,load.maxError)
      swing=Math.max(swing,turned(load.frame).angleTo(turned(of[1].aim)))
      return load
    }
    for await(const {men,wall,rate} of watch({from:s,until:()=>a.workAt>take[1]+after})){
      const at=men.map(man=>{
        const back=man?.chest.clone().invert()
        return man&&elbows.map(i=>man.points[i].clone().sub(man.points[joints.indexOf('chest')]).applyQuaternion(back!))
      })
      if(last&&a.workAt>offer[0]&&rate<=1.01)for(const [i,pair] of at.entries())pair?.forEach((p,k)=>{
        const was=last!.at[i]?.[k]
        if(was)fast=Math.max(fast,p.distanceTo(was)/(wall-last!.wall))
      })
      last={wall,at}
    }
    if(lost||stand!==clipped)wrong.push(`${what}: in nobody's hand for ${lost} frames, then on ${stand}`)
    if(pull>strain)wrong.push(`${what}: ${(1000*pull).toFixed(0)} mm out of a glove`)
    if(swing>askew)wrong.push(`${what}: ${(swing*180/Math.PI).toFixed(0)} degrees askew`)
    if(fast>usual)wrong.push(`${what}: an elbow at ${fast.toFixed(1)} m/s`)
  }}finally{
    prototype.run=run
    for(const [i,at] of marks.entries())Object.assign(at,home[i])
  }
  assert.deepEqual(wrong,[])
})
