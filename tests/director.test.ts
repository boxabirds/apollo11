import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,sequence,type Phase,type State} from '../src/flight/state.ts'
import {job} from '../src/flight/jobs.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {CockpitDirector} from '../src/world/cockpit.ts'
import {Leash} from '../src/world/leash.ts'
import {keyLead,linger,returnSeconds,type Tension} from '../src/world/tension.ts'

// The player borrows the camera in every scene and every view, lets go,
// and the director's subject has to be back where an untouched flight
// has it, within the time the scene's tension allows and before the next
// key moment. Both worlds watch the same flight.
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice

const copy=<T>(x:T):T=>structuredClone(x)
const chapters:Partial<Record<Phase,State>>={}
const jobs=new Map<string,State>()
{
  // One assisted flight through the whole mission, keeping the first
  // moment of every scene. Flying the whole moonwalk takes over a minute,
  // so each job starts from the surface a few seconds in, as the camera
  // tests of single jobs do. Then the flight carries on from ascent checks.
  const m=new Mission('easy')
  const play=(p:Phase)=>(m['playTo'] as (p:Phase,r:(s:State)=>void)=>void).call(m,p,s=>{chapters[s.phase]??=copy(s)})
  play('eva')
  jobs.set('egress',copy(m.s))
  for(const id of Object.values(job)){
    const s=copy(m.s),a=s.astronaut
    a.ladder=1;a.exitTime=60;a.done=Math.max(0,id-1);a.work=id;a.workAt=id?2.5:0;a.staging=false
    jobs.set(id?'job '+id:'walking',s)
  }
  m.transition('return')
  play('complete')
}
const dt=1/30
const hold=.5 // seconds the player holds the camera
const settle=2*returnSeconds // wall seconds for the glide to finish from a very large offset
const drawEvery=6 // frames. The leash runs every frame, as in the game.

function world(mode:number){
  const w=new World(device)
  w.shake=false;w.mode=mode
  return w
}
type Run={w:World,leash:Leash,cockpit:CockpitDirector,f:Frame}
function fly(start:State,mode:number,zoom:number){
  const m=new Mission('easy')
  m.s=copy(start);m.setAutoPlay(true)
  const runs:Run[]=[0,1].map(()=>({w:world(mode),leash:new Leash(),cockpit:new CockpitDirector(),f:new Frame(new Map())}))
  for(const r of runs)r.f.cloth=()=>{}
  m.onPhase=()=>{for(const r of runs)r.cockpit.changePhase(r.w)}
  const [plain,touched]=runs
  let wall=0,frame=0
  const draw=()=>{
    for(const r of runs){
      r.f.reset();r.f.clock=wall
      r.w.draw(r.f,m.s,16/9,wall,m.speedFactor)
      r.w.frameCamera(r.f,m.s)
    }
  }
  const tick=(holding:boolean,idle=false)=>{
    m.advance(dt,neutral())
    wall+=dt;frame++
    for(const r of runs){
      r.w.holding=r===touched&&holding
      r.cockpit.update(r.w,m,dt)
      r.leash.update(r.w.held(m.s,r.cockpit.sight),m.s,dt,m.speedFactor,r.w.holding)
    }
    if(frame%drawEvery===0&&!idle)draw()
  }
  draw()
  // A large turn, tilt, zoom and pan, held for a moment.
  const o=touched.w.orbitInput
  o.yaw+=2.2;o.pitch=Math.max(-1.3,Math.min(1.3,o.pitch+.7));o.zoom*=zoom;o.panX+=1.6;o.panY-=1.1
  for(let t=0;t<hold;t+=dt)tick(true)
  tick(false)
  const tension:Tension=touched.leash.tension
  const scene=m.s.phase
  let allowed=linger[tension]+settle
  // A key moment that starts after release must not find the view away.
  let keyAt=Infinity,wasKey=plain.leash.key
  const released=wall
  let backAt=-1
  while(wall-released<allowed+1&&!m.s.failure){
    // Nothing to compare while the director waits. Both worlds skip the
    // same frames, which keeps the test short.
    const waiting=wall-released+dt<touched.leash.wait
    tick(false,waiting)
    if(!wasKey&&plain.leash.key&&keyAt===Infinity)keyAt=wall-released+keyLead
    wasKey=plain.leash.key
    if(waiting||frame%drawEvery)continue
    const same=match(plain,touched)
    if(same&&backAt<0)backAt=wall-released
    if(!same)backAt=-1
  }
  allowed=Math.min(allowed,Math.max(settle,keyAt))
  return {backAt,allowed,tension,scene,error:mismatch(plain,touched)}
}
// The subject the untouched director chose, where each camera shows it.
function mismatch(a:Run,b:Run){
  const p=a.f.cam.ndc(a.w.subject),q=b.f.cam.ndc(a.w.subject)
  const far=a.f.cam.eye.distanceTo(a.w.subject),near=b.f.cam.eye.distanceTo(a.w.subject)
  const error=Math.max(Math.hypot(p.x-q.x,p.y-q.y),Math.abs(near/Math.max(far,1e-9)-1),Math.abs(a.f.cam.fov-b.f.cam.fov)/a.f.cam.fov,
    a.f.cam.forward.angleTo(b.f.cam.forward),a.f.cam.eye.distanceTo(b.f.cam.eye)/Math.max(far,1e-9))
  return error
}
const match=(a:Run,b:Run)=>mismatch(a,b)<.002

const scenes:[string,State][]=[
  ...sequence.filter(p=>chapters[p]).map(p=>[p,chapters[p]!] as [string,State]),
  ...[...jobs].map(([name,s])=>['eva '+name,s] as [string,State]),
]
test('the flight reaches every scene and every moonwalk job',()=>{
  assert.deepEqual(sequence.filter(p=>!chapters[p]),[])
  for(const id of Object.values(job))if(id)assert(jobs.has('job '+id),'job '+id)
  assert(jobs.has('egress')&&jobs.has('walking'))
})
for(const [name,start] of scenes){
  test(name+': in every view the director takes back a large turn, zoom and pan in time',()=>{
    // A close-up of the hull in every view, and a wide pull-back outside.
    for(const [mode,zoom] of [[0,.12],[0,6],[1,.12],[2,.12]]){
      const r=fly(start,mode,zoom)
      const where=name+' view '+mode+' zoom '+zoom+' ('+r.scene+', '+r.tension+')'
      assert(r.backAt>=0,where+': not back, error '+r.error.toFixed(4))
      assert(r.backAt<=r.allowed+dt*drawEvery,where+': back after '+r.backAt.toFixed(2)+' s, allowed '+r.allowed.toFixed(2)+' s')
    }
  })
}
