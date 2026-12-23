import {RecoverySound} from './sound/recovery.ts'
import {Music} from './sound/music.ts'
import {musicCue} from './sound/score.ts'
import {withTones} from './sound/quindar.ts'
import {exchange,jumpReaction,selectCall,type Transmission} from './sound/missionVoices.ts'
import {cuts,enqueue,fresh,heardOut,overtaken,protectedCall,ruleOf,silences,spokenTime,without} from './sound/radioQueue.ts'
import {Variety} from './sound/variants.ts'
import {prefs} from './ui/kit.ts'
import type {Line,State} from './flight/state.ts'
import {download} from './gpu/geometry.ts'
import {clamp} from './flight/math.ts'
import {EARTH} from './flight/dynamics.ts'
import {isMoon} from './flight/state.ts'
import {EngineSound} from './sound/engineSound.ts'
import {RotorSound} from './sound/rotorSound.ts'
import {Ambience,Contacts,ambienceMix,previewMix,quietMix,type Scene} from './sound/ambience.ts'
import {defaultAmbience} from './ui/kit.ts'

type Call=Transmission&{offset?:number,asked?:number,prepared?:AudioBuffer,caption:(message:Transmission,seconds:number,taken?:number)=>void}
const longestTick=.25 // s of silence that one look at the flight may add, when the page was in the background
const release=.009,jumpDeadlineMs=400
// Long enough to judge a scene, short enough to compare all four.
const ambiencePreviewSeconds=8,previewStride=.95

export class AudioSystem{
  ctx?:AudioContext
  recovery?:RecoverySound
  music?:Music
  master!:GainNode
  engine!:EngineSound
  rotors!:RotorSound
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
  private pendingJump?:Transmission
  private audible=true
  /** The call whose words are shown while nothing can be heard, and when it is over on the clock of the silence. */
  private shown?:{call:Call,end:number}
  /** Seconds of play without sound. It stands still while the flight is paused, as the sound does. */
  private silence=0
  private ticked?:number
  /** Seconds that pass for the viewer. Replace it to inject the clock. */
  now=()=>performance.now()/1000
  // Built on first use: nothing runs while the setting is off.
  ambience?:Ambience
  private scene=quietMix()
  private readonly quiet=quietMix()
  private contacts=new Contacts()
  private knock=(impact:number)=>this.ambience?.knock(impact)
  private ambiencePreview=0
  private ambienceSerial=0
  onRadioCleared?:()=>void
  /** Picks the wording of calls said in several ways. Replace it to inject the random source. */
  variety=new Variety()
  /** The browser lets the page be heard. */
  get running(){return this.ctx?.state==='running'}
  /** Nothing can be heard: switched off, or the browser waits for the first click. A sound that only starts late still counts. */
  get silent(){
    return !this.ctx||!prefs.audio||!prefs.radio||!prefs.volume||!this.running&&globalThis.navigator?.userActivation?.hasBeenActive===false
  }
  private get clock(){return this.silent?this.silence:this.ctx!.currentTime}
  enable(){
    if(!window.AudioContext)return
    if(this.ctx){
      if(this.ctx.state==='suspended')void this.ctx.resume()
      this.music?.unlock()
      this.configure()
      return
    }
    const c=this.ctx=new AudioContext()
    this.master=c.createGain()
    this.music=new Music(c,this.master)
    this.music.unlock()
    const limit=c.createDynamicsCompressor()
    limit.threshold.value=-14;limit.ratio.value=5;limit.attack.value=.003
    this.master.connect(limit).connect(c.destination)
    const buffer=c.createBuffer(1,c.sampleRate*4,c.sampleRate)
    const array=buffer.getChannelData(0)
    for(let i=0;i<array.length;i++)array[i]=Math.random()*2-1
    const n=c.createBufferSource();n.buffer=buffer;n.loop=true
    this.engine=new EngineSound(c,n,this.master)
    n.start()
    this.recovery=new RecoverySound(c,n,this.master)
    this.rotors=new RotorSound(c,this.master)
    this.configure()
    void this.load(selectCall('count','us',prefs)).catch(()=>undefined)
  }
  configure(){
    if(!this.ctx)return
    this.music?.volume(prefs.music?prefs.musicVolume:0)
    if(!prefs.music&&this.music?.cue)this.music.stop(.11)
    this.ambience?.level(this.ambiencePreview?prefs.ambienceVolume||defaultAmbience:prefs.ambience?prefs.ambienceVolume:0)
    this.master.gain.setTargetAtTime(prefs.audio?prefs.volume:0,this.ctx.currentTime,.015)
    const audible=prefs.audio&&prefs.radio&&prefs.volume>0
    if(!audible){
      // Moving the master slider to zero is a mute too. Cancel a pending
      // decode and its badge once, then let silent captions continue.
      if(this.audible||this.current)this.clearRadio()
      this.stopPreview(true,false)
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
    const {file:path}=call
    if(!path)return Promise.reject(Error('This cue has captions only'))
    const known=this.clips.get(path)
    if(known)return known
    const data=download(path).then(r=>r.arrayBuffer()).then(b=>this.ctx!.decodeAudioData(b))
      .catch(err=>{
        this.clips.delete(path)
        // An accent without this take falls back to the American one of the same wording.
        const us='radio/'+path.slice(path.lastIndexOf('/')+1)
        if(call.mode==='game'&&path!==us)return download(us).then(r=>r.arrayBuffer()).then(b=>this.ctx!.decodeAudioData(b))
        throw err
      })
    this.clips.set(path,data)
    if(this.clips.size>48)this.clips.delete(this.clips.keys().next().value!)
    return data
  }
  prepareJump(count:number){
    if(!this.ctx||!prefs.audio||!prefs.radio||!prefs.volume)return
    const cue=count===2?selectCall('jump',prefs.flag,prefs):jumpReaction(count,prefs)
    if(cue?.file)void this.load(cue).catch(()=>undefined)
  }
  jump(count:number,caption:Call['caption']){
    const call=jumpReaction(count,prefs)
    if(call)return this.interject(call,caption)
  }
  private async interject(call:Transmission,caption:Call['caption']){
    this.pendingJump=undefined
    const c=this.ctx
    if(!c||!prefs.audio||!prefs.radio||!prefs.volume||this.previewSource)return
    // Only the first replay may briefly pause ordinary commentary. Wait
    // for its audio before touching the current source. A slow or missing
    // file must leave the running tape and the player's music alone.
    const current=this.current
    if(current&&(current.reaction||protectedCall(current)))return
    if(call.reaction&&c.currentTime-this.lastReaction<4)return
    if(call.tape!=='jumpLaugh'&&(current||this.queue.length))return
    if(!call.file)return caption(call,0)
    const takeoff=performance.now()
    this.pendingJump=call
    const prepared=await this.load(call).catch(()=>undefined)
    if(this.pendingJump!==call)return
    this.pendingJump=undefined
    if(performance.now()-takeoff>jumpDeadlineMs||c.state!=='running'||this.previewSource)return
    if(!prepared){
      if(!call.reaction&&!this.current)caption(call,0)
      return
    }
    if(this.current){
      if(this.current!==current)return
      if(!this.parkVoice(false))return
    }
    if(call.reaction)this.lastReaction=c.currentTime
    this.queue.unshift({...call,caption,prepared})
    void this.playNext()
  }
  say(line:Line,flag:string,signal:boolean,caption:Call['caption']){
    const calls=exchange(line,flag,prefs,this.variety.next(line)).filter(call=>signal||!call.remote)
    if(!calls.length)return
    if(silences(calls[0]))this.clearRadio()
    if(ruleOf(calls[0]).now)this.pendingJump=undefined
    // The pilot's comment belongs to the second hop. Never leave it
    // behind a long description of the boots or a science call.
    if(line==='jump'){
      if(!this.silent)void this.interject(calls[0],caption)
      else if(!this.shown&&!this.queue.length)caption(calls[0],0)
      return
    }
    // Who waits, who goes first and who gives way: sound/radioQueue.ts.
    // Where the browser does not say that it waits for a click, its clock stands still and nothing would grow old.
    if(!this.silent&&!this.running)this.queue.length=0
    const speaking=this.current??this.shown?.call,asked=this.clock
    for(const call of calls){
      this.queue=overtaken(this.queue,call)
      enqueue(this.queue,{...call,caption,asked},speaking)
      if(call.tape&&!this.silent)void this.load(call).catch(()=>undefined)
    }
    if(speaking&&cuts(calls[0],speaking)){
      this.shown=undefined
      if(this.current)this.cutVoice(release)
    }
    if(!this.current)void this.playNext()
  }
  /** The next call without its sound: the words stay as long as the recording would last. */
  private showNext(){
    if(this.shown)return
    this.queue=fresh(this.queue,this.silence)
    const call=this.queue.shift()
    if(!call)return
    const taken=spokenTime(call)-(call.offset??0)
    this.shown={call,end:this.silence+taken}
    call.caption(call,0,taken)
  }
  /** Moves the silent radio on. Called while the flight plays. */
  private passSilence(){
    const now=this.now(),dt=clamp(now-(this.ticked??now),0,longestTick)
    this.ticked=now
    if(!this.silent){
      if(!this.shown)return
      // The first click: what still waits is heard from here on.
      this.shown=undefined
      for(const call of this.queue)call.asked=this.ctx!.currentTime
      if(!this.current)void this.playNext()
      return
    }
    this.silence+=dt
    if(this.shown&&this.silence>=this.shown.end){
      heardOut(this.queue,this.shown.call,this.silence)
      this.shown=undefined
    }
    if(this.queue.length)this.showNext()
  }
  async playNext(){
    if(this.silent)return this.showNext()
    if(this.current||this.previewSource)return
    const c=this.ctx
    if(!c)return
    this.queue=fresh(this.queue,c.currentTime)
    const call=this.queue.shift()
    if(!call)return
    if(!call.file){
      call.caption(call,0)
      if(this.queue.length)void this.playNext()
      return
    }
    const {caption}=this.current=call
    const id=++this.serial
    try{
      const voice=call.prepared??await this.load(call)
      if(id!==this.serial)return
      const source=this.playing=c.createBufferSource()
      const buffer=!call.prepared&&prefs.tones&&call.tones?withTones(c,voice):voice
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
        heardOut(this.queue,call,c.currentTime)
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
  // Keep the keyed buffer and its playhead so a transmission resumes
  // without repeating a radio tone. A replay yields to the final syllable.
  // An explicit sound check may cut the line, but never delays a jump
  // reaction until the player comes back from settings.
  private parkVoice(preview:boolean){
    const call=this.current,c=this.ctx
    if(!call||!c)return true
    const buffer=this.playing?.buffer
    const offset=buffer?Math.max(0,c.currentTime+release-this.voiceStart):call.offset??0
    if(buffer&&buffer.duration-offset<.115){
      if(!preview)return false
    }else if(call.line!=='jump')this.queue.unshift({...call,offset,prepared:buffer??undefined})
    this.cutVoice(release)
    return true
  }
  /** A few seconds of one scene's cabin or suit sound, even when the
   * setting is off, so that it can be judged before switching it on. */
  previewAmbience(scene:Exclude<Scene,'none'>){
    this.enable()
    const c=this.ctx
    if(!c)return
    this.stopPreview(false)
    const a=this.surround(c)
    // A serial that never repeats, so an older preview's timer cannot end this one.
    const id=this.ambiencePreview=++this.ambienceSerial
    a.apply(previewMix(scene,this.scene))
    a.level(prefs.ambienceVolume||defaultAmbience)
    if(scene==='suit')for(let t=.6;t<ambiencePreviewSeconds-.5;t+=previewStride)a.knock(.75+.25*Math.sin(t*7),c.currentTime+t)
    setTimeout(()=>{if(id===this.ambiencePreview)this.endAmbiencePreview()},ambiencePreviewSeconds*1000)
  }
  private endAmbiencePreview(){
    if(!this.ambiencePreview)return
    this.ambiencePreview=0
    this.ambience?.apply(this.quiet)
    this.ambience?.cancelKnocks()
    this.configure()
  }
  // A muted radio keeps a cabin preview: it is not a radio sound.
  stopPreview(resume=true,ambience=true){
    if(ambience)this.endAmbiencePreview()
    this.previewId++
    this.previewSource?.stop()
    this.previewSource=undefined
    // Settings changes and seeks also stop the preview. Give those
    // synchronous actions a chance to discard the parked transmission.
    if(resume&&this.queue.length)queueMicrotask(()=>void this.playNext())
  }
  async preview(){
    const ctx=this.ctx
    if(!ctx||!prefs.audio||!prefs.radio||prefs.volume===0)return
    this.stopPreview(false)
    const serial=this.previewId
    const call=selectCall(prefs.authentic?'moon':'check',prefs.flag,prefs)
    const voice=await this.load(call).catch(()=>undefined)
    if(serial!==this.previewId)return
    if(!voice){
      if(this.queue.length)void this.playNext()
      return
    }
    this.pendingJump=undefined
    this.parkVoice(true)
    const source=this.previewSource=ctx.createBufferSource()
    source.buffer=prefs.tones&&call.tones?withTones(ctx,voice):voice
    source.connect(this.master)
    source.onended=()=>{
      source.disconnect()
      if(this.previewSource!==source)return
      this.previewSource=undefined
      if(this.queue.length)void this.playNext()
    }
    source.start(ctx.currentTime+.013)
  }
  clearRadio(){
    this.pendingJump=undefined
    this.shown=undefined
    this.queue.length=0
    this.cutVoice()
    this.onRadioCleared?.()
  }
  private cutVoice(fade=0){
    this.serial++
    if(this.ctx&&this.playing){
      const now=this.ctx.currentTime
      // A seek may suspend the audio clock in this very frame. Do not
      // leave a tail to play when it resumes at another mission time.
      if(fade&&this.closing){
        const gain=this.closing.gain,value=gain.value
        gain.cancelScheduledValues(now)
        gain.setValueAtTime(value,now)
        gain.linearRampToValueAtTime(0,now+fade)
      }
      this.playing.stop(now+fade)
    }
    this.playing=this.current=this.closing=undefined
  }
  stop(finishSplashdown=false){
    this.lastReaction=-Infinity
    this.stopPreview(false)
    // Recovery can finish before the last note, especially on Auto play.
    // Keep that one performance at normal speed while the report is open.
    const music=this.music
    if(finishSplashdown&&music?.cue==='splashdown'&&music.current&&prefs.audio&&prefs.volume&&prefs.music&&prefs.musicVolume)
      music.narration.gain.setTargetAtTime(1,music.ctx.currentTime,.35)
    else music?.stop()
    this.recovery?.tick()
    this.clearRadio()
    if(this.ctx){
      this.engine.silence()
      this.rotors.play([],{inside:false,realistic:false})
    }
    this.ambience?.apply(this.quiet)
    this.contacts.reset()
  }
  // A blocked ground link cannot cut off the cabin intercom. Discard
  // queued uplinks as well, including while the audio is decoding.
  private loseLink(){
    if(this.queue.some(call=>call.remote))this.queue=without(this.queue,call=>call.remote)
    if((this.current??this.shown?.call)?.remote){
      const local=this.queue.slice()
      this.clearRadio()
      this.queue=local
      if(local.length)void this.playNext()
    }
  }
  tick(s:State,inside=true,distance=0,helicopters:readonly number[]=[]){
    this.passSilence()
    if(!s.signal)this.loseLink()
    const c=this.ctx
    if(!c)return
    if(s.phase!=='eva')this.pendingJump=undefined
    this.recovery?.tick(s)
    this.rotors.play(s.phase==='mains'||s.phase==='splash'?helicopters:[],{inside,realistic:prefs.realisticSound})
    this.surroundings(s,inside,distance)
    if(prefs.music&&(s.phase==='mains'||s.phase==='final'&&s.descent.h<40))this.music?.prepareLanding()
    this.music?.play(prefs.music?musicCue(s.phase):undefined,!!this.current,s.flags)
    // A surface exterior has no air path from Eagle or a suit to the
    // observer. Keep the separate radio and score channels available.
    if(s.phase==='eva'||s.phase==='landed'||s.phase==='return'){
      this.engine.silence(.079)
      return
    }
    const e=s.telemetry
    const power=clamp(e.thrust/(e.stage===1?35e6:e.stage===2?5e6:e.stage===3?1e6:60000))
    this.engine.play({stage:e.stage,power,pressure:e.q},
      {inside,distance,altitude:isMoon(s.phase)?undefined:s.orbit.r-EARTH.radius,realistic:prefs.realisticSound})
  }
  private surround(c:AudioContext){
    if(!this.ambience){
      this.ambience=new Ambience(c,this.master)
      this.ambience.level(prefs.ambience?prefs.ambienceVolume:0)
    }
    return this.ambience
  }
  private surroundings(s:State,inside:boolean,distance:number){
    if(this.ambiencePreview||!prefs.ambience&&!this.ambience)return
    const a=this.surround(this.ctx!)
    if(!prefs.ambience){a.apply(this.quiet);return}
    const m=ambienceMix(s,inside,!!this.current,distance,this.scene)
    a.apply(m)
    if(m.scene==='suit')this.contacts.update(s,this.knock)
    else this.contacts.reset()
  }
}
