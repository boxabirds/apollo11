import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mission} from '../src/flight/mission.ts'
import {SEP1,SEP2} from '../src/flight/saturn.ts'
import {Frame,M,V,VERTEX_BYTES} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {launchCloud,cloudStart,cloudEnd,maxParcels,parcelCount,padGround,padTop,trenchMouth,earlyClimb,
  thrustLevel,trenchFeed,padFeed,flameExposure,trenchFloor,bakeInterval} from '../src/world/launchCloud.ts'
import {padFloor,eyeClearance,keepAbove} from '../src/world/padFloor.ts'
import {iceShower,deckSpray,collarStrength,retroLevel,retroRockets,stageVfx,solid,hydrogen} from '../src/world/plumes.ts'
import {tankFrost,showroom} from '../src/world/launcher.ts'

const earthwork=9      // surface class of concrete and gravel, models/kit.mjs
const storageDistance=380   // the propellant spheres stand beyond this
const towerTop=116   // launch umbilical tower above the deck, metres
const copy=(t:number)=>{
  const c=launchCloud(t)
  return {count:c.count,parcels:Array.from(c.parcels.subarray(0,c.count*8)),min:[...c.min],max:[...c.max],drift:[...c.drift],churn:c.churn,strength:c.strength}
}
const weight=(c:ReturnType<typeof copy>)=>{let sum=0;for(let i=0;i<c.count;i++)sum+=c.parcels[i*8+4];return sum}

test('the launch cloud is a function of mission time alone',()=>{
  const direct=copy(12.4)
  for(const t of [-8,-2,300,3,cloudEnd+20,0])launchCloud(t)
  assert.deepEqual(copy(12.4),direct)
  // Scrubbing backwards or starting at a chapter gives the cloud of that instant.
  const earlier=copy(-1.5)
  launchCloud(200)
  assert.deepEqual(copy(-1.5),earlier)
  assert(parcelCount<=maxParcels)
})

test('the cloud starts at ignition, leaves both trench mouths and passes the tower',()=>{
  assert.equal(launchCloud(cloudStart).count,0)
  assert.equal(launchCloud(-20).count,0)
  assert.equal(thrustLevel(-4),0)
  assert(thrustLevel(-1)>.9&&thrustLevel(0)===1)
  // Smoke before mainstage, then the full flow.
  assert(trenchFeed(-4.5)>0&&trenchFeed(-4.5)<.25&&trenchFeed(-1)>.9)
  assert.equal(trenchFeed(11),0)
  assert(padFeed(0)===0&&padFeed(6)===1&&padFeed(15)===0)
  const sides=(t:number)=>{
    const c=copy(t)
    let north=0,south=0,top=-Infinity
    for(let i=0;i<c.count;i++){
      const [x,y,,r]=c.parcels.slice(i*8,i*8+4)
      if(x-r>trenchMouth)north++
      if(x+r<-trenchMouth)south++
      top=Math.max(top,y+r)
    }
    return {north,south,top,c}
  }
  const ignition=sides(-1)
  assert(ignition.c.count>8&&ignition.north>0&&ignition.south>0)
  // KSC-69PC-442, about T+5 s: both clouds well out and some 70% of the tower high.
  const five=sides(5)
  assert(five.north>6&&five.south>6)
  assert(five.c.max[0]>220&&five.c.min[0]<-220)
  assert(five.top>.55*towerTop)
  // S69-39526, about T+12 s: as high as the tower and beyond.
  const twelve=sides(12)
  assert(twelve.top>1.5*towerTop,String(twelve.top))
  for(const t of [-1,5,12,60])assert(launchCloud(t).min[1]>=padGround-1.001)
})

test('the cloud lingers for minutes and thins without a jump',()=>{
  assert(launchCloud(120).strength===1&&launchCloud(120).count>40)
  assert(launchCloud(300).count>20&&launchCloud(300).strength>.2)
  assert.equal(launchCloud(cloudEnd).count,0)
  // Sixty steps a second from before ignition: no parcel pops in or out
  // and the box moves at the speed of the gas, not in jumps.
  let prev=copy(cloudStart-.5)
  for(let t=cloudStart-.5+1/60;t<40;t+=1/60){
    const c=copy(t)
    // A parcel comes to full strength in a tenth of a second, inside the trench or at the pad edge.
    assert(Math.abs(weight(c)-weight(prev))<.05*weight(prev)+.3,'weight at '+t)
    assert(c.count-prev.count<=4)
    // A parcel with no neighbour a step ago is new, and must start faint.
    for(let i=0;i<c.count;i++){
      const at=c.parcels.slice(i*8,i*8+3)
      let near=false
      for(let j=0;j<prev.count&&!near;j++)near=Math.hypot(at[0]-prev.parcels[j*8],at[1]-prev.parcels[j*8+1],at[2]-prev.parcels[j*8+2])<9
      // or still be in the trench or on the deck it comes out of.
      const source=Math.abs(at[0])<trenchMouth+26&&at[1]<padTop+30
      assert(near||source||c.parcels[i*8+4]<.03,'parcel pops in at '+t)
    }
    prev=c
  }
  // The same holds in fast-forward, where a step covers several seconds.
  let total=weight(copy(40))
  for(let t=45;t<cloudEnd;t+=5){
    const w=weight(copy(t))
    assert(w<=total+1e-9,'thins at '+t)
    // The last faint parcels drop out together: 0.004 each at most.
    assert(total-w<.12*total+.004*parcelCount+.2,'step at '+t)
    total=w
  }
  // Fine structure rides with the wind and the mean rise.
  const a=launchCloud(30).drift.slice(),b=launchCloud(90).drift
  assert(b[1]>a[1]&&Math.hypot(b[0]-a[0],b[2]-a[2])>10)
})

test('parcels stay rooted to the ground while young and drift free when old',()=>{
  const rootedShare=(t:number)=>{
    const c=copy(t)
    return Array.from({length:c.count},(_,i)=>c.parcels[i*8+7])
  }
  assert(rootedShare(8).every(x=>x===1))
  assert(rootedShare(120).every(x=>x>0&&x<1))
  assert(rootedShare(260).every(x=>x===0))
  // The grid box reaches the ground for as long as anything is rooted.
  assert(Math.abs(launchCloud(30).min[1]-padGround)<1e-9)
  // A ground bank surrounds the mound: low parcels in every quadrant by tower clear.
  const c=copy(9)
  const low=[0,0,0,0]
  for(let i=0;i<c.count;i++){
    const [x,y,z,r]=c.parcels.slice(i*8,i*8+4)
    if(y-r<padGround+3&&r<45)low[(x>0?1:0)+(z>0?2:0)]++
  }
  assert(low.every(n=>n>=4),low.join())
})

test('the default camera keeps clear of the cloud through tower clear',()=>{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  const f=new Frame(new Map())
  const m=Mission.start('count','easy')
  for(const t of [-2,0,3,6,9,12,20]){
    while(m.s.time<t-1e-9&&!m.s.failure){
      if(m.s.hold)m.act()
      m.step(Math.min(1/60,t-m.s.time))
    }
    f.reset();w.reset();w.draw(f,m.s,1.6,0)
    const eye=f.cam.eye.clone().applyMatrix4(f.cloud!.matrix.clone().invert())
    const c=copy(m.s.time)
    for(let i=0;i<c.count;i++){
      const [x,y,z,r]=c.parcels.slice(i*8,i*8+4)
      const beside=Math.hypot(eye.x-x,eye.z-z)
      // Outside the head, and not under it where its stem stands.
      assert(beside>r||eye.y>y+r,'inside a parcel at '+t+': '+[x,y,z,r].map(v=>v.toFixed(0)).join())
    }
  }
})

test('the grid is solved again only when mission time has moved far enough to show',()=>{
  assert.equal(bakeInterval(-3),0)
  assert.equal(bakeInterval(20),0)
  assert(bakeInterval(60)>0&&bakeInterval(200)>=bakeInterval(60)&&bakeInterval(200)<=.25)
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
  assert(launchCloud(f.cloud.time).count>40)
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

test('from ignition to two seconds no parcel of the cloud stands alone or away from the trench mouths',()=>{
  // Kernels reach a little past their radius and the folding moves them by up to warpReach.
  const joined=1.25
  for(let t=-2;t<=2;t+=.25){
    const {parcels:p,count}=launchCloud(t)
    assert(count>4,String(t))
    for(let i=0;i<count;i++){
      const [x,y,z,r]=p.subarray(i*8,i*8+4)
      let nearest=Infinity
      for(let j=0;j<count;j++)if(j!==i){
        const q=p.subarray(j*8,j*8+4)
        nearest=Math.min(nearest,Math.hypot(q[0]-x,q[1]-y,q[2]-z)/(r+q[3]))
      }
      assert(nearest<joined,`alone at ${t} s: ${x.toFixed(0)}, ${z.toFixed(0)}, ${nearest.toFixed(2)}`)
      // Nothing yet over the hardstand, along the open trench or at the foot of the berm.
      assert(Math.abs(x)>trenchMouth-r,`stray at ${t} s: ${x.toFixed(0)}, ${z.toFixed(0)}`)
    }
  }
})
