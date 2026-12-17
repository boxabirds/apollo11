import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mission} from '../src/flight/mission.ts'
import {SEP1,SEP2} from '../src/flight/saturn.ts'
import {Frame,M,V,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {launchCloud,smokeHeader,cloudStart,cloudEnd,padGround,padTop,trenchMouth,trenchNorth,earlyClimb,
  thrustLevel,trenchFeed,padFeed,flameExposure,flameFlicker,trenchFloor,bakeInterval} from '../src/world/launchCloud.ts'
import {padFloor,eyeClearance,keepAbove} from '../src/world/padFloor.ts'
import {iceShower,deckSpray,collarStrength,retroLevel,retroRockets,stageVfx,solid,hydrogen} from '../src/world/plumes.ts'
import {tankFrost,showroom} from '../src/world/launcher.ts'
import {launchView} from './launchView.ts'

const earthwork=9      // surface class of concrete and gravel, models/kit.mjs
const storageDistance=380   // the propellant spheres stand beyond this
const towerTop=116   // launch umbilical tower above the deck, metres
// The solved flow as shipped: scripts/launch-smoke.py, packed by scripts/launch-smoke-pack.py.
const smokeFile=readFileSync('public/assets/world/launch-smoke.bin')
const smoke=smokeHeader(smokeFile.buffer.slice(smokeFile.byteOffset,smokeFile.byteOffset+smokeFile.byteLength) as ArrayBuffer)
const frames=smoke.header.frames
const copy=(t:number)=>structuredClone(launchCloud(frames,t))
const frameAt=(t:number)=>frames[launchCloud(frames,t).a]

test('the launch cloud is a function of mission time alone',()=>{
  const direct=copy(12.4)
  for(const t of [-8,-2,300,3,cloudEnd+20,0])launchCloud(frames,t)
  assert.deepEqual(copy(12.4),direct)
  // Scrubbing backwards or starting at a chapter gives the cloud of that instant.
  const earlier=copy(-1.5)
  launchCloud(frames,200)
  assert.deepEqual(copy(-1.5),earlier)
})

test('the solved frames are in order, close together while the fronts are fast, and within the download budget',()=>{
  assert(smokeFile.byteLength<6e6,String(smokeFile.byteLength))
  assert(smoke.header.source.startsWith('scripts/launch-smoke.py'))
  assert(frames[0].t<cloudStart+.5&&frames[frames.length-1].t>=45)
  let end=0
  for(const [i,f] of frames.entries()){
    if(i)assert(f.t>frames[i-1].t)
    // Each image is a WebP that starts where the last one ended.
    assert.equal(f.at,end);end+=f.bytes
    const at=smoke.images+f.at
    assert.equal(smokeFile.toString('latin1',at,at+4),'RIFF')
    assert.equal(smokeFile.toString('latin1',at+8,at+12),'WEBP')
    // Between two frames the fastest gas crosses a small part of the box:
    // each is carried along its own flow to the time shown, not faded in.
    if(i&&f.t<14)assert(f.t-frames[i-1].t<.41)
    // In its first second it is still inside the trench, in a box hardly larger than that.
    if(i&&f.t>cloudStart+1)assert(f.speed*(f.t-frames[i-1].t)<.2*Math.max(...f.size),'far between frames at '+f.t)
  }
  assert.equal(smoke.images+end,smokeFile.byteLength)
  // Phones keep every other cell, so every size must halve.
  for(const n of [...smoke.header.dims,...smoke.header.flow])assert.equal(n%2,0)
})

test('the cloud starts at ignition, leaves both trench mouths and passes the tower',()=>{
  assert.equal(launchCloud(frames,cloudStart).strength,0)
  assert.equal(launchCloud(frames,-20).strength,0)
  assert.equal(thrustLevel(-4),0)
  assert(thrustLevel(-1)>.9&&thrustLevel(0)===1)
  // Film 255-S-4655: heavy smoke within a second of the first flash, well before the thrust rises.
  assert(trenchFeed(-6)>0&&trenchFeed(-4.5)>.5&&trenchFeed(-4.5)<.9&&trenchFeed(-1)>.9)
  // Through the launcher's opening until the plume is wider than it, then partly onto the deck.
  assert(trenchFeed(5)===1&&trenchFeed(13)===0)
  assert(padFeed(4)===0&&padFeed(9)>.9&&padFeed(15)===0)
  // Out of both ends before the vehicle moves.
  const ignition=frameAt(-3)
  assert(ignition.north>trenchNorth+20&&ignition.south<-trenchMouth-20,JSON.stringify(ignition))
  // KSC-69PC-442, about T+5 s: both clouds well out and some 70% of the tower high.
  const five=frameAt(5)
  assert(five.north>220&&five.south<-220)
  assert(five.top>.55*towerTop,String(five.top))
  // S69-39526: well above the tower. Its nozzles stand 385 pixels above the
  // deck where the tower is 205 tall, some 218 m: T+14 s on the simulated climb.
  assert(Math.abs(earlyClimb(14)-218)<8)
  const photographed=frameAt(14)
  assert(photographed.top>1.5*towerTop,String(photographed.top))
  for(const f of frames)assert(f.lo[1]>=padGround-2)
})

test('the cloud is one piece, standing on the ground, from ignition on',()=>{
  // Measured when the frames were packed: the share of the smoke inside the
  // level where the image pass draws its surface that is not joined to the rest.
  for(const f of frames){
    if(f.t<cloudStart+1)continue
    assert(f.grounded,'off the ground at '+f.t)
    assert(f.loose<(f.t<=20?.01:.03),'loose smoke at '+f.t+': '+f.loose)
  }
  // The fronts only advance while they are fed, and nothing shrinks back between frames.
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i]
    if(b.t>12)break
    assert(b.north>=a.north-6&&b.south<=a.south+6,'front fell back at '+b.t)
  }
})

test('hot smoke rises: nothing the size of a billow sinks, anywhere or at any time',()=>{
  // The exhaust goes down only where the engines drive it, in the trench and at the foot of the plume.
  let seen=0
  for(const f of frames){
    assert(f.sinking<1,'a region of '+f.sinking+' billows sinks at '+f.t)
    if(f.t<-4)continue
    assert(f.rise>0,'mean '+f.rise+' m/s at '+f.t)
    assert(f.riseNear>=0,'mean near the launcher '+f.riseNear+' m/s at '+f.t)
    if(f.t>=3&&f.t<=14){assert(f.riseNear>.5,'hardly rises at the launcher at '+f.t+': '+f.riseNear);seen++}
  }
  assert(seen>20)
  // The solver has no weight on smoke and drives no gas down outside the jet.
  const solver=readFileSync('scripts/launch-smoke.py','utf8')
  assert(solver.includes("u[1]+=DT*gravity*(1-1/(1+hotness*temp))"))
})

test('the smoke is grey: its colour comes from the fires that light it',()=>{
  const image=readFileSync('src/gpu/launchCloud.wgsl','utf8')
  const colour=(name:string)=>image.match(new RegExp('const '+name+'=vec3f\\(([^)]*)\\)'))![1].split(',').map(Number)
  const tinge=(c:number[])=>(Math.max(...c)-Math.min(...c))/Math.max(...c)
  assert(tinge(colour('greySmoke'))<.02&&tinge(colour('whiteSteam'))<.02)
  assert(tinge(colour('freshSoot'))<.25)
  // Both fires follow the engines, unsteadily, as a function of mission time.
  for(let t=-6;t<20;t+=.037){const k=flameFlicker(t);assert(k>.75&&k<1.25&&k===flameFlicker(t))}
})

test('the default camera keeps the flame and the engines in view until the tower is clear, and sees no smoke adrift',()=>{
  // The packer traced each frame of smoke from this camera. Solve and pack
  // again if the camera moves (scripts/launch-smoke-feeds.mts).
  const path=new Map(launchView(-6,14,.2).map(v=>[v.t,v]))
  let checked=0
  for(const f of frames){
    const view=path.get(f.t)
    if(f.t>14||!view)continue
    assert(f.eye,'not traced at '+f.t)
    assert(Math.hypot(...f.eye.map((x,i)=>x-view.eye[i]))<1,'the default camera has moved at '+f.t)
    assert(f.adrift!<.002,'smoke adrift at '+f.t+': '+f.adrift)
    // Release to tower clear.
    if(f.t>=.3&&f.t<=10){
      assert(f.engines!<.35,'engines hidden at '+f.t+': '+f.engines)
      assert(f.flame!<.5,'flame hidden at '+f.t+': '+f.flame)
      checked++
    }
  }
  assert(checked>=24,String(checked))
})

test('between frames the box moves without a jump, and the cloud lingers for minutes and thins',()=>{
  let prev=copy(cloudStart+.5)
  for(let t=cloudStart+.5+1/60;t<90;t+=1/60){
    const c=copy(t)
    assert(c.mix>=0&&c.mix<=1&&c.since>=0&&c.until>=0)
    if(prev.strength&&c.strength)for(let i=0;i<3;i++){
      assert(Math.abs(c.lo[i]-prev.lo[i])<3&&Math.abs(c.size[i]-prev.size[i])<4,'box jumps at '+t)
    }
    prev=c
  }
  assert(launchCloud(frames,120).strength===1)
  assert(launchCloud(frames,300).strength>.2)
  assert.equal(launchCloud(frames,cloudEnd).strength,0)
  // After the last frame it is carried by the wind, spreads and thins, all smoothly.
  const last=frames[frames.length-1].t
  let before=copy(last+1)
  assert(before.a===before.b&&before.thin<=1&&before.thin>.9)
  for(let t=last+6;t<cloudEnd;t+=5){
    const c=copy(t)
    assert(c.thin<before.thin&&c.thin>.25*before.thin)
    assert(c.strength<=before.strength&&before.strength-c.strength<.03)
    assert(c.size.every((v,i)=>v>=before.size[i]))
    assert(Math.abs(c.lo[1]-before.lo[1])<1e-9)
    before=c
  }
  const a=copy(last+30).drift.slice(),b=copy(last+90).drift
  assert(Math.hypot(b[0]-a[0],b[2]-a[2])>20)
})

test('the grid is solved again only when mission time has moved far enough to show',()=>{
  assert.equal(bakeInterval(-3),0)
  assert.equal(bakeInterval(20),0)
  // The solved frames run most of a minute: every render until they end.
  assert.equal(bakeInterval(60),0)
  assert(bakeInterval(100)>0&&bakeInterval(200)>=bakeInterval(100)&&bakeInterval(200)<=.25)
})

test('the trench floor meets grade to the north and the crawlerway to the south',()=>{
  assert(Math.abs(trenchFloor(0)-(padTop-12.8))<1e-9)
  assert.equal(trenchFloor(400),padGround)
  assert.equal(trenchFloor(-600),padGround)
  let prev=trenchFloor(-600)
  for(let x=-600;x<=400;x+=.5){
    const y=trenchFloor(x)
    assert(y>=padGround&&y<=padTop&&Math.abs(y-prev)<.2)
    prev=y
  }
})

test('the climb fit used for cloud and ice follows the simulated ascent',()=>{
  const m=Mission.start('sic','easy')
  const start=m.s.orbit.r
  for(const t of [3,5,8,12]){
    while(m.s.time<t-1e-9)m.step(Math.min(1/60,t-m.s.time))
    const h=m.s.orbit.r-start
    assert(Math.abs(earlyClimb(t)-h)<Math.max(1.5,.05*h),t+': '+earlyClimb(t)+' vs '+h)
  }
  assert.equal(earlyClimb(0),0)
})

test('ice falls from ignition until the tower is cleared and never rises',()=>{
  const f=new Frame(new Map())
  // Stand back, so no piece is culled behind the eye.
  f.cam.eye.set(0,40,400);f.cam.target.set(0,40,0);f.cam.build(1.6)
  const count=(t:number)=>{f.reset();return iceShower(f,M(),t)}
  assert.equal(count(-4),0)
  assert(count(-2)>20)
  assert(count(3)>140)
  assert(count(9)>80)
  assert.equal(count(20),0)
  // Pieces only move down once released, and stay beside the vehicle.
  const heights=(t:number)=>{
    f.reset();f.cam.eye.set(0,40,400);f.cam.target.set(0,40,0);f.cam.build(1.6)
    iceShower(f,M(),t)
    return Array.from({length:f.particles},(_,i)=>V().fromArray(f.effects,i*20))
  }
  for(const p of heights(4)){
    assert(p.y<earlyClimb(4)+84&&p.y>-3.01)
    assert(Math.hypot(p.x,p.z)<26)
  }
  // The same instant always gives the same shower.
  f.reset();f.clock=3;iceShower(f,M(),2.5)
  const first=f.effects.slice(0,f.particles*20)
  f.reset();f.clock=977;iceShower(f,M(),2.5)
  assert.deepEqual(f.effects.slice(0,f.particles*20),first)
  f.reset()
  assert.equal(deckSpray(f,M(),0),0)
  assert(deckSpray(f,M(),4)>20)
  assert.equal(deckSpray(f,M(),30),0)
})

test('frost, exposure, collar and retrorockets follow their events',()=>{
  assert.equal(tankFrost(-600),1)
  assert(tankFrost(12)<.3&&tankFrost(12)>.1)
  assert.equal(tankFrost(80),0)
  assert.equal(flameExposure(-10),1)
  assert(flameExposure(2)<.75&&flameExposure(2)>.6)
  assert.equal(flameExposure(60),1)
  for(let t=-10,prev=1;t<70;t+=1/60){
    const e=flameExposure(t)
    assert(Math.abs(e-prev)<.02)
    prev=e
  }
  // AS-506 passed Mach 1 at 66.3 s near 7.7 km.
  assert.equal(collarStrength(.85,6000),0)
  assert(collarStrength(1.02,7700)>.95)
  assert.equal(collarStrength(1.35,10000),0)
  assert.equal(collarStrength(1.02,14000),0)
  assert.equal(retroLevel('first',-.01),0)
  assert(retroLevel('first',.3)>.99)
  assert.equal(retroLevel('first',.541+.15),0)
  assert(retroLevel('second',1.2)>.99)
  assert.equal(retroLevel('second',1.8),0)
  const f=new Frame(new Map())
  retroRockets(f,M(),'first',.2)
  assert.equal(f.jetCount,8)
  for(let i=0;i<8;i++){
    assert.equal(f.jets[i*16+11],solid)
    // Forward and outward: the exhaust climbs the stage that is falling back.
    const axis=V().fromArray(f.jets,i*16+4),exit=V().fromArray(f.jets,i*16)
    assert(axis.y>.98&&axis.dot(V(exit.x,0,exit.z).normalize())>.1)
  }
  f.reset();retroRockets(f,M(),'second',.5)
  assert.equal(f.jetCount,4)
  f.reset();retroRockets(f,M(),'first',2)
  assert.equal(f.jetCount,0)
})

test('five running J-2 engines each show a plume and a glow at the exit',()=>{
  const f=new Frame(new Map())
  f.cam.eye.set(60,40,0);f.cam.target.set(0,44,0);f.cam.build(1.6)
  stageVfx(f,M(),300,0)
  assert.equal(f.jetCount,5)
  assert.equal(f.particles,5)
  for(let i=0;i<5;i++)assert.equal(f.jets[i*16+11],hydrogen)
  f.reset();f.cam.build(1.6)
  stageVfx(f,M(),SEP2+60,0)
  assert.equal(f.jetCount,1)
  assert.equal(f.particles,1)
  f.reset();f.cam.build(1.6)
  stageVfx(f,M(),SEP1-40,2000)
  assert.equal(f.particles,0)
})

test('the pad floor is never below the drawn mound, ramp or launcher base',()=>{
  const bytes=gunzipSync(readFileSync('public/assets/models/pad.mesh'))
  const n=bytes.readUInt32LE(4)
  let lowest=Infinity,checked=0
  for(let i=0;i<n;i++){
    const p=16+i*VERTEX_BYTES
    const x=bytes.readFloatLE(p),y=bytes.readFloatLE(p+4),z=bytes.readFloatLE(p+8)
    lowest=Math.min(lowest,y)
    // Earthworks only: pipes and masts are not ground, and the slabs under
    // the two storage spheres are thinner than the eye clearance.
    if(y>padTop+.02||bytes[p+19]!==earthwork||Math.hypot(x,z)>storageDistance)continue
    assert(padFloor(x,z)>=y-.02,[x,y,z].join())
    checked++
  }
  assert(checked>60&&eyeClearance>.5)
  // The berm goes below grade, so nothing hangs above the ground plane.
  assert(lowest<padGround-.2)
  const deck=gunzipSync(readFileSync('public/assets/models/deck.mesh'))
  for(let i=0;i<deck.readUInt32LE(4);i++){
    const p=16+i*VERTEX_BYTES
    const x=deck.readFloatLE(p),y=deck.readFloatLE(p+4),z=deck.readFloatLE(p+8)
    if(y<=.2)assert(padFloor(x,z)>=y-.02,[x,y,z].join())
  }
  assert.equal(padFloor(2000,2000),padGround)
  // Continuous, so an orbiting eye is never thrown upwards.
  for(const z of [0,15,40,70])for(let x=-500,prev=padFloor(-500,z);x<=200;x+=.25){
    const y=padFloor(x,z)
    assert(Math.abs(y-prev)<.6,x+','+z)
    prev=y
  }
})

test('no outside camera position goes under the pad, at any angle, zoom or pan',()=>{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  const f=new Frame(new Map())
  const m=Mission.start('count','easy')
  let views=0,lifted=0
  for(const t of [-8,-1,2,6,12,25]){
    while(m.s.time<t-1e-9&&!m.s.failure){
      if(m.s.hold)m.act()
      m.step(Math.min(1/60,t-m.s.time))
    }
    for(const mode of [0,1])for(const zoom of [.4,1,3])for(const pitch of [-1.53,-.8,-.2,.4])for(const yaw of [0,1.3,2.6,-2])for(const pan of [0,.9]){
      w.reset();w.mode=mode
      Object.assign(w,{zoom,pitch,yaw,panX:pan,panY:-pan})
      f.reset()
      w.draw(f,m.s,1.6,0)
      const before=f.cam.eye.clone()
      w.frameCamera(f,m.s)
      assert(f.site,'site at '+t)
      const eye=f.cam.eye.clone().applyMatrix4(f.site.clone().invert())
      assert(eye.y>=padFloor(eye.x,eye.z)+eyeClearance-1e-6,JSON.stringify({t,mode,zoom,pitch,yaw,pan,eye:eye.toArray()}))
      assert(!keepAbove(f.cam,f.site))
      if(pitch<-.7&&zoom>=1)lifted++
      views++
      assert(before.distanceTo(f.cam.eye)<1e5)
    }
  }
  assert(views===6*2*3*4*4*2&&lifted>0)
  // High in the climb the clamp is off: the ground is out of reach.
  while(m.s.time<60)m.step(1/30)
  f.reset();w.reset();w.draw(f,m.s,1.6,0)
  assert.equal(f.site,undefined)
  assert(f.cloud&&Math.abs(f.cloud.time-m.s.time)<1e-9)
})

test('the frame carries mission time, not the render clock, to the cloud and the ice',()=>{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  const m=Mission.start('sic','easy')
  while(m.s.time<4)m.step(1/60)
  const draw=(clock:number)=>{
    const f=new Frame(new Map())
    f.clock=clock
    w.reset();w.draw(f,m.s,1.6,clock)
    return f
  }
  const a=draw(10),b=draw(4321.5)
  assert.equal(a.cloud!.time,m.s.time)
  assert.equal(b.cloud!.time,m.s.time)
  assert(a.late>100&&a.late===b.late)
  // Paused: the same state drawn later is the same shower, piece for piece.
  const tail=(f:Frame)=>f.effects.slice((f.particles-f.late)*20,f.particles*20)
  assert.deepEqual(tail(a),tail(b))
  assert(a.exposure<.75)
})

test('the title screen shows the same launch: cloud, flame, ice and a camera above ground',()=>{
  const f=new Frame(new Map())
  f.menu=true
  showroom(f,1.6)
  assert(f.cloud&&f.cloud.time>4&&f.cloud.time<9)
  assert(launchCloud(frames,f.cloud.time).strength===1&&frameAt(f.cloud.time).top>0)
  assert(f.late>100&&f.jetCount===5&&f.params[143]>0)
  assert(f.params[158]>earlyClimb(f.cloud.time))
  assert(f.site&&!keepAbove(f.cam,f.site))
})

test('the 1969 ground imagery and its source are in place',()=>{
  for(const name of ['pad.webp','coast.webp']){
    const size=statSync('public/assets/world/'+name).size
    assert(size>400_000&&size<2_600_000,name+' '+size)
  }
  assert(existsSync('scripts/inputs/world/usda-1969-1kk-113.jp2'))
  const notes=readFileSync('scripts/inputs/README.md','utf8')
  assert(notes.includes('CYS-1KK-113')&&notes.includes('cape1969.py'))
  const sky=readFileSync('src/gpu/sky.wgsl','utf8')
  // The patch that hid the present-day tower under the 1969 pad is no longer needed.
  assert(!sky.includes('modern tower'))
})
