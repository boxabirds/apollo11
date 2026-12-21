import {dialog} from './dialogs.ts'
import {overlay,esc,put} from './kit.ts'
import type {Mission} from '../flight/mission.ts'
import {flightExercise,lessons,type Button,type Lesson} from '../agc/lessons.ts'
import {School} from '../agc/school.ts'
import {isKey,type Key,type Panel} from '../agc/dsky.ts'
import type {Craft} from '../agc/programs.ts'
import './computer.css'

const rows=[['+','7','8','9','CLR'],['−','4','5','6','PRO'],['0','1','2','3','KEY REL']]
const lamps=['UPLINK ACTY','TEMP','NO ATT','GIMBAL LOCK','STBY','PROG','KEY REL','RESTART','OPR ERR','TRACKER','','ALT','','VEL']
const hotKeys:Record<string,Key>={v:'VERB',n:'NOUN',Enter:'ENTR',r:'RSET',Backspace:'CLR',p:'PRO',k:'KEY REL','-':'−'}
const shorthand=(k:string)=>k.length===1?'' : Object.keys(hotKeys).find(n=>hotKeys[n]===k)?.toUpperCase()??''
const key=(k:string,pos='')=>`<button type="button" class="agc-key" data-key="${k}" aria-label="${k}" title="${k} ${shorthand(k)}" ${pos}>${k.replace(' ','<br>')}</button>`
const craftName={cm:'Columbia',lm:'Eagle'}
const ropeName={cm:'Comanche 055',lm:'Luminary 099'}
const pick=(label:string,cmd:string)=>`<button type="button" data-train="${cmd}">${label}</button>`
const lampsFor=(craft:Craft)=>lamps.map((name,i)=>`<i data-lamp="${craft==='cm'&&i>=10?'':name}">${craft==='cm'&&i>=10?'':name.replace(' ','<br>')}</i>`).join('')

// Seven luminous segments per numeral. The sign has an independent
// vertical stroke. Keep blank relays distinct from the digit zero.
const masks:Record<string,number>={'0':63,'1':6,'2':91,'3':79,'4':102,'5':109,'6':125,'7':7,'8':127,'9':111,'+':192,'−':64}
const paths=['M2 1H10','M11 2V9','M11 11V18','M2 19H10','M1 11V18','M1 2V9','M2 10H10','M6 5V15']
const glyphs:Record<string,string>={}
function digits(s:string){
  return `<svg aria-hidden="true" viewBox="0 -1 ${s.length*16} 22">`+Array.from(s,(c,i)=>{
    const on=masks[c]||0
    glyphs[c]??='<path d="'+paths.filter((_,i)=>on&(1<<i)).join('')+'"/>'
    return on?'<g transform="translate('+(2+16*i)+')">'+glyphs[c]+'</g>':''
  }).join('')+'</svg>'
}
function number(id:string,val:string){
  const el=get('#agc-'+id)
  if(el.dataset.value!==val){
    el.dataset.value=val
    el.setAttribute('aria-label',val.trim()||'blank')
    el.innerHTML=digits(val)
  }
}
const get=(q:string)=>overlay.querySelector<HTMLElement>(q)!
const saved='apollo11:computer-practice'
function completion(){
  try{
    const ids:unknown=JSON.parse(localStorage.getItem(saved)??'[]')
    if(Array.isArray(ids))return new Set<string>(ids.filter(k=>typeof k==='string'))
  }catch{}
  return new Set<string>()
}
function consoleMarkup(){
  const reg=(s:string)=>'<b id="agc-'+s+'" role="img"></b>'
  return `<div class="agc-face" aria-label="Display and keyboard">
    <div class="agc-glass">
      <div id="agc-lamps"></div>
      <div class="agc-numbers">
        <div><i data-lamp="COMP ACTY">COMP<br>ACTY</i><div>PROG${reg('prog')}</div></div>
        <div class="agc-request"><div>VERB${reg('verb')}</div><div>NOUN${reg('noun')}</div></div>
        ${reg('r1')}${reg('r2')}${reg('r3')}
      </div>
    </div>
    <div class="agc-buttons">
      <div>${key('VERB')}${key('NOUN')}</div><div>${rows.flatMap(row=>row.map(k=>key(k))).join('')}</div><div>${key('ENTR')}${key('RSET')}</div>
    </div>
  </div>`
}
export function currentCommand(m:Mission){
  const j=m.s.cabin
  return j&&flightExercise(j,m.checkpoint.cabin)
}
export class ComputerTraining{
  private craft:Craft
  private sim!:School
  private complete=completion()
  private id=0
  private last=0
  private detail=true
  private changed=''
  constructor(craft:Craft,private onClose:()=>void,private commandCopy?:Lesson){
    this.craft=craft
    dialog('Guidance computer',`<div class="agc-layout">
      <div class="agc-console">${consoleMarkup()}
        <div class="agc-caption"><span id="agc-unit"></span><span id="agc-mode"></span></div>
      </div>
      <section class="agc-guide">
        <div class="agc-ship">${pick('Columbia','cm')}${pick('Eagle','lm')}</div>
        <select aria-label="Practice exercise" id="agc-lesson"></select>
        <div class="agc-info">
          <div class="agc-progress"><span id="agc-part" class="overline"></span><time id="agc-clock" role="timer" aria-label="Time to ignition" hidden></time></div>
          <div aria-live="polite" aria-atomic="true">
            <h3 id="agc-goal"></h3><p id="agc-note"></p>
          </div>
          <div id="agc-sequence" aria-label="Suggested keys"></div>
          <button type="button" data-key="LR 1" hidden>Set radar antenna to position 1</button>
          <div id="agc-message" role="status"></div>
          <div class="agc-actions">
            ${pick('Retry step','retry')}${pick('Show me','show')}${pick('Next exercise','next')}
            ${pick('Pause','freeze')}${pick('Key hints','detail')}
          </div>
        </div>
        <div class="agc-bottom">
          ${pick('Back one step','back')}${pick('Start over','start')}${pick('Free keypad','free')}
        </div>
        <p class="agc-shortcuts">V Verb · N Noun · P Proceed · K Key release · R Reset · Backspace Clear · Enter · Space Pause · Esc Exit</p>
      </section>
    </div>`,'computer-panel')
    if(commandCopy){
      get('.agc-ship').hidden=true
      get('#agc-lesson').hidden=true
      const copy=document.createElement('div')
      copy.className='overline'
      put(copy,'Flight paused · Practice copy')
      get('.agc-guide').prepend(copy)
    }
    this.choose(0)
    get('#agc-goal').tabIndex=-1
    get('#agc-goal').focus({preventScroll:true})
    get('.agc-layout').addEventListener('click',ev=>{
      const b=(ev.target as HTMLElement).closest('button')
      if(!b)return
      if(ev.detail)b.blur()
      if(b.dataset.train)this.command(b.dataset.train)
      if(b.dataset.key)this.input(b.dataset.key as Button)
    })
    get('#agc-lesson').addEventListener('change',e=>{
      const el=e.target as HTMLSelectElement
      el.blur()
      this.choose(+el.value)
    })
    window.addEventListener('keydown',this.keyboard,true)
    this.id=requestAnimationFrame(this.frame)
  }
  dispose(){
    window.removeEventListener('keydown',this.keyboard,true)
    cancelAnimationFrame(this.id)
  }
  private command(id:string){
    const s=this.sim
    switch(id){
      case 'cm':case 'lm':
        if(this.craft!==id){this.craft=id;this.choose(0)}
        return
      case 'show':s.show();break
      case 'retry':s.retry();break
      case 'back':s.restore(Math.max(0,s.step-1));break
      case 'start':s.restore(0);break
      case 'next':
        if(this.commandCopy)this.onClose()
        else this.choose((this.index+1)%lessons(this.craft).length)
        return
      case 'free':this.choose(this.index,!s.free);return
      case 'freeze':s.paused=!s.paused;break
      case 'detail':this.detail=!this.detail;break
    }
    this.changed=''
    this.refresh()
  }
  private input(k:Button){
    if(this.sim.input(k))this.refresh()
  }
  private keyboard=(e:KeyboardEvent)=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.key==='Tab')return
    if(e.target instanceof HTMLSelectElement&&e.key!=='Escape')return
    if(e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&['Enter',' '].includes(e.key))return
    const name=e.key.length===1?e.key.toLowerCase():e.key
    const k=hotKeys[name]??(isKey(name)?name:undefined)
    e.stopImmediatePropagation()
    if(!k&&![' ','Escape','?'].includes(name))return
    e.preventDefault()
    if(e.repeat)return
    if(k)this.input(k)
    else if(name==='Escape')this.onClose()
    else this.command(name===' '?'freeze':'detail')
  }
  private index=0
  private options(){
    const field=get('#agc-lesson') as HTMLSelectElement
    field.innerHTML=lessons(this.craft).map((l,i)=>
      `<option value="${i}">${this.complete.has(this.craft+'/'+l.id)?'✓ ':''}${i+1} · ${esc(l.title)}</option>`).join('')
    field.value=String(this.index)
  }
  private choose(n:number,free=false){
    this.index=n
    this.sim=new School(this.commandCopy??lessons(this.craft)[n],free)
    this.changed=''
    this.options()
    get('#agc-lamps').innerHTML=lampsFor(this.craft)
    put(get('#agc-unit'),craftName[this.craft]+' · '+ropeName[this.craft])
    for(const b of overlay.querySelectorAll<HTMLButtonElement>('.agc-ship button')){
      b.setAttribute('aria-pressed',String(b.dataset.train===this.craft))
    }
    this.refresh()
  }
  private drawPanel(p:Panel){
    const hide=p.hidden&&!this.sim.paused&&!this.sim.complete
    number('prog',p.program)
    number('verb',hide?'  ':p.verb)
    number('noun',hide?'  ':p.noun)
    p.registers.forEach((v,i)=>number('r'+(i+1),v))
    for(const lamp of overlay.querySelectorAll<HTMLElement>('[data-lamp]')){
      lamp.classList.toggle('lit',p.lights.includes(lamp.dataset.lamp!))
    }
    const down=this.sim.computer.pressed
    for(const k of overlay.querySelectorAll<HTMLButtonElement>('.agc-key')){
      k.classList.toggle('depressed',k.dataset.key===down)
      k.classList.toggle('suggested',this.detail&&k.dataset.key===this.sim.next)
    }
  }
  private refresh(){
    const s=this.sim,op=s.current
    this.drawPanel(s.panel)
    const remaining=s.countdown,clock=get('#agc-clock')
    clock.hidden=remaining===undefined
    if(remaining!==undefined)put(clock,'T−'+(Math.ceil(remaining*10)/10).toFixed(1)+' s')
    const state=[s.step,s.status,s.crew,s.typed.join(' '),s.paused].join('/')
    if(state===this.changed)return
    this.changed=state
    const done=s.complete,id=s.lesson.craft+'/'+s.lesson.id
    if(done&&!this.commandCopy&&s.demonstrated===undefined&&!this.complete.has(id)){
      this.complete.add(id)
      this.options()
      try{localStorage.setItem(saved,JSON.stringify([...this.complete]))}catch{}
    }
    get('.computer-panel').dataset.stage=done?'done':s.free?'free':String(s.step)
    const button=(name:string)=>get('[data-train="'+name+'"]')
    put(get('#agc-mode'),s.failed?'Missed':s.paused?'Paused':done&&s.demonstrated!==undefined?'Demonstrated':done?'Complete':s.crew?'Crew':'Training')
    put(get('#agc-part'),op?'Step '+(s.step+1)+' of '+s.lesson.steps.length:done?s.demonstrated!==undefined?'Crew example':'Exercise complete':'Free keypad')
    put(get('#agc-goal'),op?.title??(done?s.lesson.title:'Try a command'))
    put(get('#agc-note'),op?.detail??(done?s.lesson.result:'This runs the flight software with the starting conditions of the selected exercise. Experiment here without changing a saved flight.'))
    get('#agc-sequence').innerHTML=this.detail&&op?op.keys.map((k,i)=>
      '<kbd class="'+(i===s.typed.length?'due':s.typed[i]===k?'sent':s.typed[i]?'miss':'')+'">'+k+'</kbd>').join(''):''
    get('[data-key="LR 1"]').hidden=s.next!=='LR 1'&&!(s.free&&this.craft==='lm')
    const example=done&&s.demonstrated!==undefined
    put(get('#agc-message'),example?'Crew demonstration. Try the step yourself to complete it.':done?'':s.status)
    put(button('next'),this.commandCopy?'Back to instructions':'Next exercise')
    button('show').hidden=!op?.keys.length||s.crew
    button('next').hidden=!done
    button('freeze').hidden=done||s.failed
    button('detail').hidden=done||s.free
    button('retry').hidden=s.free
    button('back').hidden=s.free||!s.step||done
    put(button('free'),s.free?'Guided exercise':'Free keypad')
    put(button('retry'),example?'Try it myself':done?'Repeat last step':'Retry step')
    put(button('freeze'),s.paused?'Resume':'Pause')
    put(button('detail'),this.detail?'Hide key hints':'Show key hints')
  }
  private frame=(now:number)=>{
    let left=this.last&&!document.hidden?Math.min(.25,(now-this.last)/1000):0
    this.last=now
    while(left>0){
      const dt=Math.min(left,.05)
      this.sim.tick(dt)
      left-=dt
    }
    this.refresh()
    this.id=requestAnimationFrame(this.frame)
  }
}
