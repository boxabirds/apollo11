import {atmosphere} from '../flight/dynamics.ts'
import {clamp,mix,smooth} from '../flight/math.ts'

/** Where the sound is heard from. Distance is in metres. Altitude is the
 * vehicle's above the Earth, and undefined near the Moon. */
export interface Listener {inside:boolean,distance:number,altitude?:number,realistic:boolean}
export interface Source {stage:number,power:number,pressure:number}

const seaLevelDensity=1.225 // kg/m³, standard atmosphere
const soundSpeed=340 // m/s near the ground
const padView=155 // m, the tracking camera at liftoff
// Loudness grows much more slowly than sound pressure. Pressure falls as
// 1/distance. This exponent keeps a distant rocket audible at home.
const distanceLoudness=.35,nearest=25
// Beyond this the ear would hear nothing over its own blood flow.
const silence=.004
// Share of the roar that reaches the cabin through the structure alone.
export const cabinRumble=.42
const cabinCutoff=190,openCutoff=7800,farCutoff=210
const longestDelay=3

/** How loud, dull and late the engine is for this listener. All values are
 * mix settings, not sound-pressure levels. The delay is physical. */
export function engineMix(s:Source,l:Listener){
  const strength=s.power*(s.stage===1?1:.34)
  const d=Math.max(nearest,l.distance)
  const density=l.altitude===undefined?0:clamp(Math.sqrt(atmosphere(Math.max(0,l.altitude)).rho/seaLevelDensity))
  const air=l.realistic?density<silence?0:density:1
  const spread=l.inside?1:l.realistic?Math.min(1.35,(padView/d)**distanceLoudness):1
  const path=l.inside?cabinRumble+(1-cabinRumble)*air:air*spread
  // Wind over the vehicle is heard in the cabin, or through the same air.
  const wind=clamp(s.pressure/33400)*(l.inside?1:path)
  // Closeness to an overloaded ear, from a distant rumble to the pad.
  const strain=clamp(strength*path)
  // Air absorbs high frequencies first, and a hull passes mostly low ones.
  const open=l.realistic?mix(openCutoff,farCutoff,smooth(Math.log(60),Math.log(9000),Math.log(d))):openCutoff
  return {
    source:strength,path,wind,strain,
    cutoff:l.inside?mix(cabinCutoff,900,air*.5):open,
    // Crackle comes from shock waves in a large, close exhaust.
    crackle:l.inside?.04*strain:strain*strain*(1-smooth(250,2500,d)),
    delay:l.inside||!l.realistic?0:Math.min(longestDelay,d/soundSpeed)
  }
}

/** Asymmetric soft overload. The harmonics it adds above a deep note let a
 * small speaker suggest bass that it cannot play, and a fuller waveform
 * sounds louder at the same peak. */
export function overload(n=2049,bias=.28){
  const rest=Math.tanh(bias),span=Math.tanh(1+bias)-rest
  return Float32Array.from({length:n},(_,i)=>(Math.tanh(i/(n-1)*2-1+bias)-rest)/Math.max(span,rest+Math.tanh(1-bias)))
}

// Rocket noise is lopsided. Each shock is a sudden rise and a slower fall.
const shocksPerSecond=150,shockDecay=.0034
function crackle(data:Float32Array,rate:number,random=Math.random){
  const fall=Math.exp(-1/(shockDecay*rate)),chance=shocksPerSecond/rate
  let v=0
  for(let i=0;i<data.length;i++){
    if(random()<chance)v+=.25+.75*random()**3
    v*=fall
    data[i]=v-shocksPerSecond*shockDecay*.4375
  }
}

// Measured with the limiter in place: peaks stay below full scale at the
// default volume, even beside the first stage.
const outputLevel=.33
/** All nodes are made once. Flight only moves their settings. */
export class EngineSound{
  private body:BiquadFilterNode
  private shocks:GainNode
  private drive:GainNode
  private tone:BiquadFilterNode
  private level:GainNode
  private travel:DelayNode
  readonly out:GainNode
  private reflex=0
  private then=0
  constructor(private c:BaseAudioContext,noise:AudioNode,master:AudioNode){
    const gain=(value:number)=>{const g=c.createGain();g.gain.value=value;return g}
    const filter=(type:BiquadFilterType,hz:number)=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;return f}
    this.body=filter('lowpass',130);this.body.Q.value=1.23
    const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate)
    crackle(buffer.getChannelData(0),c.sampleRate)
    const source=c.createBufferSource();source.buffer=buffer;source.loop=true
    this.shocks=gain(0)
    this.drive=gain(1)
    const shaper=c.createWaveShaper();shaper.curve=overload();shaper.oversample='2x'
    // The lopsided overload leaves an offset. Remove it below hearing.
    const offset=filter('highpass',24)
    this.tone=filter('lowpass',900)
    this.level=gain(0)
    this.travel=c.createDelay(longestDelay+.1)
    this.out=gain(0)
    noise.connect(this.body).connect(this.drive)
    source.connect(this.shocks).connect(this.drive)
    this.drive.connect(shaper).connect(offset).connect(this.level).connect(this.travel).connect(this.tone).connect(this.out).connect(master)
    source.start()
  }
  silence(time=.085){this.out.gain.setTargetAtTime(0,this.c.currentTime,time)}
  play(s:Source,l:Listener){
    const m=engineMix(s,l),t=this.c.currentTime
    const dt=clamp(t-this.then,0,.5);this.then=t
    // A loud onset makes the ear tighten for a moment. Dull the sound a
    // little after it arrives, then let it open again.
    this.reflex+=(smooth(.45,.95,m.strain)-this.reflex)*(1-Math.exp(-dt/(m.strain>this.reflex?.22:1.6)))
    const onset=clamp(m.strain-this.reflex)
    const set=(p:AudioParam,v:number,time:number)=>p.setTargetAtTime(v,t,time)
    // Up close, let in the middle of the hearing range, where the ear is
    // most sensitive. This raises loudness without raising the peaks.
    set(this.body.frequency,80+s.power*66+m.strain*430+clamp(s.pressure/35000)*188,.1)
    set(this.drive.gain,3.2+5*m.strain,.12)
    set(this.shocks.gain,2.6*m.crackle*s.power,.1)
    set(this.level.gain,outputLevel*Math.max(Math.sqrt(m.source),.6*m.wind),.12)
    set(this.travel.delayTime,m.delay,.09)
    set(this.tone.frequency,m.cutoff*(1-.42*this.reflex+.2*onset),.09)
    set(this.out.gain,Math.max(m.path,m.wind>0&&!m.source?1:m.path),.1)
  }
}
