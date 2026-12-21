import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {program} from '../src/agc/programs.ts'
import {BlockII} from '../src/agc/blockII.ts'
import {keyDown,keyUp,keys,type Key} from '../src/agc/dsky.ts'
import {advanceComputer,computer,enter,key,readDisplay,startComputer} from '../src/agc/computer.ts'

const alarm:Key[]=['VERB','0','5','NOUN','0','9','ENTR']
const idle:Key[]=['VERB','3','7','ENTR','0','0','ENTR']
const monitor:Key[]=['VERB','1','6','NOUN','6','5','ENTR']
const hashes={cm:'80fc470efeae0370690fa1313ddc39c2d881325d9188b19238fe016ed4aa8379',
  lm:'a6492da94fa33a106eb54a206a67d90fadc53b96446787ebcb640ee81e405181'}

for(const craft of ['cm','lm'] as const){
  test(craft+' fixed memory matches all 36 banks of the archived listing',()=>{
    const words=program(craft),bytes=Buffer.alloc(73728)
    assert.equal(words.length,36864)
    words.forEach((word,i)=>{
      assert.ok(word<=0o77777)
      bytes.writeUInt16BE(word,i*2)
    })
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hashes[craft])
  })
  test(craft+' cold start reports 1107, RSET acknowledges it and Verb 37 selects P00',()=>{
    const c=computer(craft)
    advanceComputer(c,2)
    assert.ok(readDisplay(c).lights.includes('PROG'))
    enter(c,alarm)
    advanceComputer(c,.6)
    assert.deepEqual(readDisplay(c).registers,[' 01107',' 00000',' 00000'])
    enter(c,['RSET',...idle])
    advanceComputer(c,1)
    assert.equal(readDisplay(c).program,'00')
    assert.ok(!readDisplay(c).lights.includes('PROG'))
    enter(c,alarm)
    advanceComputer(c,.6)
    assert.deepEqual(readDisplay(c).registers,[' 00000',' 00000',' 00000'])
  })
  test(craft+' lamp test exercises the relays, clock and warning circuit',()=>{
    const c=startComputer(craft)
    enter(c,['VERB','3','5','ENTR'])
    advanceComputer(c,1)
    const p=readDisplay(c)
    assert.equal(p.program+p.verb+p.noun,'888888')
    assert.ok(p.flash&&p.lights.includes('TEMP'))
    assert.ok(p.lights.includes('RESTART'))
    assert.deepEqual(p.registers,['+88888','+88888','+88888'])
    assert.equal(c.core.channels[0o33]&0o20000,0)
    advanceComputer(c,.5)
    assert.notEqual(p.hidden,readDisplay(c).hidden)
    advanceComputer(c,6)
    assert.equal(readDisplay(c).program,'00')
    assert.ok(!readDisplay(c).lights.includes('TEMP'))
  })
  test(craft+' rejects an octal 8, clears an unfinished decimal, and monitors a running clock',()=>{
    const c=startComputer(craft)
    enter(c,['VERB','2','5','NOUN','3','6','ENTR','8'])
    advanceComputer(c,.5)
    assert.ok(readDisplay(c).lights.includes('OPR ERR'))
    enter(c,['RSET','+','4','CLR','+','0','0','0','0','1','ENTR','+','0','0','0','0','9','ENTR','+','0','0','3','0','0','ENTR'])
    enter(c,monitor)
    advanceComputer(c,1.2)
    const before=readDisplay(c)
    assert.deepEqual(before.registers.slice(0,2),['+00001','+00009'])
    advanceComputer(c,2)
    assert.equal(Number(readDisplay(c).registers[2])-Number(before.registers[2]),200)
    enter(c,['VERB'])
    advanceComputer(c,1.1)
    assert.ok(readDisplay(c).lights.includes('KEY REL'))
    enter(c,['KEY REL'])
    advanceComputer(c,.5)
    assert.equal(readDisplay(c).verb,'16')
    assert.ok(!readDisplay(c).lights.includes('KEY REL'))
  })
  test(craft+' queued keys and a partially executed instruction survive JSON and replay',()=>{
    const c=startComputer(craft)
    for(const code of monitor)key(c,code)
    advanceComputer(c,.033)
    const saved=JSON.stringify(c),copy=JSON.parse(saved)
    assert.ok(c.queue.length&&c.pressed)
    advanceComputer(c,3)
    for(let n=0;n<180;n++)advanceComputer(copy,1/60)
    assert.equal(readDisplay(c).noun,'65')
    assert.deepEqual(copy.core,c.core)
    assert.ok(!copy.pressed&&!copy.queue.length)
    assert.ok(saved.length<14000)
  })
}

test('PRO uses its own active-low discrete and leaves the keyboard interrupt alone',()=>{
  const cpu=new BlockII(program('cm'))
  const pending=cpu.core.pending
  assert.equal(keys.length,19)
  keyDown(cpu,'PRO')
  assert.equal(cpu.channels[0o32],0o57777)
  assert.equal(cpu.core.pending,pending)
  keyUp(cpu,'PRO')
  assert.equal(cpu.channels[0o32],0o77777)
  keyDown(cpu,'0')
  assert.equal(cpu.channels[0o15],16)
  assert.ok(cpu.core.pending&1<<5)
})
test('TIME5 waits for a busy memory cycle and catches up once, including across a save',()=>{
  // P52 reached cycle 1075200 with one memory cycle still reserved.
  const cpu=new BlockII(program('cm'))
  Object.assign(cpu.core,{cycles:1075199,tick:40319,debt:1,waiting:true})
  cpu.ram[0o30]=1255
  cpu.run(1)
  assert.equal(cpu.ram[0o30],1255)
  const other=new BlockII(program('cm'),structuredClone(cpu.core))
  cpu.run(2)
  other.run(1)
  assert.equal(other.ram[0o30],1256)
  other.run(1)
  assert.deepEqual(other.core,cpu.core)
  assert.equal(cpu.core.tick,40320)
})

test('a radar cycle wakes the waiting job without fabricating a range or a lock',()=>{
  const cpu=new BlockII(new Uint16Array(36864))
  cpu.core.pending=0
  cpu.channels[0o13]=0o17
  const was=cpu.channels[0o33]
  cpu.run(7600)
  assert.equal(cpu.core.radar,8)
  const restored=new BlockII(cpu.rope,structuredClone(cpu.core))
  cpu.run(1000);restored.run(1000)
  assert.deepEqual(restored.core,cpu.core)
  assert.equal(cpu.core.radar,0)
  assert.equal(cpu.channels[0o13],7)
  assert.equal(cpu.core.pending,1<<9)
  assert.equal(cpu.ram[0o46],0)
  assert.equal(cpu.channels[0o33],was)
})

test('both signs of TIME6 count to negative zero before T6RUPT',()=>{
  for(const value of [1,0o77776]){
    const cpu=new BlockII(new Uint16Array(36864))
    cpu.ram[0o31]=value
    cpu.channels[0o13]=0o40000
    cpu.run(28)
    assert.equal(cpu.ram[0o31],0o77777)
    assert.equal(cpu.core.pending&2,0)
    cpu.run(55)
    assert.equal(cpu.core.pending&2,2)
    assert.equal(cpu.channels[0o13]&0o40000,0)
  }
})
