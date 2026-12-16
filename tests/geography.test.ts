import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {coordinates,earthAxes,groundTrack,illumination,sunlight} from '../src/flight/geography.ts'
import {DEG} from '../src/flight/math.ts'
import {EARTH} from '../src/flight/dynamics.ts'
import {armAngle} from '../src/world/access.ts'
const near=(n:number,want:number,tol=.04)=>assert(Math.abs(n-want)<tol,n+' expected '+want)
test('parking orbit fixes, ground track and sunlight at T+02:48:50',()=>{
  const m=Mission.start('park','easy')
  assert.equal(m.speedFactor,1)
  const s=m.s
  m.step(709.3-s.time)
  const loc=groundTrack(s)
  near(loc.lat/DEG,32.672)
  near(loc.lon/DEG,-52.694)
  m.advanceView(1185)
  assert.equal(coordinates(groundTrack(s)),'27.7°N 17.5°W')
  m.advanceView(10130)
  near(s.time,1185)
  m.act()
  m.advanceView(10130)
  near(s.time,10130)
  assert.equal(s.phase,'tli')
  assert.equal(m.speedFactor,1)
  const track=groundTrack(s)
  near(track.lat/DEG,6.2,.16)
  near(track.lon/DEG,-170.95,.18)
  const sun=sunlight(earthAxes(track),s.time)
  assert(sun[1]<0)
  assert.equal(illumination(s.orbit.r-EARTH.radius,sun[1]),1)
  m.expedite()
  const end=groundTrack(s)
  // The old cutoff point was the command at 10,203.07 s. The engine
  // now finishes 0.55 s of shutdown before the coast starts.
  near(end.lat/DEG,9.5474,.001)
  near(end.lon/DEG,-165.5586,.001)
  near(end.hdg/DEG,59.9447,.001)
})
test('no skipping a manual burn and no camera jumps on the date line',()=>{
  const m=Mission.start('park','hard')
  m.act()
  assert(!m.views.some(v=>v.time>9856))
  m.expedite()
  const s=m.s
  assert.equal(s.phase,'tli')
  assert.equal(m.speedFactor,1)
  const track=groundTrack(s)
  near(track.lat/DEG,-5.03)
  near(track.lon/DEG,172.55)
  const sun=sunlight(earthAxes(track),s.time)
  assert.equal(illumination(s.orbit.r-EARTH.radius,sun[1]),0)
  let last=earthAxes(track)
  for(let i=0;i<2400;i++){
    m.step(.1)
    const basis=earthAxes(groundTrack(s))
    assert(basis.every((x,i)=>Math.abs(x-last[i])<.0003))
    for(let j=0;j<3;j++)near(Math.hypot(...basis.slice(j*3,j*3+3)),1,1e-8)
    last=basis
  }
})
test('arm 9 has cleared the capsule by T-5 minutes',()=>{
  near(armAngle(-9300),0)
  near(armAngle(-2400)/DEG,-12)
  near(armAngle(-300)/DEG,-84)
  assert.equal(armAngle(-10),armAngle(0))
})
