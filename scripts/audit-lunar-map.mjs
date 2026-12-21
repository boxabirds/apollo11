// node --import tsx scripts/audit-lunar-map.mjs
// Deterministic stress check of the live tracking shot and the map.
// No GPU or browser. Each case holds its pan, bearing and zoom throughout.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {orbitMap} from '../src/flight/journey.ts'
import {MOON} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {greenwich} from '../src/flight/transferFrame.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {lunarCamera} from '../src/world/navigation.ts'
import {Handover,capturePose} from '../src/world/cameraPath.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
globalThis.GPUBufferUsage??={INDEX:16,VERTEX:32,COPY_DST:8}
const device={createBuffer:({size})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
const w=new World(device),frame=new Frame(new Map()),dt=1/60
frame.draw=frame.cloth=()=>{}
w.shake=false

function reach(chapter,second=false){
  const m=Mission.start(chapter,'easy'),s=m.s
  m.proceed()
  for(let i=0;i<14000;i++){
    if(orbitMap(s)===1&&(!second||(chapter==='orbit'?s.leg===2:s.phase==='tei')))return s
    if(s.phase==='tei'&&!s.order&&s.age>3)m.proceed()
    m.advance(dt,neutral())
  }
  throw Error('Map did not open during '+chapter)
}

function sweep(initial,delay,kind,count,seed){
  const m=new Mission('easy')
  m.s=structuredClone(initial)
  for(let i=0;i<delay;i++)m.advance(dt,neutral())
  const repeat=kind==='reverse',fixed=kind==='fixed'
  const states=[]
  for(let i=0;i<=(repeat?408:fixed?120:240);i++){
    const wide=repeat?i>48&&i<=68||i>134&&i<=200||i>235&&i<=264||i>288:i>120
    m.rate=wide?0:1
    if(i&&!fixed)m.advance(dt,neutral())
    assert.equal(orbitMap(m.s),1)
    states.push({s:fixed?initial:structuredClone(m.s),wide})
  }

  let worst=0,lowest=Infinity,cases=0
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let index=0;index<count;index++){
    const limit=index%2?1:2.5
    const offsets=kind==='small'?[random()-.5,random()-.5,random()-.5,random()-.5,Math.exp(random()-.5)]:
      [limit*(2*random()-1),limit*(2*random()-1),Math.PI*(2*random()-1),1.35*(2*random()-1),.2*40**random()]
    const [panX,panY,yaw,pitch,zoom]=offsets
    for(const aspect of [16/9,390/844]){
      cases++
      w.reset()
      Object.assign(w,{panX,panY,yaw,pitch,zoom})
      const hand=new Handover()
      hand.join(false)
      let before
      for(const [i,{s,wide}] of states.entries()){
        frame.reset();frame.clock=10+i*dt
        w.draw(frame,s,aspect,s.age)
        w.frameCamera(frame,s)
        const {b}=lunarCamera(frame,s,hand.advance(wide,i?dt:0),w,hand)
        // Remove the moving local frame to measure rotation against the stars.
        const basis=frame.basis
        const ground=M().makeBasis(V().fromArray(basis),V().fromArray(basis,3),V().fromArray(basis,6))
        const sky=ground.multiply(M().makeRotationZ(-greenwich(s.time)))
        const attitude=new Quaternion().setFromRotationMatrix(sky).invert().multiply(capturePose(frame.cam).rotation)
        const turn=before?before.angleTo(attitude)/DEG:0
        const height=frame.cam.eye.distanceTo(b.moon)-MOON.radius
        if(!(turn<5&&height>15000))assert.fail(JSON.stringify({kind,aspect,offsets,i,turn,height,phase:s.phase,time:s.time}))
        worst=Math.max(turn,worst)
        lowest=Math.min(height,lowest)
        before=attitude
      }
    }
  }
  console.log(initial.phase,initial.leg,kind,cases,'paths, max degrees/frame',worst.toFixed(4),'min altitude m',lowest.toFixed(1))
}

const first=reach('orbit')
sweep(first,0,'fixed',600,5926)
sweep(first,0,'fixed',9000,1931)
sweep(first,0,'return',300,5926)
sweep(first,0,'return',1800,9337)
sweep(first,0,'small',1600,19746)
for(const chapter of ['orbit','link']){
  const start=chapter==='orbit'?first:reach(chapter)
  sweep(start,62,'return',200,84230)
  sweep(start,0,'reverse',180,63836)
  sweep(reach(chapter,true),29,'return',200,54230)
}
