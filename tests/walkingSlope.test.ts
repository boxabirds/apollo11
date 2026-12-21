import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {stance,advanceStep} from '../src/flight/steps.ts'
import {supportLimit} from '../src/flight/soleSupport.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {V} from '../src/gpu/geometry.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {limits} from '../src/flight/locomotion.ts'
import {neutral} from '../src/flight/state.ts'
import {job} from '../src/flight/fieldwork.ts'
import {angle} from '../src/flight/math.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const dt=1/60

// The four steepest swing transfers in a 100-route crater survey, plus
// six everyday walking inclines. Advance both crew in the same terrain.
test('unequal foot heights yield at the swinging knee with fixed contact soles',()=>{
  const m=Mission.start('eva','easy')
  const {s}=m,a=s.astronaut
  Object.assign(a,{ladder:1,exitTime:300,pilotAt:10,printAt:1})
  let swing=0,jolt=0,slip=0,checks=0,turns=0
  for(const i of [47,12,71,79,2,3,4,8,10,19]){
    s.age=450
    const yaw=i*2.403,speed=[.69,.98,1.34,.43,.89][i%5]
    const pos={x:13*Math.sin(i*7.3),z:13*Math.cos(i*15.7135),yaw}
    const g=stance({...pos})
    let lateral=0,v=0
    a.feet=g;a.partnerFeet=g
    for(let j=0;j<=630;j++){
      s.age+=dt
      const amount=Math.max(0,Math.min(speed,j*.019,(599-j)*.019))
      pos.x+=dt*amount*Math.sin(yaw);pos.z+=dt*amount*Math.cos(yaw)
      const pilot=i%2
      if(pilot)Object.assign(a,{partnerX:pos.x,partnerZ:pos.z,partnerAngle:yaw,partnerSpeed:amount})
      else Object.assign(a,{x:pos.x,z:pos.z,heading:yaw,dx:amount*Math.sin(yaw),dz:amount*Math.cos(yaw)})
      advanceStep(g,{...pos},dt,s.age,pilot,()=>{})
      a.step=a.partnerStep=g.phase
      const actor=pilot?assistant(s)!:lead(s)
      const pose=solvePose(actor.frame,actor.pose,s.age)
      const local=V().setFromMatrixPosition(pose.helmet).applyMatrix4(actor.frame.clone().invert())
      const gap=Math.abs(pose.limbs[0].sole.elements[13]-pose.limbs[1].sole.elements[13])
      swing=Math.max(swing,gap)
      if(j>1)jolt=Math.max(jolt,Math.abs(local.x-lateral-v))
      v=local.x-lateral;lateral=local.x
      for(const [index,foot] of pose.limbs.entries()){
        assert(foot.leg.flex>=0&&foot.leg.flex<=limits.knee_angle[1])
        const sole=actor.pose.treads![index]
        if(!g.pads[index].moving){
          assert(foot.sole.equals(sole))
          slip=Math.max(slip,foot.leg.end.distanceTo(V(0,.128,0).applyMatrix4(sole)))
          checks++
        }else if(foot.sole.elements[5]!==sole.elements[5]){
          // The foot turns towards the shin without moving the ankle
          // or levering the front of the boot into the slope.
          const shin=V(0,1,0).transformDirection(foot.leg.lower)
          const before=V(0,1,0).transformDirection(sole)
          const after=V(0,1,0).transformDirection(foot.sole)
          assert(after.dot(shin)>before.dot(shin)-1e-10)
          assert(V(0,.128,0).applyMatrix4(foot.sole).distanceTo(foot.ankle)<1e-6)
          assert(supportLimit(foot.sole)<=foot.sole.elements[13]+1e-9)
          const toe=V(0,0,.2151).applyMatrix4(foot.sole)
          assert(toe.y>ground(toe.x,toe.z))
          turns++
        }
      }
    }
  }
  assert(swing>.35&&checks>4500&&turns>0)
  assert(jolt<.004,'second difference of lateral helmet displacement, m: '+jolt)
  assert(slip<.0001,'ankle to loaded boot error, m: '+slip)
})

test('the pilot cannot reverse yaw at a new obstacle waypoint in one tick',()=>{
  const m=Mission.field('bulk','easy'),a=m.s.astronaut
  Object.assign(a,{done:job.flag,work:0,move:false,partnerAngle:a.partnerAngle+1.7})
  let max=0
  for(let i=0;i<450;i++){
    const initial=a.partnerTurn,yaw=a.partnerAngle
    m.step(dt,neutral())
    max=Math.max(max,Math.abs(a.partnerTurn))
    assert(Math.abs(angle(a.partnerAngle-yaw))<=2.17*dt+1e-8)
    assert(Math.abs(a.partnerTurn-initial)<=5.7*dt+1e-8)
  }
  assert(max>.06)
})
