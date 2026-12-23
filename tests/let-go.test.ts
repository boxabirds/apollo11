import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,type Matrix4} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {instruments} from '../src/world/instruments.ts'
import {Slack,droop,type Freed,type SlackSpec} from '../src/world/slack.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const tape:SlackSpec={links:16,radius:.004,bend:.88,loss:2.2}
const up=3 // m above the soil
const dt=1/60,close=.004 // m, of the measurement
/** The way something that starts at this speed can have fallen, m. */
const fallen=(t:number,speed=0)=>speed*t+MOON_G*t*t/2

test('a live line falls when it is let go, also one that was held longer than it is',()=>{
  const y=ground(0,0)+up,a=V(0,y,0)
  for(const [length,b,where] of [[.46,V(.1,y-.1,.12),V(.09,y-.24,.16)],[.4,V(.3,y-.25,.2),V(.2,y-.22,.1)]] as const){
    const slack=new Slack({project(){}}),hold={share:.7,where}
    let line:readonly Vector3[]=[]
    for(let i=0;i<60;i++){slack.begin(dt);line=slack.hang('x',a,b,length,tape,hold)}
    let was=line.map(p=>p.clone()),lowest=0
    for(let i=1;i<60;i++){
      slack.begin(dt)
      const p=slack.hang('x',a,undefined,length,tape),most=MOON_G*i*dt*dt+close/4
      p.forEach((q,k)=>assert(q.distanceTo(was[k])<=most,'node '+k+' goes '+(q.distanceTo(was[k])/dt).toFixed(2)+' m/s, '+(i*dt).toFixed(3)+' s after'))
      was=p.map(q=>q.clone());lowest=b.y-p[16].y
    }
    assert(lowest>.1,'it does fall: '+lowest)
  }
})

test('without the physics a line falls from the hand as well',()=>{
  const y=ground(0,0)+up,a=V(0,y,0),b=V(.1,y-.1,.12),hold={share:.7,where:V(.09,y-.24,.16)}
  const held=droop(a,b,.46,tape,hold),rest=droop(a,undefined,.46,tape)
  for(const since of [0,.1,.2,.3,2]){
    const freed:Freed={since,b,hold}
    droop(a,undefined,.46,tape,undefined,freed).forEach((p,i)=>{
      assert(p.distanceTo(held[i])<=fallen(since)+1e-9)
      if(since===2)assert(p.distanceTo(rest[i])<1e-9)
    })
  }
})

// The hook, the rings and the clip of both packages, as they are drawn (AS11-40-5931 to 5936 have the lines).
test('no ring, hook or clip of the science bay moves faster than it can fall when he lets it go',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const releases=[ // s of the job, mesh, which of them, the point that hangs
    [9.179,'seqLoop',2,0],[9.179,'seqHook',1,.042],[11.674,'seqLoop',3,0],
    [21.525,'seqLoop',0,0],[21.525,'seqHook',0,.042],[22.563,'seqClip',0,0],[22.859,'seqLoop',1,0]] as const
  const seen=new Map<number,{at:Vector3,t:number,most:number}>()
  const slow=.06 // m/s: his hand or the traveller may still be moving
  for(let i=0;i<6300&&a.done<job.fetch;i++){
    if(s.hold||!(i%30)&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging)continue
    const t=a.workAt
    if(!releases.some(([at])=>t>at-.1&&t<at+.4))continue
    const drawn:[string,Matrix4][]=[],f=new Frame(new Map())
    f.draw=(id,q)=>{drawn.push([String(id),q.clone()])}
    instruments(s,f,lead(s),assistant(s))
    releases.forEach(([at,name,k,above],i)=>{
      const q=drawn.filter(([id])=>id===name)[k]?.[1]
      assert(q,name+' '+k)
      const p=new Vector3(0,above,0).applyMatrix4(q),e=seen.get(i)
      if(t<=at||!e){if(t<=at)seen.set(i,{at:p,t,most:0});return}
      if(t>at+.4)return
      assert(p.distanceTo(e.at)<=fallen(t-e.t,slow)+close,name+' '+k+' is '+p.distanceTo(e.at).toFixed(3)+' m away '+(t-at).toFixed(3)+' s after he let go at '+at)
      e.most=Math.max(e.most,p.distanceTo(e.at))
    })
  }
  assert.equal(seen.size,releases.length)
  assert([...seen.values()].filter(e=>e.most>.02).length>=3,'they do fall')
})
