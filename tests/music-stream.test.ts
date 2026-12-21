import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Blocked,Streams,type StreamElement} from '../src/sound/stream.ts'
import {streamed} from '../src/sound/score.ts'

// Just enough of Web Audio and a media element to follow the schedule.
class Param{
  value=0;events:[string,number,number][]=[]
  cancelScheduledValues(t:number){this.events.push(['cancel',0,t])}
  setValueAtTime(v:number,t:number){this.value=v;this.events.push(['set',v,t])}
  linearRampToValueAtTime(v:number,t:number){this.events.push(['ramp',v,t])}
}
const node=()=>({connect(n:unknown){return n}})
class Context{
  currentTime=0;state='running';private listeners:(()=>void)[]=[]
  createGain(){return {...node(),gain:new Param()}}
  createMediaElementSource(){return node()}
  addEventListener(_:string,f:()=>void){this.listeners.push(f)}
  set(state:string){this.state=state;for(const f of this.listeners)f()}
}
class Element implements StreamElement{
  src='';loop=false;preload='';currentTime=0;duration=600;playing=false;loads=0;refuse=false
  private listeners=new Map<string,()=>void>()
  play(){
    if(this.refuse)return Promise.reject(Object.assign(Error('tap first'),{name:'NotAllowedError'}))
    this.playing=true;return Promise.resolve()
  }
  pause(){this.playing=false}
  load(){this.loads++}
  removeAttribute(name:string){if(name==='src')this.src=''}
  addEventListener(type:string,f:()=>void){this.listeners.set(type,f)}
  fire(type:string){this.listeners.get(type)?.()}
}
function rig(){
  const ctx=new Context(),made:Element[]=[]
  const streams=new Streams(ctx as unknown as AudioContext,node() as unknown as AudioNode,()=>{const e=new Element();made.push(e);return e})
  return {ctx,made,streams}
}

test('only the long orbit and moonwalk pieces stream; timed pieces stay decoded',()=>{
  assert(streamed('orbit')&&streamed('moon-walk'))
  for(const cue of ['launch','landing','splashdown'] as const)assert(!streamed(cue),cue)
})
test('a stream starts silent, fades in on the audio clock and keeps the loop flag',async()=>{
  const {ctx,made,streams}=rig()
  ctx.currentTime=10
  const {deck,end}=await streams.start('/music/orbit/a.mp3',true,1.12)
  assert.equal(deck.el,made[0]);assert(made[0].playing);assert(made[0].loop)
  assert.equal(made[0].preload,'auto')
  assert.equal(end,Infinity)
  const g=deck.fade.gain as unknown as Param
  assert.deepEqual(g.events.slice(-2),[['set',0,10],['ramp',1,10+1.12]])
})
test('a single play reports when it will end',async()=>{
  const {ctx,streams}=rig()
  ctx.currentTime=3
  const {end}=await streams.start('/a.mp3',false,.5)
  assert.equal(end,603)
})
test('pausing the game pauses the stream, and resuming plays it on',async()=>{
  const {ctx,made,streams}=rig()
  await streams.start('/a.mp3',true,1)
  ctx.set('suspended');assert(!made[0].playing)
  ctx.set('running');assert(made[0].playing)
})
test('a released stream fades out, then frees the element, never sooner',async()=>{
  const {ctx,made,streams}=rig()
  const {deck}=await streams.start('/a.mp3',true,1)
  ctx.currentTime=5
  streams.release(deck,.5)
  const g=deck.fade.gain as unknown as Param
  assert.deepEqual(g.events.at(-1),['ramp',0,5.5])
  assert.equal(made[0].src,'/a.mp3')
  // The game pauses during the fade: the clock and the element stop.
  ctx.set('suspended');assert(!made[0].playing)
  await new Promise(r=>setTimeout(r,80))
  assert.equal(made[0].src,'/a.mp3')
  ctx.set('running');assert(made[0].playing,'the fade finishes after a resume')
  ctx.currentTime=5.6
  await new Promise(r=>setTimeout(r,600))
  assert.equal(made[0].src,'');assert(!made[0].playing);assert(made[0].loads>0)
})
test('the next piece takes the free deck while the last one fades',async()=>{
  const {ctx,streams,made}=rig()
  const first=await streams.start('/a.mp3',true,1)
  streams.release(first.deck,1)
  const second=await streams.start('/b.mp3',true,1)
  assert.notEqual(second.deck,first.deck)
  assert.equal(made[0].src,'/a.mp3');assert.equal(made[1].src,'/b.mp3')
  ctx.currentTime=2
})
test('a piece that ends by itself frees its deck and says so',async()=>{
  const {made,streams}=rig()
  let ended=0
  await streams.start('/a.mp3',false,1,()=>ended++)
  made[0].fire('ended')
  assert.equal(ended,1);assert.equal(made[0].src,'')
})
test('a browser that wants a tap blocks the music until the next tap',async()=>{
  const {made,streams}=rig()
  made[0].refuse=true
  await assert.rejects(streams.start('/a.mp3',true,1),Blocked)
  assert.equal(made[0].src,'')
  made[0].refuse=false
  streams.unlock()
  assert.match(made[0].src,/^data:audio\/wav/)
  await Promise.resolve();await Promise.resolve()
  assert(!made[0].playing,'the silent unlock does not keep playing')
})
test('a stream asked for while the game is paused waits for the clock',async()=>{
  const {ctx,made,streams}=rig()
  ctx.set('suspended')
  await streams.start('/a.mp3',true,1)
  assert(!made[0].playing)
  ctx.set('running');assert(made[0].playing)
})

// Chromium rejects a pending play() on the next turn after pause().
const abort=()=>Object.assign(new Error('interrupted'),{name:'AbortError'})
test('a pause during the first read keeps the piece for resume',async()=>{
  for(const fast of [false,true]){
    const {ctx,streams,made}=rig(),el=made[0],play=el.play.bind(el)
    el.play=()=>{el.play=play;return Promise.reject(abort())}
    const opening=streams.start('/a.mp3',true,1)
    ctx.set('suspended')
    if(fast)ctx.set('running')
    const {deck,end}=await opening
    assert.equal(end,Infinity)
    assert(deck.live)
    if(!fast)ctx.set('running')
    assert.equal(el.src,'/a.mp3')
    assert(el.playing)
  }
})
test('a cancelled play cannot clear a later play of the same file',async()=>{
  const {streams,made}=rig(),el=made[0],play=el.play.bind(el)
  el.play=()=>{el.play=play;return Promise.reject(abort())}
  const opening=streams.start('/a.mp3',true,1)
  const second=streams.start('/b.mp3',true,1)
  const last=streams.start('/a.mp3',true,1)
  assert.equal((await opening).end,0)
  await second
  assert.equal((await last).end,Infinity)
  assert(el.playing)
})
test('a file error without a pause still reaches the player',async()=>{
  const {streams,made}=rig()
  made[0].play=()=>Promise.reject(abort())
  await assert.rejects(streams.start('/a.mp3',true,1),{name:'AbortError'})
  assert.equal(made[0].src,'')
})
