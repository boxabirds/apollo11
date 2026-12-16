import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {migrateLunar} from '../src/flight/lunarSave.ts'
import {bowl,rimSite} from '../src/flight/crater.ts'
import {flagSite,reflectorSite,seismicSite} from '../src/flight/fieldwork.ts'
import {restYaw,thrustAxes,cabinAxes} from '../src/flight/eagle.ts'
import {DEG} from '../src/flight/math.ts'
import {lunarDirection,lunarTrack,skyPositions} from '../src/flight/lunar.ts'
import {SITE,SITE_YAW,compass,copyTerrain,footprint,fromCompass,ground,measured,setTerrain,siteBearing} from '../src/flight/terrain.ts'
import {launchAttitude} from '../src/flight/guidance.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lunarView} from '../src/world/celestial.ts'
import {siteTurn,surfaceFrame} from '../src/world/lander.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const near=(a:number,b:number,e:number,label='')=>assert(Math.abs(a-b)<=e,`${label} ${a} is not within ${e} of ${b}`)
// Degrees clockwise from north, looking down, of a site-frame direction.
const azimuth=(x:number,z:number)=>{const p=compass(x,z);return (Math.atan2(-p.west,p.north)/DEG+360)%360}

test('the site frame is turned 13.3° left of west, as Eagle came to rest',()=>{
  // Mission Report table 9.6-IV: yaw 13.32° (abort) and 13.23° (primary).
  near(SITE_YAW/DEG,13.3,.1)
  near(restYaw,13.3,.1)
  // The ladder leaves along +x, about 257° true (photogrammetry §4.4.2).
  near(azimuth(1,0),256.7,.01)
  // +z is the crew's right, the +Y strut, north by a little west.
  near(azimuth(0,1),346.7,.01)
  const p=fromCompass(120,-45),q=compass(p.x,p.z)
  near(q.west,120,1e-9);near(q.north,-45,1e-9)
  near(siteBearing(Math.PI/2),Math.PI/2-SITE_YAW,1e-12)
  const front=V(0,0,1).transformDirection(surfaceFrame(0,0,0))
  near(azimuth(front.x,front.z),256.7,1.5,'window heading on the local slope')
})

test('the Sun stands in the east and Eagle\'s shadow falls to the right of the ladder',()=>{
  const m=Mission.start('landed','easy'),s=m.s,f=new Frame(new Map())
  lunarView(f,s)
  const sky=skyPositions(s.time),here=lunarTrack(s)
  const [west,up,north]=lunarDirection(here,sky.sun)
  near(Math.asin(f.sun.y),Math.asin(up),1e-6)
  // The same Sun, expressed in the site frame.
  const turned=fromCompass(west,north)
  // Within the few centimetres between Eagle and the nominal site.
  near(f.sun.x,turned.x,1e-6);near(f.sun.z,turned.z,1e-6)
  near(azimuth(f.sun.x,f.sun.z),89,3,'Sun azimuth')
  // Shadows point down-Sun: forward of the cabin and to the crew's right,
  // out of the commander's left window (Armstrong, 1969 debrief).
  assert(-f.sun.x>.9&&-f.sun.z>.15&&-f.sun.z<.3,'shadow '+[-f.sun.x,-f.sun.z])
  // Earth: "twenty-three degrees west of the zenith" (Armstrong, ALSJ 102:38:20).
  near(Math.asin(f.earth.y)/DEG,90-23,8,'Earth elevation')
  near(azimuth(f.earth.x,f.earth.z),270,12,'Earth azimuth')
  assert.equal(f.skyYaw,SITE_YAW)
  // In orbit the frame stays on the compass.
  const orbit=Mission.start('loi','easy')
  lunarView(f,orbit.s,false)
  assert.equal(f.skyYaw,0)
})

test('the survey is read at its true bearing, so Little West crater lies due east',()=>{
  // The DTM puts the bowl's low point 66 m east and 10.5 m north of the
  // mound that Eagle's descent stage left in the stereo model.
  near(azimuth(bowl.x,bowl.z),81,.1)
  near(Math.hypot(bowl.x,bowl.z),66.8,.1)
  near(measured(bowl.x,bowl.z),ground(bowl.x,bowl.z),.6)
  let low=Infinity,at={x:0,z:0}
  for(let x=-100;x<=100;x+=2)for(let z=-100;z<=100;z+=2){
    if(Math.hypot(x,z)<30)continue
    const h=measured(x,z)
    if(h<low){low=h;at={x,z}}
  }
  near(azimuth(at.x,at.z),81,6,'lowest ground within 100 m')
  near(Math.hypot(at.x,at.z),67,6)
  const s=Mission.field('crater','easy').s,rim=rimSite(s)
  near(azimuth(rim.x+s.descent.x,rim.z+s.descent.z),80,3,'rim')
})

test('the descent stage in the stereo model is not ground, and Eagle rests as recorded',()=>{
  // Level, sloping ground where the model had a 1.6 m mound: within 12 cm
  // of a plane over the footprint of the four pads.
  const bed=footprint(0,0)
  for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++){
    if(Math.hypot(x,z)>4.3)continue
    near(measured(x,z),bed.height+bed.dx*x+bed.dz*z,.12,'ground at '+[x,z])
  }
  // Mission Report table 9.6-IV: pitch 4.40° up, roll 0.46°, yaw 13.2–13.3°.
  const rest=launchAttitude(0,0)
  near(rest.pitch,4.4,1.2,'pitch at rest')
  near(Math.abs(rest.bank),.46,.5,'roll at rest')
  // Loading the survey again changes nothing.
  const before=ground(3.1,-2.2)
  setTerrain(copyTerrain()!)
  assert.equal(ground(3.1,-2.2),before)
})

test('the instruments keep their mapped places in Eagle\'s frame and so their true bearings',()=>{
  // Photogrammetry §4.4.2: the flag stood 10.7 m from the centre of the LM.
  near(Math.hypot(flagSite.x,flagSite.z),10.7,.1)
  // North-west of Eagle, with both packages to the south.
  near(azimuth(flagSite.x,flagSite.z),309,3,'flag')
  near(azimuth(reflectorSite.x,reflectorSite.z),186,3,'reflector')
  near(azimuth(seismicSite.x,seismicSite.z),180,3,'seismometer')
})

test('pitch and roll act about the yawed cabin, and the cabin axes turn onto the site',()=>{
  const level=thrustAxes(1,10,0,0)
  near(level.west,-Math.sin(10*DEG),1e-12);near(level.north,0,1e-12)
  // Yawed left, a pitch-back pushes east and a little north (away from
  // where the windows face, south of west).
  const yawed=thrustAxes(1,10,0,restYaw)
  near(yawed.west,-Math.sin(10*DEG)*Math.cos(SITE_YAW),1e-12)
  near(yawed.north,Math.sin(10*DEG)*Math.sin(SITE_YAW),1e-12)
  const done=cabinAxes(3,4,restYaw)
  near(done.forward,3,1e-12);near(done.right,4,1e-12)
  // Before the turn, forward is west.
  const west=fromCompass(1,0),before=cabinAxes(west.x,west.z,0)
  near(before.forward,1,1e-12);near(before.right,0,1e-12)
})

test('the approach comes in from due east and the cabin ends square to the site frame',()=>{
  const m=Mission.start('final','easy'),s=m.s,d=s.descent
  const start=compass(d.x,d.z)
  assert(start.west<-50,'east of the site at handover: '+start.west)
  near(start.north,0,2,'on the track')
  near(d.yaw,0,1e-9)
  const first=siteTurn(s,d,1)
  near(first.heading,-SITE_YAW,1e-9)
  if(s.hold)m.act()
  let turned=Infinity
  for(let i=0;i<60*400&&s.phase==='final'&&!s.failure;i++){
    m.step(1/60)
    if(d.yaw>=restYaw&&turned===Infinity)turned=d.h
    if(d.h<25)assert.equal(d.yaw,restYaw)
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,'landed')
  assert(turned>=25,'turn complete at '+turned)
  near(siteTurn(s,d,1).heading,0,1e-12)
})

test('an older save keeps its ground when the frame turns',()=>{
  const m=Mission.start('eva','easy','nz'),s=m.s,d=s.descent
  // A manual landing 40 m west and 25 m north, saved in compass metres.
  Reflect.deleteProperty(d,'siteFrame');Reflect.deleteProperty(d,'yaw')
  d.x=40;d.z=25;d.aimX=40;d.aimZ=25
  const prints=structuredClone(s.astronaut.prints),time=s.time
  migrateLunar(s,Mission.start)
  const p=compass(d.x,d.z)
  near(p.west,40,1e-9);near(p.north,25,1e-9)
  assert.equal(d.yaw,restYaw);assert.equal(d.siteFrame,1)
  near(d.floor,ground(d.x,d.z),.6)
  assert.deepEqual(s.astronaut.prints,prints)
  assert.equal(s.time,time);assert.equal(s.flag,'nz')
  const again=structuredClone(s)
  migrateLunar(s,Mission.start)
  assert.deepEqual(s,again)
  near(lunarTrack(s).lat/DEG,SITE.lat+25/30323.35,1e-5)
  for(let i=0;i<120;i++)m.step(1/60)
  assert.equal(s.failure,'')
})
