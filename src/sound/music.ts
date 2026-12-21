import {pickTrack,scoreFlag,streamed,type Cue} from './score.ts'
import {Blocked,Streams,type Deck} from './stream.ts'

const files=import.meta.glob<string>('/music/{orbit,launch,landing,moon-walk,reentry}/*.{mp3,MP3,m4a,ogg,opus,wav,flac,aac}',{eager:true,query:'?url',import:'default'})
const library=new Map<Cue,string[]>()
for(const [path,url] of Object.entries(files)){
  const cue=path.split('/')[2] as Cue
  const tracks=library.get(cue)??[]
  tracks.push(url)
  library.set(cue,tracks)
}

// Let the launch piece ebb away over staging.
const launchFade=2.5
// Long pieces fade in like the orbit music always has.
const streamRamp=1.12
// A decoded piece has a buffer source. A streamed one plays on a deck.
type Playing={path:string,source?:AudioBufferSourceNode,deck?:Deck,fade:GainNode,end:number}
/** Music runs on the audio clock. Flight time warp never changes pitch or
 * tempo. A suspended AudioContext freezes the playhead as well as the fades. */
export class Music{
  readonly level:GainNode
  readonly narration:GainNode
  cue?:Cue
  current?:Playing
  loading=false
  private generation=0
  private prepared?:{path:string,buffer:Promise<AudioBuffer>}
  private load(path:string){
    return fetch(path).then(r=>{
      if(!r.ok)throw Error('Missing music file')
      return r.arrayBuffer()
    }).then(bytes=>this.ctx.decodeAudioData(bytes))
  }
  // Both touchdowns use the same folder. Decode one short piece before
  // contact so audio onset does not depend on disk or network latency.
  prepareLanding(){
    if(this.prepared)return
    const tracks=(library.get('landing')??[]).filter(p=>!this.failed.has(p))
    const path=pickTrack(tracks,this.last.get('landing'))
    if(!path)return
    const next=this.prepared={path,buffer:this.load(path)}
    void next.buffer.catch(()=>{if(this.prepared===next)this.prepared=undefined})
  }
  private last=new Map<Cue,string>()
  private failed=new Set<string>()
  // Set when the browser refused to start a stream without a tap.
  private blocked=false
  readonly streams:Streams
  constructor(readonly ctx:AudioContext,bus:AudioNode){
    this.level=ctx.createGain()
    this.narration=ctx.createGain()
    this.level.connect(this.narration).connect(bus)
    this.level.gain.value=0
    this.streams=new Streams(ctx,this.level)
  }
  /** Call from every tap or key press that enables sound. */
  unlock(){this.streams.unlock();this.blocked=false}
  volume(level:number){this.level.gain.setTargetAtTime(level,this.ctx.currentTime,.048)}
  private release(seconds:number){
    const cur=this.current
    this.current=undefined
    if(!cur)return
    const t=this.ctx.currentTime
    const gain=cur.fade.gain
    const now=gain.value
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(now,t)
    gain.linearRampToValueAtTime(0,t+seconds)
    if(cur.deck)this.streams.release(cur.deck,seconds)
    else cur.source?.stop(t+seconds+.01)
  }
  stop(seconds=.49){
    this.cue=undefined
    this.generation++
    this.loading=false
    this.release(seconds)
  }
  play(cue:Cue|undefined,radio:boolean,flags:string[]){
    this.narration.gain.setTargetAtTime(radio?.42:1,this.ctx.currentTime,radio?.095:.35)
    // Let the short piece finish if the hatch opens straight away.
    if(cue==='moon-walk'&&this.cue==='landing'&&(this.loading||this.current))return
    if(cue!==this.cue){
      this.stop(this.cue==='launch'?launchFade:1.12)
      this.cue=cue
    }
    const flag=scoreFlag(cue)
    if(flag&&flags.includes(flag))return
    if(!cue||this.loading||this.blocked||this.current&&this.current.end>this.ctx.currentTime+1.2)return
    const folder=cue==='splashdown'?'landing':cue
    const tracks=(library.get(folder)??[]).filter(p=>!this.failed.has(p))
    const path=(folder==='landing'?this.prepared?.path:undefined)??pickTrack(tracks,this.last.get(folder))
    if(!path)return
    this.loading=true
    void this.start(path,cue,this.generation,!flag&&tracks.length===1,flag,flags)
  }
  private async start(path:string,cue:Cue,generation:number,loop:boolean,flag:string|undefined,flags:string[]){
    try{
      if(streamed(cue))return await this.stream(path,cue,generation,loop,flag,flags)
      // Keep only the current decoded track resident between transitions.
      let audio=this.current?.path===path?this.current.source?.buffer:null
      if(!audio){
        const prepared=this.prepared
        if(prepared?.path===path)this.prepared=undefined
        audio=await (prepared?.path===path?prepared.buffer:this.load(path))
      }
      if(generation!==this.generation)return
      const t=this.ctx.currentTime,duration=audio.duration
      const ramp=Math.min(cue==='launch'||cue==='landing'||cue==='splashdown'?.035:1.12,duration*.13)
      this.release(ramp)
      const source=this.ctx.createBufferSource(),fade=this.ctx.createGain()
      source.buffer=audio
      // An unbroken native audio loop preserves the composer's edit points.
      // The cue envelope applies once, including across the S-IVB restart.
      source.loop=loop
      fade.gain.setValueAtTime(0,t)
      fade.gain.linearRampToValueAtTime(1,t+ramp)
      source.connect(fade).connect(this.level)
      this.current={path,source,fade,end:loop?Infinity:t+duration}
      this.last.set(cue==='splashdown'?'landing':cue,path)
      source.onended=()=>{
        if(this.current?.source===source)this.current=undefined
        source.disconnect();fade.disconnect()
      }
      source.start(t)
      if(flag&&!flags.includes(flag))flags.push(flag)
    }catch(e){
      if(e instanceof Blocked){this.blocked=true;return}
      console.warn('Could not play a local music file',path,e)
      this.failed.add(path)
    }finally{
      if(generation===this.generation)this.loading=false
    }
  }
  // The same envelope as a decoded piece. The fade-in starts only once the
  // element is really playing, so a slow first read never clicks.
  private async stream(path:string,cue:Cue,generation:number,loop:boolean,flag:string|undefined,flags:string[]){
    const ramp=streamRamp
    const {deck,end}=await this.streams.start(path,loop,ramp,()=>{if(this.current?.deck===deck)this.current=undefined})
    if(!end)return
    if(generation!==this.generation){
      // Superseded while the file opened.
      if(deck.live&&deck.path===path)this.streams.release(deck,0)
      return
    }
    this.release(ramp)
    this.current={path,deck,fade:deck.fade,end}
    this.last.set(cue==='splashdown'?'landing':cue,path)
    if(flag&&!flags.includes(flag))flags.push(flag)
  }
}
