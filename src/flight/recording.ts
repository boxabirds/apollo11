import {Mission} from './mission.ts'
import type {Input,State} from './state.ts'
import type {FlightPoint} from './snapshot.ts'

interface Slice {
  t:number
  initial:State
  checkpoint?:State
  practice?:State[]
  accum:number
  settled:number
  fast:boolean
  rush:boolean
  rate:number
  auto:boolean
  frames:{stop:number,control:Input,wall:number}[]
}

// Boot contacts are final once recorded. Copy the growing list at a
// checkpoint without duplicating thousands of settled treads every time.
// A detached result is cloned at handover so a retry cannot edit history.
export function capture(s:State){
  const a=s.astronaut
  const copy=structuredClone({...s,astronaut:{...a,prints:[] as typeof a.prints}})
  copy.astronaut.prints=a.prints.slice()
  return copy
}

/** Keep a short recording of the actual controls. A ten-second rewind
 * during a manual walk must show that walk, even if the historical clock
 * stood still. No audio, saves, camera or new gameplay events are emitted
 * while the last partial interval is being reconstructed. */
export class FlightRecording{
  private clips:Slice[]=[]
  private current?:Slice
  private elapsed=0
  private selected?:number
  private live?:FlightPoint

  reset(){
    this.clips=[]
    this.elapsed=0
    this.current=this.selected=this.live=undefined
  }
  boundary(){this.current=undefined}
  advance(m:Mission,wall:number,input:Input){
    if(this.selected!==undefined)this.reset()
    const s=m.s
    if((!s.running||s.hold)&&!m.autoPlay){
      m.advance(wall,input)
      if(!s.hold&&s.running)this.boundary()
      return
    }
    if(!this.current||this.elapsed-this.current.t>=2||this.current.rate!==m.rate||this.current.fast!==m.fast||this.current.rush!==m.rush||
      this.current.auto!==m.autoPlay||this.current.initial.phase!==s.phase||this.current.initial.flags.length!==s.flags.length){
      this.current={initial:capture(s),checkpoint:s.cabin?m.checkpoint:undefined,practice:m.practicePoints,t:this.elapsed,accum:m.accum,settled:m.settled,fast:m.fast,rush:m.rush,rate:m.rate,auto:m.autoPlay,frames:[]}
      this.clips.push(this.current)
      while(this.clips.length>90||this.elapsed-this.clips[0].t>124)this.clips.shift()
    }
    this.elapsed+=wall
    this.current.frames.push({stop:this.elapsed,wall,control:input})
    m.advance(wall,input)
  }
  get duration(){return this.elapsed-(this.clips[0]?.t??0)}
  select(flight:Mission,offset:number):FlightPoint|undefined{
    const t=(this.selected??this.elapsed)+offset
    if(!this.clips.length||t<this.clips[0].t-1e-6||t>this.elapsed+1e-6)return
    this.live??={s:flight.s,checkpoint:flight.checkpoint,practice:flight.practicePoints,rate:flight.rate,fast:flight.fast,accum:flight.accum}
    this.selected=t
    if(t>=this.elapsed-1e-6)return structuredClone(this.live)
    const clip=this.clips.findLast(c=>c.t<=t+1e-6)!
    const {initial,rate,auto,fast,rush,accum,settled}=clip
    const m=new Mission(initial.level,initial.flag)
    m.s=capture(initial)
    if(clip.checkpoint){m.checkpoint=clip.checkpoint;m.restorePractice(clip.practice)}
    m.rate=rate;m.fast=fast;m.rush=rush;m.accum=accum;m.settled=settled;m.autoPlay=auto
    for(const frame of clip.frames){
      if(frame.stop>t+1e-6)break
      m.advance(frame.wall,frame.control)
    }
    // Keep the fractional integration step and the selected speed. A new
    // branch retries here. At the live end we restore the original retry.
    // While practising a burn, retry must restore the pre-action
    // countdown even when the selected frame is at the last second.
    if(m.s.cabin&&clip.checkpoint)return structuredClone({s:m.s,checkpoint:m.checkpoint,practice:m.practicePoints,rate:m.rate,fast:m.fast,accum:m.accum})
    return {s:structuredClone(m.s),checkpoint:structuredClone(m.s),rate:m.rate,fast:m.fast,accum:m.accum}
  }
}
