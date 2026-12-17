import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {DEG} from '../src/flight/math.ts'
import {towerYaw} from '../src/flight/saturn.ts'
import {panelReadings} from '../src/world/cabin.ts'

const near=(a:number,b:number,eps:number,what:string)=>assert(Math.abs(a-b)<eps,what+': '+a+' vs '+b)
// AFJ launch commentary: an 18° roll about the long axis from the pad heading of 90° to
// the 72.058° flight azimuth, from 13.2 s to 31.1 s (AS-506), after the yaw away from the tower.
const padTurn=90-72.058
function climb(t:number){
  const m=Mission.start('sic','easy'),s=m.s
  s.time=t
  return {s,r:panelReadings(s)}
}
test('Columbia’s ball shows the tower yaw and the roll programme during the climb',()=>{
  let {r}=climb(7)
  near(r.ball.yaw,towerYaw(7)*DEG,1e-9,'yaw at 7 s')
  assert(Math.abs(r.ball.yaw)>DEG,'the lean is visible')
  near(r.ball.roll,-padTurn*DEG,1e-9,'roll before the programme')
  ;({r}=climb(22))
  assert(r.ball.roll>-padTurn*DEG&&r.ball.roll<0,'rolling at 22 s')
  assert(r.rate[0]>.5,'roll rate shown: '+r.rate[0])
  ;({r}=climb(40))
  near(r.ball.roll,0,1e-9,'roll complete')
  near(r.ball.yaw,0,1e-9,'yaw back to zero')
  near(r.rate[0],0,1e-9,'no roll rate')
  assert(r.rate[1]<-.1,'pitching over: '+r.rate[1])
})
test('The pitch error needle follows the steering offset from the programme',()=>{
  const {s}=climb(60)
  s.trim=1.5
  assert.deepEqual(panelReadings(s).error,[0,1.5,0])
  s.trim=0
  assert.deepEqual(panelReadings(s).error,[0,0,0])
})
