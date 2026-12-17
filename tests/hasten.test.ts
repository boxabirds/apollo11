import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission,seatingTime,sequenced} from '../src/flight/mission.ts'
import {neutral,type Phase} from '../src/flight/state.ts'
import {dwell} from '../src/flight/checklist.ts'
import {setTerrain} from '../src/flight/terrain.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const hz=60
/** Fly on with N pressed twice. Report the wall time to the next phase
 * and the largest share of the phase that passed in a single frame. */
function hurry(phase:Phase,level:'easy'|'medium'|'hard',prepare?:(m:Mission)=>void){
  const m=Mission.start(phase,level),s=m.s
  prepare?.(m)
  // Easy waits for the player at each of these. Confirm as they would.
  if(sequenced.includes(phase)||phase==='entry'||phase==='drogue')s.order=true
  const start=s.time
  assert(m.hasten(),phase+' is played, not skipped')
  const steps:number[]=[]
  let wall=0
  for(;wall<60&&s.phase===phase&&!s.failure&&s.running&&!s.hold;wall+=1/hz){
    if(wall>.5&&!(m.fast&&m.rush))assert(m.hasten())
    const t=s.time
    m.advance(1/hz,neutral())
    steps.push(s.time-t)
  }
  assert.equal(s.failure,'',phase)
  return {wall,phase:s.phase,total:s.time-start,largest:Math.max(...steps)}
}
test('asking twice to hurry plays each phase through instead of jumping over it',()=>{
  const next:[Phase,Phase,((m:Mission)=>void)?][]=[
    ['sic','sii'],['sii','sivb'],['sivb','park'],['tli','separate'],['capture','orbit'],['brake','approach'],
    ['approach','final'],['rise','rendezvous'],['depart','inward'],['entry','drogue'],['drogue','mains'],['mains','splash'],
    ['low','pdi'],['rendezvous','dock'],['park','tli',m=>m.proceed()],['dock','link'],['arm','hatch']
  ]
  for(const [phase,then,prepare] of next){
    const r=hurry(phase,'easy',prepare)
    const label=[phase,JSON.stringify(r)].join(' ')
    assert.equal(r.phase,then,label)
    if(process.env.REPORT)console.log(label)
    assert(r.wall>.8&&r.wall<40,label)
    assert(r.largest<r.total*.12,label)
  }
})
test('hurrying slows down for a decision that is still open',()=>{
  for(const level of ['medium','hard'] as const)for(const phase of ['sic','sii','sivb'] as Phase[]){
    const m=Mission.start(phase,level),s=m.s
    m.hasten();m.advance(1/hz,neutral());m.hasten()
    let open=0
    for(let i=0;i<90*hz&&s.phase===phase&&!s.failure&&m.pending>1;i++){
      m.advance(1/hz,neutral())
      if(m.pending<=15)open+=1/hz
    }
    assert.equal(s.phase,phase,level+' '+phase+' '+s.failure)
    assert(open>5,level+' '+phase+' leaves '+open.toFixed(1)+' s to decide')
  }
})
test('only the empty crossing is cut short, and changing phase ends the hurry',()=>{
  for(const phase of ['outward','inward'] as Phase[]){
    const m=Mission.start(phase,'easy')
    assert(m.hasten());m.advance(1/hz,neutral())
    for(let i=0;i<20*hz&&!m.travelling;i++)m.advance(1/hz,neutral())
    assert(m.travelling)
    assert.equal(m.hasten(),false)
  }
  const m=Mission.start('sic','easy')
  m.hasten();m.hasten();assert(m.rush)
  m.s.order=true
  for(let i=0;i<60*hz&&m.s.phase==='sic';i++)m.advance(1/hz,neutral())
  assert.equal(m.s.phase,'sii')
  assert.equal(m.fast,false)
})
test('automatic play sits down before leaving the cabin checks',()=>{
  const m=Mission.start('hatch','easy');m.setAutoPlay(true)
  const report=dwell(m.s)
  let wall=0
  while(m.s.phase==='hatch'&&wall<20){m.advance(1/hz,neutral());wall+=1/hz}
  // Long enough for Collins and then Aldrin to climb in (white-room.test.ts),
  // and then for "crew aboard" to be heard out, as at the player's pace (launch-radio.test.ts).
  assert(wall>=seatingTime+report&&wall<seatingTime+report+.5,String(wall))
  assert.equal(m.s.log.filter(v=>v.line==='boarded').length,1)
})
