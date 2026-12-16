import {firstTime,lastTime,landmarks,signedGET,millis} from '../flight/missionTime.ts'
import {clamp} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {app,$,icon,tool,put,markup} from './kit.ts'

const fraction=(t:number)=>clamp((t-firstTime)/(lastTime-firstTime))
const limit=(t:number)=>clamp(millis(t),firstTime,lastTime)
function event(t:number){
  return landmarks.findLast(e=>e.time<=t)?.name??landmarks[0].name
}
// The range represents the entire flight, including the coast periods.
// Each fine tick corresponds to an event in the flight record.
const ticks=landmarks.map(e=>'<i style="left:'+fraction(e.time)*100+'%"></i>').join('')
export const playbackBar=()=>`<div class="playback" role="group" aria-label="Mission playback">
  ${tool('rewind','Rewind 10 seconds ([) · Shift for one minute','Rewind',17)}
  ${tool('play','Pause playback (P)','Pause',18)}
  ${tool('forward','Fast-forward 10 seconds (]) · Shift for one minute','FastForward',17)}
  <div class="play-track">
    <div aria-hidden="true" class="play-line">${ticks}</div>
    <input id="scrub" type="range" min="${firstTime}" max="${lastTime}" step=".001" aria-label="Scrub entire mission">
    <output id="play-preview" for="scrub" hidden></output>
  </div>
  <button class="tool" id="clock" data-do="timeline" title="Mission clock · Type a time, select an event or return to your flight"></button>
</div>`

interface Actions {
  begin:()=>void
  preview:(time:number,complete:(state?:State)=>void)=>void
  commit:(s:State)=>void
  cancel:()=>void
}

export class Playback{
  private time=firstTime
  private goal?:number
  private ready?:State
  private request=0
  private drag=false
  private inputs?:Actions
  private slider!:HTMLInputElement
  private note!:HTMLOutputElement
  private get bar(){return this.slider.parentElement!}
  get seeking(){return this.goal!==undefined}
  connect(controls:Actions){
    this.inputs=controls
    this.reset()
    const slider=this.slider=$<HTMLInputElement>('#scrub')
    this.note=$<HTMLOutputElement>('#play-preview')
    slider.onpointerdown=e=>{
      if(e.button!==0)return
      this.drag=true
      if(!this.seeking)controls.begin()
    }
    slider.onpointermove=e=>{
      if(this.drag||this.seeking||e.pointerType!=='mouse')return
      const box=slider.getBoundingClientRect()
      this.tooltip(firstTime+clamp((e.clientX-box.left-7)/(box.width-14))*(lastTime-firstTime))
    }
    slider.onpointerleave=()=>{if(!this.seeking)this.note.hidden=true}
    slider.oninput=()=>this.seek(+slider.value)
    slider.onchange=()=>this.release()
    slider.onpointerup=()=>{
      // A tap on the current thumb needn't produce a change event.
      this.release()
      slider.blur()
    }
    slider.onpointercancel=()=>this.cancel()
    slider.onkeydown=e=>{
      if(e.key==='Escape'){this.cancel();slider.blur();e.stopPropagation();return}
      const step=e.shiftKey?60:1
      const t=this.goal??this.time
      const keys:Record<string,number>={ArrowLeft:t-step,ArrowDown:t-step,ArrowRight:t+step,ArrowUp:t+step,
        PageUp:t+3600,PageDown:t-3600,Home:firstTime,End:lastTime}
      if(Object.hasOwn(keys,e.key)){
        e.preventDefault()
        this.seek(keys[e.key])
      }
    }
  }
  private tooltip(time:number,status=''){
    this.note.hidden=false
    this.note.style.left=fraction(time)*100+'%'
    put(this.note,signedGET(time,false)+' · '+(status||event(time)))
  }
  private position(t:number){
    this.bar.style.setProperty('--progress',fraction(t)*100+'%')
    this.slider.value=String(t)
    this.slider.setAttribute('aria-valuetext',signedGET(t,false)+' · '+event(t))
  }
  update(s:State,frozen:boolean,auto:boolean){
    this.time=s.time
    const gate=!auto&&(!s.running||s.hold)
    const play=$('[data-do=play]')
    const name=frozen||gate?'Play':'Pause'
    if(play.dataset.mode!==name){
      markup(play,icon(name,18))
      play.dataset.mode=name
    }
    const action=gate?$('#act')?.firstChild?.textContent:''
    const label=(gate?'Play'+(action?' · '+action:''):name+' playback')+' (P)'
    if(play.title!==label){play.title=label;play.setAttribute('aria-label',label)}
    app.classList.toggle('frozen',frozen)
    if(!this.seeking&&!this.drag){
      this.position(this.time)
      $<HTMLButtonElement>('[data-do=rewind]').disabled=this.time<=firstTime
      $<HTMLButtonElement>('[data-do=forward]').disabled=this.time>=lastTime
    }
  }
  step(seconds:number){
    this.seek((this.goal??this.time)+seconds)
  }
  private seek(t:number){
    if(!this.inputs)return
    const ticket=++this.request
    if(!this.seeking&&!this.drag)this.inputs.begin()
    const time=this.goal=limit(t)
    this.ready=undefined
    app.classList.add('scrubbing')
    this.position(time)
    this.tooltip(time)
    put($('#clock'),signedGET(time,false))
    this.inputs.preview(time,s=>{
      if(ticket!==this.request)return
      if(!s){
        this.cancel()
        this.tooltip(this.time,'Unable to seek')
        window.setTimeout(()=>{if(!this.seeking)this.note.hidden=true},2400)
        return
      }
      this.ready=s
      if(!this.drag)this.commit()
    })
  }
  private release(){
    if(!this.drag)return
    this.drag=false
    if(this.ready)this.commit()
    else if(!this.seeking)this.inputs?.cancel()
    else this.tooltip(this.goal!,'Loading position…')
  }
  private commit(){
    const next=this.ready!
    this.reset()
    this.inputs?.commit(next)
  }
  private reset(){
    ++this.request
    this.ready=this.goal=undefined
    this.drag=false
    app.classList.remove('scrubbing')
    if(this.note)this.note.hidden=true
  }
  cancel(){
    if(!this.seeking&&!this.drag)return false
    this.reset()
    this.inputs?.cancel()
    return true
  }
}
