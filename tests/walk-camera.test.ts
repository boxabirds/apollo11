import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {job} from '../src/flight/jobs.ts'
import {angle} from '../src/flight/math.ts'
import {suitControls} from '../src/flight/suitControls.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {Leash} from '../src/world/leash.ts'
import {lead} from '../src/world/moonwalk.ts'
import {origin} from '../src/world/fieldKit.ts'
import {closest,widest} from '../src/world/lensLimits.ts'
import {closeIn,suitClear} from '../src/world/chase.ts'
import {returnSeconds} from '../src/world/tension.ts'

// The owner's second playtest: zooming in during a moonwalk job ended on
// the dirt beside the commander, with him off to one side. Every job and
// the walks between them, untouched and with the player's turn, tilt, zoom
// and pan: the subject stays near the middle of the picture, and zooming
// in ends on him, never inside his suit or the ground.
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
const aspect=16/9,dt=1/30
const chestHeight=1.03 // m above the boots, the walking shot's own subject (world.ts)
const centred=.02 // of the half frame: the director's subject, untouched or turned
const panned=.45 // the player's pan may move it this far, and no further
const onHim=.3 // zoomed all the way in, his chest is this near the middle
const aboveGround=.1 // m
const tolerance=1e-3 // m
function world(){
  const w=new World(device);w.shake=false;w.livePhysics=false
  return w
}
const chest=(s:State)=>origin(lead(s).frame).add(V(0,chestHeight-.49*s.astronaut.h,0))
type Input={name:string,yaw?:number,pitch?:number,zoom?:number,panX?:number,panY?:number}
const inputs:Input[]=[
  {name:'untouched'},
  {name:'turned',yaw:2.3,pitch:-.6},
  {name:'zoomed in all the way',zoom:closest},
  {name:'zoomed in and tilted down',zoom:.05,pitch:-1.2},
  {name:'zoomed out',zoom:widest/100},
  {name:'panned',panX:3,panY:-2},
]
function frame(w:World,f:Frame,s:State,wall:number,input:Input){
  const o=w.orbitInput,saved={yaw:o.yaw,pitch:o.pitch,zoom:o.zoom,panX:o.panX,panY:o.panY}
  o.yaw+=input.yaw??0;o.pitch+=input.pitch??0;o.zoom*=input.zoom??1;o.panX+=input.panX??0;o.panY+=input.panY??0
  f.reset();f.clock=wall
  w.draw(f,s,aspect,wall);w.frameCamera(f,s)
  // The zoom that counts: a job's own lens hands the player's zoom back as
  // the job ends, and the rock under the inspection lens has its own zoom.
  const zoom=w.zoomed(f)
  Object.assign(o,saved)
  const c=f.cam,p=c.ndc(w.subject),body=chest(s)
  return {zoom,subject:Math.max(Math.abs(p.x),Math.abs(p.y)),body:c.ndc(body),eye:c.eye.clone(),near:c.eye.distanceTo(body),
    floor:c.eye.y-ground(c.eye.x,c.eye.z)}
}

test('the subject stays near the middle in every moonwalk job and walk, and zooming in ends on the commander',()=>{
  const m=Mission.start('eva','easy');m.setAutoPlay(true)
  const w=world(),f=new Frame(new Map());f.cloth=()=>{}
  const seen=new Set<string>()
  let wall=0
  for(let i=0;i<30*3600&&m.s.phase==='eva';i++){
    const a=m.s.astronaut
    if(i%45===0&&(m.s.hold||a.ladder>=1&&!a.move))m.act()
    m.advance(dt,neutral());wall+=dt
    // Once a second, from the commander's first step to the last climb.
    if(i%30||a.ladder<1||a.work===job.board&&a.workAt>8)continue
    const where='job '+a.work+(a.staging?' staging':'')+' at '+a.workAt.toFixed(1)+' s'
    seen.add(a.staging?'staging':a.work?'job '+a.work:'walking')
    let own=Infinity
    for(const input of inputs){
      const r=frame(w,f,m.s,wall,input),what=where+', '+input.name
      if(input.name==='untouched')own=r.near
      assert(r.floor>aboveGround,what+': the lens is '+r.floor.toFixed(2)+' m above the ground')
      if(input.panX)assert(r.subject<panned,what+': subject at '+r.subject.toFixed(2))
      else if(!input.zoom||input.zoom>1)assert(r.subject<centred,what+': subject at '+r.subject.toFixed(2))
      if(input.zoom&&input.zoom<1){
        // All the way in, the picture is of him. On the way in, never into his suit.
        if(closeIn(r.zoom)>.99)assert(Math.max(Math.abs(r.body.x),Math.abs(r.body.y))<onHim,what+': his chest at '+r.body.x.toFixed(2)+', '+r.body.y.toFixed(2))
        assert(r.near>Math.min(own,suitClear)-tolerance,what+': the lens is '+r.near.toFixed(2)+' m from his chest')
      }
    }
  }
  for(const id of Object.values(job))if(id&&id!==job.board)assert(seen.has('job '+id),'job '+id+' seen')
  assert(seen.has('walking'))
})

// The player walks. With the keys (A and D turn) or with the mouse (the
// drag turns him), once he walks the camera comes round behind him, and a
// look the player took while standing is taken back promptly.
function walker(){
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  s.age=114;s.running=true;s.hold=false
  Object.assign(a,{x:22,z:-15,heading:0,ladder:1,exitTime:120,pilotAt:-1,printAt:1})
  return m
}
const behind=(w:World,f:Frame,s:State)=>{
  const c=f.cam,dx=c.target.x-c.eye.x,dz=c.target.z-c.eye.z
  return Math.abs(angle(Math.atan2(dx,dz)-s.astronaut.heading))
}
const facing=.5 // rad between the camera's bearing and his heading: behind him
for(const device of ['keyboard','mouse'] as const)test('walking with the '+device+', the camera swings in behind the commander',()=>{
  const m=walker(),s=m.s,w=world(),f=new Frame(new Map()),leash=new Leash()
  f.cloth=()=>{}
  let wall=0
  const step=(held:string[],turn=0,holding=false)=>{
    m.advance(dt,suitControls(new Set(held),{x:0,z:0},false,device,turn));wall+=dt
    leash.update(w.held(s),s,dt,m.speedFactor,holding)
    f.reset();f.clock=wall;w.draw(f,s,aspect,wall);w.frameCamera(f,s)
  }
  step([])
  // Standing, the player looks round: the commander does not turn.
  const heading=s.astronaut.heading
  w.yaw+=2
  for(let t=0;t<1;t+=dt)step([],0,true)
  assert.equal(s.astronaut.heading,heading,'a look does not turn him')
  // Turn left a quarter, then walk.
  for(let t=0;t<1.2;t+=dt)step(device==='keyboard'?['a']:['w'],device==='mouse'?1:0)
  const turned=angle(s.astronaut.heading-heading)
  assert(turned>.5,'turned '+turned.toFixed(2))
  for(let t=0;t<4;t+=dt)step(['w'])
  assert(behind(w,f,s)<facing,'camera '+behind(w,f,s).toFixed(2)+' rad off his back')
  assert(Math.abs(w.yaw)<.05,'the look taken while standing is given back, left '+w.yaw.toFixed(2))
})
test('the walking look is given back within the glide time, not the long wait of a quiet scene',()=>{
  const m=walker(),s=m.s,w=world(),f=new Frame(new Map()),leash=new Leash()
  f.cloth=()=>{}
  // The player holds a look for a moment, then lets go and walks on.
  w.yaw=1.5
  for(let t=0;t<.5;t+=dt)leash.update(w.held(s),s,dt,m.speedFactor,true)
  for(let t=0;t<3*returnSeconds;t+=dt){
    m.advance(dt,suitControls(new Set(['w']),{x:0,z:0},false))
    leash.update(w.held(s),s,dt,m.speedFactor,false)
  }
  assert.equal(leash.tension,'free')
  assert(Math.abs(w.yaw)<.01,'left '+w.yaw.toFixed(3))
})
