import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {inspection,inspectTime,stationAge,undockAge,undockMass} from '../src/flight/docking.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,y:number,tol:number,what='')=>assert(Math.abs(x-y)<=tol,what+' '+x+' outside '+y+' ± '+tol)
const ft=.3048
// The undock phase clock, from the Flight Journal's mission time.
const age=(h:number,m:number,s:number)=>h*3600+m*60+s-GET.undock+undockAge
const rate=(f:(t:number)=>number,t:number)=>(f(t+.05)-f(t-.05))/.1

test('Eagle nulls the 0.4 ft/s of the release; Columbia carries the drift to 40 ft and stops',()=>{
  // Mission report §4.9: release gave Eagle 0.4 ft/s, nulled. Columbia kept
  // its undocking velocity to 40 ft, then nulled it by eye.
  near(age(100,12,0),undockAge,1e-9,'release at 100:12:00')
  const eagle=(t:number)=>inspection(t).eagle.x,columbia=(t:number)=>inspection(t).columbia.x
  near(Math.max(...[5,6,7,8].map(t=>rate(eagle,undockAge+t))),.4*ft,1e-3,'Eagle release rate')
  // Momentum of the two masses at release fixes Columbia's share.
  near(rate(columbia,undockAge+30),.4*ft*undockMass.eagle/undockMass.columbia,1e-4,'Columbia rate')
  near(rate(eagle,undockAge+30),0,1e-9,'Eagle has nulled its rate')
  assert(eagle(undockAge+30)<1,'Eagle moves less than a metre')
  near(inspection(stationAge).gap,40*ft,1e-6,'station at 40 ft')
  near(rate(columbia,stationAge+1),0,1e-9,'Columbia stopped')
  near(inspection(inspectTime).gap,40*ft,1e-6)
  // Columbia stops before Armstrong asks to pitch (100:14:22).
  assert(stationAge<age(100,14,22))
})

test('Eagle yaws a full turn from 100:13:13, then pitches its legs to Columbia after 100:15:26',()=>{
  const q=inspection
  near(q(age(100,13,13)).angle,0,1e-9);assert(q(age(100,13,20)).angle>0)
  near(q(age(100,14,22)).angle,2*Math.PI,1e-9,'yaw done before the pitch request')
  near(q(age(100,15,26)).pitch,0,1e-9);assert(Math.abs(q(age(100,15,40)).pitch)>0)
  // AS11-44-6574: front and legs side-on to Columbia, while Collins
  // counts the gear (100:17:06).
  near(Math.abs(q(age(100,17,6)).pitch),Math.PI/2,1e-9)
  near(q(age(100,17,49)).pitch,0,1e-9,'back by "looking good"')
  assert(inspectTime>=age(100,17,49))
})

test('the inspection ends in time and the descent orbit burn keeps its time',()=>{
  const m=Mission.start('undock','easy'),s=m.s
  m.act()
  while(s.running&&s.phase==='undock')m.step(1)
  assert.equal(s.phase,'undock');assert.equal(s.failure,'')
  near(s.age,inspectTime,1e-6)
  near(s.time,GET.undock-undockAge+inspectTime,1e-6)
  m.proceed()
  while(s.phase==='undock'&&!s.failure)m.step(30)
  assert.equal(s.phase,'doi');near(s.time,GET.doi,1e-6)
})
