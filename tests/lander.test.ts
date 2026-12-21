import gear from '../src/data/spacecraft.json'
import {localDatum} from '../src/flight/lunarGravity.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ray} from 'three'
import panel from '../models/lm-layout.json'
import {V,Y,Z} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {P64,P66,descentYaw,faceUp,landingYaw} from '../src/flight/eagle.ts'
import {GET} from '../src/flight/transfer.ts'
import {lmReadings,sightTarget} from '../src/world/lmCabin.ts'
import {ground,setTerrain,SITE_YAW} from '../src/flight/terrain.ts'
import {MOON} from '../src/flight/dynamics.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(a:number,b:number,eps=1e-6)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const eye=V(panel.eye[0],0,0)
function triangles(name:string){
  const file=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  const count=file.readUInt32LE(4),len=file.readUInt32LE(8)
  const verts=Array.from({length:count},(_,i)=>V(...[0,4,8].map(x=>file.readFloatLE(16+i*24+x))))
  const ix=(i:number)=>file.readUInt32LE(16+count*24+i*4)
  return Array.from({length:len/3},(_,j)=>{
    const a=ix(j*3),b=ix(j*3+1),c=ix(j*3+2)
    return {name,a:verts[a],b:verts[b],c:verts[c],material:file.readUInt8(16+a*24+19)}
  })
}
test('both etched layers agree on the same angular sight lines from the commander eye',()=>{
  const outer=triangles('lpd')
  const cabin=['lmFront','consoleLM','cabinLM'].flatMap(triangles)
  const hit=V()
  for(let d=0;d<=60;d++){
    const ray=new Ray(eye,V(0,-Math.sin(d*DEG),-Math.cos(d*DEG)))
    const found=new Set<number>()
    for(const t of outer)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))found.add(t.material)
    assert(found.has(47)&&found.has(48),'LPD misses '+d+'°')
    for(const t of cabin)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))assert.fail(t.name+' obstructs the '+d+'° ray')
  }
  for(const [x,y] of panel.tapes){
    const pt=V(x/1000,y/1000,panel.faceZ+.021)
    const ray=new Ray(eye,pt.clone().sub(eye).normalize())
    for(const t of cabin){
      if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))assert(hit.distanceTo(eye)>=pt.distanceTo(eye)-.0001)
    }
  }
})
test('nothing outside Eagle crosses the commander\'s scale down to the lower window limit',()=>{
  // TN D-6846 fig. 31 draws the lower window limit at 65° and starts the
  // planned Apollo 11 approach just above it. "The upper part of the
  // compartment is constructed to extend forward of the lower portion"
  // for that view (Grumman Apollo News Reference, LV-3).
  const outside=['upper','descent','strut','stair','piston','shoe'].flatMap(triangles)
  const cabin=['lmFront','consoleLM','cabinLM'].flatMap(triangles)
  const [x,y,z]=panel.eye as [number,number,number]
  const hit=V(),limit=62
  // Both flight stations, in Eagle's own axes: +Z out of the windows.
  for(const side of [1,-1]){
    const from=V(-x*side,y,z)
    for(let d=0;d<=limit;d++)for(const az of [-3,-1.5,0]){
      const ray=new Ray(from,V(side*-Math.tan(az*DEG)*Math.cos(d*DEG),-Math.sin(d*DEG),Math.cos(d*DEG)).normalize())
      // The commander has the scale. The pilot's side is held to the same
      // cabin front, though not to what the descent stage carries below it.
      for(const t of outside)if((side>0||t.name==='upper')&&ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceTo(from)>.05)
        assert.fail(`${t.name} crosses the ${d}° sight line ${az}° outboard at ${hit.toArray().map(v=>v.toFixed(2))}`)
    }
  }
  // The same from inside, past the frame and the panels. The console
  // under the sill ends it a degree sooner.
  for(let d=0;d<limit;d++){
    const ray=new Ray(eye,V(0,-Math.sin(d*DEG),-Math.cos(d*DEG)))
    for(const t of cabin)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))assert.fail(t.name+' obstructs the '+d+'° ray')
  }
  // The computer's aim point stays on the clear part of the scale from
  // the end of the pitch-over at high gate until the commander takes over.
  const m=Mission.start('approach','easy'),s=m.s
  let low=Infinity,high=0,samples=0
  while(s.phase==='approach'){
    m.step(1/60)
    if(s.phase!=='approach'||s.time-GET.pdi<P64+6)continue
    const r=lmReadings(s)
    low=Math.min(low,r.lpd);high=Math.max(high,r.lpd);samples++
    assert(Math.abs(r.crossAngle)<3,'aim point off the scale line by '+r.crossAngle)
  }
  assert(samples>5000&&low>25&&high<limit,'designator from '+low+' to '+high)
})
test('Eagle yaws right from windows down to windows up, slowly at first, without changing thrust direction',()=>{
  const down=Z(89.68*DEG).multiply(Y(descentYaw(0)))
  near(V(0,0,1).transformDirection(down).y,-1,.0001)
  // "Rolling over" at 102:36:46 and complete at 102:37:59 (Surface Journal,
  // Mission Report table 5-I), from ignition at 102:33:05.
  assert.deepEqual(faceUp,{start:221,faster:265,end:294})
  near(descentYaw(faceUp.start),descentYaw(0),1e-12)
  near(Math.abs(descentYaw(faceUp.end)-descentYaw(faceUp.start)),Math.PI,1e-9)
  near(descentYaw(350),landingYaw,1e-12)
  near(descentYaw(faceUp.end),landingYaw,1e-9)
  const rate=(t:number)=>Math.abs(descentYaw(t+.05)-descentYaw(t-.05))/.1/DEG
  const swept=(t:number)=>Math.abs(descentYaw(t)-descentYaw(0))/DEG
  let south=0,slowest=Infinity,slowPeak=0,fastPeak=0
  for(let i=0;i<=900;i++){
    const t=215+i*.1
    const attitude=Z(78*DEG)
    const axis=V(0,1,0).transformDirection(attitude)
    near(axis.distanceTo(V(0,1,0).transformDirection(attitude.clone().multiply(Y(descentYaw(t))))),0)
    // A turn to the crew's right takes the windows through south. North
    // is +z here, since the braking phase flies in the compass frame.
    const window=V(0,0,1).transformDirection(Z(89.68*DEG).multiply(Y(descentYaw(t))))
    south=Math.min(south,window.z)
    assert(window.z<1e-9,'windows north of the track at '+t)
    if(t>faceUp.start+2&&t<faceUp.faster-2){slowest=Math.min(slowest,rate(t));slowPeak=Math.max(slowPeak,rate(t))}
    if(t>faceUp.faster)fastPeak=Math.max(fastPeak,rate(t))
    assert(swept(t+.1)>=swept(t)-1e-9,'the turn never reverses')
  }
  near(south,-1,.001)
  // "A couple of degrees per second ... jumping up to 3 degrees and back,
  // actually ... stopping" on the 5°/s rate scale (Armstrong, 1969 debrief).
  assert(slowest<.3&&slowPeak>2&&slowPeak<=3,'slow part '+[slowest,slowPeak])
  const mean=swept(faceUp.faster)/(faceUp.faster-faceUp.start)
  assert(mean>1&&mean<2,'mean early rate '+mean)
  assert(swept(232)>5&&swept(232)<40,'in process at 102:36:57')
  // "Rotating at approximately 4 deg/sec" at radar lock-on, 102:37:51,
  // after "a 5-deg/sec command".
  assert(rate(286)>4&&rate(286)<5,'rate at lock-on '+rate(286))
  assert(fastPeak<5.0001)
})
test('P64 sight and readouts track the flight and hand over to V06 N60',()=>{
  const m=Mission.start('approach','easy'),s=m.s
  let r=lmReadings(s)
  assert.equal(r.noun,64)
  // Mission Report §5.3 high gate, in feet and feet per second.
  near(r.height,7129,1)
  near(r.rate,-125,.1)
  for(let i=0;i<4800;i++)m.step(1/60)
  r=lmReadings(s)
  // Independently sight the point from a rotated eye in world space.
  // On the approach the windows face along the track, 13.3° to the right
  // of the site frame's x axis.
  // The sight is on the computer's target, 1,100 ft short of the landing.
  const d=s.descent,aim=sightTarget(s),range=aim.x-d.x
  assert.equal(d.yaw,0)
  const attitude=Y(-SITE_YAW).multiply(Z(d.tilt*DEG)).multiply(Y(landingYaw))
  const eye=V(...panel.eye as [number,number,number]).applyMatrix4(attitude)
  const span=Math.hypot(range,aim.z-d.z)
  const goal=V(range,ground(aim.x,aim.z)-span*span/(2*MOON.radius)-s.orbit.r+localDatum,aim.z-d.z)
  const ray=goal.sub(eye)
  const forward=V(0,0,1).transformDirection(attitude),up=V(0,1,0).transformDirection(attitude)
  near(r.lpd,Math.atan2(-ray.dot(up),ray.dot(forward))/DEG,.00001)
  near(r.lpd,39.91,.03)
  assert.equal(r.registers[0]%100,Math.round(r.lpd))
  assert.equal(Math.floor(r.registers[0]/1000),Math.round(GET.pdi+P66-s.time))
  assert.equal(r.electric,1)
  m.expedite()
  // Attitude hold at 102:43:13 leaves program 64 running until the rate of
  // descent switch brings in program 66 at 102:43:22.
  r=lmReadings(s)
  assert.equal(s.phase,'final')
  assert.equal(r.noun,64)
  assert.equal(r.program,64)
  m.act()
  while(s.time<GET.pdi+P66)m.step(1/60)
  r=lmReadings(s)
  assert.equal(r.noun,60)
  assert.equal(r.program,66)
  assert(!r.contact)
  while(s.phase==='final'&&s.descent.h>1&&!s.failure)m.step(1/60)
  assert(lmReadings(s).contact)
})

test('the deployed footpad cover runs from the socket to the rim and supports both boarding boots',()=>{
  const cover=triangles('shoe').filter(t=>t.material===99)
  const hit=V(),down=V(0,-1,0)
  function top(x:number,z:number){
    const ray=new Ray(V(x,.4,z),down)
    let h=-Infinity
    for(const t of cover)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))h=Math.max(h,hit.y)
    return h
  }
  const centre=gear.socket[1]
  const heights=[]
  for(let i=0;i<36;i++){
    const a=(10*i+3)*DEG
    for(const r of [.124,.19,.28,.36,.424]){
      const h=top(Math.sin(a)*r,centre+Math.cos(a)*r)
      assert(h>.132&&h<.193,'cover at '+[i,r,h])
      if(r===.36)heights.push(h)
    }
  }
  assert(Math.max(...heights)-Math.min(...heights)>.014,'flat cover')
  for(const x of [-.173,.173])near(top(x,4.478),.163,.009)
})
