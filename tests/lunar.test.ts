import {reference,siteDatum} from '../src/flight/lunarGravity.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DataUtils} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {MOON,elements} from '../src/flight/dynamics.ts'
import {DEG,angle} from '../src/flight/math.ts'
import {neutral} from '../src/flight/state.ts'
import {GET} from '../src/flight/transfer.ts'
import {compass,setTerrain,SITE,footprint} from '../src/flight/terrain.ts'
import {earthVisible,horizon,lunarTrack,skyPositions,lunarDirection} from '../src/flight/lunar.ts'
import {lunarView,sitePosition} from '../src/world/celestial.ts'
import {siteTurn} from '../src/world/lander.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {decodeMap,highWidth,highHeight,landingField} from '../src/world/moon-height.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(n:number,x:number,e=.025)=>assert(Math.abs(n-x)<e,n+' expected '+x+' ± '+e)
test('selenographic position, rotation and eclipse on the first two lunar orbits',()=>{
  const m=Mission.start('loi','easy'),s=m.s
  near(lunarTrack(s).lon/DEG,-169.58)
  assert.equal(s.signal,false)
  m.act();m.expedite()
  assert.equal(s.phase,'orbit')
  near(lunarTrack(s).lon/DEG,167.13)
  near(s.time-GET.loi,357.5,.4)
  near((elements(MOON,s.orbit).apo+MOON.radius-reference)/1852,169.7,.11)
  near((elements(MOON,s.orbit).peri+MOON.radius-reference)/1852,60,.1)
  assert.equal(m.speedFactor,1)
  const rise=m.views.find(v=>v.label==='Earthrise')!
  m.advanceView(rise.time)
  near(s.time,rise.time)
  assert.equal(earthVisible(s),true)
  assert.equal(s.signal,true)
  const f=new Frame(new Map())
  lunarView(f,s,false)
  near(f.earth.y,horizon(s.orbit.r),.0011)
  const a=lunarTrack(s)
  m.step(1)
  near(angle(a.lon-lunarTrack(s).lon),s.orbit.v/s.orbit.r+MOON.omega,.000005)
  m.act();m.expedite()
  near(s.time,GET.loi2)
  near(lunarTrack(s).lon/DEG,170.09)
  const fuel=s.sps
  m.advance(1/60,neutral())
  assert(s.telemetry.thrust>90000)
  m.expedite()
  assert(s.sps<fuel-400)
  assert.equal(s.telemetry.thrust,0)
  const circ=elements(MOON,s.orbit)
  near((circ.apo+MOON.radius-siteDatum)/1852,66.1,.3)
  near((circ.peri+MOON.radius-siteDatum)/1852,54.5,.16)
  near(circ.period,7122.8,.2)
  m.expedite()
  near(s.time,GET.undock-3)
  assert(!s.gear)
  m.act();m.step(3)
  near(s.time,GET.undock)
  near(lunarTrack(s).lon/DEG,116.21)
  assert(s.gear)
  m.act()
  near(lunarTrack(s).lon/DEG,-140.20)
  m.expedite()
  lunarView(f,s,false)
  assert.equal(f.light,0)
  m.expedite()
  near(lunarTrack(s).lon/DEG,39.39)
  assert(s.signal)
})
test('powered descent advances every display tick without freezing before high gate',()=>{
  const m=Mission.start('pdi','easy'),s=m.s
  // Downrange travel is west along the track. The site frame is turned.
  const west=()=>compass(s.descent.x,s.descent.z).west
  const a=lunarTrack(s),initial=west()
  m.act()
  near(lunarTrack(s).lon,a.lon,1e-8)
  assert.equal(m.speedFactor,1)
  for(let j=0;j<120;j++){
    const t=s.time,x=s.descent.x
    m.advance((j%2?16.733333333:16.6)/1000,neutral())
    near(s.time-t,1/60,1e-7)
    assert(s.descent.x>x+26)
  }
  near(west()-initial,3372,10)
  near(compass(s.descent.x,s.descent.z).north,0,1e-6)
  m.expedite()
  const p=sitePosition(s)
  assert(compass(p.x,p.z).west< -8000)
  m.advance(1/60,neutral())
  assert(sitePosition(s).x>p.x+2)
  m.expedite()
  // Takeover, 575 ft above the ground.
  assert(s.hold&&s.descent.h<185&&s.descent.h>165)
})
test('surveyed touchdown, historical lighting, anchored ascent and a finite pitch rate',()=>{
  const m=Mission.start('landed','easy'),s=m.s
  const loc=lunarTrack(s)
  near(loc.lon/DEG,SITE.lon,.00002)
  const sky=skyPositions(s.time)
  near(Math.asin(lunarDirection(loc,sky.sun)[1])/DEG,10.70,.03)
  near(Math.asin(lunarDirection(loc,sky.earth)[1])/DEG,59.36,.02)
  const f=new Frame(new Map())
  m.act();lunarView(f,s)
  // With the earlier hatch crawl, sunrise reaches the original porch
  // reference 370 s later. Keep the first-step lighting check too.
  near(Math.asin(f.sun.y)/DEG,14.022,.006)
  lunarView(f,{...s,time:393764})
  near(Math.asin(f.sun.y)/DEG,14.075,.006)
  lunarView(f,{...s,time:GET.eva})
  near(Math.asin(f.sun.y)/DEG,14.09,.01)
  const b=f.basis!,i=V(...b.slice(0,3)),j=V(...b.slice(3,6)),k=V(...b.slice(6,9))
  near(i.dot(j),0,.000001);near(i.cross(j).dot(k),1,.000001)
  const ascent=Mission.start('return','easy'),v=ascent.s
  // On the ground the position is in the site frame. In flight it is
  // west and north. Compare the two where the renderer puts them.
  const placed=()=>{const p=sitePosition(v),q=siteTurn(v,p,1);return V(q.x,p.y,q.z)}
  const base=placed()
  ascent.act()
  near(placed().distanceTo(base),0,.002)
  // Measure deg/s on the flight clock, independently of adaptive playback.
  ascent.rate=1
  const bed=footprint(v.descent.x,v.descent.z)
  let pitch=v.telemetry.pitch
  near(pitch,90+Math.atan(bed.dx)/DEG,.00005)
  for(let n=0;n<1800;n++){
    ascent.advance(1/60,neutral())
    assert(Math.abs(v.telemetry.pitch-pitch)*60<6.4)
    if(n>=360&&n<600)near(v.telemetry.pitch,90,.001)
    pitch=v.telemetry.pitch
  }
  near(pitch,36.8,.6)
  assert(sitePosition(v).x>100)
  ascent.expedite()
  assert.equal(v.phase,'rendezvous')
  near(v.orbit.r,MOON.radius+18520,.6)
  const expected=SITE.lon*DEG-v.descent.x/MOON.radius-(v.orbit.theta-v.descent.launchTheta)-MOON.omega*(v.time-GET.liftoff)
  near(lunarTrack(v).lon,expected,1e-7)
  near(lunarTrack(v).lon/DEG-12.99,.4196,.001)
  ascent.expedite()
  near(lunarTrack(v).lon/DEG,-147.12,.01)
})
test('approach survey decodes at both resolutions and pages agree in their borders',()=>{
  const bytes=gunzipSync(readFileSync('public/assets/world/tranquility-approach.bin'))
  for(const small of [false,true]){
    const scale=small?2:1,w=highWidth/scale
    const img=new Uint16Array(w*highHeight/scale)
    decodeMap(bytes,landingField,img,small)
    const k=(x:number,y:number)=>DataUtils.fromHalfFloat(img[y*w+x])-landingField.offset
    const x=Math.floor((16+(SITE.lon-22)*512)/scale),y=Math.floor((4816+(1.5-SITE.lat)*512)/scale)
    near(k(x,y),-1927.5,6)
    for(let i=0;i<896;i+=7){
      const j=Math.floor((4816+i)/scale)
      for(let x=0;x<32/scale;x++)assert.equal(k(5120/scale+x,j),k(x,j+928/scale))
    }
  }
})
