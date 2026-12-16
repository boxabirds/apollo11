// Reproduce the actual assisted tracking cameras, independent of the GPU.
// The spherical horizon is a reference. The visible limb follows the DEM.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DEG} from '../src/flight/math.ts'
import {orbitMap,approachAt} from '../src/flight/journey.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {World} from '../src/world/world.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {sightLine} from '../tests/sight-line.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer)
globalThis.GPUBufferUsage={INDEX:16,VERTEX:32,COPY_DST:8}
const device={createBuffer:({size})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
const hardware=['upper','drogue','lunarHatch','descent','command','service','antenna','ringAssembly']
const shapes=new Map(hardware.map(id=>[id,sightLine(id)]))
const hz=+(process.env.HZ??60)
const results={}
const phases=['outward','return']
for(const start of phases){
 const chapter=Mission.start(start,'easy').s
 for(const aspect of [16/9,390/844]){
  const phone=aspect<1
  const m=new Mission('easy')
  const s=m.s=structuredClone(chapter)
  m.autoPlay=true
  const f=new Frame(new Map()),w=new World(device)
  w.stones=[];w.shake=false
  const calls=new Map()
  f.draw=(id,pose)=>{if(shapes.has(id))calls.set(id,pose)}
  f.cloth=()=>{}
  let last,prev,seconds=0,frame=0
  const end=start==='outward'?'pdi':'inward'
  while(s.phase!==end&&!s.failure&&frame<hz*240){
    const p=s.phase
    seconds=prev===p?seconds+1/hz:0;prev=p
    const chart=orbitMap(s)!=null||m.travelling&&s.time<approachAt
    if(!chart){
      calls.clear()
      f.reset();f.clock=frame/hz
      w.draw(f,s,aspect,seconds,m.speedFactor)
      w.frameCamera(f,s)
      const c=f.cam,label=p+(phone?' portrait':' wide')
      const a=results[label]??={frames:0,above:0,inFrame:0,checked:0,blocked:0,pan:0,panGET:0,step:0,at:0,zoom:0}
      if(last){
        const speed=c.forward.angleTo(last.axis)/DEG*hz
        if(speed>a.pan){a.pan=speed;a.panGET=s.time}
        const turn=c.right.angleTo(last.side)/DEG
        if(turn>a.step){a.step=turn;a.at=s.time}
        a.zoom=Math.max(a.zoom,Math.abs(Math.log(c.eye.distanceTo(c.target)/last.range))*hz)
      }
      a.frames++
      const clear=(f.earth.angleTo(f.moon)-Math.asin(f.moonSize))/DEG
      const size=Math.asin(f.earthSize)/DEG
      if(last&&last.clear*clear<0){
        const at=last.time+(s.time-last.time)*last.clear/(last.clear-clear)
        if(!phone)console.log(p,clear>0?'rise':'set',at.toFixed(3),'diameter',2*size)
      }
      last={axis:c.forward.clone(),side:c.right.clone(),range:c.eye.distanceTo(c.target),time:s.time,clear}
      if(clear>size&&f.earthSize<.06){
        a.above++
        const goal=f.earth.clone().multiplyScalar(1e5).add(c.eye)
        const point=c.ndc(goal)
        if(c.forward.dot(f.earth)>0&&Math.abs(point.x)<.84&&Math.abs(point.y)<.73){
          a.inFrame++
          if(frame%Math.max(1,Math.round(hz/6))===0){
            a.checked++
            for(const [id,pose] of calls){
              if(shapes.get(id)(pose,c.eye,goal)){a.blocked++;a.blockAt??=s.time;break}
            }
          }
        }
      }
    }else last=undefined
    m.advance(1/hz,neutral())
    frame++
  }
  assert.equal(s.failure,'')
  assert.equal(s.phase,end)
 }
}
for(const a of Object.values(results)){
 for(const k of ['above','inFrame'])a[k]=+(a[k]/hz).toFixed(2)
 for(const k of ['pan','panGET','step','at','zoom'])a[k]=+a[k].toFixed(3)
}
console.table(results)
for(const [key,a] of Object.entries(results)){
 // Catch an accidental long-way turn crossing west, or a missing join.
 assert(a.pan<75,key+' fast pan '+a.pan+' at '+a.panGET)
 assert(a.step*hz<135,key+' fast roll at '+a.at)
 if(/^(rendezvous|orbit|undock|outward) /.test(key)){
  assert(a.above>=2.9,key+' brief exposure')
  assert.equal(a.inFrame,a.above,key+' loses Earth while it clears the limb')
  assert.equal(a.blocked,0,key+' Earth behind hardware at '+a.blockAt)
 }
}

