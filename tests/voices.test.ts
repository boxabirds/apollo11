import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {exchange,jumpReaction,logMessages,noteDelivery,originLabel,selectCall,source,type Recording} from '../src/sound/missionVoices.ts'
import {duration,keyHz,releaseHz,writeTone} from '../src/sound/quindar.ts'
import archive from '../src/data/archive.json' with {type:'json'}
import guide from '../src/data/guidance.json' with {type:'json'}
import radio from '../src/data/radio.json' with {type:'json'}
import type {Line,RadioEntry} from '../src/flight/state.ts'

const historical={voice:'auto',authentic:true,generated:false}
const extra={...historical,generated:true}
const standard={...historical,authentic:false}
const laugh={...historical,jumpLaugh:true}
const keys=Object.keys(archive) as Recording[]
const lines=Object.keys(radio) as Line[]
const files=(dir:string)=>readdirSync('public/assets/radio/'+dir).filter(x=>x.endsWith('.mp3')).map(x=>x.slice(0,-4)).sort()

test('every historical call has a bounded local cut, a source reel and a mission elapsed time',()=>{
  assert.deepEqual(files('archive'),[...keys].sort())
  for(const tape of keys){
    const a=archive[tape],s=source(tape)
    assert.match(s.met,/^-?\d{3}:\d\d:\d\d/)
    const addr=new URL(s.url)
    assert.equal(addr.host,'www.apollojournals.org')
    assert.equal(addr.protocol,'https:')
    assert.equal(addr.pathname,(a.reel.startsWith('a11a')?'/alsj/a11/':'/afj/ap11fj/audio/')+a.reel+'.mp3')
    assert.equal(addr.hash,'#t='+a.start+','+a.end)
    assert.ok(a.start>=0&&a.end>a.start&&a.voice&&a.words)
    if('pause' in a){
      const [l,r]=a.pause
      assert.ok(a.start<l&&l<r&&r<a.end)
    }
    assert.ok(readFileSync('public/assets/radio/archive/'+tape+'.mp3').length>3000)
  }
})

test('historical clips always take priority over optional guidance and keep their own words',()=>{
  assert.deepEqual(files('guidance'),[...guide].sort())
  assert.equal(new Set(guide).size,guide.length)
  for(const id of guide)assert.ok(id in radio&&!(id in archive))
  for(const id of lines){
    const a=selectCall(id,'gb',historical),b=selectCall(id,'jp',extra)
    const c=selectCall(id,'us',{...standard,generated:true})
    assert.equal(c.mode,'game')
    assert.equal(c.file,'radio/'+id+'.mp3')
    if(Object.hasOwn(archive,id)){
      assert.deepEqual(a,b)
      assert.equal(a.mode,'archive')
      assert.equal(a.words,archive[id as Recording].words)
      assert.equal(a.file,'radio/archive/'+id+'.mp3')
      assert.equal(a.tape,id)
    }else{
      assert.equal(a.mode,'caption')
      assert.equal(a.file,undefined)
      assert.equal(b.mode,guide.includes(id)?'guidance':'caption')
      if(b.mode==='guidance'){
        assert.equal(b.file,'radio/guidance/'+id+'.mp3')
        assert.ok(originLabel(b).startsWith('AI · '))
        assert.equal(b.words,radio[id][1])
        assert.equal(b.tape,undefined)
      }
    }
  }
})

test('the hatch laugh is not replayed on the first jump unless the player asks for it',()=>{
  assert.equal(jumpReaction(1,historical),undefined)
  assert.equal(jumpReaction(1,extra),undefined)
  assert.equal(jumpReaction(1,{...laugh,authentic:false}),undefined)
})
test('the first takeoff replays the hatch laugh on request and preserves its original GET in the log',()=>{
  const call=jumpReaction(1,laugh)!
  assert.deepEqual(jumpReaction(1,{...extra,jumpLaugh:true}),call)
  assert.equal(call.tape,'jumpLaugh')
  assert.equal(call.words,'[Laughs]')
  assert.equal(originLabel(call),'Tape replay · Armstrong')
  assert.equal(call.file,'radio/archive/jumpLaugh.mp3')
  assert.equal(source('jumpLaugh').met,'109:41:53')
  assert.match(source('jumpLaugh').url,/a11a1091545-1101226\.mp3#t=1565\.594,1566\.32$/)
  const entry:RadioEntry={time:393153,line:'jump'}
  noteDelivery(entry,call,0)
  assert.equal(entry.delivered,undefined)
  noteDelivery(entry,call,.726)
  noteDelivery(entry,call,.726)
  const saved:RadioEntry=JSON.parse(JSON.stringify(entry))
  assert.equal(saved.time,393153)
  assert.deepEqual(logMessages(saved),[call])
  assert.equal(jumpReaction(2,extra),undefined)
  assert.equal(selectCall('jump','us',extra).role,'LMP')
})

test('generated reactions stay sparse, local, identified and separate from archival speech',()=>{
  assert.deepEqual(files('reactions'),['ai-cdr-chuckle','ai-cdr-whoa','ai-cdr-woo'])
  const ids=new Map([[3,'woo'],[5,'chuckle'],[8,'whoa']])
  for(let i=1;i<=28;i++){
    assert.equal(jumpReaction(i,{...standard,generated:true}),undefined)
    if(i===1)continue
    assert.equal(jumpReaction(i,historical),undefined)
    const call=jumpReaction(i,extra)
    const id=ids.get((i-1)%9+1)
    assert.equal(call?.reaction,id)
    if(!call)continue
    assert.equal(call.tape,undefined)
    assert.equal(call.file,'radio/reactions/ai-cdr-'+id+'.mp3')
    assert.equal(originLabel(call),'AI · CDR')
    assert.equal(call.tones,false)
    assert.equal(call.remote,false)
    const mp3=readFileSync('public/assets/'+call.file)
    assert.ok(mp3.includes('AI-generated game reaction')&&mp3.includes('Qwen3-TTS recreation'))
    const entry:RadioEntry={time:393153+i,line:'jump'}
    noteDelivery(entry,call,0)
    assert.equal(entry.delivered,undefined)
    noteDelivery(entry,call,.6)
    const saved:RadioEntry=JSON.parse(JSON.stringify(entry))
    assert.deepEqual(logMessages(saved),[call])
  }
})

test('the log retains only delivered calls across voice changes, retries and mid-exchange saves',()=>{
  const row:RadioEntry={time:369941,line:'landed'}
  assert.equal(logMessages(row)[0].mode,'caption')
  const calls=exchange('landed','us',historical)
  assert.deepEqual(calls.map(c=>[c.role,c.tones]),[['Aldrin',false],['Armstrong',false],['Duke',true]])
  for(const c of calls.slice(0,2))noteDelivery(row,c,3)
  noteDelivery(row,calls[1],2)
  const saved:RadioEntry=JSON.parse(JSON.stringify(row))
  noteDelivery(row,calls[2],3)
  assert.deepEqual(logMessages(saved).map(c=>c.tape),['landed','base'])
  assert.deepEqual(logMessages(row).map(c=>c.tape),['landed','base','copyBase'])
  const old:RadioEntry={time:0,line:'cross'}
  noteDelivery(old,selectCall('cross','us',extra),3)
  assert.equal(logMessages(old)[0].mode,'guidance')
  const silent:RadioEntry={time:2,line:'cross'}
  noteDelivery(silent,selectCall('cross','us',extra),0)
  assert.equal(logMessages(silent)[0].mode,'caption')
})

test('the two ground tones fit the audio buffer, including 44.1 and 48 kHz playback',()=>{
  for(const rate of [24000,44100,48000]){
    for(const [hz,expected] of [[keyHz,2525],[releaseHz,2475]]){
      const wave=new Float32Array(rate)
      const begin=17,end=begin+Math.round(rate*duration)
      writeTone(wave,rate,begin,hz)
      let crossings=0
      for(let i=begin+1;i<end;i++)if(wave[i-1]<=0&&wave[i]>0)crossings++
      assert.equal(end-begin,rate/4)
      assert.ok(Math.abs(crossings-expected*.25)<1)
      assert.ok(wave.subarray(0,begin+1).every(x=>!x))
      assert.ok(wave.subarray(end-1).every(x=>!x))
    }
  }
  assert.ok(selectCall('moon','us',historical).tones)
  for(const key of ['count','smallStep','landed','water'] as Line[])assert.ok(!selectCall(key,'us',historical).tones)
})
