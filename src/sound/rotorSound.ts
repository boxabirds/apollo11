import {clamp,mix,smooth} from '../flight/math.ts'

// SH-3D rotor speeds in turns per minute, five blades on each rotor.
const mainRpm=203,tailRpm=1243,blades=5
const loopTurns=10
const soundSpeed=340 // m/s near the sea
const nearest=20 // m, the closest the mix ever puts an ear to a rotor
// Loudness falls more slowly than pressure, as for the engines (engineSound.ts).
const falloff=.75,gentleFalloff=.4
const openCutoff=5200,farCutoff=260
// Through the pressure hull and the heat shield only the low beat is left.
const hull=.2,hullCutoff=210
const longestDelay=9

/** How loud, dull and late a helicopter is for this listener. These are mix
 * settings, not sound-pressure levels. The delay is physical. */
export function rotorMix(distance:number,l:{inside:boolean,realistic:boolean}){
  const d=Math.max(nearest,distance)
  const spread=(nearest/d)**(l.realistic?falloff:gentleFalloff)
  const far=smooth(Math.log(40),Math.log(3000),Math.log(d))
  const open=l.realistic?mix(openCutoff,farCutoff,far):openCutoff
  return {
    gain:spread*(l.inside?hull:1),
    cutoff:l.inside?Math.min(hullCutoff,open):open,
    delay:l.realistic?Math.min(longestDelay,d/soundSpeed):0
  }
}

/** A loop of ten turns: the slap of each main blade, the hum of the tail
 * rotor and the whine and rush of the turbines. */
export function rotorLoop(rate:number,random=Math.random){
  const turn=60/mainRpm,n=Math.round(loopTurns*turn*rate),out=new Float32Array(n)
  const beat=turn/blades
  // Whole cycles in the loop, so that its ends meet.
  const cycles=(hz:number)=>Math.round(hz*n/rate)*2*Math.PI/n
  const tail=cycles(tailRpm/60*blades),whine=cycles(1840)
  let low=0,air=0
  for(let i=0;i<n;i++){
    const t=i/rate,phase=(t/beat)%1,blade=Math.floor(t/beat)%blades
    const noise=random()*2-1
    low+=(noise-low)*.045;air+=(noise-air)*.28
    // Each blade tracks a little differently, which gives the beat its lilt.
    const weight=1+.13*Math.sin(blade*2.4)
    const slap=Math.exp(-phase*9)*weight
    const thump=Math.sin(2*Math.PI*52*phase*beat)*Math.exp(-phase*5)*weight
    out[i]=.62*thump+1.5*low*(.35+slap)+.2*air*(.25+slap)+
      .07*Math.sin(tail*i)+.035*Math.sin(2*tail*i)+.012*Math.sin(whine*i)
  }
  // Join the noise at the ends.
  const join=Math.round(.03*rate)
  for(let i=0;i<join;i++)out[n-join+i]=mix(out[n-join+i],out[i]*(i/join),i/join)
  let peak=0
  for(const v of out)peak=Math.max(peak,Math.abs(v))
  for(let i=0;i<n;i++)out[i]/=peak
  return out
}

const outputLevel=.2,voices=3
type Voice={tone:BiquadFilterNode,travel:DelayNode,out:GainNode}
/** All nodes are made once. Flight only moves their settings. */
export class RotorSound{
  private voice:Voice[]=[]
  constructor(private c:BaseAudioContext,master:AudioNode){
    const data=rotorLoop(c.sampleRate)
    const buffer=c.createBuffer(1,data.length,c.sampleRate)
    buffer.getChannelData(0).set(data)
    for(let i=0;i<voices;i++){
      const source=c.createBufferSource(),tone=c.createBiquadFilter(),travel=c.createDelay(longestDelay+.5),out=c.createGain()
      source.buffer=buffer;source.loop=true
      source.playbackRate.value=1+.017*(i-1) // no two rotors turn in step
      tone.type='lowpass';out.gain.value=0
      source.connect(travel).connect(tone).connect(out).connect(master)
      source.start(0,i*.37)
      this.voice.push({tone,travel,out})
    }
  }
  /** Distances in the fixed order of the helicopters. The caller passes none to silence them. */
  play(distances:readonly number[],l:{inside:boolean,realistic:boolean}){
    const t=this.c.currentTime
    for(let i=0;i<voices;i++){
      const {tone,travel,out}=this.voice[i],d=distances[i]
      if(d===undefined){out.gain.setTargetAtTime(0,t,.2);continue}
      const m=rotorMix(d,l)
      out.gain.setTargetAtTime(outputLevel*clamp(m.gain),t,.12)
      tone.frequency.setTargetAtTime(m.cutoff,t,.1)
      travel.delayTime.setTargetAtTime(m.delay,t,.25)
    }
  }
}
