import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {Mission} from '../src/flight/mission.ts'
import type {Line,Phase,RadioEntry} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import type {Transmission} from '../src/sound/missionVoices.ts'
import {seconds} from '../scripts/radio-lengths.ts'

// Plays a flight as Present does and listens to it: the game's own mixer (src/audio.ts) on a sound clock
// that moves with the pictures, with the real length of every recording. No sound is made.
const frame=1/60,tickEvery=4 // s, and frames between two looks of the mixer at the flight (main.ts, 60 ms)
const page={querySelector:()=>null,addEventListener(){},documentElement:{classList:{toggle(){}},dataset:{}},fullscreenEnabled:false}
const g=globalThis as Record<string,unknown>
g.document??=page
g.location??={search:'',href:'http://localhost/',hash:'',pathname:'/'}
g.window??=globalThis
// The score is found by the bundler. There is none here.
registerHooks({load:(url,context,next)=>url.includes('/sound/music.ts')?{format:'module',source:'export class Music{}',shortCircuit:true}:next(url,context)})
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const {AudioSystem}=await import('../src/audio.ts')
const {audible}=await import('../src/sound/missionVoices.ts')
const {prefs}=await import('../src/ui/kit.ts')

const lengths=new Map<string,number>()
const length=(file:string)=>{
  if(!lengths.has(file))lengths.set(file,seconds('public/assets/'+file))
  return lengths.get(file)!
}
const deaf:unknown=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:deaf,apply:()=>deaf,set:()=>true})
class Buffer{
  numberOfChannels=1;sampleRate=1000
  constructor(public length:number){}
  get duration(){return this.length/this.sampleRate}
  getChannelData(){return new Float32Array(this.length)}
}
class Clock{
  currentTime=0;state='running'
  sources:{end:number,onended?:()=>void}[]=[]
  createBuffer=(_:number,n:number)=>new Buffer(n)
  createGain=()=>deaf
  createBufferSource(){
    const clock=this,own={end:Infinity,buffer:undefined as Buffer|undefined,onended:undefined as (()=>void)|undefined,
      connect:()=>deaf,disconnect(){},
      start(at:number,offset=0){own.end=at+own.buffer!.duration-offset;clock.sources.push(own)},
      stop(at=clock.currentTime){own.end=Math.min(own.end,at)}}
    return own
  }
  move(dt:number){
    this.currentTime+=dt
    const over=this.sources.filter(s=>s.end<=this.currentTime)
    this.sources=this.sources.filter(s=>s.end>this.currentTime)
    for(const s of over)s.onended?.()
  }
}
export type Heard={line:Line,phase:Phase,tape?:string,words:string,
  /** Viewing seconds from the start of the run, and mission time, when it was called for. */
  asked:number,met:number,
  /** The same when it went on the air; undefined when it never did. */
  from?:number,fromMet?:number,
  /** Seconds of sound it has, and seconds of it that were heard. */
  long:number,played:number,
  /** The words on the screen changed to this call's at this viewing second. */
  caption?:number}
export type Options={authentic?:boolean,to?:Phase,at?:number,/** Limits the pace of the clock. */pace?:(m:Mission)=>number,/** The sound is off, until this viewing second when it is a number. */silent?:boolean|number}
/** Everything that is called for on the radio from the start of one phase to the start of another. */
export async function listen(from:Phase,{authentic=true,to,at=Infinity,pace,silent}:Options={}){
  Object.assign(prefs,{audio:true,radio:true,volume:1,authentic,generated:true,tones:true,music:false,ambience:false,flag:'us',voice:'auto'})
  const m=Mission.start(from,'easy'),heard:Heard[]=[],clock=new Clock()
  m.setAutoPlay(true)
  const audio=new AudioSystem()
  let quiet=!!silent
  if(quiet)prefs.audio=false
  audio.now=()=>clock.currentTime
  Object.assign(audio,{ctx:clock,master:deaf,engine:deaf,rotors:deaf,recovery:deaf})
  audio.load=async(call:Transmission)=>{
    if(!call.file)throw Error('This cue has captions only')
    return new Buffer(Math.round(1000*length(call.file))) as unknown as AudioBuffer
  }
  if(pace){
    const own=Object.getOwnPropertyDescriptor(Mission.prototype,'speedFactor')!.get!
    Object.defineProperty(m,'speedFactor',{get(){return Math.min(own.call(m),pace(m))}})
  }
  let playing:Heard|undefined
  const file=(call:Transmission,line:Line)=>heard.findLast(h=>h.line===line&&(h.tape===call.tape||!call.tape)&&h.from===undefined)
  m.onRadio=(line:Line,entry:RadioEntry)=>{
    if(!audible(entry,authentic))return
    // The exchange at the landing is three calls under one cue. Note each of them.
    const calls=line==='landed'&&authentic?['landed','base','copyBase']:[line]
    for(const name of calls)heard.push({phase:m.s.phase,line:name==='landed'?'landed':calls.length>1?'base':line,tape:authentic?name:undefined,words:'',asked:clock.currentTime,met:m.s.time,long:0,played:0})
    audio.say(line,'us',m.s.signal!==false,(call,sound,taken=sound)=>{
      const duration=quiet?taken:sound
      // With the sound off a call lasts until its time is over or other words take its place.
      if(quiet&&playing&&playing.from!==undefined)playing.played=Math.min(playing.long,clock.currentTime-playing.from)
      const h=file(call,call.line)??(()=>{const n:Heard={phase:m.s.phase,line:call.line,words:'',asked:clock.currentTime,met:m.s.time,long:0,played:0};heard.push(n);return n})()
      h.words=call.words;h.caption=clock.currentTime
      if(duration>0){h.from=clock.currentTime;h.fromMet=m.s.time;h.long=duration;playing=h}
    })
  }
  const settle=async()=>{for(let i=0;i<6;i++)await Promise.resolve()}
  let left:number|undefined
  for(let n=0;m.s.phase!=='complete'&&!m.s.failure&&n<6e5;n++){
    if(m.s.phase===to||m.s.time>=at)left??=clock.currentTime
    // Let what is on the air at the end be heard out.
    if(left!==undefined&&(!audio.current&&!audio.queue.length&&!(quiet&&playing&&clock.currentTime-playing.from!<playing.long)||clock.currentTime-left>30))break
    m.advance(frame,{x:0,y:0,z:0,jump:false,yaw:0} as Parameters<Mission['advance']>[1])
    clock.move(frame)
    if(typeof silent==='number'&&quiet&&clock.currentTime>=silent){quiet=false;prefs.audio=true;if(playing)playing.played=Math.min(playing.long,clock.currentTime-playing.from!);playing=undefined}
    if(n%tickEvery===0)audio.tick(m.s,false)
    await settle()
    if(playing){
      if(quiet||audio.current&&audio.playing)playing.played=Math.min(playing.long,clock.currentTime-playing.from!)
      if(clock.currentTime-playing.from!>=playing.long-.05)playing.played=playing.long
    }
  }
  return {heard,m,wall:clock.currentTime,waiting:audio.queue.length}
}
export const name=(h:Heard)=>h.tape??h.line
/** What became of a call: heard to its end, cut, or never on the air. */
export const fate=(h:Heard)=>h.from===undefined?h.caption===undefined?'LOST':'words only':h.played<h.long-.3?'CUT':'heard'
export const clockText=(t:number)=>{const a=Math.abs(t);return (t<0?'-':'')+[a/3600,a/60%60,a%60].map((x,i)=>String(Math.floor(x)).padStart(i?2:3,'0')).join(':')}
export const table=(heard:Heard[])=>heard.map(h=>[clockText(h.met),name(h).padEnd(12),fate(h).padEnd(10),
  h.from===undefined?'':'waited '+(h.from-h.asked).toFixed(1)+' s'+(h.played<h.long-.3?', heard '+h.played.toFixed(1)+' of '+h.long.toFixed(1)+' s':'')+
  (h.fromMet!-h.met>5?', '+(h.fromMet!-h.met).toFixed(0)+' s of flight late':'')].join('  ')).join('\n')
