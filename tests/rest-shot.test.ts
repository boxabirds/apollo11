import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clearance,faces,partsOf,seen} from './faceView.ts'
import {play} from './cameraTrace.ts'
import {Ray} from 'three'
import {V,type Frame} from '../src/gpu/geometry.ts'
import {SightMesh} from './sight-line.ts'
import {outside,stands} from '../src/world/restShot.ts'
import {World} from '../src/world/world.ts'
import {estimateNote} from '../src/ui/estimates.ts'
import type {State} from '../src/flight/state.ts'
import {Mission} from '../src/flight/mission.ts'
import {adaptive} from '../src/flight/pace.ts'
import {GET} from '../src/flight/transfer.ts'

// Armstrong in Eagle after the walk with his helmet off, as in AS11-37-5528. The record
// has no time for the picture: they had finished eating by 113:17:52.
const met=(h:number,m:number,s=0)=>h*3600+m*60+s
const walkOver=met(111,39),eaten=met(113,17,52)
const hz=60,every=6
const room=.1       // m, from the lens to Eagle, inside and out, or to him
const portrait=.18  // of the picture's height, chin to crown
test('Armstrong looks out through the glass of his window, and not through the wall',()=>{
  const face=V(stands.x,.02,stands.z),ray=new Ray(face,outside.clone().sub(face).normalize()),far=outside.distanceTo(face)
  const through=(name:string)=>{const h=SightMesh.read(name).firstHit(ray);return !!h&&h.distanceTo(face)<far}
  assert(through('lmPanes'))
  for(const name of ['lmFront','consoleLM','cabinLM'])assert(!through(name),name)
})
const draw=World.prototype.draw
let frame:Frame,world:World,state:State
World.prototype.draw=function(this:World,f,s,...rest){world=this;frame=f;state=s;return draw.call(this,f,s,...rest)}

test('the clock slows down for a look at Armstrong with his helmet off, in one move in and out of Eagle’s window',()=>{
  let n=0,shown=0,cleared=0,passing=0,rate=0,least=Infinity,turned=0,last:ReturnType<typeof play> extends Generator<infer S>?S:never|undefined
  let step=0,open=false,left=false,note=''
  const looks:number[]=[]
  last=undefined as never
  for(const shot of play({start:'return',hz,until:s=>s.time>eaten||s.phase!=='return'})){
    assert(shot.time>walkOver)
    if(last){
      // The existing ramps: never more than one and a half times faster or slower from one tenth of a second to the next.
      if(n%every===0&&rate){assert(shot.rate<1.6*rate+1&&rate<1.6*shot.rate+1,`the clock jumps from ${rate.toFixed(0)} to ${shot.rate.toFixed(0)}`)}
      if(world.windows.visit||open){
        const turn=2*Math.acos(Math.min(1,Math.abs(last.turn.dot(shot.turn))))
        assert(Math.abs(turn-step)<.02,'the turn breaks at '+(shot.time-met(112,30)).toFixed(2))
        assert(last.tangent/shot.tangent<1.1&&shot.tangent/last.tangent<1.1,'the lens jumps')
        step=turn
      }
    }
    last=shot
    if(n++%every)continue
    rate=shot.rate
    const inside=world.windows.visit
    if(!inside){if(open)left=true;continue}
    open=true
    assert.equal(shot.rate,1,'in real time')
    assert(state.time<eaten,'after they had eaten')
    note||=estimateNote(state,true)
    // All the way: in between the outer panels and through the window, at rest, and out again.
    const parts=partsOf(frame),{wall,body}=clearance(frame.outside?.cam.eye??frame.cam.eye,parts,.3)
    const a=faces(frame,frame.cam,parts).find(q=>q.who==='Armstrong')
    least=Math.min(least,wall.distance,body.distance)
    assert(least>room,`${(100*least).toFixed(1)} cm: ${wall.name} ${body.name}`)
    assert(a,'he is there from the first picture to the last')
    assert(!parts.some(p=>/^head(Lander|Pilot)/.test(p.name)),'Aldrin has the camera')
    assert(!frame.names.slice(0,frame.count).some(n=>/^(pressureHelmet|bubble|helmetBag)/.test(n)),'his helmet is off')
    if(world.windows.progress==null)cleared++
    else passing++
    looks.push(a.off);if(seen(a,portrait))shown+=every/hz
  }
  assert(open&&left,'the camera comes out again')
  assert(cleared>80&&passing>50,cleared+' and '+passing)
  assert(shown>5,`his face is seen for ${shown.toFixed(1)} s`)
  // He turns to the camera, away to his window, and back.
  for(let i=1,near=looks[0]<35;i<looks.length;i++){const now=near?looks[i]<60:looks[i]<35;if(now!==near){turned++;near=now}}
  assert(turned>=3,'he looks round '+turned+' times')
  assert.match(note,/estimate/)
})
test('the clock keeps its pace for a player on Hard, and for one who hurries',()=>{
  const {s}=Mission.start('return','easy')
  s.age=met(112,30)-s.time+s.age;s.time=met(112,30);s.target=GET.liftoff
  const at=(level:State['level'],fast=false,auto=false)=>{
    s.level=level
    return adaptive(s,fast,auto)
  }
  assert.equal(at('easy'),1)
  assert.equal(at('hard',false,true),1,'in Present')
  for(const rate of [at('hard'),at('easy',true)])assert(rate>1000,'rate '+rate)
})
