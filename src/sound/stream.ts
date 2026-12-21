/** Long music plays from its file through a media element into the audio
 * graph. A decoded ten-minute stereo track takes about 230 MB of memory, as
 * float samples, and a phone can drop the page for that. The element holds a
 * few seconds of compressed audio and reads ahead with byte ranges, which the
 * service worker answers from its cache when offline. */

// One deck plays while the other fades, so two are enough.
const decks=2
// A tiny silent WAV. Playing it from a tap lets iOS start each element
// later without a tap, for instance when the lunar orbit music begins.
const silence='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAAAA'
// How often a fading deck checks whether its fade has ended, in ms.
const releasePoll=60,pausedPoll=250

export interface StreamElement{
  src:string;loop:boolean;preload:string;currentTime:number;duration:number
  play():Promise<void>;pause():void;load():void;removeAttribute(name:string):void
  addEventListener(type:string,listener:()=>void):void
}
export type Deck={
  el:StreamElement,fade:GainNode,
  /** The file, or '' when idle. */
  path:string,
  /** Audio-clock time at which a released deck falls silent. */
  until:number,
  /** Still wanted. A released deck is only fading out. */
  live:boolean,
  unlocked:boolean,
  opening?:{paused:boolean},
  onended?:()=>void
}
/** Thrown when the browser wants a tap before the element may play. */
export class Blocked extends Error{}

export class Streams{
  readonly decks:Deck[]=[]
  constructor(readonly ctx:AudioContext,out:AudioNode,make:()=>StreamElement=()=>new Audio()){
    for(let i=0;i<decks;i++){
      const el=make()
      el.preload='auto'
      const fade=ctx.createGain()
      fade.gain.value=0
      ctx.createMediaElementSource(el as HTMLMediaElement).connect(fade).connect(out)
      const deck:Deck={el,fade,path:'',until:0,live:false,unlocked:false}
      el.addEventListener('ended',()=>{
        if(deck.el.loop||!deck.path)return
        const done=deck.onended
        this.idle(deck)
        done?.()
      })
      this.decks.push(deck)
    }
    // Pausing the game suspends the audio clock. A media element has its
    // own clock, so stop and restart it with the context.
    ctx.addEventListener('statechange',()=>this.follow())
  }
  /** Call from a tap or key press. */
  unlock(){
    for(const deck of this.decks){
      if(deck.unlocked||deck.path)continue
      deck.unlocked=true
      deck.el.src=silence
      deck.el.play().then(()=>{if(!deck.path)deck.el.pause()},()=>{deck.unlocked=false})
    }
  }
  private follow(){
    const running=this.ctx.state==='running'
    for(const deck of this.decks){
      if(!deck.path)continue
      if(!running){
        if(deck.opening)deck.opening.paused=true
        deck.el.pause()
      }
      else if(deck.live||deck.until>this.ctx.currentTime)void deck.el.play().catch(()=>undefined)
    }
  }
  private idle(deck:Deck){
    deck.opening=undefined
    deck.live=false;deck.path='';deck.onended=undefined
    deck.fade.gain.cancelScheduledValues(0)
    deck.fade.gain.value=0
    deck.el.pause()
    // Dropping the source frees the element's buffers and stops reading.
    deck.el.removeAttribute('src')
    deck.el.load()
  }
  /** Start a file from its beginning with a fade-in of `ramp` seconds.
   * Resolves with the audio-clock time at which it ends, Infinity for a loop. */
  async start(path:string,loop:boolean,ramp:number,onended?:()=>void){
    // Prefer an idle deck, otherwise the one closest to silence.
    const deck=this.decks.find(d=>!d.path)??this.decks.filter(d=>!d.live).sort((a,b)=>a.until-b.until)[0]??this.decks[0]
    if(deck.path)this.idle(deck)
    deck.path=path;deck.live=true;deck.until=Infinity;deck.onended=onended
    deck.el.loop=loop
    deck.el.src=path
    if(this.ctx.state==='running'){
      // A pause can reject play() even after the clock has resumed.
      // Track this read, since the next cue can reuse the same URL.
      const opening={paused:false}
      deck.opening=opening
      try{await deck.el.play()}catch(e){
        if(deck.opening!==opening)return {deck,end:0}
        const name=(e as Error)?.name
        if(!opening.paused||name!=='AbortError'){
          this.idle(deck)
          throw name==='NotAllowedError'?new Blocked('Music waits for a tap'):e
        }
      }
      if(deck.opening!==opening)return {deck,end:0}
      deck.opening=undefined
    }
    if(deck.path!==path||!deck.live)return {deck,end:0}
    const t=this.ctx.currentTime,gain=deck.fade.gain
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(0,t)
    gain.linearRampToValueAtTime(1,t+ramp)
    const left=deck.el.duration-deck.el.currentTime
    return {deck,end:loop||!Number.isFinite(left)?Infinity:t+left}
  }
  /** Fade out over `seconds` on the audio clock, then free the deck. */
  release(deck:Deck,seconds:number){
    if(!deck.live)return
    const t=this.ctx.currentTime,gain=deck.fade.gain,now=gain.value
    deck.live=false;deck.onended=undefined
    deck.until=t+seconds
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(now,t)
    gain.linearRampToValueAtTime(0,t+seconds)
    const path=deck.path
    const check=()=>{
      if(deck.path!==path||deck.live)return
      const left=deck.until-this.ctx.currentTime
      if(left<=0)return this.idle(deck)
      setTimeout(check,this.ctx.state==='running'?Math.max(releasePoll,left*1000):pausedPoll)
    }
    check()
  }
}
