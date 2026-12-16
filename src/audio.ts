import {RecoverySound} from './sound/recovery.ts'
import {Music} from './sound/music.ts'
import {musicCue} from './sound/score.ts'
import {withTones} from './sound/quindar.ts'
import {exchange,jumpReaction,selectCall,type Transmission} from './sound/missionVoices.ts'
import {prefs} from './ui/kit.ts'
import type {Line,State} from './flight/state.ts'
import {download} from './gpu/geometry.ts'
import {clamp} from './flight/math.ts'

type Call=Transmission&{offset?:number,caption:(message:Transmission,seconds:number)=>void}
const urgent=new Set<Line>(['count','lift','abort','terminal','low','landed','water','alarm','entry','eva','smallStep'])

export class AudioSystem{
  ctx?:AudioContext
  recovery?:RecoverySound
  music?:Music
  master!:GainNode
  engine!:GainNode
  rumble!:BiquadFilterNode
  private previewSource?:AudioBufferSourceNode
  private previewId=0
  clips=new Map<string,Promise<AudioBuffer>>()
  queue:Call[]=[]
  current?:Call
  closing?:GainNode
  playing?:AudioBufferSourceNode
  serial=0
  private voiceStart=0
  private lastReaction=-Infinity
  private audible=true
  onRadioCleared?:()=>void
  enable(){
    if(!window.AudioContext)return
    if(this.ctx){
      if(this.ctx.state==='suspended')void this.ctx.resume()
      this.configure()
      return
    }
    const c=this.ctx=new AudioContext()
    this.master=c.createGain()
    this.music=new Music(c,this.master)
    const limit=c.createDynamicsCompressor()
    limit.threshold.value=-14;limit.ratio.value=5;limit.attack.value=.003
    this.master.connect(limit).connect(c.destination)
    const buffer=c.createBuffer(1,c.sampleRate*4,c.sampleRate)
    const array=buffer.getChannelData(0)
    for(let i=0;i<array.length;i++)array[i]=Math.random()*2-1
    const n=c.createBufferSource();n.buffer=buffer;n.loop=true
    const filter=this.rumble=c.createBiquadFilter()
    filter.frequency.value=130;filter.Q.value=1.23
    this.engine=c.createGain()
    this.engine.gain.value=0
    n.connect(filter).connect(this.engine).connect(this.master)
    n.start()
    this.recovery=new RecoverySound(c,n,this.master)
    this.configure()
    void this.load(selectCall('count','us',prefs)).catch(()=>undefined)
  }
  configure(){
    if(!this.ctx)return
    this.music?.volume(prefs.music?prefs.musicVolume:0)
    if(!prefs.music&&this.music?.cue)this.music.stop(.11)
    this.master.gain.setTargetAtTime(prefs.audio?prefs.volume:0,this.ctx.currentTime,.015)
    const audible=prefs.audio&&prefs.radio&&prefs.volume>0
    if(!audible){
      // Moving the master slider to zero is a mute too. Cancel a pending
      // decode and its badge once, then let silent captions continue.
      if(this.audible||this.current||this.queue.length)this.clearRadio()
      this.stopPreview()
    }
    this.audible=audible
  }
  tone(hz=910,duration=.046,gain=.044){
    const c=this.ctx
    if(!c||!prefs.audio)return
    const o=c.createOscillator(),a=c.createGain()
    o.frequency.value=hz
    o.connect(a).connect(this.master)
    a.gain.value=gain
    a.gain.exponentialRampToValueAtTime(.0001,c.currentTime+duration)
    o.start();o.stop(c.currentTime+duration+.01)
  }
  load(call:Transmission):Promise<AudioBuffer>{
    const {line,file:path}=call
    if(!path)return Promise.reject(Error('This cue has captions only'))
    const known=this.clips.get(path)
    if(known)return known
    const data=download(path).then(r=>r.arrayBuffer()).then(b=>this.ctx!.decodeAudioData(b))
      .catch(err=>{
        this.clips.delete(path)
        if(call.mode==='game'&&path!=='radio/'+line+'.mp3')return download('radio/'+line+'.mp3').then(r=>r.arrayBuffer()).then(b=>this.ctx!.decodeAudioData(b))
        throw err
      })
    this.clips.set(path,data)
    if(this.clips.size>48)this.clips.delete(this.clips.keys().next().value!)
    return data
  }
  prepareJump(count:number){
    if(!this.ctx||!prefs.audio||!prefs.radio||!prefs.volume)return
    const cue=jumpReaction(count,prefs)
    if(cue)void this.load(cue).catch(()=>undefined)
  }
  jump(count:number,caption:Call['caption']){
    const c=this.ctx
    if(!c||!prefs.audio||!prefs.radio||!prefs.volume)return
    const call=jumpReaction(count,prefs)
    if(!call)return
    // Never queue an interjection behind speech long after the landing.
    // Only the first replay may briefly pause ordinary commentary. Resume
    // the interrupted recording at the exact offset with a short crossfade.
    if(count>1&&(this.current||this.queue.length||c.currentTime-this.lastReaction<4))return
    if(this.current){
      if(urgent.has(this.current.line))return
      const paused=this.current
      const offset=this.playing?Math.max(0,c.currentTime-this.voiceStart):paused.offset??0
      if(!this.playing?.buffer||offset+.115<this.playing.buffer.duration)this.queue.unshift({...paused,offset})
      this.cutVoice()
    }
    this.lastReaction=c.currentTime
    this.queue.unshift({...call,caption})
    void this.playNext()
  }
  say(line:Line,flag:string,signal:boolean,caption:Call['caption']){
    const calls=exchange(line,flag,prefs).filter(call=>signal||!call.remote)
    if(!calls.length)return
    if(urgent.has(line))this.clearRadio()
    if(!this.ctx||!prefs.audio||!prefs.radio||!prefs.volume){
      caption(calls[0],0)
      return
    }
    // Preserve the three voices of the landing exchange until another
    // decision interrupts it. Only ordinary chatter expires in the queue.
    this.queue=this.queue.filter(t=>t.line==='base'||t.offset!==undefined)
    for(const call of calls){
      this.queue.push({...call,caption})
      if(call.tape)void this.load(call).catch(()=>undefined)
    }
    if(!this.current)void this.playNext()
  }
  async playNext(){
    const c=this.ctx,call=this.queue.shift()
    if(!c||!call)return
    if(!call.file){
      call.caption(call,0)
      if(this.queue.length)void this.playNext()
      return
    }
    const {caption}=this.current=call
    const id=++this.serial
    try{
      const voice=await this.load(call)
      if(id!==this.serial)return
      const source=this.playing=c.createBufferSource()
      const buffer=prefs.tones&&call.tones?withTones(c,voice):voice
      const gate=this.closing=c.createGain()
      const begin=c.currentTime+.013
      const offset=call.offset??0,duration=buffer.duration-offset
      const finish=begin+duration
      gate.gain.setValueAtTime(.001,begin)
      gate.gain.linearRampToValueAtTime(1,begin+.009)
      gate.gain.setValueAtTime(1,finish-.022)
      gate.gain.linearRampToValueAtTime(0,finish)
      source.buffer=buffer
      source.connect(gate).connect(this.master)
      this.voiceStart=begin-offset
      source.start(begin,offset)
      caption(call,duration)
      source.onended=()=>{
        source.disconnect();gate.disconnect()
        if(id!==this.serial)return
        this.playing=this.current=this.closing=undefined
        if(this.queue.length)void this.playNext()
      }
    }catch(err){
      if(id!==this.serial)return
      console.warn('Crew audio unavailable',err)
      if(!call.reaction)caption(call,0)
      this.current=undefined
      if(this.queue.length)void this.playNext()
    }
  }
  stopPreview(){
    this.previewId++
    this.previewSource?.stop()
    this.previewSource=undefined
  }
  async preview(){
    const ctx=this.ctx
    if(!ctx||!prefs.audio||!prefs.radio||prefs.volume===0)return
    this.stopPreview()
    const serial=this.previewId
    const call=selectCall(prefs.authentic?'moon':'check',prefs.flag,prefs)
    const voice=await this.load(call).catch(()=>undefined)
    if(serial!==this.previewId||!voice)return
    const source=this.previewSource=ctx.createBufferSource()
    source.buffer=prefs.tones&&call.tones?withTones(ctx,voice):voice
    source.connect(this.master)
    source.onended=()=>{
      if(this.previewSource===source)this.previewSource=undefined
      source.disconnect()
    }
    source.start()
  }
  clearRadio(){
    this.queue.length=0
    this.cutVoice()
    this.onRadioCleared?.()
  }
  private cutVoice(){
    this.serial++
    if(this.ctx&&this.playing){
      const now=this.ctx.currentTime
      this.closing?.gain.cancelScheduledValues(now)
      this.closing?.gain.setTargetAtTime(0,now,.012)
      this.playing.stop(now+.062)
    }
    this.playing=this.current=this.closing=undefined
  }
  stop(finishSplashdown=false){
    this.lastReaction=-Infinity
    this.stopPreview()
    // Recovery can finish before the last note, especially on Auto play.
    // Keep that one performance at normal speed while the report is open.
    const music=this.music
    if(finishSplashdown&&music?.cue==='splashdown'&&music.current&&prefs.audio&&prefs.volume&&prefs.music&&prefs.musicVolume)
      music.narration.gain.setTargetAtTime(1,music.ctx.currentTime,.35)
    else music?.stop()
    this.recovery?.tick()
    this.clearRadio()
    if(this.ctx){
      this.engine.gain.setTargetAtTime(0,this.ctx.currentTime,.085)
    }
  }
  tick(s:State){
    const c=this.ctx
    if(!c)return
    this.recovery?.tick(s)
    if(prefs.music&&(s.phase==='mains'||s.phase==='final'&&s.descent.h<40))this.music?.prepareLanding()
    this.music?.play(prefs.music?musicCue(s.phase):undefined,!!this.current,s.flags)
    if(!s.signal){
      // A blocked ground link cannot cut off the cabin intercom. Discard
      // queued uplinks as well, including while the audio is decoding.
      if(this.queue.some(call=>call.remote))this.queue=this.queue.filter(call=>!call.remote)
      if(this.current?.remote){
        const local=this.queue.slice()
        this.clearRadio()
        this.queue=local
        if(local.length)void this.playNext()
      }
    }
    // A surface exterior has no air path from Eagle or a suit to the
    // observer. Keep the separate radio and score channels available.
    if(s.phase==='eva'||s.phase==='landed'||s.phase==='return'){
      this.engine.gain.setTargetAtTime(0,c.currentTime,.079)
      return
    }
    const e=s.telemetry
    const power=clamp(e.thrust/(e.stage===1?35e6:e.stage===2?5e6:e.stage===3?1e6:60000))
    this.rumble.frequency.setTargetAtTime(72+power*74+clamp(e.q/35000)*188,c.currentTime,.1)
    this.engine.gain.setTargetAtTime(.019+power*(e.stage===1?3.6:1.22)+clamp(e.q/33400)*1.3,c.currentTime,.134)
  }
}
