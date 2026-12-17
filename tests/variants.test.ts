import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,statSync} from 'node:fs'
import {readFileSync} from 'node:fs'
import radio from '../src/data/radio.json' with {type:'json'}
import guide from '../src/data/guidance.json' with {type:'json'}
import table from '../src/data/variants.json' with {type:'json'}
import {Variety,pickVariant,variantsOf} from '../src/sound/variants.ts'
import {exchange,logMessages,noteDelivery,selectCall} from '../src/sound/missionVoices.ts'
import {voices} from '../src/sound/voices.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,type Line,type RadioEntry} from '../src/flight/state.ts'
import {Leash} from '../src/world/leash.ts'
import {Control} from '../src/ui/control.ts'

const game={voice:'auto',authentic:false,generated:false}
const ai={voice:'auto',authentic:true,generated:true}
const caption={voice:'auto',authentic:true,generated:false}
const flags=Object.keys(voices).filter(v=>v!=='auto')
const lines=Object.keys(table) as Line[]
// The owner's request: five ways of saying "You have the controls", picked at random.
const handOverVariants=5
// Draws of an injected random source: enough to meet every variant many times.
const draws=500

test('the hand-over line has five different variants, the first being the script line',()=>{
  const words=variantsOf('manual')
  assert.equal(words.length,handOverVariants)
  assert.equal(new Set(words).size,handOverVariants)
  assert.equal(words[0],radio.manual[1])
  for(const w of words)assert.match(w,/^[A-Z].*\.$/)
  // A line without alternates has its one script line.
  assert.deepEqual(variantsOf('aid'),[radio.aid[1]])
})

test('every variant has words and a recording in every voice set and language',()=>{
  for(const line of lines){
    const words=variantsOf(line)
    for(let n=0;n<words.length;n++){
      const files=new Set<string>()
      for(const flag of flags)files.add(selectCall(line,flag,game,n).file!)
      if(guide.includes(line))files.add(selectCall(line,'us',ai,n).file!)
      // US, the eight other accents of the pilot, and the AI voice.
      if(line==='manual')assert.equal(files.size,flags.length+1)
      for(const file of files){
        const path='public/assets/'+file
        assert.ok(existsSync(path),path)
        assert.ok(statSync(path).size>1200,path)
        if(n)assert.match(file,new RegExp(line+'-'+(n+1)+'\\.mp3$'))
        else assert.match(file,new RegExp('/'+line+'\\.mp3$'))
      }
    }
  }
})

test('the AI takes of the variants say that they are synthetic, as the other AI takes do',()=>{
  for(const line of lines)for(let n=1;n<variantsOf(line).length;n++){
    const mp3=readFileSync('public/assets/'+selectCall(line,'us',ai,n).file)
    assert.ok(mp3.includes('AI-generated guidance')&&mp3.includes('Qwen3-TTS recreation'),line+' '+n)
  }
})

test('the pick never repeats the previous one, and over many draws all five come up',()=>{
  // A fixed sequence stands in for Math.random, so the test does not depend on luck.
  let seed=1
  const rng=()=>(seed=seed*16807%2147483647)/2147483647
  const variety=new Variety(rng)
  const seen=new Map<number,number>()
  let last:number|undefined
  for(let i=0;i<draws;i++){
    const n=variety.next('manual')
    assert.notEqual(n,last,'draw '+i)
    seen.set(n,(seen.get(n)??0)+1)
    last=n
  }
  assert.deepEqual([...seen.keys()].sort(),[0,1,2,3,4])
  // Every random value, even the extremes, gives a valid variant other than the last.
  for(const r of [0,.2,.5,.999999])for(let previous=0;previous<handOverVariants;previous++){
    const n=pickVariant(handOverVariants,previous,()=>r)
    assert.ok(n>=0&&n<handOverVariants&&n!==previous)
  }
  // A line with one variant always gives it.
  assert.equal(new Variety(()=>.7).next('aid'),0)
  assert.equal(pickVariant(1,0,()=>.7),0)
})

test('the caption shows the words of the variant that is spoken, also in the log',()=>{
  for(const line of lines)variantsOf(line).forEach((words,n)=>{
    for(const p of [game,ai,caption]){
      const [call]=exchange(line,'de',p,n)
      assert.equal(call.words,words)
      if(call.file)assert.ok(call.file.endsWith((n?line+'-'+(n+1):line)+'.mp3'),call.file)
      const entry:RadioEntry={time:0,line}
      noteDelivery(entry,call,2)
      const saved:RadioEntry=JSON.parse(JSON.stringify(entry))
      assert.equal(logMessages(saved)[0].words,words)
    }
  })
  // The first variant leaves the delivery record as it was before variants.
  const entry:RadioEntry={time:0,line:'manual'}
  noteDelivery(entry,selectCall('manual','us',game),2)
  assert.deepEqual(entry.delivered,[{line:'manual',mode:'game',tape:undefined}])
})

test('the hand-over cue fires once per hand-over while the hand-over line is said',()=>{
  setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
  const m=Mission.start('separate','easy')
  const said:Line[]=[]
  m.onRadio=line=>said.push(line)
  const leash=new Leash(),control=new Control(),frame=.1
  let chimes=0
  const step=(input:boolean)=>{
    leash.update([],m.s,frame,m.speedFactor,false)
    const cue=control.update(m,leash.tension,frame,input,leash.until)
    if(control.chime){chimes++;control.chime=false}
    if(!cue.holding)m.advance(frame,neutral())
  }
  for(let t=0;t<4*3600&&control.step!=='given';t+=frame)step(false)
  assert.equal(control.step,'given')
  assert.equal(chimes,1)
  // The docking is given to the player by hand. He gives it to the computer and takes it back, twice.
  for(let i=0;i<4;i++){m.act();step(true)}
  assert.deepEqual(said.filter(l=>l==='manual'||l==='aid'),['aid','manual','aid','manual'])
  for(let i=0;i<20;i++)step(true)
  assert.equal(chimes,1)
})
