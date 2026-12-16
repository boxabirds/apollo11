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
import {P66,descentYaw,landingYaw} from '../src/flight/eagle.ts'
import {GET} from '../src/flight/transfer.ts'
import {lmReadings} from '../src/world/lmCabin.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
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
test('Eagle turns from windows down to windows up without changing thrust direction',()=>{
  const down=Z(89.68*DEG).multiply(Y(descentYaw(0)))
  near(V(0,0,1).transformDirection(down).y,-1,.0001)
  near(descentYaw(263)-descentYaw(214),Math.PI)
  near(descentYaw(350),landingYaw)
  for(let i=0;i<600;i++){
    const t=210+i*.1
    const rate=(descentYaw(t+.1)-descentYaw(t))/.1/DEG
    assert(rate>=0&&rate<=4.00001)
    const attitude=Z(78*DEG)
    const axis=V(0,1,0).transformDirection(attitude)
    near(axis.distanceTo(V(0,1,0).transformDirection(attitude.multiply(Y(descentYaw(t))))),0)
  }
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
  const d=s.descent,range=d.aimX-d.x
  const attitude=Z(d.tilt*DEG).multiply(Y(landingYaw))
  const eye=V(...panel.eye as [number,number,number]).applyMatrix4(attitude)
  const goal=V(range,ground(d.aimX,d.aimZ)-range*range/(2*MOON.radius)-s.orbit.r+localDatum,d.aimZ-d.z)
  const ray=goal.sub(eye)
  const forward=V(0,0,1).transformDirection(attitude),up=V(0,1,0).transformDirection(attitude)
  near(r.lpd,Math.atan2(-ray.dot(up),ray.dot(forward))/DEG,.00001)
  near(r.lpd,49.15,.03)
  assert.equal(r.registers[0]%100,Math.round(r.lpd))
  assert.equal(Math.floor(r.registers[0]/1000),Math.round(GET.pdi+P66-s.time))
  assert.equal(r.electric,1)
  m.expedite()
  r=lmReadings(s)
  assert.equal(r.noun,60)
  assert.equal(r.program,66)
  assert(!r.contact)
  m.act()
  while(s.phase==='final'&&s.descent.h>1&&!s.failure)m.step(1/60)
  assert(lmReadings(s).contact)
})
