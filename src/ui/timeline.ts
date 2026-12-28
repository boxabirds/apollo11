import {FlightArchive,type SeekRequest,type SeekUpdate} from '../flight/seek.ts'
import {firstTime,lastTime,landmarks,millis,missionUTC,readGET,signedGET} from '../flight/missionTime.ts'
import {phases,type State} from '../flight/state.ts'
import {copyTerrain} from '../flight/terrain.ts'
import {rehearsal} from '../flight/rehearsal.ts'
import {GET} from '../flight/transfer.ts'
import {clamp} from '../flight/math.ts'
import {World} from '../world/world.ts'
import type {Frame} from '../gpu/geometry.ts'
import {measurements} from './hud.ts'
import {$,esc,icon,overlay,put,tool} from './kit.ts'
import {copiesLink,copyButton} from './share.ts'
import './timeline.css'

const events=landmarks.map(({time,name},i)=>`<option value="${i}">${signedGET(time)} · ${esc(name)}</option>`).join('')
const constrain=(t:number)=>clamp(millis(t),firstTime,lastTime)
const label=(n:number)=>n>0?'+'+n:String(n).replace('-','−')
const arrow=(prev:boolean)=>`<button class="tool" id="${prev?'earlier':'later'}" aria-label="${prev?'Previous':'Next'} event">${icon(prev?'ChevronLeft':'ChevronRight',18)}</button>`

function contents(origin?:number){
  return `<div role="dialog" aria-modal="true" aria-labelledby="time-title" class="time-sheet">
    <div class="time-scene">
      <div class="time-caption"><div class="overline" id="time-mode"></div><h3 id="time-phase"></h3></div>
      <div id="time-readings"></div>
      <div class="time-progress" hidden><span role="status"></span><progress max="1"></progress></div>
    </div>
    <section class="time-body">
      <header><div><div class="overline">Apollo 11</div><h2 id="time-title">Mission clock</h2></div>${tool('close','Close mission clock','X')}</header>
      <div class="time-content">
        <div class="time-line"><label for="time-get">Ground elapsed time</label>${copyButton('Copy link','time-link')}<button id="time-now">Current time</button></div>
        <div class="time-edit">
          <input id="time-get" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"
            placeholder="T+000:00:00" maxlength="19" enterkeyhint="done" aria-describedby="time-utc">
          <button id="time-type" aria-label="Enter mission time" title="Type hours, minutes and seconds">${icon('Keyboard',19)}</button>
        </div>
        <div id="time-utc"></div>
        <div class="time-strip">
          <div class="time-line">
            <label for="time-slider">Time span</label>
            <div class="time-spans" role="group" aria-label="Time span">
              <button data-span="0">Full mission</button><button data-span="3600">1 h</button><button data-span="60">1 min</button>
            </div>
          </div>
          <div class="time-scale">
            <span id="time-zero"></span>
            <input type="range" id="time-slider" step=".001" aria-label="Scrub mission time">
          </div>
          <div class="time-extents" aria-hidden="true"><span></span><span></span></div>
          <div class="time-nudge" role="group" aria-label="Adjust selected time">
            ${[-60,-1,1,60].map(n=>`<button data-delta="${n}">${Math.abs(n)===60?label(n/60)+' min':label(n)+' s'}</button>`).join('')}
          </div>
        </div>
        <div class="time-line"><label for="time-events">Mission events</label><span id="time-source"></span></div>
        <div class="time-picker">
          ${arrow(true)}
          <div class="time-select"><span id="time-event"></span>${icon('ChevronDown',16)}
            <select id="time-events"><option value="" disabled>Select event</option>${events}</select>
          </div>
          ${arrow(false)}
        </div>
        <div id="time-reference"></div>
      </div>
      <div class="time-actions">
        <p>${origin===undefined?'Jump to a paused reconstruction. You can return to this flight from the clock.':'A new jump replaces this replay. Your original flight stays saved.'}</p>
        <button id="time-jump" class="primary">Jump to time ${icon('ArrowRight',18)}</button>
        ${origin===undefined?'':`<button data-do="returnFlight" class="btn">${icon('RotateCcw',16)}Return to ${signedGET(origin)}</button>`}
      </div>
    </section>
  </div>`
}

// The worker owns a deterministic chronology. The live Mission, camera,
// autosave and audio queue never take part in a preview.
export class Timeline{
  private worker?:Worker
  private local?:FlightArchive
  private camera?:World
  private ticket=0
  private timer?:number
  private pending?:SeekRequest
  private onUpdate?:(u:SeekUpdate)=>void
  preview?:State

  private stop(){
    this.ticket++
    this.pending=undefined
    this.worker?.postMessage(null)
    window.clearTimeout(this.timer)
  }
  close(){
    if(!this.preview&&!this.onUpdate&&!this.pending)return
    this.stop()
    this.onUpdate=undefined
    this.preview=undefined
    overlay.classList.remove('chutes')
    document.body.classList.remove('clock-open','clock-busy','clock-drag')
  }
  destroy(){
    this.close()
    this.worker?.terminate()
    this.worker=this.local=this.camera=undefined
  }
  draw(f:Frame,device:GPUDevice,aspect:number){
    const s=this.preview!
    const camera=this.camera??=new World(device)
    camera.shake=false
    camera.livePhysics=false
    camera.zoom=['ready','count','undock'].includes(s.phase)?1.14:s.phase==='drogue'||s.phase==='mains'?1.08:1
    camera.draw(f,s,aspect,10,1)
    camera.frameCamera(f,s)
  }

  private result=(u:SeekUpdate)=>{
    if(u.id!==this.ticket)return
    if(u.state||u.error)this.pending=undefined
    this.onUpdate?.(u)
  }
  private prepare(){
    if(this.worker||this.local)return
    try{
      const w=this.worker=new Worker(new URL('../flight/seek.worker.ts',import.meta.url),{type:'module',name:'Apollo 11 chronology'})
      const terrain=copyTerrain()
      if(terrain)w.postMessage({terrain,clock:rehearsal()?.clock},[terrain])
      w.onmessage=e=>this.result(e.data)
      w.onerror=e=>{
        e.preventDefault()
        w.terminate()
        if(w!==this.worker)return
        this.worker=undefined
        this.local=new FlightArchive(rehearsal()?.clock)
        if(this.pending)this.run(this.pending)
      }
    }catch{this.local=new FlightArchive(rehearsal()?.clock)}
  }
  private run(request:SeekRequest){
    if(request.id!==this.ticket)return
    this.pending=request
    if(this.worker){this.worker.postMessage(request);return}
    // Some browsers allow the offline app to load but block module
    // workers. Retain the same integration in short cancellable slices.
    const {id,time,flag,level}=request
    const job=this.local!.seek(time,level,flag,6)
    const advance=()=>{
      if(id!==this.ticket)return
      try{
        const next=job.next()
        if(next.done)this.result({id,state:next.value,progress:1})
        else{
          this.result({id,progress:next.value})
          this.timer=window.setTimeout(advance,0)
        }
      }catch(e){this.result({id,progress:0,error:String(e)})}
    }
    advance()
  }

  /** Use the clock's chronology without opening a preview or seeking
   * the player's flight. The first frame belongs to the presentation. */
  async at(time:number,level:State['level'],flag:string){
    this.prepare()
    this.stop()
    try{
      return await new Promise<State>((resolve,reject)=>{
        this.onUpdate=({error,state})=>{
          if(error)reject(new Error(error))
          else if(state)resolve(state)
        }
        this.run({id:this.ticket,time,level,flag})
      })
    }finally{this.close()}
  }

  /** The always-visible bar shares the clock's cancellable flight worker.
   * Leave the active camera and controls untouched until the user releases. */
  peek(s:State,time:number,finish:(arrival?:State)=>void){
    this.prepare()
    this.stop()
    const id=this.ticket
    this.onUpdate=u=>{
      if(u.error){finish();return}
      if(!u.state)return
      this.preview=u.state
      finish(u.state)
    }
    this.timer=window.setTimeout(()=>this.run({id,time,level:s.level,flag:s.flag}),23)
  }
  open(current:State,origin:number|undefined,jump:(s:State)=>void){
    this.prepare()
    overlay.innerHTML=contents(origin)
    document.body.classList.add('clock-open')
    const field=$<HTMLInputElement>('#time-get'),slider=$<HTMLInputElement>('#time-slider')
    const select=$<HTMLSelectElement>('#time-events'),submit=$<HTMLButtonElement>('#time-jump')
    const prev=$<HTMLButtonElement>('#earlier'),next=$<HTMLButtonElement>('#later')
    const utc=$('#time-utc'),progress=$('.time-progress'),bar=$<HTMLProgressElement>('.time-progress progress')
    const spans=document.querySelectorAll<HTMLButtonElement>('[data-span]')
    const nudges=document.querySelectorAll<HTMLButtonElement>('[data-delta]')
    const start=constrain(current.time)
    const share=$<HTMLButtonElement>('#copy-link')
    let target=start,arrival:State|undefined,span=0,left=firstTime,right=lastTime,queued=false

    const enable=(b:boolean)=>{submit.disabled=!b}
    const busy=(b:boolean)=>{
      document.body.classList.toggle('clock-busy',b)
      progress.hidden=!b
      bar.value=0
      put(progress.firstElementChild as HTMLElement,'Reconstructing flight…')
    }
    const present=(s:State,live:boolean)=>{
      this.preview=s
      overlay.classList.toggle('chutes',['drogue','mains'].includes(s.phase))
      this.camera?.reset()
      arrival=live?undefined:s
      busy(false)
      put($('#time-mode'),live?'Current flight':'Simulation preview')
      put($('#time-phase'),phases[s.phase])
      $('#time-readings').innerHTML=measurements(s).slice(0,3).map(([k,v])=>
        `<div><span>${esc(k)}</span>${esc(v)}</div>`).join('')
      enable(!live)
      if(queued)jump(s)
    }
    this.onUpdate=u=>{
      if(u.error){
        busy(false)
        queued=false
        enable(false)
        put(utc,'Unable to reconstruct this time. Try another point.')
        console.error(u.error)
      }else if(u.state)present(u.state,false)
      else{
        bar.value=u.progress
        put($('.time-progress span'),'Reconstructing flight · '+Math.floor(100*u.progress)+'%')
      }
    }

    const limits=()=>{
      const width=span||lastTime-firstTime
      left=constrain(Math.min(lastTime-width,target-width/2))
      right=millis(left+width)
      slider.min=String(left);slider.max=String(right)
      const ends=document.querySelectorAll<HTMLElement>('.time-extents span')
      put(ends[0],span?signedGET(left,false):'16 Jul · Ingress')
      put(ends[1],span?signedGET(right,false):'24 Jul · Upright')
      const cursor=$('#time-zero')
      cursor.hidden=start<left||start>right
      cursor.style.left=100*(start-left)/width+'%'
      for(const b of spans)b.setAttribute('aria-pressed',String(Number(b.dataset.span)===span))
    }
    const sync=()=>{
      if(target<left||target>right)limits()
      slider.value=String(target)
      slider.style.setProperty('--played',(target-left)*100/(right-left)+'%')
      slider.setAttribute('aria-valuetext',signedGET(target))
      for(const b of nudges){
        const d=+b.dataset.delta!
        b.disabled=d<0?target<=firstTime:target>=lastTime
      }
      const after=landmarks.findIndex(e=>e.time>target)
      const i=(after<0?landmarks.length:after)-1
      const event=landmarks[i]
      const exact=event.time===target
      const closest=after>0&&landmarks[after].time-target<target-event.time?landmarks[after]:event
      prev.disabled=target<=firstTime;next.disabled=target>=lastTime
      prev.onclick=()=>choose(landmarks[exact?i-1:i].time)
      next.onclick=()=>choose(landmarks[after].time)
      select.value=exact?String(i):''
      put($('#time-event'),closest.name)
      put($('#time-source'),closest.model?'Simulation':'Flight record')
      put($('#time-reference'),signedGET(closest.time)+(exact?' · Selected':target<closest.time?' · Ahead':' · Earlier'))
      field.removeAttribute('aria-invalid')
      share.disabled=false
      put(utc,missionUTC(target))
    }

    let nextDrag=0
    const choose=(t:number,typing=false,live=false,drag=false)=>{
      this.stop()
      target=constrain(t)
      queued=false
      if(!typing)field.value=signedGET(target)
      sync()
      if(live){present(structuredClone(current),true);return}
      if(arrival?.time===target){enable(true);busy(false);return}
      arrival=undefined
      busy(true);enable(true)
      const request={id:this.ticket,time:target,level:current.level,flag:current.flag}
      const delay=drag?Math.max(0,nextDrag-performance.now()):typing?150:35
      this.timer=window.setTimeout(()=>{
        if(drag)nextDrag=performance.now()+90
        this.run(request)
      },delay)
    }
    const commit=()=>{
      if(submit.disabled||readGET(field.value)!==target)return
      if(arrival){jump(arrival);return}
      queued=true;enable(false)
    }
    submit.onclick=commit
    field.oninput=()=>{
      const t=readGET(field.value)
      if(t!==null){choose(t,true);return}
      queued=false
      this.stop()
      busy(false)
      enable(false)
      field.setAttribute('aria-invalid','true')
      share.disabled=true
      put(utc,'Enter ±HHH:MM:SS from −002:35:00 to +195:26:15.')
    }
    field.onfocus=()=>field.select()
    field.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();commit()}
    }
    field.onblur=()=>{if(readGET(field.value)!==null)field.value=signedGET(target)}
    $('#time-type').onclick=()=>{field.focus();field.select()}
    const live=()=>{
      choose(start,false,true)
      // A player can continue floating past the last archived event.
      // Show the live timestamp and keep the historical rail bounded.
      if(start!==millis(current.time)){
        field.value=signedGET(current.time)
        put(utc,missionUTC(current.time))
        put($('#time-reference'),signedGET(lastTime)+' · End of flight record')
      }
    }
    $('#time-now').onclick=live
    copiesLink(share,()=>target)
    slider.onpointerdown=()=>document.body.classList.add('clock-drag')
    const release=()=>document.body.classList.remove('clock-drag')
    slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=release
    slider.oninput=()=>choose(span?+slider.value:Math.round(+slider.value),false,false,true)
    slider.onkeydown=e=>{
      if(!['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key))return
      e.preventDefault()
      const sign=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
      choose(target+sign*(e.shiftKey?60:1))
    }
    select.onchange=()=>{if(select.value)choose(landmarks[+select.value].time)}
    for(const b of spans)b.onclick=()=>{
      span=+b.dataset.span!
      limits()
      if(readGET(field.value)!==null){field.value=signedGET(target);sync()}
      else choose(target)
    }
    for(const b of nudges)b.onclick=()=>choose(target+ +b.dataset.delta!)
    limits()
    live()
    // Fill the early checkpoints while the user reads the panel. A new
    // destination interrupts this worker on its next short yield.
    if(this.worker)this.timer=window.setTimeout(()=>this.worker?.postMessage({
      id:-1,time:GET.entry,level:current.level,flag:current.flag,
    } satisfies SeekRequest),280)
    $('.time-body header button').focus({preventScroll:true})
  }
}

export function pausedAt(s:State,returned:boolean){
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-label="Flight paused" class="time-arrival">
    <div><span>${returned?'Original flight':'Jump complete'}</span><strong>${signedGET(s.time)}</strong></div>
    ${tool('timeline','Open mission clock','Clock')}
    <button class="primary" data-do="close">${icon('Play',16)}Resume flight</button>
  </section>`
  $('.time-arrival .primary').focus({preventScroll:true})
}
