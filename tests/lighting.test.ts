import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Frame,M} from '../src/gpu/geometry.ts'
import {trackingExposure} from '../src/gpu/exposure.ts'
import {PAD_LAT} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {solarAngle} from '../src/flight/solar.ts'
import {earthAxes,subsolar,sunlight,illumination} from '../src/flight/geography.ts'
import {beam,daylight,measuredSun,rayleigh,slant,tsi} from '../src/flight/daylight.ts'
import {firstLight,lastSunset} from '../src/flight/pace.ts'
import {padLight} from '../src/world/launcher.ts'
import {earthView,padSky} from '../src/world/celestial.ts'

const near=(x:number,expected:number,tol:number)=>assert.ok(Math.abs(x-expected)<=tol,
  x+' vs '+expected+' ±'+tol)
const azEl=(time:number,lat:number,lon:number)=>{
  const [n,u,e]=sunlight(earthAxes({lat,lon,hdg:0}),time)
  return [Math.atan2(e,n)/DEG,Math.asin(u)/DEG]
}

test('independent Horizons AIRLESS observer tables cover crew access, liftoff and the Pacific',()=>{
  // Target 10, centre coord@399. Quantities 4 and 13, observer UT,
  // geodetic positions and query URLs in docs/audit/lighting.md.
  for(const [t,az,el,diameter] of [
    [-9300,67.580793,3.602605,1887.506],[-9120,67.923151,4.211815,1887.508],
    [-5520,74.355534,16.667395,1887.529],[-1920,80.341834,29.507985,1887.550],
    [0,83.541354,36.459295,1887.560],[1680,86.457769,42.579162,1887.569],
    [703140,68.875455,-2.841493,1888.748],[703380,69.120602,-1.933129,1888.750],
    [704580,70.264038,2.629795,1888.759]]){
    const [a,b]=t<2e5?azEl(t,PAD_LAT,-80.604*DEG):azEl(t,13.30*DEG,-169.15*DEG)
    near(a,az,.002)
    near(b,el,.0041)
    near(7200*solarAngle(subsolar(t).distance)/DEG,diameter,.09)
  }
})

test('MSFC horizontal and direct readings close the launch solar budget independently',()=>{
  const {normal,diffuse,global}=measuredSun(0)
  near(normal,317.984,.001)
  near(diffuse,226.866,.002)
  near(global,423.049,.002)
  near((diffuse+normal*Math.sin(36.459295*DEG))/global,1,.018)
  const f=new Frame(new Map())
  padSky(f)
  near(f.params[134]*tsi,1317.44,.02)
  near(f.params[129]*tsi*.986,normal,.1)
  near(f.params[132]*tsi,diffuse,.002)
  // The showroom and launch use different camera axes, with the same Sun.
  const g=new Frame(new Map())
  earthView(g,Mission.start('sic','easy').s)
  near(f.sun.y,g.sun.y,1e-10)
  near(f.params[129],g.params[129],.00001)
  for(const t of [-9300,-7960,-1734,-20,0]){
    padSky(f,t)
    assert.ok(f.params[132]>0&&f.params[133]>=1)
    for(let i=0;i<3;i++)assert.ok(f.params[128+i]>=0&&f.params[128+i]<=f.params[134])
  }
})

test('centre and grazing atmospheric rays converge to physical column limits',()=>{
  const {gas,haze}=slant(0,1)
  near(gas,1,.003)
  near(haze,1,1e-5)
  const tangent=slant(0,0)
  near(tangent.gas,35.2655,.006)
  near(tangent.haze,Math.sqrt(Math.PI*6371000/(2*1200)),.01)
  near(rayleigh(.55),.097275,.000001)
  assert.ok(slant(0,-.01).gas===Infinity)
  assert.deepEqual(beam(0,-1),[0,0,0])
  assert.deepEqual(beam(190e3,0),[1,1,1])
  const [r,g,b]=beam(0,.5942,true)
  assert.ok(r>g&&g>b&&g>.52&&g<.54)
})

test('one atmospheric sight line feeds the tracking shot and the cabin without stale state',()=>{
  const f=new Frame(new Map())
  const ext=f.beginOutside()
  padLight(ext)
  f.finishOutside(M())
  f.pack(800,600,.8)
  assert.deepEqual(f.params.slice(128,136),ext.params.slice(128,136))
  assert.equal(f.params[111],1)
  f.params[112]=42
  f.reset()
  f.pack(800,600,.8)
  assert.equal(f.params[111],0)
  assert.equal(f.params[112],-1)
  assert.deepEqual(Array.from(f.params.slice(128,131)),[1,1,1])
})

test('colour-resolved TLI sunrise follows geometric first light with a smooth camera response',()=>{
  const m=Mission.start('tli','easy'),f=new Frame(new Map())
  while(m.s.time<firstLight-6)m.step(1/60)
  const half=[0,0,0]
  let previous=0,exposure=0
  while(m.s.time<firstLight+18){
    m.step(1/60)
    earthView(f,m.s)
    const ratio=(i:number)=>f.params[128+i]*f.light/f.params[134]
    const visible=ratio(1)*trackingExposure(f)
    for(let i=0;i<3;i++)if(!half[i]&&ratio(i)>.5)half[i]=m.s.time
    assert.ok(ratio(1)>=previous-.00001&&ratio(1)-previous<.004)
    assert.ok(visible>=exposure-.00001&&visible-exposure<.006)
    previous=ratio(1)
    exposure=visible
  }
  // The vented parking orbit (venting.ts) brings injection sunrise 1.1 s earlier (docs/audit/lighting.md).
  near(half[0],10112.50,.04)
  near(half[1],10113.93,.04)
  near(half[2],10115.67,.04)
  for(const [t,mu] of [[firstLight,.5],[lastSunset,.5]]){
    const m=Mission.start(t===firstLight?'tli':'park','easy')
    if(m.s.phase==='park')m.step(t-m.s.time)
    // Land on the crossing itself: the light changes by about 0.45 a second here,
    // so a frame's overshoot would be measured as an error in the crossing.
    else while(m.s.time<t-.00001)m.step(Math.min(1/60,t-m.s.time))
    earthView(f,m.s)
    near(f.light,mu,.005)
  }
})

test('ascent handoffs preserve incident irradiance and local-to-space exposure',()=>{
  const d=subsolar(0).distance
  for(const h of [6900,8840,11660,20000,32800,80000,100000]){
    const at=(alt:number)=>daylight(d,alt,.5942,illumination(alt,.5942),90,alt<80000)
    const a=at(h-.01),b=at(h+.01)
    near(a.gain,b.gain,.00001)
    near(a.diffuse,b.diffuse,.000001)
    for(let i=0;i<3;i++)near(a.direct[i],b.direct[i],.00001)
  }
})
