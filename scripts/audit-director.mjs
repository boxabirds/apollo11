// Trace the actual fieldwork camera through all surface tasks, including
// walks and changes of speed. Use REALTIME=1 for unaccelerated motion.
// ASPECT=.462 and HZ=30 test a tall, lower-cadence display.
// VIEW=commanderHelmet, pilotHelmet, commander or pilot follows one
// astronaut. Both follow shots include the shared overhead view.
// SWITCH_AFTER=20 or 30 exercises the optional director.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,evaTicks} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {followsOne,helmetView,pilotView,view} from '../src/flight/crewViews.ts'
import {job} from '../src/flight/fieldwork.ts'
import {neutral} from '../src/flight/state.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'

const {ASPECT,HZ,REALTIME,DETAIL,VIEW='director'}=process.env
const requested=view[VIEW],delay=Number(process.env.SWITCH_AFTER??0)
assert(delay===0||requested===view.director&&[20,30].includes(delay),'Invalid director interval')
assert(requested===view.director||helmetView(requested)||followsOne(requested),'Unknown view '+VIEW)
const hz=Number(HZ||60),aspect=Number(ASPECT||16/9),dt=1/hz
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
globalThis.GPUBufferUsage??={INDEX:16,VERTEX:32,COPY_DST:8}
// Render camera and work targets on CPU, without writing any vertices.
const device={createBuffer:({size})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
const world=new World(device),f=new Frame(new Map())
f.draw=f.cloth=()=>{}
for(const member of world.crew)member.render=()=>{}
world.shake=false
world.crewDirector.delay=delay
const mission=Mission.start('eva','easy'),s=mission.s,a=s.astronaut
if(!REALTIME)mission.setAutoPlay(true)
const names=Object.fromEntries(Object.entries(job).map(([name,id])=>[id,name]))
const shots={}
const views={},labels=Object.fromEntries(Object.entries(view).map(([key,id])=>[id,key]))
world.mode=helmetView(requested)?view.commanderHelmet:followsOne(requested)?view.together:view.director
let prev,frames=0,paired=false
for(;frames<hz*evaTicks/60&&s.phase==='eva';frames++){
  if(!REALTIME)mission.advance(dt,neutral())
  else {
    if(s.hold||!(frames%Math.round(hz/2))&&a.ladder>=1&&!a.move&&!a.work)mission.act()
    mission.step(dt)
  }
  if(s.phase!=='eva')break
  const working=a.work&&!a.staging,task=working?names[a.work]:'free'+a.done
  const t=working?a.workAt:s.age
  const shot=shots[task]??={frames:0}
  f.reset();f.clock=frames*dt
  world.syncMoonView(s,f)
  if(!paired&&world.views.group!=='solo'){
    paired=true
    if(pilotView(requested)){
      const mode=world.views.transfer(world.mode,true)
      if(mode!==world.mode)world.changeMoonView(mode,f)
    }
  }
  world.draw(f,s,aspect,f.clock,REALTIME?1:mission.speedFactor)
  world.frameCamera(f,s)
  const label=world.moonMove.progress<1?'moving':
    world.fieldView===view.together&&world.views.group==='solo'?'overhead':labels[world.fieldView]
  views[label]=(views[label]??0)+1
  const c=f.cam,scale=2*c.target.distanceTo(c.eye)*Math.tan(c.fov*DEG*.5)
  const state={eye:c.eye.clone(),target:c.target.clone(),forward:c.forward.clone(),
    up:c.up.clone(),right:c.right.clone(),scale}
  if(prev){
    const v=state.v=c.eye.clone().sub(prev.eye)
    const delta=state.delta=c.forward.clone().sub(prev.forward)
    const trace=prev.forward.dot(c.forward)+prev.right.dot(c.right)+prev.up.dot(c.up)
    const turn=Math.acos(clamp((trace-1)/2,-1,1))/DEG
    const pitch=prev.forward.angleTo(c.forward)/DEG
    const zoom=Math.abs(Math.log(scale/prev.scale))
    const measure=(k,z)=>{
      assert(Number.isFinite(z),task+' '+t+' '+k)
      if(!shot[k]||shot[k][0]<z)shot[k]=[z,t,f.clock]
    }
    // Include the long crossings over Eagle. A jump to the work table
    // used to move the pilot's camera 1.68 m in one frame at 30 Hz.
    if(REALTIME&&hz===30){
      assert(turn<12&&v.length()<.85,[task,t,label,turn,v.length()].join(' '))
    }
    measure('rotation',turn)
    measure('aim',pitch)
    measure('zoom',zoom)
    measure('eye',v.length())
    if(prev.v)measure('accel',v.distanceTo(prev.v))
    if(prev.delta)measure('bend',delta.distanceTo(prev.delta)/DEG)
    if(task===DETAIL)console.log([task,t,f.clock,turn,pitch,zoom,...c.eye.toArray(),...c.target.toArray(),c.fov].join(' '))
  }
  prev=state;shot.frames++
}
console.log(JSON.stringify({hz,aspect,frames,auto:!REALTIME,delay,views,shots},(_,v)=>typeof v==='number'?+v.toFixed(6):v))
assert.equal(s.phase,'return')
assert(views[VIEW]>0,VIEW+' missing')
if(followsOne(requested)||delay)assert(views.together>0,'together missing')
if(delay)assert(views.commander&&views.pilot,'the director must follow each astronaut')
for(const k of Object.values(names))if(k!=='idle')assert(shots[k]?.frames>0,k+' missing')
