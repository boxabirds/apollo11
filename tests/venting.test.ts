import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {EARTH,elements,speed} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {TLI,TLI_END} from '../src/flight/saturn.ts'
import {positionAt} from '../src/flight/earthFigure.ts'
import {ventAcceleration,ventClosed,ventedCoast} from '../src/flight/venting.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,y:number,tol:number,what='')=>assert(Math.abs(x-y)<=tol,what+' '+x+' outside '+y+' ± '+tol)
const nm=1852
// AS-506 table 4-5 gives apogee and perigee above a 6,378.165 km sphere.
const sphere=6378165
const apsides=(m:Mission)=>{const e=elements(EARTH,m.s.orbit);return [(e.a*(1+e.ecc)-sphere)/nm,(e.a*(1-e.ecc)-sphere)/nm]}

test('the hydrogen vent raises the parking orbit to the recorded restart height',()=>{
  const m=Mission.start('park','easy'),s=m.s
  const [apogee,perigee]=apsides(m)
  // AS-506 table 4-5: 100.4 by 98.9 nmi at insertion.
  near(apogee,100.4,.6,'insertion apogee');near(perigee,98.9,.8,'insertion perigee')
  m.step(7680-s.time)
  // PAO at 002:08: "an orbit now of 107 by 105.7 nautical miles ... as the
  // S-IVB third stage vents". The game is lower by about 3 nmi here.
  const [high,low]=apsides(m)
  assert(high-apogee>4&&low-perigee>4,'the orbit grows by more than 4 nmi by 002:08')
  near(high,107,3.5,'002:08 apogee');near(low,105.7,3.5,'002:08 perigee')
  m.step(TLI-s.time)
  // Mission report table 7-II: second ignition at 002:44:16.2, 5.038°S,
  // 105.8 nmi above the oblate Earth, 25,562 ft/s.
  const recorded=positionAt(-5.038*DEG,105.8*nm).r
  near((s.orbit.r-recorded)/nm,0,.5,'restart height, nmi')
  near(speed(s.orbit)/.3048,25562,25,'restart speed, ft/s')
})

test('the vent stops before the restart and its push does not depend on step size',()=>{
  assert.equal(ventAcceleration(ventClosed),0)
  assert.equal(ventAcceleration(TLI-60),0)
  assert(ventAcceleration(2000)>0)
  const start=Mission.start('park','easy').s.orbit
  const a={...start},b={...start}
  ventedCoast(a,700,TLI)
  for(let t=700;t<TLI;t=Math.min(TLI,t+7.3))ventedCoast(b,t,Math.min(TLI,t+7.3))
  near(a.r,b.r,.01);near(a.v,b.v,1e-5);near(a.theta,b.theta,1e-9)
})

test('injection reaches the same state from the vented orbit',()=>{
  const m=Mission.start('park','easy'),s=m.s
  m.step(TLI-s.time);m.act()
  while(s.phase==='park')m.step(1/60)
  while(s.phase==='tli'&&!s.failure)m.step(Math.min(1/60,TLI_END-s.time+1e-6))
  assert.equal(s.failure,'')
  // The handoff the transfer has always started from (audit-transfer.mjs).
  const p=s.path!
  near(p.x,6403491.594,1);near(p.y,1630324.048,1);near(p.z,1104303.060,1)
  near(p.vx,-1908.2793,.01);near(p.vy,9129.6443,.01);near(p.vz,5534.0510,.01)
})
