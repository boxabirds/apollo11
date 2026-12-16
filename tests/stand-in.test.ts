import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand,request} from '../src/flight/checklist.ts'
import {job} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral} from '../src/flight/state.ts'
import {StandIn} from '../src/ui/standIn.ts'
import {brief,patience} from '../src/ui/task.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const dt=1/20
/** Leave a flight alone. Count the seconds that the countdown is on screen. */
function leave(m:Mission,helper:StandIn,until:()=>boolean,seconds=400){
  let shown=0,acts=0
  for(let i=0;i<seconds/dt&&!until();i++){
    const r=helper.update(m,brief(m,['Step','']),dt,false,false)
    if(r.left!==undefined)shown+=dt
    if(r.act){acts++;crewCommand(m)}
    m.advance(dt,neutral())
  }
  return {shown,acts}
}
test('the wait is for a whole job, however many steps it has',()=>{
  const m=Mission.field('cores','easy'),a=m.s.astronaut,helper=new StandIn()
  const before=a.done
  const r=leave(m,helper,()=>a.done>before)
  assert.equal(a.done,before+1)
  assert(r.acts>=2,'the crew has more than one step to do: '+r.acts)
  assert(Math.abs(r.shown-patience)<.3,'counted down for '+r.shown.toFixed(1)+' s')
})
test('the next job gets its own wait',()=>{
  const m=Mission.field('contingency','easy'),a=m.s.astronaut,helper=new StandIn()
  leave(m,helper,()=>a.done>=job.contingency&&!a.work)
  const r=leave(m,helper,()=>a.done>=job.station)
  assert(Math.abs(r.shown-patience)<.3,r.shown.toFixed(1))
})
test('a player who touches the controls has the job back',()=>{
  const m=Mission.field('cores','easy'),a=m.s.astronaut,helper=new StandIn()
  leave(m,helper,()=>m.s.hold&&request(m)==='confirm'&&a.work===job.coreA)
  helper.update(m,brief(m,['Step','']),dt,true,false)
  let shown=0
  for(let t=0;t<patience-.5;t+=dt){
    const r=helper.update(m,brief(m,['Step','']),dt,false,false)
    assert(!r.act)
    if(r.left!==undefined)shown+=dt
  }
  assert(shown>patience-1)
})
