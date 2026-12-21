// Independent, optional audit. Run with node --import tsx scripts/check-computer.mjs
// [--native] [directory containing the three .bin files and yaAGC.wasm or
// the cpu26/ sources]. Without a path, fetch and verify pinned inputs.
// Use --native for the full run, including radar interrupts during P63.
// The reference does not ship in the game or run during a build.
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {BlockII} from '../src/agc/blockII.ts'
import {program} from '../src/agc/programs.ts'
import {advanceComputer,enter,startComputer} from '../src/agc/computer.ts'
import {School} from '../src/agc/school.ts'
import {lessons} from '../src/agc/lessons.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral} from '../src/flight/state.ts'
import {activeCabin} from '../src/flight/cabinFlight.ts'
import {GET} from '../src/flight/transfer.ts'

const args=process.argv.slice(2),native=args.includes('--native')
const paths=args.filter(v=>v!=='--native')
assert(paths.length<=1&&!paths[0]?.startsWith('-'),'Expected [--native] [directory]')
const [from]=paths
const base='https://raw.githubusercontent.com/michaelfranzl/webAGC/0575ea7a1231e3948bae7d2c22a6ac146da0c38d/'
const digests={
  'yaAGC.wasm':'a595f3ad3cc6833638b49879e2d41149a7327b1a10577828f50466d6c7747f14',
  'Comanche055.bin':'2ba31de9291cd10fb351a64d261bae8514a1cb75b4651bfa6a135dfa821a2d79',
  'Luminary099.bin':'1f5326e038de5b741b2f27b01ec949dbd688cf1906994e997402587c8628f40e',
  'Validation.bin':'ff8a6baab6c10839da69f7b3a828e3981bc909570e36896e2eead311fd346545'
}
async function get(name){
  const url=base+(name.endsWith('.bin')?'demo/agc/':'src/')+name
  const data=from?await readFile(join(from,name)):
    Buffer.from(await (await fetch(url)).arrayBuffer())
  assert.equal(createHash('sha256').update(data).digest('hex'),digests[name],name)
  return data
}
const wasm=native?null:new WebAssembly.Module(await get('yaAGC.wasm'))
const binaries={}
for(const [craft,file] of [['cm','Comanche055'],['lm','Luminary099'],['validation','Validation']]){
  const data=await get(file+'.bin')
  binaries[craft]=data
  const words=Uint16Array.from({length:36*1024},(_,i)=>data.readUInt16BE((i<4096?i^2048:i)*2)>>1)
  if(craft==='validation')binaries.test=words
  else assert.deepEqual(program(craft),words)
}
function wasmReference(craft){
  const memory=new WebAssembly.Memory({initial:5}),stub=()=>0
  const api=new WebAssembly.Instance(wasm,{env:{memory},wasi_snapshot_preview1:{fd_close:stub,fd_fdstat_get:stub,fd_seek:stub,fd_write:stub}}).exports
  const bytes=binaries[craft],p=api.malloc(bytes.byteLength)
  new Uint8Array(memory.buffer,p,bytes.byteLength).set(bytes)
  api.set_fixed(p)
  api.free(p)
  api.cpu_reset()
  const ram=new Uint16Array(memory.buffer,api.get_erasable_ptr(),2048)
  return {api,ram}
}
const create=native?await (await import('./agc-reference.mjs')).buildReference(binaries,from):wasmReference
function reference(craft){
  const {api,ram}=create(craft)
  assert.equal(ram.length,2048)
  return {api,ram,last:ram.slice(),relays:new Uint16Array(16),engine:false,changes:[],writes:0}
}
const run=BlockII.prototype.run,input=BlockII.prototype.input
let ref
// Observe the game's bus at the boundary to the rest of the spacecraft.
// Changes outside run() include the initial training load and PIPA counts.
// Never overwrite emulation results to fix a divergence.
BlockII.prototype.input=function(ch,value){
  ref.api.packet_write(ch,value)
  return input.call(this,ch,value)
}
BlockII.prototype.run=function(n){
  const {api,ram,last,relays}=ref
  assert.equal(ref.cycle??0,this.cycles,'unexpected clock change between calls')
  ref.cycle=this.cycles+n
  const actual=this.ram
  for(let i=0;i<2048;i++){
    if(actual[i]!==last[i]){
      assert.equal(ram[i],last[i])
      ram[i]=actual[i]
      ref.writes++
    }
  }
  for(let j=0;j<n;j++){
    api.cpu_step(1)
    run.call(this,1)
    for(let i=0;i<8;i++){
      if(actual[i]!==ram[i])assert.fail('RAM '+i+' at cycle '+this.cycles+' · '+actual[i]+' vs '+ram[i])
    }
    let packet
    while((packet=api.packet_read())){
      const ch=packet>>>16,value=packet&0x7fff
      if(ch===0o10)relays[value>>11]=value&2047
      if(ch===0o11&&ref.engine!==!!(value&0o10000)){
        ref.engine=!ref.engine
        ref.changes.push([this.cycles,ref.engine])
      }
    }
    if(ref.engine!==!!(this.channels[0o11]&0o10000))assert.fail('Engine mismatch at cycle '+this.cycles)
  }
  for(let i=0;i<2048;i++){
    if(actual[i]!==ram[i])assert.fail('RAM '+i.toString(8)+' at cycle '+this.cycles+' · '+actual[i]+' vs '+ram[i])
  }
  for(let i=1;i<=12;i++)assert.equal(this.relays[i],relays[i],'relay '+i+' at cycle '+this.cycles)
  last.set(actual)
}

ref=reference('validation')
const validation=new BlockII(binaries.test)
for(let k=0;k<600;k++)validation.run(10000)
console.log('Validation',validation.cycles)
for(const craft of ['cm','lm']){
  ref=reference(craft)
  const c=startComputer(craft)
  for(const [keys,time] of [
    [['VERB','3','5','ENTR'],7],
    [['VERB','0','5','NOUN','0','9','ENTR'],1],
    [['VERB','1','6','NOUN','6','5','ENTR'],7],
    [['KEY REL','VERB','3','7','ENTR','0','0','ENTR'],2]
  ]){
    enter(c,keys)
    advanceComputer(c,time)
  }
  console.log(craft,c.core.cycles)
}
setTerrain(Uint8Array.from(await readFile('public/assets/world/tranquility.bin')).buffer)
// The original software also handles the teaching prompts. Start every
// lesson cold in both machines and issue the same contacts and discretes.
// Comparing a checkpoint to a running reference would hide clock resets.
for(const craft of ['cm','lm'])for(const lesson of lessons(craft)){
  if(!native&&lesson.id==='ignite-descent'){
    console.log('Skipping P63 ignition. The older WebAssembly emulator lacks RADARUPT. Use --native for this check.')
    continue
  }
  ref=reference(craft)
  const s=new School(lesson)
  for(let i=0;i<lesson.steps.length;i++){
    for(const k of s.current.keys)assert(s.input(k))
    for(let n=0;n<1200&&s.step===i;n++)s.tick(.05)
    assert.equal(s.step,i+1,craft+' '+lesson.id+' step '+i)
  }
  assert(s.complete)
  console.log(craft,lesson.id,s.step,s.computer.core.cycles,ref.changes)
}
for(const level of ['medium','hard']){
  ref=reference('cm')
  const m=Mission.start('loi',level)
  m.configureCabin()
  m.setAutoPlay(true)
  for(let frame=0;activeCabin(m.s)&&!m.s.failure&&frame<20000;frame++)m.advance(.05,neutral())
  assert.equal(m.s.failure,'')
  assert.equal(m.s.cabin.stage,'done')
  assert.deepEqual(ref.changes.map(c=>c[1]),[true,false])
  console.log(level,{cycles:m.s.cabin.flight.computer.core.cycles,engine:ref.changes,inputs:ref.writes,
    duration:m.s.cabin.cutoff-GET.loi,residuals:m.s.cabin.remaining,ems:m.s.cabin.ems})
}
