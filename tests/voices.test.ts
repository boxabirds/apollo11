import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {exchange,jumpReaction,logMessages,noteDelivery,originLabel,selectCall,source,type Recording} from '../src/sound/missionVoices.ts'
import {variantsOf} from '../src/sound/variants.ts'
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
const lines=Object.keys(radio) as (keyof typeof radio)[]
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
  // Beside each call, the recordings of its further wordings (src/data/variants.json).
  const worded=guide.flatMap(id=>variantsOf(id as Line).map((_,n)=>n?id+'-'+(n+1):id))
  assert.deepEqual(files('guidance'),worded.sort())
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
  const old:RadioEntry={time:0,line:'dockSpeed'}
  noteDelivery(old,selectCall('dockSpeed','us',extra),3)
  assert.equal(logMessages(old)[0].mode,'guidance')
  const silent:RadioEntry={time:2,line:'dockSpeed'}
  noteDelivery(silent,selectCall('dockSpeed','us',extra),0)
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

// Tapes added from the audit of invented and missing calls. Each has its own reel, times, speaker and words.
const tapeOnly=['abortStage','airBoss','alarm1201','alarm1202','aria','arrays','clock','desolation','dsky','dust','feet1500','goStaging','honor','hornet','plaque','president','seco','separated','skirt','staging','towerClear','visual','wings'] as Line[]
// These replace a scripted line that was heard at the wrong moment or never. The scripted line remains for flights without tapes.
const replaced=['inverted','maxq','rejoin','rise','water'] as Line[]
const fromGround=['Houston','McCandless','Duke','Evans','Hornet','Nixon','Public affairs','Launch','Recovery']

test('a call that exists only as a tape says nothing in flights without tapes',()=>{
  const old=['copyBase','jumpLaugh']
  assert.deepEqual(keys.filter(k=>!Object.hasOwn(radio,k)&&!old.includes(k)).sort(),[...tapeOnly].sort())
  for(const id of tapeOnly){
    const call=selectCall(id,'us',historical)
    assert.equal(call.mode,'archive',id)
    assert.equal(call.tape,id)
    assert.equal(call.words,archive[id as Recording].words)
    for(const p of [standard,{...standard,generated:true},{...historical,authentic:false}]){
      const none=selectCall(id,'us',p)
      assert.equal(none.mode,'caption',id)
      assert.equal(none.file,undefined,id)
      assert.equal(none.words,'',id+' must show no scripted words')
    }
    // Nothing was delivered, so the log shows nothing for the other kind of voice.
    assert.deepEqual(logMessages({time:1,line:id,only:'tape'}),[],id)
    const played:RadioEntry={time:1,line:id,only:'tape'}
    noteDelivery(played,call,2)
    assert.deepEqual(logMessages(JSON.parse(JSON.stringify(played))).map(c=>c.tape),[id])
  }
})
test('a tape that replaces a scripted line keeps that line for flights without tapes',()=>{
  for(const id of replaced){
    assert.ok(Object.hasOwn(radio,id)&&Object.hasOwn(archive,id),id)
    const script=selectCall(id,'us',standard)
    assert.equal(script.mode,'game')
    assert.equal(script.words,radio[id as keyof typeof radio][1])
    assert.equal(selectCall(id,'us',historical).mode,'archive')
  }
})
test('ground tones and signal loss follow who is speaking',()=>{
  const call=(id:Line)=>selectCall(id,'us',historical)
  for(const id of ['aria','dsky'] as Line[]){assert.ok(call(id).remote&&call(id).tones,id)}
  // The President's call was patched through. It needs the ground link but no keyed tones.
  assert.ok(call('president').remote&&!call('president').tones)
  for(const id of ['towerClear','maxq','water','hornet'] as Line[])assert.ok(!call(id).tones,id)
  // Helicopter crews and the crew's own calls do not depend on a signal from Earth.
  for(const id of ['inverted','clock','staging','wings','dust','honor'] as Line[])assert.ok(!call(id).remote,id)
  for(const id of [...tapeOnly,...replaced]){
    const {voice}=archive[id as Recording]
    assert.equal(call(id).remote,fromGround.includes(voice),id)
  }
})
test('the added tapes stay short and the download stays small',()=>{
  const sums=readFileSync('docs/audit/recordings.sha256','utf8').split('\n').filter(Boolean).map(x=>x.split(/\s+/)[1])
  let bytes=0
  for(const id of [...tapeOnly,...replaced]){
    const a=archive[id as Recording]
    const [l,r]=('pause' in a?a.pause:[0,0]) as number[]
    assert.ok(a.end-a.start-(r-l)<=15,id+' is too long')
    assert.ok(sums.includes(a.reel+'.mp3'),a.reel+' has no source digest')
    const size=statSync('public/assets/radio/archive/'+id+'.mp3').size
    assert.ok(size<130_000,id+' is '+size+' bytes')
    bytes+=size
  }
  // 1.3 MB for the first 25, plus room for alarm1202, plaque and airBoss.
  assert.ok(bytes<1_450_000,'the added tapes total '+bytes+' bytes')
})
