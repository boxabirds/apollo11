import {between,type State} from '../flight/state.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {BTU} from '../flight/lifeSupport.ts'
import {lunarMeter} from '../flight/power.ts'

/** Cabin and suit sound: what the crew heard where the music stops.
 *
 * Sources in the mission record, opened 17 December 2026:
 * - Armstrong on sleeping in Eagle: "it's noisy", and "all you hear is a
 *   glycol pump and stuff like that"; also "it's a lot quieter with your
 *   helmet and gloves on". Technical Crew Debriefing §10, via ALSJ
 *   a11.posteva.html and a11tcdb.html.
 * - Aldrin at LM activation: "The glycol pump sure made a lot of noise."
 *   Debriefing §8.2.5. At 096:22:26 Houston heard it on the loop.
 * - Mission Report MSC-00171 p. 4-17: with helmets off "the noise from the
 *   glycol pumps was then loud enough to interrupt sleep."
 * - Launch Control at about T-1:34 (AFJ 01launch.html): "CMP, on panel 2,
 *   cabin fans 1 and 2 off."
 * - ALSJ commentary at 108:22:23: the crew would hear LM cabin fan 1 stop
 *   when its breaker was opened before depressurisation.
 * The crew said nothing about the backpack's fan or pump that this
 * project has found. Pitches and levels below are design choices, not
 * measurements of the machines. */

export type Scene='none'|'columbia'|'eagle'|'suit'|'pad'
export const scenes=['columbia','eagle','suit','pad'] as const

const hms=(h:number,m:number,s=0)=>3600*h+60*m+s
// AFJ 01launch.html, T-1:34 against the 13:32 UTC launch, as mission time.
const cabinFansOff=-hms(1,34)
// ALSJ a11.evaprep.html, LM cabin fan 1 breaker opened before depressurisation.
const lmFanOff=hms(108,22,23)
// Repressurisation after the moonwalk. The record has Eagle repressed at 111:39.
const lmFanOn=hms(111,39)
const busVolts=28
// Metabolic rates in Btu/h spanning the Apollo 11 EVA log (lifeSupport.ts).
const restBtu=675,heavyBtu=1650
// Breaths per minute from rest to hard work. A general physiological
// range, not an Apollo measurement.
const restBreaths=12,heavyBreaths=26
// Mission-time seconds between LM bus samples. The meter allocates, so
// sample it rarely; a bus voltage drifts slowly.
const meterInterval=2

export type AmbienceMix={
  scene:Scene,
  /** Columbia: suit compressor, glycol pump, cabin fans. */
  cmCompressor:number,cmGlycol:number,cmFans:number,
  /** Eagle: glycol pump, suit fan, cabin fan. */
  lmGlycol:number,lmSuitFan:number,lmCabinFan:number,
  /** Backpack fan and water pump, breathing level and rate in Hz. */
  plssFan:number,plssPump:number,breath:number,breathHz:number,
  /** 0..1, helmet on: the cabin is muffled and the suit flow is heard. */
  helmet:number,
  /** Motor speed as a share of normal, from the bus voltage. */
  cmSpeed:number,lmSpeed:number,
  hiss:number,crackle:number,
  /** Pad air: wind and the rocket's venting, and how open the path is. */
  wind:number,vent:number,air:number
}
export const quietMix=():AmbienceMix=>({scene:'none',cmCompressor:0,cmGlycol:0,cmFans:0,lmGlycol:0,lmSuitFan:0,lmCabinFan:0,
  plssFan:0,plssPump:0,breath:0,breathHz:restBreaths/60,helmet:0,cmSpeed:1,lmSpeed:1,hiss:0,crackle:0,wind:0,vent:0,air:0})

export function sceneOf(s:State,inside:boolean):Scene{
  if(s.phase==='eva')return 'suit'
  // Parachutes and the sea keep their own sound (recovery.ts).
  if(between(s.phase,'drogue','complete'))return 'none'
  if(inside)return between(s.phase,'doi','rendezvous')?'eagle':'columbia'
  if(between(s.phase,'arm','count')&&s.telemetry.thrust<=0)return 'pad'
  return 'none'
}
// Pressure suits and helmets: for launch in Columbia, and in Eagle for the
// powered descent and ascent. Assumed from the flight plan's suited
// phases; not checked against a timeline for each helmet.
const helmeted=(s:State,scene:Scene)=>scene==='columbia'?between(s.phase,'arm','sivb'):
  scene==='eagle'&&(between(s.phase,'pdi','final')||between(s.phase,'rise','rendezvous'))

let meterAt=-Infinity,meterVolts=busVolts
function lmVolts(s:State){
  if(Math.abs(s.time-meterAt)>meterInterval){
    meterAt=s.time
    meterVolts=lunarMeter(s.power,s.time)?.cdr??0
  }
  return meterVolts
}
/** Write the mix for this moment into `m`. No allocation per call apart
 * from a rare LM meter sample. `distance` is the camera's, in metres. */
export function ambienceMix(s:State,inside:boolean,radioBusy:boolean,distance:number,m:AmbienceMix){
  const scene=m.scene=sceneOf(s,inside)
  const radio=scene!=='none'&&scene!=='pad'&&s.signal&&!radioBusy?1:0
  const cm=scene==='columbia',lm=scene==='eagle',suit=scene==='suit'
  const cmSpeed=m.cmSpeed=clamp(s.power.main/busVolts,0,1.1)
  const lmSpeed=m.lmSpeed=lm?clamp(lmVolts(s)/busVolts,0,1.1):1
  const cmOn=cm&&cmSpeed>.5?1:0,lmOn=lm&&lmSpeed>.5?1:0
  m.cmCompressor=cmOn
  m.cmGlycol=cmOn
  m.cmFans=cmOn&&!(s.time>=cabinFansOff&&between(s.phase,'arm','sivb'))?1:0
  m.lmGlycol=lmOn
  m.lmSuitFan=lmOn
  m.lmCabinFan=lmOn&&!(s.time>=lmFanOff&&s.time<lmFanOn)?1:0
  m.helmet=helmeted(s,scene)?1:0
  const watts=s.astronaut.support?.crew[0].watts??restBtu*BTU/3600
  const effort=smooth(restBtu,heavyBtu,watts*3600/BTU)
  m.plssFan=m.plssPump=suit?1:0
  m.breath=suit?mix(.45,1,effort):0
  m.breathHz=mix(restBreaths,heavyBreaths,effort)/60
  m.hiss=radio
  m.crackle=suit&&s.signal?1:0
  // Wind and venting reach the cabin through the open hatch only.
  const hatchOpen=cm&&!s.hatch&&between(s.phase,'arm','hatch')
  const near=clamp((155/Math.max(25,distance))**.35,0,1.35)
  m.wind=scene==='pad'?1:hatchOpen?.35:0
  m.vent=scene==='pad'?near:hatchOpen?.3:0
  m.air=hatchOpen?0:1
  return m
}

// ---------------------------------------------------------------------
// Synthesis. Every node is made once; flight only moves settings.

type Spec={wave:OscillatorType,hz:number,overtone:number,overtoneGain:number,tone:number,band:number,q:number,noise:number}
// Pitches are design choices. Eagle's glycol pump is the loudest machine,
// as the crew reported.
const machines={
  cmCompressor:{wave:'triangle',hz:380,overtone:2,overtoneGain:.25,tone:.014,band:800,q:.5,noise:.3},
  cmGlycol:{wave:'sawtooth',hz:118,overtone:3,overtoneGain:.3,tone:.012,band:300,q:1,noise:.08},
  cmFans:{wave:'triangle',hz:232,overtone:2,overtoneGain:.2,tone:.006,band:450,q:.6,noise:.3},
  lmGlycol:{wave:'square',hz:203,overtone:7.9,overtoneGain:.25,tone:.03,band:330,q:1.2,noise:.35},
  lmSuitFan:{wave:'triangle',hz:331,overtone:2,overtoneGain:.3,tone:.012,band:900,q:.6,noise:.2},
  lmCabinFan:{wave:'triangle',hz:161,overtone:3,overtoneGain:.2,tone:.008,band:420,q:.7,noise:.25},
  plssFan:{wave:'triangle',hz:523,overtone:2,overtoneGain:.2,tone:.008,band:1300,q:.5,noise:.25},
  plssPump:{wave:'sawtooth',hz:94,overtone:2,overtoneGain:.4,tone:.016,band:240,q:1.5,noise:.05},
} satisfies Record<string,Spec>
type Machine=keyof typeof machines
const machineNames=Object.keys(machines) as Machine[]
const suitMachines=new Set<Machine>(['plssFan','plssPump'])

const fade=.35,quick=.12
const outputLevel=.5
// "A lot quieter with your helmet and gloves on": how much, is a choice.
const helmetQuieter=.3,helmetCutoff=1400

// Noise and headset crackle are generated, never looped, so no hiss is
// heard to cycle. process() only writes into the arrays it is given:
// no allocation and no objects on the audio thread.
const crackles=9 // clicks per second, a design choice
const crackleDecay=.0012 // s
const worklet=`class AmbienceNoise extends AudioWorkletProcessor{
  constructor(){super();this.x=(Math.random()*4294967295)>>>0||1;this.v=0
    this.chance=${crackles}/sampleRate;this.fall=Math.exp(-1/(${crackleDecay}*sampleRate))}
  process(_,outputs){
    const noise=outputs[0][0],crackle=outputs[1][0]
    let x=this.x,v=this.v
    for(let i=0;i<noise.length;i++){
      x^=x<<13;x^=x>>>17;x^=x<<5
      const r=(x>>>0)/4294967296
      noise[i]=2*r-1
      if(r<this.chance)v=2*r/this.chance-1
      v*=this.fall
      crackle[i]=v
    }
    this.x=x;this.v=v
    return true
  }
}
registerProcessor('ambience-noise',AmbienceNoise)`
const loaded=new WeakMap<BaseAudioContext,Promise<void>>()
function noiseModule(c:BaseAudioContext){
  let p=loaded.get(c)
  if(!p){
    const url=URL.createObjectURL(new Blob([worklet],{type:'text/javascript'}))
    p=c.audioWorklet.addModule(url).finally(()=>URL.revokeObjectURL(url))
    loaded.set(c,p)
  }
  return p
}
// Without AudioWorklet: one looped buffer whose playback rate wanders, so
// that the loop never lines up with itself.
const fallbackSeconds=9.7
function fallbackNoise(c:BaseAudioContext,out:AudioNode){
  const buffer=c.createBuffer(1,Math.round(c.sampleRate*fallbackSeconds),c.sampleRate)
  const data=buffer.getChannelData(0)
  let x=91
  for(let i=0;i<data.length;i++){x=Math.imul(1664525,x)+1013904223|0;data[i]=(x>>>0)/2147483648-1}
  const join=Math.round(.01*c.sampleRate)
  for(let i=0;i<join;i++)data[data.length-join+i]=mix(data[data.length-join+i],data[i],i/join)
  const source=c.createBufferSource();source.buffer=buffer;source.loop=true
  const wander=c.createOscillator(),depth=c.createGain()
  wander.frequency.value=.029;depth.gain.value=.2
  wander.connect(depth).connect(source.playbackRate)
  source.connect(out);source.start();wander.start()
}

// One breath: a slow rise of inhaled flow, a pause, a longer exhalation.
// Positive half is inhalation, negative exhalation.
function breathWave(c:BaseAudioContext){
  const n=24,real=new Float32Array(n),imag=new Float32Array(n)
  const samples=512,shape=new Float32Array(samples)
  for(let i=0;i<samples;i++){
    const p=i/samples
    shape[i]=p<.38?Math.sin(Math.PI*p/.38):p<.45?0:-.8*Math.sin(Math.PI*(p-.45)/.5)*(p<.95?1:0)
  }
  for(let k=1;k<n;k++){
    let a=0,b=0
    for(let i=0;i<samples;i++){const w=2*Math.PI*k*i/samples;a+=shape[i]*Math.cos(w);b+=shape[i]*Math.sin(w)}
    real[k]=2*a/samples;imag[k]=2*b/samples
  }
  return c.createPeriodicWave(real,imag,{disableNormalization:true})
}
function halfWave(sign:1|-1,n=1025){
  return Float32Array.from({length:n},(_,i)=>{const x=(i/(n-1)*2-1)*sign;return x>0?x**1.4:0})
}

export class Ambience{
  readonly out:GainNode
  private gains=new Map<string,AudioParam>()
  private rates=new Map<string,AudioParam>()
  private helmetTone:BiquadFilterNode
  private padTone:BiquadFilterNode
  private thump:GainNode
  private targets=new Float64Array(64)
  private machineLevel:AudioParam[]=[]
  private machineRate:AudioParam[]=[]
  private machineOvertone:AudioParam[]=[]
  /** Resolves once the noise generator runs. */
  readonly ready:Promise<void>
  private slot=0
  constructor(private c:BaseAudioContext,master:AudioNode){
    const gain=(v=0)=>{const g=c.createGain();g.gain.value=v;return g}
    const filter=(type:BiquadFilterType,hz:number,q=.707)=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;return f}
    this.out=gain(0)
    this.out.connect(master)
    const noise=gain(1),clicks=gain(1)
    this.ready=c.audioWorklet?noiseModule(c).then(()=>{
      const n=new AudioWorkletNode(c,'ambience-noise',{numberOfInputs:0,numberOfOutputs:2,outputChannelCount:[1,1]})
      n.connect(noise,0);n.connect(clicks,1)
    }).catch(()=>fallbackNoise(c,noise)):Promise.resolve(fallbackNoise(c,noise))
    // A pump never runs perfectly steady. A slow common drift of a few cents.
    const drift=c.createOscillator();drift.frequency.value=.11
    const driftDepth=gain(4);drift.connect(driftDepth);drift.start()

    const cabin=gain(1)
    this.helmetTone=filter('lowpass',9000)
    cabin.connect(this.helmetTone).connect(this.out)
    const suit=gain(1);suit.connect(this.out)
    for(const name of machineNames){
      const m:Spec=machines[name]
      const level=gain(0)
      level.connect(suitMachines.has(name)?suit:cabin)
      const o1=c.createOscillator(),o2=c.createOscillator()
      o1.type=m.wave;o2.type='sine'
      o1.frequency.value=m.hz;o2.frequency.value=m.hz*m.overtone
      driftDepth.connect(o1.detune);driftDepth.connect(o2.detune)
      const tone=filter('lowpass',m.hz*6)
      o1.connect(tone).connect(gain(m.tone)).connect(level)
      o2.connect(gain(m.tone*m.overtoneGain)).connect(level)
      // Machine noise falls away above its band, as a fan's does.
      noise.connect(filter('bandpass',m.band,m.q)).connect(filter('lowpass',m.band*1.8)).connect(gain(m.noise)).connect(level)
      o1.start();o2.start()
      this.machineLevel.push(level.gain);this.machineRate.push(o1.frequency);this.machineOvertone.push(o2.frequency)
    }
    // Air from the suit loop into the helmet, heard over the muffled cabin.
    const flow=gain(0)
    noise.connect(filter('bandpass',1500,.5)).connect(filter('lowpass',3500)).connect(gain(.07)).connect(flow).connect(this.out)
    this.gains.set('flow',flow.gain)

    // Breathing. One shaped oscillator is the breath cycle; its two halves
    // open an inhalation band and a lower, longer exhalation band.
    const cycle=c.createOscillator()
    cycle.setPeriodicWave(breathWave(c))
    cycle.frequency.value=restBreaths/60
    // Nobody breathes like a metronome.
    const sway=c.createOscillator();sway.frequency.value=.047
    const swayDepth=gain(.012);sway.connect(swayDepth).connect(cycle.frequency);sway.start()
    this.rates.set('breath',cycle.frequency)
    const breath=gain(0);breath.connect(suit)
    for(const [sign,band,q,level] of [[1,1700,1.1,.16],[-1,820,.9,.18]] as const){
      const shaper=c.createWaveShaper();shaper.curve=halfWave(sign)
      const open=gain(0)
      cycle.connect(shaper).connect(open.gain)
      noise.connect(filter('bandpass',band,q)).connect(filter('lowpass',band*2.2)).connect(open).connect(gain(level)).connect(breath)
    }
    cycle.start()
    this.gains.set('breath',breath.gain)

    // Boots and tools, felt through the suit: a dull knock, no air path.
    this.thump=gain(0)
    noise.connect(filter('lowpass',170,2.4)).connect(this.thump).connect(gain(1.6)).connect(suit)

    // Radio: hiss between calls and the headset's crackle.
    const hiss=gain(0)
    noise.connect(filter('highpass',300)).connect(filter('lowpass',2400)).connect(gain(.012)).connect(hiss).connect(this.out)
    this.gains.set('hiss',hiss.gain)
    const crackle=gain(0)
    clicks.connect(filter('bandpass',1800,.8)).connect(gain(.03)).connect(crackle).connect(this.out)
    this.gains.set('crackle',crackle.gain)

    // The pad: gusting wind and the distant hiss of venting oxygen.
    this.padTone=filter('lowpass',8000)
    this.padTone.connect(this.out)
    const wind=gain(0),gust=gain(.5)
    noise.connect(filter('lowpass',420,.9)).connect(gust).connect(gain(.6)).connect(wind).connect(this.padTone)
    // The depths add up to less than the steady part: a gust never inverts.
    for(const [hz,depth] of [[.071,.2],[.163,.12],[.023,.15]] as const){
      const o=c.createOscillator();o.frequency.value=hz
      o.connect(gain(depth)).connect(gust.gain);o.start()
    }
    this.gains.set('wind',wind.gain)
    const vent=gain(0),puff=gain(.6)
    noise.connect(filter('bandpass',3400,.7)).connect(filter('lowpass',5200)).connect(puff).connect(gain(.1)).connect(vent).connect(this.padTone)
    const surge=c.createOscillator();surge.frequency.value=.031
    surge.connect(gain(.4)).connect(puff.gain);surge.start()
    this.gains.set('vent',vent.gain)
  }
  /** 0 silences everything. */
  level(v:number){this.out.gain.setTargetAtTime(v*outputLevel,this.c.currentTime,quick)}
  // Skip a parameter whose target has not moved, so a steady scene adds
  // no automation events at all.
  private set(p:AudioParam|undefined,v:number,time:number){
    const i=this.slot++
    if(!p||Math.abs(this.targets[i]-v)<1e-5)return
    this.targets[i]=v
    p.setTargetAtTime(v,this.c.currentTime,time)
  }
  apply(m:AmbienceMix){
    this.slot=0
    const muffle=m.helmet
    for(let i=0;i<machineNames.length;i++){
      const name=machineNames[i],spec=machines[name],suit=suitMachines.has(name)
      const speed=suit?1:name.startsWith('cm')?m.cmSpeed:m.lmSpeed
      // Through a helmet the cabin is quieter (Armstrong, above).
      this.set(this.machineLevel[i],m[name]*(suit?1:1-helmetQuieter*muffle),fade)
      this.set(this.machineRate[i],spec.hz*speed,fade)
      this.set(this.machineOvertone[i],spec.hz*spec.overtone*speed,fade)
    }
    this.set(this.helmetTone.frequency,mix(9000,helmetCutoff,muffle),fade)
    this.set(this.gains.get('flow'),muffle,fade)
    this.set(this.gains.get('breath'),m.breath,fade)
    this.set(this.rates.get('breath'),m.breathHz,1.5)
    this.set(this.gains.get('hiss'),m.hiss,quick)
    this.set(this.gains.get('crackle'),m.crackle,quick)
    this.set(this.gains.get('wind'),m.wind,fade)
    this.set(this.gains.get('vent'),m.vent,fade)
    this.set(this.padTone.frequency,m.air?8000:1100,fade)
  }
  cancelKnocks(){
    const g=this.thump.gain,t=this.c.currentTime
    g.cancelScheduledValues(t)
    g.setTargetAtTime(0,t,.02)
  }
  /** A boot or tool contact, strength about 1 for a firm step. */
  knock(strength:number,at=this.c.currentTime){
    const g=this.thump.gain
    g.cancelScheduledValues(at)
    g.setValueAtTime(0,at)
    g.linearRampToValueAtTime(clamp(strength,0,1.5),at+.004)
    g.setTargetAtTime(0,at+.004,.045)
  }
}

/** Follow the commander's own footprints. Only his contacts reach his ears. */
export class Contacts{
  private seen=-Infinity
  reset(){this.seen=-Infinity}
  /** Calls `knock` for each print of the commander that has just touched
   * down. Prints can be laid ahead of time; wait for theirs. No allocation. */
  update(s:State,knock:(impact:number)=>void){
    const prints=s.astronaut.prints
    let latest=-Infinity
    for(let i=prints.length-1;i>=0;i--){
      const t=prints[i].time
      if(t<=s.age){latest=t;break}
    }
    // A seek or a new walk: start from now, without a burst of old steps.
    if(this.seen===-Infinity||latest<this.seen){this.seen=latest;return}
    for(let i=prints.length-1;i>=0;i--){
      const p=prints[i]
      if(p.time>s.age)continue
      if(p.time<=this.seen)break
      if(p.crew===0)knock(p.impact)
    }
    this.seen=latest
  }
}

/** A representative moment of each scene for the preview buttons. */
export function previewMix(scene:Exclude<Scene,'none'>,m:AmbienceMix){
  Object.assign(m,quietMix())
  m.scene=scene
  if(scene==='columbia'){m.cmCompressor=m.cmGlycol=m.cmFans=1;m.hiss=1}
  if(scene==='eagle'){m.lmGlycol=m.lmSuitFan=m.lmCabinFan=1;m.hiss=1}
  if(scene==='suit'){m.plssFan=m.plssPump=1;m.breath=.75;m.breathHz=19/60;m.crackle=1}
  if(scene==='pad'){m.wind=1;m.vent=1}
  return m
}
