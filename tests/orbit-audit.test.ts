import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {DEG} from '../src/flight/math.ts'
import {EARTH,MOON,coast,elements} from '../src/flight/dynamics.ts'
import {GET} from '../src/flight/transfer.ts'
import {descentSunrise} from '../src/flight/pace.ts'
import {Quaternion} from 'three'
import {groundTrack,subsolar} from '../src/flight/geography.ts'
import {skyPositions} from '../src/flight/lunar.ts'
import {solarRadius,solarFraction} from '../src/flight/solar.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {earthView,lunarView} from '../src/world/celestial.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,target:number,epsilon:number,label='')=>
  assert(Math.abs(x-target)<=epsilon,`${label} measured ${x}, target ${target} ± ${epsilon}`)
const direction=(q:{lat:number,lon:number})=>
  V(Math.cos(q.lat)*Math.cos(q.lon),Math.cos(q.lat)*Math.sin(q.lon),Math.sin(q.lat))

test('Earth parking period and rotating ground speed agree with the insertion orbit',()=>{
  const m=Mission.start('park','easy'),s=m.s
  const n=elements(EARTH,s.orbit)
  // NASA SP-4029 Apollo 11 summary, Earth parking orbit period.
  near(n.period/60,88.18,.02)
  // Independently project the tangential velocity onto the rotating
  // spherical surface. The geodetic fit deliberately varies the plane.
  for(const t of [709.3,1185,1440,2625.2,4862.5,5715,7924.15,9856.18]){
    m.step(t-s.time)
    const a=groundTrack(s),dt=1/60
    const speed=s.orbit.v*EARTH.radius/s.orbit.r
    const x=speed*Math.sin(a.hdg)-EARTH.omega*EARTH.radius*Math.cos(a.lat)
    const y=speed*Math.cos(a.hdg)
    m.step(dt)
    const distance=direction(a).angleTo(direction(groundTrack(s)))*EARTH.radius
    near(distance/dt/Math.hypot(x,y),1,.0019,'GET '+t)
  }
})

test('Earth and lunar coast conserve specific energy and angular momentum for ten revolutions',()=>{
  for(const phase of ['park','orbit'] as const){
    const {orbit:o}=Mission.start(phase,'easy').s
    const body=phase==='park'?EARTH:MOON
    const energy=()=>.5*(o.v*o.v+o.u*o.u)-body.mu/o.r
    const initial=energy(),momentum=o.v*o.r,angle=o.theta
    const a=-body.mu/(2*initial)
    const T=2*Math.PI*Math.sqrt(a*a*a/body.mu)
    for(let i=0;i<1000;i++){
      coast(o,body,T/100)
      near(o.r*o.v/momentum,1,1e-10)
      near(energy()/initial,1,1e-10)
    }
    near((o.theta-angle)/(2*Math.PI),10,1e-9)
  }
})

test('finite solar disks give full light, total, annular and partial eclipses at every distance',()=>{
  // Cross-check the overlap with an independent numerical area integral.
  for(const radius of [.25,.985,1,1.5,4,37,305]){
    for(const offset of [-1.3,-.91,-.25,0,.22,.87,1.4]){
      const distance=Math.max(0,radius+offset)
      let visible=0
      const slices=65536
      for(let j=0;j<slices;j++){
        const x=2*(j+.5)/slices-1
        const sun=Math.sqrt(1-x*x)
        const mask=Math.sqrt(Math.max(0,radius**2-(distance-x)**2))
        visible+=Math.max(0,sun-mask)*4/(slices*Math.PI)
      }
      const fraction=solarFraction(Math.sin(radius*solarRadius),Math.cos(distance*solarRadius))
      near(fraction,visible,.0000015)
    }
  }
  near(solarFraction(.004,Math.cos(.03)),1,0)
  near(solarFraction(.015,1),0,0)
  near(solarFraction(0,1),1,0)
})

test('the Moon keeps its libration and observed range from both Earth approaches',()=>{
  const f=new Frame(new Map())
  for(const p of ['park','tli','separate','outward','service'] as const){
    const s=Mission.start(p,'easy').s
    earthView(f,s)
    const b=f.basis!,sky=skyPositions(s.time)
    const q=f.moon.clone().multiplyScalar(MOON.radius/f.moonSize)
    q.y+=s.path?Math.hypot(s.path.x,s.path.y,s.path.z):s.orbit.r
    near(q.length(),sky.distance,1e-5)
    q.normalize()
    const local=new Quaternion().fromArray(f.params,124).normalize()
    const ecef=V(...[0,3,6].map(i=>V().fromArray(b,i).dot(q)) as [number,number,number])
    near(ecef.angleTo(direction(sky.moon)),0,1e-7)
    near(q.negate().applyQuaternion(local).angleTo(direction(sky.earth)),0,1e-6)
  }
})

test('DE441 mean-equator vectors and converted Horizons subpoints agree to 0.0031°',()=>{
  for(let t=0;t<GET.sm;t+=120){
    const primary=direction(skyPositions(t).terrestrialSun)
    const q=direction(subsolar(t))
    assert(primary.angleTo(q)<.0031*DEG)
  }
})

test('real-time and adaptive injection both cross sunrise gradually at the same mission time',()=>{
  const f=new Frame(new Map())
  const observe=(s:State)=>{
    f.reset()
    earthView(f,s)
    assert.equal(f.weatherTime,s.time)
    return f.light
  }
  for(const rate of [0,1,16]){
    const m=Mission.start('tli','easy'),s=m.s
    m.rate=rate
    let last=observe(s),frames=0,began=0,centre=0,end=0
    near(last,0,0)
    for(let i=0;i<21800&&s.phase==='tli'&&!s.failure;i++){
      m.advance(1/60,neutral())
      const light=observe(s)
      if(light>0&&!began)began=s.time
      if(light>=.5&&!centre)centre=s.time
      if(light<1&&light>0)frames++
      if(light===1){end=s.time;break}
      assert(light>=last)
      assert(light-last<(rate===16?.11:.03))
      last=light
    }
    assert(frames>=(rate===16?16:63))
    // scripts/audit-lighting.mjs, from the orbit the vent has raised.
    near(centre,10108.32,.3)
    assert(end-began>4.6&&end-began<6.5)
  }
})

test('lunar sunrise during descent orbit is distinct from Earthrise after capture',()=>{
  const f=new Frame(new Map())
  const orbit=Mission.start('orbit','easy')
  orbit.proceed()
  orbit.step(274530-orbit.s.time)
  let first=0
  for(let j=0;j<120;j++){
    lunarView(f,orbit.s,false)
    assert.equal(f.weatherTime,orbit.s.time)
    const dip=Math.acos(MOON.radius/orbit.s.orbit.r)
    if(Math.asin(f.earth.y)+dip>=0&&!first)first=orbit.s.time
    assert.equal(f.light,1)
    orbit.step(.1)
  }
  near(first,274533,.8)
  const low=Mission.start('low','easy')
  low.step(descentSunrise-10-low.s.time)
  let dawn=0
  for(let j=0;j<200;j++){
    lunarView(f,low.s,false)
    if(f.light>=.5&&!dawn){
      dawn=low.s.time
      const dip=Math.acos(MOON.radius/low.s.orbit.r)
      near(Math.asin(f.sun.y)+dip,0,.00011)
    }
    low.step(.1)
  }
  near(dawn,descentSunrise,.2)
})
