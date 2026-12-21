// Save exact assisted-flight checkpoints alongside the application.
// No renderer, hand-authored state vectors, or user saves take part.
import {createHash} from 'node:crypto'
import {mkdirSync,readdirSync,readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Mission,fieldNames} from '../src/flight/mission.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lessons} from '../src/agc/lessons.ts'
import {prepareCutoff} from '../src/agc/trainingLoad.ts'
import {prepareIgnition} from '../src/agc/school.ts'
import {unpackRehearsal,installRehearsal} from '../src/flight/rehearsal.ts'
import {sequence} from '../src/flight/state.ts'

const terrain='public/assets/world/tranquility.bin'
const inputs=createHash('sha256').update(process.version).update(readFileSync(new URL(import.meta.url)))
for(const root of ['src/flight','src/data','src/agc']){
  for(const name of readdirSync(root,{recursive:true}).sort())if(/\.(ts|json)$/.test(name))
    inputs.update(name).update(readFileSync(root+'/'+name))
}
inputs.update(readFileSync(terrain))
const key=inputs.digest('hex')
const cache='.local/rehearsal'
mkdirSync(cache,{recursive:true})
const source=cache+'/source',packed=cache+'/route.gz'
function pack(route){
  // Intern repeated impressions, landing records and slack cable shapes
  // across hundreds of full-state checkpoints. The loader restores each.
  const prints=[],beds=[],lines=[]
  function registry(records){
    const seen=new Map()
    return p=>{
      const key=JSON.stringify(p)
      if(!seen.has(key)){seen.set(key,records.length);records.push(p)}
      return seen.get(key)
    }
  }
  const store=registry(prints),soil=registry(beds),cable=registry(lines)
  const record=s=>({...s,
    descent:s.descent.scour?{...s.descent,scour:soil(s.descent.scour)}:s.descent,
    astronaut:{...s.astronaut,prints:s.astronaut.prints.map(store),
      wire:s.astronaut.wire?.line?{...s.astronaut.wire,line:cable(s.astronaut.wire.line)}:s.astronaut.wire}})
  const map=items=>Object.fromEntries(Object.entries(items).map(([k,v])=>[k,record(v)]))
  const data={chapters:map(route.chapters),field:map(route.field),clock:route.clock.map(record),computers:route.computers,prints,beds,lines}
  return gzipSync(JSON.stringify(data,(_,v)=>{
    if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite flight checkpoint')
    return v
  }),{level:9})
}
function build(){
  setTerrain(Uint8Array.from(readFileSync(terrain)).buffer)
  const route={...Mission.rehearse(),clock:FlightArchive.rehearse()}
  assert.deepEqual(Object.keys(route.chapters),sequence)
  assert.deepEqual(Object.keys(route.field).sort(),Object.keys(fieldNames).sort())
  installRehearsal(route)
  route.computers={cutoff:prepareCutoff()}
  for(const craft of ['cm','lm'])for(const lesson of lessons(craft)){
    if(lesson.countdown)route.computers[lesson.id]=prepareIgnition(lesson)
  }
  const bytes=pack(route)
  const restored=unpackRehearsal(gunzipSync(bytes).toString())
  assert.ok(JSON.stringify(restored)===JSON.stringify(route),'Rehearsal round trip changed a saved state')
  console.log(sequence.length,'chapters,',Object.keys(route.field).length,'field links,',route.clock.length,'clock anchors')
  return bytes
}
let bytes
if(existsSync(source)&&existsSync(packed)&&readFileSync(source,'utf8')===key){
  try{bytes=readFileSync(packed);unpackRehearsal(gunzipSync(bytes).toString())}
  catch{bytes=undefined}
}
if(!bytes){
  bytes=build()
  writeFileSync(packed+'.new',bytes)
  renameSync(packed+'.new',packed)
  writeFileSync(source,key)
}
const path='assets/rehearsal-'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.bin'
const dir=process.argv[2]??'.local/publish',entry=dir+'/index.html'
if(existsSync(entry)){
  const html=readFileSync(entry,'utf8')
  writeFileSync(dir+'/'+path,bytes)
  writeFileSync(entry,html.replace('<head>','<head>\n    <meta name="rehearsal" content="'+path+'">'))
}
console.log('Flight rehearsal',path,Math.round(bytes.length/1024),'KiB')
