import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {play} from './cameraTrace.ts'
import {MotionMeter} from './cameraMotion.ts'
import {DEG} from '../src/flight/math.ts'
import {job} from '../src/flight/fieldwork.ts'
import {kitGate} from '../src/flight/flagProgram.ts'

// The flag kit comes off the ladder. The lens used to dive under the leg, 8 cm from a sleeve, and swing
// round at up to 157°/s. Nobody could tell what the men were doing.
const hz=60
const from=-1.5,till=22.6 // s of the kit's clock
const handOver=[16,21] // s: both men stand still with the pole between them
const quickest=60 // °/s
const clear=.4 // m from the lens to anything
const inside=.95 // of the half picture
test('the flag kit comes off the ladder in calm shots from outside the leg',()=>{
  const meter=new MotionMeter(),p=new Vector3(),m=new Matrix4(),lost:string[]=[]
  let turn=0,where='',near=Infinity,what='',seen=0
  for(const q of play({start:'eva',at:'station',hz,seconds:900,touch:clear,until:s=>s.astronaut.done>=job.station,look:(f,s)=>{
    const a=s.astronaut,k=a.workAt-kitGate
    if(a.work!==job.station||k<handOver[0]||k>handOver[1])return
    for(let i=0;i<f.count;i++)if(f.names[i]==='helmet'){
      const v=f.cam.ndc(p.setFromMatrixPosition(m.fromArray(f.instances,24*i)));seen++
      if(v.z<0||Math.abs(v.x)>inside||Math.abs(v.y)>inside)lost.push(k.toFixed(1))
    }
  }})){
    const r=meter.add(q),k=q.label.startsWith('job '+job.station+' at ')?+q.label.split(' at ')[1]-kitGate:-Infinity
    if(!r||k<from||k>till)continue
    const t=r.turn.length()/DEG
    if(t>turn){turn=t;where=k.toFixed(1)}
    if(q.touch&&q.touch.distance<near){near=q.touch.distance;what=q.touch.name+' at '+k.toFixed(1)}
  }
  assert(turn<quickest,'turns at '+turn.toFixed(0)+'°/s at '+where)
  assert(near>clear,near.toFixed(2)+' m from '+what)
  assert(seen>100);assert.deepEqual(lost,[],'both helmets are in the picture')
})
