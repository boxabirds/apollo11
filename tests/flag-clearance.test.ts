import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {canPlant,evaAction} from '../src/flight/eva.ts'
import {flagPartner} from '../src/flight/operations.ts'
import {flagDepth,flagSeconds} from '../src/flight/flagProgram.ts'
import {job,windSite} from '../src/flight/fieldwork.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {flagAssembly} from '../src/world/flagKit.ts'
import {origin} from '../src/world/fieldKit.ts'
import {compass} from '../src/flight/terrain.ts'
import {DEG} from '../src/flight/math.ts'
import {flagBearing,preferredYaw} from '../src/flight/flagAccess.ts'

// Degrees clockwise from north of the fly, which runs along the
// crossbar, +x of the flag's frame.
const flyAzimuth=(yaw:number)=>{const p=compass(Math.cos(yaw),-Math.sin(yaw));return (Math.atan2(-p.west,p.north)/DEG+360)%360}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function prepare(x:number,z:number,heading:number){
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  s.age=171;s.hold=false
  Object.assign(a,{done:job.station,work:0,ladder:1,pilotAt:46,x,z,heading,
    partnerX:x-2.02,partnerZ:z+.363,partnerAngle:heading})
  return m
}

test('E43: the fly points 24° south of east, towards Eagle, as in AS11-40-5874',()=>{
  // ALSJ photogrammetry 4.4.2: "the flag points 24 degrees south of east".
  const s=prepare(6.52,8.47,0).s,a=s.astronaut
  evaAction(s)
  assert(Math.abs(flyAzimuth(a.flagYaw)-114)<.5,'fly azimuth '+flyAzimuth(a.flagYaw))
  // Eagle lies on the fly side of the staff.
  const toEagle=(Math.atan2(-compass(-a.flagX,-a.flagZ).west,compass(-a.flagX,-a.flagZ).north)/DEG+360)%360
  assert(Math.abs(toEagle-flyAzimuth(a.flagYaw))<25,'Eagle bearing '+toEagle)
  // A player walking up from any side turns the flag at most 16.6° off.
  for(const heading of [-3,-1.8,0,1.8,3]){
    const yaw=flagBearing({x:6.52,z:8.47,heading})
    if(yaw!=null)assert(Math.abs(flyAzimuth(yaw)-114)<=16.7+1e-6)
  }
})

test('turn only obstructed planting stances and preserve the chosen location',()=>{
  const s=prepare(6.52,8.47,0).s,a=s.astronaut
  evaAction(s)
  assert.equal(a.flagYaw,preferredYaw)
  let checked=0,turned=0
  for(const r of [6.401,7.7,9.5,11.41])for(let i=0;i<360;i++)for(const heading of [-1.8,0,1.8]){
    const theta=i*Math.PI/180,x=r*Math.cos(theta),z=r*Math.sin(theta)
    Object.assign(a,{x,z,heading,work:0})
    if(!canPlant(s))continue
    evaAction(s)
    assert.equal(a.work,job.flag)
    assert.equal(a.stanceX,x)
    assert.equal(a.stanceZ,z)
    assert(Math.abs(Math.hypot(a.flagX-x,a.flagZ-z)-.581)<1e-9)
    if(Math.abs(a.flagYaw-preferredYaw-.29*Math.sign(heading))>.00001)turned++
    for(let tick=0;tick<=100;tick++){
      const p=flagPartner(a,tick*flagSeconds/100)
      assert(Math.hypot(p.x,p.z)>5.03)
      assert(Math.hypot(p.x-windSite.x,p.z-windSite.z)>.56)
      assert(Math.hypot(p.x-x,p.z-z)>1.1)
    }
    checked++
  }
  assert(checked>2400&&turned>50)
})

test('a blocked bulk traverse keeps both pieces in hand until the player finds room',()=>{
  const s=prepare(4.134,5.143,-1.8).s,a=s.astronaut
  assert.equal(canPlant(s),false)
  evaAction(s)
  assert.equal(a.work,0)
  assert.equal(a.done,job.station)
  assert.equal(a.flag,false)
  assert.match(s.notice,/crew’s route/)
  Object.assign(a,{x:6.52,z:8.47})
  assert.equal(canPlant(s),true)
  evaAction(s)
  assert.equal(a.work,job.flag)
})

test('the pilot can arrive, back away, salute and leave the staff standing near both obstacles',()=>{
  for(const [x,z,yaw] of [[-.716,6.38,1.8],[.93,10.105,0],[.61,6.391,-1.8]]){
    const m=prepare(x,z,yaw),s=m.s,a=s.astronaut
    assert(canPlant(s))
    m.act()
    let wait=0,mark=Infinity
    // The flag job now goes on to the photographed salute and the
    // President's call (flight/ceremony.ts): wait after the job instead.
    for(let i=0;i<60*140&&wait<1080;i++){
      if(s.hold||wait===120)m.act()
      m.step(1/60)
      if(a.done===job.flag)wait++
      if(a.done===job.flag)mark=Math.min(mark,Math.hypot(a.partnerX-1.177,a.partnerZ-6.56))
      const dx=Math.abs(a.partnerX),dz=Math.abs(a.partnerZ)
      assert(Math.min(dx,dz)>.54||Math.max(dx,dz)>4.81)
      assert(Math.hypot(a.partnerX-windSite.x,a.partnerZ-windSite.z)>.47)
      assert(Math.hypot(a.partnerX-a.x,a.partnerZ-a.z)>.895)
      if(a.flag)assert(Math.hypot(a.partnerX-a.flagX,a.partnerZ-a.flagZ)>.46)
    }
    assert.equal(a.done,job.flag)
    assert.equal(wait,1080)
    // He reaches his mark. After a few seconds there he may walk about.
    assert(mark<.001)
    const g=flagAssembly(s,new Frame(new Map()))
    const tip=origin(g.lower)
    assert(Math.abs(tip.y-ground(tip.x,tip.z)+flagDepth)<.004)
  }
})

