// Prove that the optional precomputed checkpoints do not change a flight.
// Run against the exact rehearsal file advertised by the installed HTML.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {unpackRehearsal,installRehearsal,rehearsal} from '../src/flight/rehearsal.ts'
import {Mission,fieldNames} from '../src/flight/mission.ts'
import {sequence} from '../src/flight/state.ts'
import {firstTime,lastTime} from '../src/flight/missionTime.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {setTerrain} from '../src/flight/terrain.ts'

const root=process.argv[2]||'dist'
const html=readFileSync(join(root,'index.html'),'utf8')
const ref=html.match(/name="rehearsal" content="(assets\/rehearsal-([0-9a-f]+)\.bin)"/)
assert(ref,'production index missing assisted flight data')
const hash=data=>createHash('sha256').update(data).digest('hex')
const bytes=readFileSync(join(root,ref[1]))
assert.equal(hash(bytes).slice(0,16),ref[2])
const data=unpackRehearsal(gunzipSync(bytes).toString())
assert.deepEqual(Object.keys(data.chapters),sequence)
assert.deepEqual(Object.keys(data.field).sort(),Object.keys(fieldNames).sort())
const terrain=()=>setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const stateHash=s=>hash(JSON.stringify(s))
function seek(a,t){
  const tick=a.seek(t,'easy','gb',Infinity).next()
  assert(tick.done)
  assert.equal(tick.value.time,t)
  return tick.value
}
const times=[firstTime,-7300,-5.25,1226.391,10112.412,11111,271400.122,369900.356,369940.777,
    393865.738,396000,398096.241,399920,407080,447841.113,457356,702595.472,703115.994,lastTime]
const samples=[
  ()=>Mission.start('sii','medium','ca'),
  ()=>Mission.start('final','hard','gb'),
  ()=>Mission.field('basalt','medium','nz'),
  ()=>Mission.start('entry','hard','fr'),
  ()=>Mission.recovery('easy','jp')
]
function exercise(anchors){
  const states=samples.map(start=>{
    const m=start()
    return [m.s.phase,m.s.level,m.s.flag,stateHash(m.s),stateHash(m.checkpoint)]
  })
  const a=new FlightArchive(anchors)
  const clock=times.map(t=>[t,stateHash(seek(a,t))])
  return {states,clock}
}
terrain()
assert.equal(rehearsal(),undefined)
console.time('Independent integration')
const plain=exercise([])
console.timeEnd('Independent integration')
installRehearsal(data)
console.time('With deployed checkpoints')
const cached=exercise(data.clock)
console.timeEnd('With deployed checkpoints')
assert.deepEqual(cached.states,plain.states)
assert.deepEqual(cached.clock,plain.clock)
const source=stateHash(data.field.basalt)
const a=new FlightArchive(data.clock)
const end=seek(a,lastTime)
const before=stateHash(end)
end.astronaut.prints.at(-1).x+=100
end.descent.scour.pulses.length=0
assert.equal(stateHash(seek(a,lastTime)),before)
const branch=Mission.field('basalt','medium','es')
branch.s.astronaut.prints[1].x=63
branch.s.astronaut.prints.shift()
branch.s.descent.scour.pulses.length=0
assert.equal(stateHash(data.field.basalt),source)
terrain()
assert.equal(rehearsal(),undefined)
console.log(ref[2],sequence.length,'chapters',Object.keys(data.field).length,'field starts',data.clock.length,
  'anchors',samples.length,'starting states and',times.length,'independent clock samples matched')
