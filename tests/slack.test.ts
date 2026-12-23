import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4,Vector3} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {instruments} from '../src/world/instruments.ts'
import {Cord,type Surface} from '../src/world/cord.ts'
import {Slack,droop,type SlackSpec} from '../src/world/slack.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const none:Surface={project(){}}
const tape:SlackSpec={links:18,radius:.004,bend:.9,loss:1.4}
const up=3 // m above the soil, out of its reach
/** The sharpest turn from one link to the next, rad. */
const corner=(line:readonly Vector3[])=>{
  let most=0
  for(let i=2;i<line.length;i++)
    most=Math.max(most,line[i-1].clone().sub(line[i-2]).angleTo(line[i].clone().sub(line[i-1])))
  return most
}
const lengthOf=(line:readonly Vector3[])=>line.slice(1).reduce((n,p,i)=>n+p.distanceTo(line[i]),0)

test('a stiff cord does not fold up, and one without stiffness still may',()=>{
  const settle=(bend:number)=>{
    const y=ground(0,0)+up,a=V(0,y,0),b=V(.1,y,0),c=new Cord(a,b,18,.004,1.2,bend,2)
    for(let i=0;i<600;i++)c.step(1/60,a,b,none)
    return c
  }
  const stiff=settle(.9)
  assert(corner(stiff.p)<1.1,'sharpest corner '+corner(stiff.p))
  assert(Math.abs(lengthOf(stiff.p)-1.2)<.04)
  assert(stiff.p[9].y<stiff.p[0].y-.4,'hangs by its weight')
})

test('a cord with a free end falls until it hangs straight down',()=>{
  const y=ground(0,0)+up,a=V(0,y,0),c=new Cord(a,V(.8,y,0),16,.004,.8,.9,2)
  for(let i=0;i<900;i++)c.step(1/60,a,undefined,none)
  assert(c.p[16].distanceTo(V(0,y-.8,0))<.04,c.p[16].toArray().join(' '))
})

test('a slack line keeps its shape between frames, starts afresh after a jump and is let go when unseen',()=>{
  const y=ground(0,0)+up,a=V(0,y,0),b=V(.6,y,0),slack=new Slack(none)
  slack.begin(1/60)
  const first=slack.hang('x',a,b,.8,tape)
  slack.begin(1/60)
  assert.equal(slack.hang('x',a,b,.8,tape),first)
  slack.begin(1/60)
  const far=V(5,y,0),moved=slack.hang('x',far,far.clone().add(V(.6)),.8,tape)
  assert.notEqual(moved,first)
  assert(moved.every(p=>p.distanceTo(far)<1))
  slack.begin(0)
  slack.begin(0)
  assert.notEqual(slack.hang('x',far,far.clone().add(V(.6)),.8,tape),moved)
  // A still view shows nearly the same line.
  const rest=droop(a,b,.8,tape)
  assert(Math.abs(lengthOf(rest)-.8)<.02)
  assert(corner(rest)<.5)
})

test('a line at rest stays as it is until one of its ends moves',()=>{
  const y=ground(0,0)+up,a=V(0,y,0),b=V(.6,y,0),slack=new Slack(none)
  const run=(frames:number)=>{for(let i=0;i<frames;i++){slack.begin(1/60);slack.hang('x',a,b,.8,tape)}return slack.hang('x',a,b,.8,tape)[9].clone()}
  const rest=run(1200)
  assert.deepEqual(run(60),rest)
  b.x=.5
  assert(run(60).distanceTo(rest)>.02)
})

test('a hand draws a line to its grip and holds it there, without a jerk',()=>{
  const y=ground(0,0)+up,a=V(0,y,0),b=V(.6,y,0),slack=new Slack(none),where=V(.3,y-.02,.1)
  const at=(hold?:{share:number,where:Vector3})=>{slack.begin(1/60);return slack.hang('x',a,b,.8,tape,hold)[9].clone()}
  let last=at()
  for(let i=0;i<120;i++)last=at()
  assert(last.distanceTo(where)>.1)
  for(let i=0;i<60;i++){
    const next=at({share:.5,where})
    assert(next.distanceTo(last)<.04,'jumps '+next.distanceTo(last))
    last=next
  }
  assert(last.distanceTo(where)<.002)
})

test('Eagle and the soil hold a cord up',()=>{
  const y=ground(0,0),a=V(0,y+.5,0),b=V(.8,y+.5,0),c=new Cord(a,b,18,.004,2,.9,2)
  for(let i=0;i<600;i++)c.step(1/60,a,b,none)
  assert(c.p.every(p=>p.y>ground(p.x,p.z)-.001))
})

test('the door lanyard of the science bay is made of short links and has no sharp corner',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  let seen=0,most=0,at=0,longest=0
  for(let i=0;i<6300&&a.done<job.fetch;i++){
    if(s.hold||!(i%30)&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging||i%6)continue
    const f=new Frame(new Map()),strips:Matrix4[]=[]
    f.draw=(name,m)=>{if(name==='seqStripe')strips.push(m)}
    instruments(s,f,lead(s),assistant(s))
    const line=strips.map(m=>V().setFromMatrixPosition(m)),turn=corner(line)
    seen++
    for(let k=1;k<line.length;k++)longest=Math.max(longest,line[k].distanceTo(line[k-1]))
    if(turn>most){most=turn;at=a.workAt}
  }
  assert(seen>50)
  assert(longest<.15,'a straight piece of '+longest+' m')
  assert(most<.7,'corner of '+most+' rad at '+at)
})
