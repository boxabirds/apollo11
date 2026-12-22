import {onTrueClock} from '../flight/trueClock.ts'
import {canChangeWalker,handoverRange,pilotAvailable} from '../flight/crewWalk.ts'
import {pilotOutside} from '../flight/crewViews.ts'
import {job} from '../flight/jobs.ts'
import type {State} from '../flight/state.ts'
import {crewList,surfaceWork} from '../flight/surfaceWork.ts'
import {esc,icon,met} from './kit.ts'
import './surfaceChecklist.css'

type Role='commander'|'pilot'
const roles:Role[]=['commander','pilot']
const label={commander:'Commander',pilot:'Pilot'}
const cell=(name:string)=>name?esc(name):'<span class="no-task" aria-hidden="true">·</span>'
const headings=(flown?:Role)=>roles.map(role=>
  `<th scope="col" data-role="${role}"${flown===role?' class="flown"':''}>${label[role]}<span> · You</span></th>`).join('')
const status=(value:string)=>(value==='done'?icon('Check',13):'')+value

/** The field panel and Learn print the very same programme. With no
 * mission in Learn the entries are a reference, without status marks. */
export function checklist(state?:State,flown?:Role,notes=true){
  const live=state?.phase==='eva'
  const tasks=crewList(live?state:undefined).map(row=>
    `<tr data-task="${row.id}"${live?' data-state="'+row.state+'"':''}>
      <th scope="row">${met(Math.round(row.get),false)}${live?'<span>'+status(row.state)+'</span>':''}</th>
      <td>${cell(row.commander)}</td><td>${cell(row.pilot)}</td>
    </tr>${notes&&row.note?'<tr class="task-note"><td colspan="3">'+esc(row.note)+'</td></tr>':''}`).join('')
  return `<table class="surface-list" aria-label="Moonwalk tasks by astronaut">
    <thead><tr><th scope="col">GET</th>${headings(flown)}</tr></thead>
    <tbody>${tasks}</tbody></table>`
}
export const checklistButton=()=>`<button class="tool cockpit" id="cuff-picker" popovertarget="cuff-panel"
  aria-label="Moonwalk tasks" aria-keyshortcuts="Shift+T" title="Moonwalk tasks (Shift+T)" hidden>${icon('ListChecks',17)}<span>Tasks</span></button>
  <div popover="auto" role="region" aria-label="Moonwalk tasks" id="cuff-panel">
    <div class="task-bar"><b>Moonwalk tasks</b>
      <button type="button" id="task-current">Current</button>
      <button type="button" popovertarget="cuff-panel" popovertargetaction="hide" aria-label="Close tasks">${icon('X',19)}</button>
    </div>
    <div class="task-walk" hidden>
      <span id="walker-state"></span>
      <button id="walker" type="button" aria-describedby="walker-state"></button>
    </div>
    <div class="task-scroll" tabindex="0" aria-label="Crew checklist" role="region" autofocus></div>
    <div class="task-key">GET is time since launch on Apollo 11. Ticks track your flight.</div>
  </div>`

export class SurfaceChecklist{
  private picker=document.getElementById('cuff-picker')!
  private pane=document.getElementById('cuff-panel')!
  private scroll=this.pane.querySelector<HTMLElement>('.task-scroll')!
  private change=this.pane.querySelector<HTMLButtonElement>('#walker')!
  private message=this.pane.querySelector<HTMLElement>('#walker-state')!
  private rows:HTMLTableRowElement[]=[]
  private owner?:Role
  private state?:State
  constructor(){
    this.pane.addEventListener('beforetoggle',e=>{
      if(e.newState==='open'&&this.state){
        this.walker(this.state)
        this.scroll.innerHTML=checklist(this.state,this.owner,false)
        this.rows=[...this.scroll.querySelectorAll<HTMLTableRowElement>('[data-task]')]
      }
    })
    this.pane.addEventListener('toggle',()=>{if(this.pane.matches(':popover-open'))this.current()})
    this.pane.querySelector('#task-current')!.addEventListener('click',()=>this.current())
  }
  private walker(s:State){
    const a=s.astronaut,b=this.change,p=a.pilotWalk
    b.parentElement!.hidden=!this.owner||!pilotOutside(s)||a.work>=job.seal||a.done>=job.seal
    if(b.parentElement!.hidden)return
    const other=p?'commander':'pilot'
    b.disabled=!canChangeWalker(s)
    b.dataset.do='walker:'+other
    const title='Walk as '+other
    const note=b.disabled?!onTrueClock(a)&&Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)>handoverRange?
      'Come within '+handoverRange+' m to switch.':'Both walkers need to be on the ground.':
      !pilotAvailable(s)?'The crew will finish their work first.':p?'You control the pilot.':'You control the commander.'
    if(b.textContent!==title)b.textContent=title
    if(this.message.textContent!==note)this.message.textContent=note
  }
  private current(){
    const row=this.rows.find(r=>r.dataset.state==='doing')??this.rows.find(r=>r.dataset.state==='waiting')??this.rows.at(-1)
    if(!row)return
    const pane=this.scroll.getBoundingClientRect(),head=this.scroll.querySelector('thead')!.offsetHeight
    // Leave a little of the previous task above the first active one.
    this.scroll.scrollTop+=row.getBoundingClientRect().top-pane.top-head-Math.max(0,Math.min(65,(pane.height-head-row.offsetHeight*2)/2))
  }
  refresh(s:State,owner?:Role){
    this.state=s
    this.picker.hidden=s.phase!=='eva'
    const changed=owner!==this.owner
    this.owner=owner
    if(!this.pane.matches(':popover-open'))return
    if(this.picker.hidden){this.pane.hidePopover();return}
    this.walker(s)
    if(changed)for(const th of this.scroll.querySelectorAll<HTMLElement>('[data-role]'))th.classList.toggle('flown',th.dataset.role===owner)
    // Reading an earlier item must not be interrupted by another tick.
    this.rows.forEach((r,i)=>{
      const value=surfaceWork[i].read(s)
      if(r.dataset.state===value)return
      r.dataset.state=value
      r.querySelector('span')!.innerHTML=status(value)
    })
  }
}
