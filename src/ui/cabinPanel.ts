import {assistance,cueDue,CabinFocus,directions,neighbour,nextSkill,trimAction} from './cabinGuide.ts'
import {app,canvas,$,esc,markup,put,prefs,settingsChanged} from './kit.ts'
import type {Camera} from '../gpu/geometry.ts'
import {activeCabin} from '../flight/cabinFlight.ts'
import {targetAction,targetControl,needsPlayer,type CabinJob} from '../flight/cabinJob.ts'
import {cabinControls,controlById,keyId,type CabinControl} from '../flight/cabinControls.ts'
import {isKey} from '../agc/dsky.ts'
import {GET} from '../flight/transfer.ts'
import type {Mission} from '../flight/mission.ts'
import {panelPoint,focusControl} from '../world/cabinAim.ts'
import {insertionBrief} from './insertion.ts'
import type {Brief} from './task.ts'
import './cabinPanel.css'

export const cabinMarkup=`<section id="insertion" hidden aria-label="Lunar orbit checklist">
  <div id="insert-meta"><span></span><time></time></div>
  <div id="insert-observe" hidden></div>
  <div id="insert-state" hidden role="status"></div>
  <div id="insert-keys"></div>
  <div id="insert-tools"></div>
</section><span id="cab-focus" aria-hidden="true" hidden></span>
  <span id="cab-over" aria-hidden="true" hidden></span>
  <div id="cab-tip" role="tooltip" hidden></div>`
const button=(action:string,label:string,hint='',selected=false)=>`<button data-do="${esc(action)}"${selected?' class="due"':''}>${esc(label)}${hint?' <kbd>'+esc(hint)+'</kbd>':''}</button>`
const key=(id:string)=>controlById.get(id)
const contact=(v:CabinControl)=>panelPoint(v.x,v.y,v.key?.007:.022)
function positions(j:CabinJob,v:CabinControl){
  return v.kind==='guard'&&!j.control.open[v.id]?['OPEN']:v.positions
}
const two=(n:number)=>String(n).padStart(2,'0')
const clock=(t:number)=>two(Math.floor(Math.abs(t)/60))+'∶'+two(Math.floor(Math.abs(t)%60))
function stageTime(j:CabinJob,time:number){
  const t=time-GET.loi
  if(t<0)return 'T−'+clock(Math.ceil(-t))
  if(j.cutoff)return 'Burn '+clock(j.cutoff-GET.loi)
  return 'T+'+clock(t)
}
class CabinPanel{
  private focus=new CabinFocus()
  private helped=new WeakSet<CabinJob>()
  private position=''
  private job?:CabinJob
  private demoUntil=-Infinity
  private cursor?:{x:number,y:number}
  private info=''
  private infoAt=0
  hover(e?:PointerEvent){
    this.cursor=e&&e.pointerType==='mouse'&&!e.buttons?{x:e.clientX,y:e.clientY}:undefined
  }
  resetFocus(){this.focus.reset()}
  private target(j:CabinJob){
    const help=j.demonstrated?'Guided':assistance(j,prefs)
    const id=this.focus.target(j,help)
    if(this.focus.changed){
      this.position=this.info=''
      if(this.job!==j)this.demoUntil=-Infinity
      this.job=j
    }
    const selected=id||(!this.focus.found&&targetControl(j)?'area':undefined)
    focusControl(j,selected)
    return key(id??'')
  }
  private select(j:CabinJob,id=''){
    if(id)this.focus.select(id)
    else this.focus.find()
    this.position=''
    this.target(j)
  }
  private set(j:CabinJob,v:CabinControl,move:number){
    const list=positions(j,v)
    const at=list.indexOf(this.position||j.control.position[v.id])
    this.position=list[Math.max(0,Math.min(list.length-1,at+move))]
  }
  command(m:Mission,arg:string){
    const j=activeCabin(m.s),api=m.cabin
    if(!j||!api||m.autoPlay)return false
    const v=this.target(j),id=targetControl(j),want=targetAction(j)
    this.info=''
    if(arg==='find'){this.select(j);return true}
    if(arg==='show'){
      if(!id||!want||!needsPlayer(j))return false
      this.select(j)
      const demo=api.show()
      if(demo)this.demoUntil=m.s.time+2.5
      return demo
    }
    if(j.demonstrated)return false
    if(arg.startsWith('pick.')){
      const pick=key(arg.slice(5))
      if(!pick)return false
      if(pick.kind==='fixed'){
        this.info=pick.name+' · '+pick.detail
        this.infoAt=m.s.time
        return false
      }
      if(pick.key){
        if(j.level==='hard')this.select(j,pick.id)
        return api.key(pick.key)
      }
      if(j.level==='hard'){this.select(j,pick.id);return true}
      return false
    }
    if(arg.startsWith('type.')){
      const k=arg.slice(5)
      return isKey(k)&&api.key(k)
    }
    if(arg in directions){
      if(j.level!=='hard')return false
      this.select(j,v?neighbour(v,arg).id:this.focus.start(j))
      return true
    }
    if(!v)return false
    if(v.key)return arg==='act'&&api.key(v.key)
    if(j.level!=='hard')return false
    if(arg==='up'||arg==='down'){
      this.set(j,v,arg==='up'?-1:1)
      return true
    }
    if(arg.startsWith('choose.'))this.position=positions(j,v)[Number(arg.slice(7))]
    const position=this.position||(v.id===id&&want==='OPEN'?'OPEN':j.control.position[v.id])
    if(!position)return false
    const ok=api.set(v.id,position)
    this.position=''
    return ok
  }
  keyboard(e:KeyboardEvent,j:CabinJob){
    const k=e.key
    if(k==='l'||k==='L')return 'find'
    if(k==='d'||k==='D')return 'show'
    if(j.level!=='hard')return
    if(k in directions)return e.shiftKey?(k==='ArrowUp'||k==='ArrowRight'?'up':'down'):k
    if(/^[0-9+]$/.test(k))return 'type.'+k
    if(k==='-')return 'type.−'
    if(k==='Backspace')return 'type.CLR'
    if(k==='Delete')return 'type.RSET'
  }
  pick(cam:Camera,j:CabinJob,x:number,y:number){
    const box=canvas.getBoundingClientRect()
    if(box.width<=0||box.height<=0)return
    let best:CabinControl|undefined,distance=24
    for(const v of cabinControls){
      if(j.level==='medium'&&v.id!==keyId('PRO'))continue
      const p=cam.ndc(contact(v))
      if(p.z<0||p.z>1)continue
      const d=Math.hypot(box.left+(1+p.x)*box.width*.5-x,box.top+(1-p.y)*box.height*.5-y)
      if(d<distance){best=v;distance=d}
    }
    return best?.id
  }
  private describe(j?:CabinJob,cam?:Camera){
    const point=this.cursor
    const box=$('#cab-tip'),over=$('#cab-over')
    box.hidden=over.hidden=true
    if(!point||!j||!cam||j.crew||j.demonstrated||document.documentElement.hasAttribute('data-hide-pointer'))return
    const id=this.pick(cam,j,point.x,point.y),v=id&&key(id)
    if(!v)return
    const position=v.kind==='guard'&&!j.control.open[v.id]?'Guard down':j.control.position[v.id]
    const state=position?' · '+position:''
    const extra=v.kind==='fixed'?'':v.id===targetControl(j)?'<small>Help · ?</small>':''
    markup(box,'<strong>'+esc(v.name+state)+'</strong>'+esc(v.detail)+extra)
    box.hidden=false
    const x=Math.max(8,Math.min(point.x+22,innerWidth-box.offsetWidth-8))
    const y=point.y+22+box.offsetHeight<innerHeight?point.y+20:point.y-box.offsetHeight-22
    box.style.transform='translate('+x+'px,'+Math.max(8,y)+'px)'
    if(v.id!==targetControl(j)||!this.focus.found){
      over.hidden=false
      this.place(over,cam,v)
    }
  }
  private place(el:HTMLElement,cam:Camera,v:CabinControl){
    const p=contact(v),at=cam.ndc(p),box=canvas.getBoundingClientRect()
    const r=cam.ndc(p.clone().addScaledVector(cam.right,.013))
    const w=Math.min(118,Math.max(25,Math.abs(r.x-at.x)*box.width))
    if(at.z<0||at.z>1||Math.abs(at.x)>1||Math.abs(at.y)>1){
      el.hidden=true
      return p
    }
    el.dataset.controlId=v.id
    el.style.width=el.style.height=w+'px'
    el.style.transform='translate('+(box.left+(1+at.x)*box.width*.5-w*.5)+'px,'+(box.top+(1-at.y)*box.height*.5-w*.5)+'px)'
  }
  mark(m:Mission,cam?:Camera){
    const el=$('#cab-focus'),j=activeCabin(m.s)
    if(!el)return
    if(!cam)this.cursor=undefined
    this.describe(j,cam)
    const v=cam&&j&&(needsPlayer(j)||j.demonstrated)&&!m.autoPlay?this.target(j):undefined
    el.hidden=!v
    if(!v||!cam||!j)return
    el.classList.toggle('selected',!!j.demonstrated||!this.focus.found||!cueDue(j)||v.id!==targetControl(j))
    return this.place(el,cam,v)
  }
  private learn(j:CabinJob){
    if(this.helped.has(j)||!j.errors&&!j.wrongEntry&&j.stage!=='done')return
    this.helped.add(j)
    const skill=nextSkill(j,prefs)
    if(skill!==prefs.cabinSkill){prefs.cabinSkill=skill;settingsChanged()}
  }
  update(m:Mission,mode:number,brief?:Brief){
    const s=m.s,j=activeCabin(s)
    const box=$('#insertion')
    if(s.cabin&&!m.autoPlay)this.learn(s.cabin)
    const complete=s.cabin?.stage==='done'&&s.phase==='orbit'&&!s.leg
    app.classList.toggle('inserting',!!j)
    app.classList.toggle('in-panel',!!j&&mode===2)
    box.hidden=!j&&!complete
    if(box.hidden)return
    const keys=$('#insert-keys'),tools=$('#insert-tools'),state=$('#insert-state'),meta=$('#insert-meta')
    const observe=$('#insert-observe')
    state.hidden=observe.hidden=meta.hidden=true
    if(!j){
      const job=s.cabin!
      const checks=job.level==='medium'?2:job.pilotSteps+job.crewSteps
      const score=job.crew&&!job.pilotSteps?'The crew completed the burn':'You completed '+job.pilotSteps+' of '+checks+' checks'
      put(state,'Orbit secured · '+score+(job.errors?' · '+job.errors+(job.errors===1?' correction':' corrections'):''))
      state.hidden=false
      markup(tools,'')
      markup(keys,!m.autoPlay&&m.practice.has('authorise')?button('again:authorise','Repeat ignition')+button('again:test','Repeat test'):'')
      return
    }
    const v=this.target(j),asked=needsPlayer(j)&&!m.autoPlay,hard=j.level==='hard'
    const guide=brief??insertionBrief(s,j)
    meta.hidden=false
    put(meta.firstElementChild as HTMLElement,guide.pressure)
    put(meta.lastElementChild as HTMLElement,stageTime(j,s.time))
    if(!brief){put(observe,guide.goal);observe.hidden=false}
    const activeMessage=j.message&&s.time-j.messageAt<5?j.message:''
    const display=activeMessage||(j.demonstrated?j.crewStep:s.time<this.demoUntil?'Crew completed the line':s.time-j.crewAt<3&&hard?j.crewStep:'')
    let message=display
    let buttons=''
    const want=targetAction(j)
    const highlight=cueDue(j)&&this.focus.found&&v?.id===targetControl(j)
    if(asked&&!v&&want)message=display||'Tap a control or use the arrow keys'
    if(asked&&v){
      if(v.key){
        buttons=button('act',v.key,'Enter',highlight)
        if(hard&&v.id!==targetControl(j))message=display||'Selected · '+v.name
      }else{
        const list=positions(j,v)
        const pos=this.position||j.control.position[v.id]
        const wheel=v.kind==='wheel'
        if(wheel){
          const next=highlight?trimAction(v,pos,want):undefined
          buttons=button('panel:down','− 0.1°','⇧↓',next==='panel:down')+
            button('act','Set '+pos,'Enter',next==='act')+button('panel:up','+ 0.1°','⇧↑',next==='panel:up')
        }else buttons=list.map((p,i)=>button('panel:choose.'+i,p==='OPEN'?'Lift guard':p,'',this.position?p===this.position:p===want&&highlight)).join('')
        message=display||(this.focus.manual&&v.id!==targetControl(j)?v.name+' · '+pos:
          wheel?'Trim · '+j.control.position[v.id]:'Now '+(list[0]==='OPEN'?'guarded':j.control.position[v.id])+(this.position?' → '+this.position:''))
      }
    }
    if(!message&&j.level==='medium'&&!asked){
      if(j.stage==='stroke')message='The nozzle pivots to steer the spacecraft.'
      if(j.stage==='burn')message='Thrust slows Columbia so lunar gravity can capture it.'
      if(j.cutoff)message='The next burn lowers the far side of this orbit.'
    }
    if(this.info&&s.time-this.infoAt<3)message=this.info
    if(message){put(state,message);state.hidden=false}
    markup(keys,buttons)
    const help=button('task','Help','?')
    const find=asked&&want?button('panel:find',mode===2?'Find':'View panel','L'):''
    const show=asked&&want&&j.acceptedAt===undefined?button('panel:show','Show me','D'):''
    const replay=!m.autoPlay&&j.stage==='burn'&&m.practice.has('authorise')?button('again:authorise','Repeat ignition'):''
    const correction=(asked||j.demonstrated)&&j.wrongEntry?button('retry','Retry step'):''
    markup(tools,find+help+(correction||show)+replay)
  }
}
export const cabinPanel=new CabinPanel()
