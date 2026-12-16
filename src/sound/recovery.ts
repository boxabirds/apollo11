import {clamp,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'

// A close listening position. Power is a mix cue, not a sound-pressure
// measurement. Filtered noise follows changes in air and spray velocity,
// a low resonance the water load, and a tonal pair the compressor drive.
export function seaMix(s:State){
  const b=s.sea,sea=s.phase==='splash'||s.phase==='complete',canopy=s.phase==='mains'||s.phase==='drogue'
  const water=sea?1:0
  const sub=sea?1-smooth(-.9,.14,1.67*Math.cos(b.pitch)+b.y-b.wave):0
  const surge=sea?clamp(Math.hypot(b.sink,b.surge-1)/6):0
  const opening=canopy?clamp(s.heat.canopyArea*s.heat.q/94000):0
  const slam=sea?clamp((b.loads-1)/4.1):0
  const heel=sea?clamp(Math.abs(b.spin)*.81):0
  const foam=sea?b.cuts.reduce((sum,p)=>{
    const age=b.elapsed-p.t
    return age>=0&&age<1.76?sum+p.loss*Math.exp(-2.91*age):sum
  },0):0
  const spray=clamp(Math.sqrt(foam/219000))
  const pump=sea?clamp(b.amps/14):0
  return {
    thump:.571*slam+.111*heel+.18*surge+.044*opening,
    wash:water*(.043+.081*surge+.187*spray+.071*heel)*(1-.83*sub),
    air:canopy?.007+.02*opening:0,sub,pump,volts:s.power.main
  }
}
export class RecoverySound{
  private thump:GainNode
  private wash:GainNode
  private air:GainNode
  private surface:BiquadFilterNode
  private pumps:{osc:OscillatorNode;gain:GainNode;rpm:number}[]=[]
  constructor(private c:AudioContext,noise:AudioNode,master:AudioNode){
    const band=(frequency:number,q:number)=>{
      const tone=c.createBiquadFilter()
      tone.type='bandpass';tone.Q.value=q;tone.frequency.value=frequency
      const gain=c.createGain();gain.gain.value=0
      noise.connect(tone).connect(gain).connect(master)
      return {gain,tone}
    }
    this.thump=band(68,.781).gain
    const ocean=band(618,.74)
    this.wash=ocean.gain;this.surface=ocean.tone
    this.air=band(390,.5).gain // wind in the lines, below the range that sounds like a leak
    for(const rpm of [3629,3498]){
      const osc=c.createOscillator(),gain=c.createGain()
      gain.gain.value=0
      osc.type='triangle';osc.frequency.value=rpm/30
      osc.connect(gain).connect(master)
      osc.start()
      this.pumps.push({osc,gain,rpm})
    }
  }
  tick(s?:State){
    const a=s&&seaMix(s)
    const now=this.c.currentTime
    this.thump.gain.setTargetAtTime(a?.thump??0,now,.039)
    this.wash.gain.setTargetAtTime(a?.wash??0,now,.137)
    this.air.gain.setTargetAtTime(a?.air??0,now,.114)
    this.surface.frequency.setTargetAtTime(566+790*(1-(a?.sub??0)),now,.24)
    for(const {gain,osc,rpm} of this.pumps){
      const active=a?.pump??0
      osc.frequency.setTargetAtTime((.25+.75*active)*(a?.volts??0)/28*rpm/30,now,.355)
      gain.gain.setTargetAtTime(.011*active,now,.164)
    }
  }
}
