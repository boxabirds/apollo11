import {app,canvas,$,esc,markup,put} from './kit.ts'
import type {Camera} from '../gpu/geometry.ts'
import {activeCabin} from '../flight/cabinFlight.ts'
import {targetAction,targetControl,needsPlayer,type CabinJob} from '../flight/cabinJob.ts'
import {controlById,interactive,keyId,type CabinControl} from '../flight/cabinControls.ts'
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
</section><span id="cab-focus" aria-hidden="true" hidden></span>`
const button=(action:string,label:string,hint='',selected=false)=>`<button data-do="${esc(action)}"${selected?' class="due"':''}>${esc(label)}${hint?' <kbd>'+esc(hint)+'</kbd>':''}</button>`
const key=(id:string)=>controlById.get(id)
const contact=(v:CabinControl)=>panelPoint(v.x,v.y,v.key?.007:.022)
const directions:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}
export function neighbour(v:CabinControl,dir:string){
  const [a,b]=directions[dir]
  let best=v,distance=Infinity
  for(const p of interactive){
    const x=p.x-v.x,y=p.y-v.y
    const reach=a*x+b*y
    if(reach<4)continue
    const off=Math.abs(b*x-a*y)
    const score=Math.hypot(x,y)+off*2+off*off/reach
    if(score<distance){best=p;distance=score}
  }
  return best
}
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
  private selected=''
  private which=''
  private position=''
  private job?:CabinJob
  private demoUntil=-Infinity
  private target(j:CabinJob){
    const id=targetControl(j)
    const token=j.stage+'/'+j.line+'/'+j.cursor
    if(this.job!==j||this.which!==token){
      this.selected=this.position=''
      this.which=token
      if(this.job!==j)this.demoUntil=-Infinity
      this.job=j
      focusControl(j)
    }
    return key(this.selected||id||'')
  }
  private select(j:CabinJob,id=''){
    this.selected=id;this.position=''
    focusControl(j,id)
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
    if(arg==='find'){this.select(j);return true}
    if(arg==='show'){
      if(!id||!want||!needsPlayer(j))return false
      this.select(j)
      if(api.set(id,want,true))this.demoUntil=m.s.time+3
      return true
    }
    if(arg.startsWith('pick.')){
      const pick=key(arg.slice(5))
      if(!pick)return false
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
    if(!v)return false
    if(arg in directions){
      if(j.level!=='hard')return false
      this.select(j,neighbour(v,arg).id)
      return true
    }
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
    for(const v of interactive){
      if(j.level==='medium'&&v.id!==keyId('PRO'))continue
      const p=cam.ndc(contact(v))
      if(p.z<0||p.z>1)continue
      const d=Math.hypot(box.left+(1+p.x)*box.width*.5-x,box.top+(1-p.y)*box.height*.5-y)
      if(d<distance){best=v;distance=d}
    }
    return best?.id
  }
  mark(m:Mission,cam?:Camera){
    const el=$('#cab-focus'),j=activeCabin(m.s)
    if(!el)return
    const v=cam&&j&&needsPlayer(j)&&!m.autoPlay?this.target(j):undefined
    el.hidden=!v
    if(!v||!cam||!j)return
    const p=contact(v),at=cam.ndc(p),box=canvas.getBoundingClientRect()
    const r=cam.ndc(p.clone().addScaledVector(cam.right,.013))
    const w=Math.min(118,Math.max(25,Math.abs(r.x-at.x)*box.width))
    if(at.z<0||at.z>1||Math.abs(at.x)>1||Math.abs(at.y)>1){
      el.hidden=true
      return p
    }
    el.classList.toggle('selected',v.id!==targetControl(j))
    el.dataset.controlId=v.id
    el.style.width=el.style.height=w+'px'
    el.style.transform=`translate(${box.left+(1+at.x)*box.width*.5-w*.5}px,${box.top+(1-at.y)*box.height*.5-w*.5}px)`
  }
  update(m:Mission,mode:number,brief?:Brief){
    const s=m.s,j=activeCabin(s)
    const box=$('#insertion')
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
      put(state,'Orbit secured · '+job.pilotSteps+' checks by you · '+job.crewSteps+' by crew')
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
    const display=activeMessage||(s.time<this.demoUntil?'Crew demonstration':s.time-j.crewAt<3&&hard?j.crewStep:'')
    let message=display
    let buttons=''
    const want=targetAction(j)
    if(asked&&v){
      if(v.key){
        buttons=button('act',v.key,'Enter',true)
        if(hard&&v.id!==targetControl(j))message=display||'Selected · '+v.name
      }else{
        const list=positions(j,v)
        const pos=this.position||j.control.position[v.id]
        const wheel=v.kind==='wheel'
        if(wheel){
          buttons=button('panel:down','− 0.1°')+button('act','Set '+pos,'Enter',true)+button('panel:up','+ 0.1°')
        }else buttons=list.map((p,i)=>button('panel:choose.'+i,p==='OPEN'?'Lift guard':p,'',p===this.position||p===want&&v.id===targetControl(j))).join('')
        message=display||(this.selected&&v.id!==targetControl(j)?v.name+' · '+pos:
          wheel?'Trim · '+j.control.position[v.id]:'Now '+(list[0]==='OPEN'?'guarded':j.control.position[v.id])+(this.position?' → '+this.position:''))
      }
    }
    if(message){put(state,message);state.hidden=false}
    markup(keys,buttons)
    const help=button('task','Help','?')
    const find=asked&&v?button('panel:find',mode===2?'Find':'View panel','L'):''
    const show=asked&&v&&want?button('panel:show','Show me','D'):''
    const replay=!m.autoPlay&&j.stage==='burn'&&m.practice.has('authorise')?button('again:authorise','Repeat ignition'):''
    const correction=asked&&j.wrongEntry?button('retry','Retry step'):''
    markup(tools,find+help+(correction||show)+replay)
  }
}
export const cabinPanel=new CabinPanel()
