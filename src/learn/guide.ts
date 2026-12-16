import {Hardware,hardwareFor,indexAngles,inspectName,linked} from './hardware.ts'
import {trajectory,grainLab} from './grains.ts'
import {Caliper,marks,projectMarks} from './caliper.ts'
import {baseUrl,type Frame} from '../gpu/geometry.ts'
import {Picker,type Hit} from '../gpu/picker.ts'
import type {Renderer} from '../gpu/renderer.ts'
import type {World} from '../world/world.ts'
import {phases,type State} from '../flight/state.ts'
import {clamp} from '../flight/math.ts'
import {canvas,overlay,met,icon,esc,prefs,settingsChanged,type Icon} from '../ui/kit.ts'
import {library,pickedPlace,search,topic} from './library.ts'
import {stagingPlate} from './launch.ts'
import {here,readings} from './readings.ts'
import type {Photo} from './types.ts'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import './guide.css'

const count=Object.keys(library).length
const categories=Array.from(new Set(Object.values(library).map(topic=>topic.category))).sort()
const handsOn=new Set(['sample-10072','grip-test','dust'])
const text=(paragraph:string)=>esc(paragraph).replace(/(\$\$?)(.+?)\1/g,(_,sep,expression:string)=>{
  const tex=expression.replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&quot;','"').replaceAll('&amp;','&')
  return katex.renderToString(tex,{displayMode:sep==='$$',trust:false,throwOnError:false,output:'htmlAndMathml'})
})
const pickerCache=new WeakMap<Renderer,Picker>()
function pick(r:Renderer){
  let p=pickerCache.get(r)
  if(!p){p=new Picker(r);pickerCache.set(r,p)}
  return p
}
const button=(id:string,label:string,glyph:Icon,caption='',size=18)=>`<button type="button" data-guide="${id}" aria-label="${esc(label)}" title="${esc(label)}">${icon(glyph,size)}${caption}</button>`
const link=(url:string,title:string)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}${icon('ArrowRight',15)}</a>`
const photoPath=(p:Photo)=>esc(baseUrl+'learn/'+p.file)
const listRow=(id:string)=>`<button class="subject" data-topic="${id}"><span>${esc(library[id].title)}</span>${icon('ChevronRight',16)}</button>`
const $=<T extends HTMLElement=HTMLElement>(sel:string)=>overlay.querySelector<T>(sel)!
const covers=['Saturn V','Columbia','Eagle']
interface View{zoom:number;yaw:number;pitch:number;panX:number;panY:number}
const shot=({zoom,yaw,pitch,panX,panY}:View)=>({zoom,yaw,pitch,panX,panY})
function saveView(w?:World){
  if(!w)return
  const a={...shot(w),riseView:w.riseView,mode:w.mode},b=shot(w.lens),c=shot(w.lens.work)
  return ()=>{Object.assign(w,a);Object.assign(w.lens,b);Object.assign(w.lens.work,c)}
}
type Location={slug:string,where?:string,scroll?:number,query?:string,category?:string,plate?:number}
export class Guide{
  equipment?:Hardware
  private ruler?:Caliper
  private abort=new AbortController()
  private restore?:()=>void
  private pointers=new Set<number>()
  private start?:{x:number,y:number}
  private sequence=0
  private visits:Location[]=[]
  private page:Location
  private photo?:Photo
  private failed=false
  private grainSpeed?:number
  private grainAngle=30
  private opening:string
  private previousFocus=document.activeElement
  private hint=''
  get slug(){return this.page.slug}
  private get current(){return this.state?phases[this.state.phase]:covers[this.showcase]}
  constructor(private renderer:()=>Renderer|undefined,private world:()=>World|undefined,
              private state:State|undefined,public showcase:number,private close:()=>void,failed:boolean){
    this.restore=saveView(world())
    this.failed=failed
    this.opening=document.querySelector('.flight-chart')?'chart':here(state,showcase)
    this.page={slug:this.opening,plate:stagingPlate(this.opening,state)}
    document.body.classList.add('learning')
    overlay.innerHTML=`<div class="inspect">${marks}
      <div class="inspect-mode">${icon('GraduationCap',22)}<div><b>${state?'Flight paused':'Explore Apollo 11'}</b><span>${esc(this.current)}${state?' · '+met(state.time):''}</span></div></div>
      <div class="inspect-point" hidden></div>
      <div class="inspect-status" role="status"></div>
      <div class="inspect-actions">
        ${button('camera',state?'Change camera (C)':'Next spacecraft (C)','Camera')}
        ${button('out','Zoom out (−)','ZoomOut')}
        ${button('in','Zoom in (+)','ZoomIn')}
        ${button('reset','Reset view (0)','RotateCcw')}
      </div>
    </div>
    <aside class="study" aria-label="Apollo 11 field guide">
      <header>
        ${button('back','Previous topic','ArrowLeft')}
        ${button('home','Current scene','Crosshair','Scene',16)}
        ${button('library','Browse and search all topics','Search','Library',16)}
        ${button('expand','Expand reading area','Maximize', '',16)}
        ${button('close',state?'Close guide (K)':'Return to menu (K)','X','',21)}
      </header>
      <div class="study-scroll" tabindex="0"></div>
    </aside>`
    this.setHint()
    this.draw()
    $('[data-guide=library]').focus({preventScroll:true})
    const signal=this.abort.signal
    overlay.addEventListener('click',event=>{
      const el=(event.target as HTMLElement).closest<HTMLElement>('button')
      if(!el)return
      if(el.dataset.guide)this.act(el.dataset.guide)
      else if(el.dataset.topic)this.visit(el.dataset.topic)
    },{signal})
    overlay.addEventListener('input',e=>{
      const input=e.target as HTMLInputElement
      if(input.id==='grain-speed'||input.id==='grain-angle'){
        this.grainSpeed=$<HTMLInputElement>('#grain-speed').valueAsNumber
        this.grainAngle=$<HTMLInputElement>('#grain-angle').valueAsNumber
        $('.grain-arc').innerHTML=trajectory(this.grainSpeed,this.grainAngle)
        $('output[for=grain-speed]').textContent=this.grainSpeed.toFixed(2)+' m/s'
        $('output[for=grain-angle]').textContent=this.grainAngle+'°'
      }
      const h=this.equipment
      if(h?.model==='rock'&&input.id==='lamp-angle'){
        h.lampAngle=input.valueAsNumber
        $('output[for=lamp-angle]').textContent=h.lampAngle+'°'
      }
      if(h?.model==='glove'&&(input.id==='grip-curl'||input.id==='grip-size')){
        h.curl=$<HTMLInputElement>('#grip-curl').valueAsNumber/100
        h.diameter=$<HTMLInputElement>('#grip-size').valueAsNumber
        $('output[for=grip-curl]').textContent=Math.round(100*h.curl)+'%'
        $('output[for=grip-size]').textContent=h.diameter.toFixed(1)+' mm'
        indexAngles(h.curl,h.diameter).forEach((a,i)=>$('#finger-angle-'+i).textContent=Math.round(a)+'°')
        this.clearPin()
      }
      if(input.id==='study-section'){this.page.category=input.value;this.results()}
      if(input.id==='study-query'){this.page.query=input.value;this.results()}
    },{signal})
    // Deal with search and the photograph before the game's Escape/Pause handler.
    window.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||e.target instanceof HTMLSelectElement)return
      const k=e.key.toLowerCase()
      const input=e.target instanceof HTMLInputElement
      let cmd=''
      if(k==='escape')cmd=this.photo?'dismiss':this.equipment?'return-scene':this.slug?'close':'back'
      else if(this.photo){
        if(k==='k')cmd='dismiss'
        if(k==='+'||k==='='||k==='-')cmd='magnify'
      }else if(input){
        if(k==='enter'&&$('.study-results .subject'))cmd='first'
      }else cmd=({'/':'library',c:'camera','+':'in','=':'in','-':'out','0':'reset',backspace:'back'} as Record<string,string>)[k]
      if(!cmd)return
      e.preventDefault();e.stopImmediatePropagation()
      this.act(cmd)
    },{capture:true,signal})
    canvas.addEventListener('pointerdown',e=>{
      this.pointers.add(e.pointerId)
      if(this.pointers.size!==1||e.button!==0||e.shiftKey){this.start=undefined;this.clearPin();return}
      this.start={x:e.clientX,y:e.clientY}
    },{signal})
    canvas.addEventListener('pointermove',e=>{
      if(!this.pointers.has(e.pointerId))return
      if(this.start&&Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)<5)return
      this.start=undefined;this.clearPin()
    },{signal})
    canvas.addEventListener('pointerup',e=>{
      if(!this.pointers.delete(e.pointerId)||!this.start||this.pointers.size)return
      this.start=undefined
      const r=canvas.getBoundingClientRect()
      void this.inspect((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,e.pointerType!=='mouse')
    },{signal})
    const cancel=(e:PointerEvent)=>{
      if(this.pointers.delete(e.pointerId))this.start=undefined
    }
    canvas.addEventListener('pointercancel',cancel,{signal})
    canvas.addEventListener('lostpointercapture',cancel,{signal})
    canvas.addEventListener('wheel',()=>this.clearPin(),{passive:true,signal})
    window.addEventListener('resize',()=>this.clearPin(),{signal})
    if(failed)this.unavailable()
  }
  dispose(){
    const w=this.world()
    if(w)w.studyOrbit=undefined
    document.body.classList.remove('hardware')
    this.abort.abort()
    this.sequence++
    document.body.classList.remove('learning','study-expanded','study-only')
    this.restore?.()
    const focus=this.previousFocus as HTMLElement|null
    if(focus&&focus!==document.body)queueMicrotask(()=>focus.isConnected&&focus.focus({preventScroll:true}))
  }
  unavailable(){
    this.failed=true
    document.body.classList.add('study-only')
    this.setHint('WebGPU is unavailable. Browse the library here.')
  }
  private setHint(message=''){
    this.hint=message||this.ruler?.hint||(this.failed?'WebGPU is unavailable. Browse the library here.':
      matchMedia('(pointer:coarse)').matches?'Tap to explore · Drag to turn':'Click to explore · Drag to turn')
    $('.inspect-status').textContent=this.hint
  }
  private clearPin(){
    this.sequence++
    $('.inspect-point').hidden=true
    this.setHint()
  }
  async inspect(u:number,v:number,touch=false){
    const r=this.renderer()
    if(!r?.target||this.failed){this.setHint(this.failed?'Scene unavailable':'Preparing the scene…');return}
    const ticket=++this.sequence
    this.setHint('Identifying…')
    try{
      const hit:Hit=await pick(r).read(u,v,touch)
      if(ticket!==this.sequence)return
      if(this.ruler){
        if(hit.id!=='sample10072'){this.setHint('Choose a point on the rock');return}
        this.ruler.mark(hit.local)
        const out=$('#measured-length')
        if(out)out.textContent=this.ruler.length===undefined?'…':this.ruler.length.toFixed(1)+' mm'
        this.setHint()
        return {hit,slug:this.slug}
      }
      let slug=topic(hit,r.frame)
      if(!this.equipment&&document.querySelector('.flight-chart')&&!['earth','moon','clouds','atmosphere','terminator'].includes(slug??''))slug='chart'
      if(this.equipment&&hit.kind<0){this.setHint(this.equipment.model==='rock'?'Choose a point on the rock':'Choose a part of the assembly');return}
      if(!slug){this.setHint('Try a nearby part');return}
      this.visit(slug,pickedPlace(hit,r.frame.outside??r.frame),true)
      const dot=$('.inspect-point')
      dot.hidden=false
      dot.style.left=(100*hit.u)+'%'
      dot.style.top=(100*hit.v)+'%'
      this.setHint(library[slug].title)
      return {hit,slug}
    }catch(e){
      if(ticket!==this.sequence)return
      console.error('Scene selection failed',e)
      this.setHint('Selection failed · Try the library')
    }
  }
  drawEquipment(f:Frame,aspect:number){
    this.equipment?.draw(f,aspect)
    if(this.ruler)projectMarks(overlay.querySelector<SVGSVGElement>('.caliper')!,this.ruler,f.cam)
  }
  private measure(enable:boolean){
    this.ruler=enable?new Caliper():undefined
    $('.caliper').style.display='none'
    this.clearPin()
  }
  openSubject(slug:string){
    if(!Object.hasOwn(library,slug))return
    this.visit(slug)
    if(!this.equipment&&hardwareFor(slug)&&!this.failed)this.showHardware(slug)
  }
  private get canShow(){return !this.failed&&hardwareFor(this.slug)}
  private showHardware(slug?:string){
    const w=this.world()
    if(!w)return
    const spec=slug?hardwareFor(slug):undefined
    this.equipment=spec?new Hardware(...spec,this.state):undefined
    this.measure(false)
    w.studyOrbit=this.equipment
    document.body.classList.toggle('hardware',!!this.equipment)
    if(this.equipment)document.body.classList.remove('study-expanded')
    this.clearPin()
    this.cameraLabel()
    this.draw()
  }
  private cameraLabel(){
    const h=this.equipment,b=$('[data-guide=camera]')
    b.title=h?'Next angle (C)':this.state?'Change camera (C)':'Next spacecraft (C)'
    b.setAttribute('aria-label',b.title)
    $('.inspect-mode b').textContent=h?h.title:this.state?'Flight paused':'Explore Apollo 11'
    $('.inspect-mode span').textContent=h?(h.live?(h.pilot?'Pilot':'Commander')+' · '+met(this.state!.time):h.model==='rock'?'Model':h.model==='controller'?'Full bottle':h.model==='glove'?h.pilot?'Pilot':'Commander':'A7L')+' · '+h.shots[h.index].name
      :this.current+(this.state?' · '+met(this.state.time):'')
  }
  private hardwareControls(){
    const h=this.equipment,spec=this.canShow
    const launch=spec&&spec[0]!==h?.model
    const title=launch?'Inspect '+inspectName[spec[0]]+' in 3D':''
    const open=launch?button('equipment',title,'Orbit',title):''
    if(!h)return open
    const angles=h.shots.map((a,i)=>'<button data-guide="angle-'+i+'" aria-pressed="'+(h.index===i)+'">'+a.name+'</button>').join('')
    const swap=h.canSwap?button('crew',h.model==='glove'?'Show the other cuff checklist':'Show the other crew member’s gauge','Gauge',h.pilot?'See CDR':'See LMP',16):''
    let tool:string
    if(h.model==='rock'){
      tool='<button data-guide="measure" aria-pressed="'+!!this.ruler+'" aria-label="Measure a distance on the model">'+
        icon('Ruler',16)+(this.ruler?'End measurement':'Measure')+'</button>'
    }else{
      const name=inspectName[hardwareFor(linked[h.model])[0]]
      tool=button('assembly','Inspect '+name,'Orbit',name[0].toUpperCase()+name.slice(1),15)
    }
    const experiment=h.model==='glove'?`<section class="grain-lab grip-lab" aria-label="Grip experiment">
      <label>Close hand<output for="grip-curl">${Math.round(h.curl*100)}%</output><input type="range" id="grip-curl" min="0" max="100" value="${Math.round(h.curl*100)}"></label>
      <label>Test bar diameter<output for="grip-size">${h.diameter.toFixed(1)} mm</output><input type="range" id="grip-size" min="10" max="40" step=".2" value="${h.diameter}"></label>
      <div>Index finger<dl>${indexAngles(h.curl,h.diameter).map((a,i)=>'<div><dt>'+['Base','Middle','Tip'][i]+'</dt><dd id="finger-angle-'+i+'">'+Math.round(a)+'°</dd></div>').join('')}</dl></div>
    </section>`:h.model==='rock'?`<section class="grain-lab grip-lab rock-lab" aria-label="Specimen lighting and length">
      <label>Light angle from camera<output for="lamp-angle">${h.lampAngle}°</output><input type="range" id="lamp-angle" min="0" max="87" value="${h.lampAngle}"></label>
      ${this.ruler?'<div>Straight-line length<output id="measured-length">'+(this.ruler.length===undefined?'…':this.ruler.length.toFixed(1)+' mm')+'</output></div>':''}
    </section>`:''
    return '<div class="hardware-bar"><div role="group" aria-label="Viewing angle">'+angles+'</div>'+
      '<div>'+button('return-scene','Return to scene','ArrowLeft','End 3D',15)+swap+
      tool+'</div></div>'+experiment+open
  }
  private angle(index:number){
    const h=this.equipment
    if(!h)return
    h.setView(index,!matchMedia('(prefers-reduced-motion: reduce)').matches)
    h.shots.forEach((_,i)=>$('[data-guide=angle-'+i+']')?.setAttribute('aria-pressed',String(i===index)))
    this.clearPin()
    this.cameraLabel()
  }
  private visit(slug:string,where?:string,clicked=false){
    if(!clicked)this.clearPin()
    if(this.slug!==slug){
      this.page.scroll=$('.study-scroll').scrollTop
      if(this.visits.length>=50)this.visits.shift()
      this.visits.push(this.page)
    }
    this.page={slug,where,plate:stagingPlate(slug,this.state)}
    // A library visit from the title screen has no active scene to
    // preserve. In flight, keep the camera on the player's selection.
    if(!this.state&&!this.equipment&&!this.failed&&slug==='sample-10072'&&!clicked&&this.world())this.showHardware(slug)
    else this.draw()
  }
  private draw(){
    const list=!this.slug
    $<HTMLButtonElement>('[data-guide=back]').disabled=!this.visits.length
    $('[data-guide=library]').setAttribute('aria-pressed',String(list))
    $('[data-guide=home]').setAttribute('aria-pressed',String(this.slug===this.opening))
    const el=$('.study-scroll')
    el.dataset.article=this.slug
    if(list){
      el.innerHTML=`<div class="study-search"><label for="study-query">${icon('Search',18)}
        <input type="search" id="study-query" autocomplete="off" placeholder="Search ${count} topics" value="${esc(this.page.query??'')}" aria-label="Search topics"></label>
        <div class="study-filter">
          <select id="study-section" aria-label="Filter by subject"><option value="">All subjects</option>
            <option value="hands-on">Hands-on activities</option>
            ${categories.map(c=>'<option>'+esc(c)+'</option>').join('')}
          </select><span class="overline" aria-live="polite"></span>
        </div></div><div class="study-results"></div>`
      $<HTMLSelectElement>('#study-section').value=this.page.category??''
      this.results()
      $('#study-query').focus({preventScroll:true})
    }else{
      const a=library[this.slug],p=this.picture()
      const rows=this.state?readings(this.slug,this.state,this.renderer()?.frame):[]
      const technical=prefs.technical
      el.innerHTML=`<article>
        <div class="study-heading"><div class="overline">${esc(a.category)}</div>
          ${rows.length?button('readings','Jump to flight readings','Gauge','Readings',16):''}
        </div>
        <h2 tabindex="-1" aria-live="polite">${esc(a.title)}</h2>
        <div class="study-switch" role="group" aria-label="Explanation">
          <button data-guide="plain" aria-pressed="${!technical}">Plain English</button>
          <button data-guide="technical" aria-pressed="${technical}">Technical</button>
        </div>
        ${this.hardwareControls()}
        ${this.page.where?'<div class="study-coordinates">'+icon('MapPin',16)+esc(this.page.where)+'</div>':''}
        ${this.comparison()}
        ${p?`<figure><button data-guide="photo" title="Enlarge image" aria-label="Enlarge image">
          <img src="${photoPath(p)}" alt="${esc(p.caption)}">${icon('Maximize',17)}</button>
          <figcaption>${esc(p.caption)} ${link(p.url,p.credit)}</figcaption></figure>`:''}
        ${a.alternatives&&this.slug==='sample-10072'?'<button data-topic="thin-section" class="compare-why">Why do the crystals change colour?'+icon('ChevronRight',16)+'</button>':''}
        <div class="study-copy">${(technical?a.technical:a.plain).map(t=>'<p>'+text(t)+'</p>').join('')}</div>
        ${this.slug==='dust'?grainLab(this.grainSpeed??this.state?.astronaut.soil?.last?.speed,this.grainAngle):''}
        ${rows.length?`<section class="study-data" tabindex="-1"><h3>At ${met(this.state!.time)}</h3>${rows.map(({label,value,slug})=>
          `<button data-topic="${slug}" title="${esc(library[slug].title)}"><span>${esc(label)}</span><b>${esc(value)}</b>${icon('ChevronRight',13)}</button>`).join('')}</section>`:''}
        ${a.model?'<section><h3>In the simulation</h3><p class="study-note">'+text(a.model)+'</p></section>':''}
        ${a.related?.length?'<section><h3>Related topics</h3>'+a.related.map(listRow).join('')+'</section>':''}
        <section class="study-refs"><h3>Sources</h3>${a.sources.map(s=>link(s.url,s.label)).join('')}</section>
      </article>`
      if(this.visits.length)$('h2').focus({preventScroll:true})
    }
    el.scrollTop=this.page.scroll??0
  }
  private results(){
    const category=this.page.category
    const ids=search(this.page.query??'').filter(id=>!category||(category==='hands-on'?handsOn.has(id):library[id].category===category))
    const groups=new Map<string,string[]>()
    for(const id of ids){
      const category=library[id].category
      if(!groups.has(category))groups.set(category,[])
      groups.get(category)!.push(id)
    }
    $('.study-search .overline').textContent=ids.length+' topic'+(ids.length===1?'':'s')
    $('.study-results').innerHTML=ids.length?Array.from(groups,([name,group])=>'<section><h3>'+esc(name)+'</h3>'+group.map(listRow).join('')+'</section>').join(''):
      (category?'<p>No matches in this subject.</p><button class="subject" data-guide="all">Search all subjects</button>':'<p>Try a shorter term like “dust” or “fuel”.</p>')
    $('.study-scroll').scrollTop=0
  }
  private picture(index=this.page.plate??0){
    const article=library[this.slug]
    return index?article?.alternatives?.[index-1]:article?.photo
  }
  private comparison(){
    const {photo,alternatives}=library[this.slug]
    if(!photo||!alternatives)return ''
    return '<nav class="study-switch plates" aria-label="Compare images">'+[photo,...alternatives].map((p,i)=>
      '<button data-guide="plate-'+i+'" aria-pressed="'+(i===(this.page.plate??0))+'">'+esc(p.label!)+'</button>').join('')+'</nav>'
  }
  private changePlate(index:number){
    const p=this.picture(index)
    if(!p)return
    this.page.plate=index
    for(const button of overlay.querySelectorAll('.plates button'))
      button.setAttribute('aria-pressed',String(button.getAttribute('data-guide')==='plate-'+index))
    for(const img of overlay.querySelectorAll<HTMLImageElement>('.study figure img,.study-photo img')){
      img.src=photoPath(p);img.alt=p.caption
    }
    $('figcaption').innerHTML=esc(p.caption)+' '+link(p.url,p.credit)
    if(this.photo){
      this.photo=p
      $('.study-photo header a').outerHTML=link(p.url,p.credit)
      $('.study-photo p').textContent=p.caption
    }
  }
  private showPhoto(){
    const p=this.picture()
    if(!p||this.photo)return
    this.photo=p
    overlay.insertAdjacentHTML('beforeend',`<div class="study-photo" role="dialog" aria-modal="true" aria-label="Archive image">
      <header>${link(p.url,p.credit)}${button('magnify','Toggle zoom','ZoomIn')}${button('dismiss','Close image','X', '',21)}</header>
      ${this.comparison()}
      <div><button data-guide="magnify" aria-label="Toggle zoom"><img alt="${esc(p.caption)}" src="${photoPath(p)}"></button></div><p>${esc(p.caption)}</p></div>`)
    $('.study').inert=$('.inspect').inert=true
    $('[data-guide=dismiss]').focus({preventScroll:true})
  }
  private act(cmd:string){
    if(cmd.startsWith('plate-')){this.changePlate(+cmd.slice(6));return}
    if(cmd.startsWith('angle-')){this.angle(+cmd.slice(6));return}
    switch(cmd){
      case 'all':
        $<HTMLSelectElement>('#study-section').value=this.page.category=''
        this.results();$('#study-query').focus();return
      case 'readings':{
        const section=$('.study-data')
        section.focus({preventScroll:true})
        section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
        return
      }
      case 'equipment':this.showHardware(this.slug);return
      case 'measure':
        if(this.equipment?.model==='rock'){
          this.measure(!this.ruler)
          this.page.scroll=$('.study-scroll').scrollTop
          this.draw()
          $('[data-guide=measure]').focus({preventScroll:true})
        }
        return
      case 'assembly':{
        if(!this.equipment||this.equipment.model==='rock')return
        const slug=linked[this.equipment.model]
        const pilot=this.equipment?.pilot
        this.visit(slug);this.showHardware(slug)
        if(pilot&&this.equipment){this.equipment.pilot=true;this.cameraLabel();this.draw()}
        return
      }
      case 'return-scene':this.showHardware();return
      case 'crew':
        if(this.equipment){
          this.equipment.pilot=!this.equipment.pilot
          this.clearPin()
          this.cameraLabel();this.draw()
        }
        return
      case 'close':this.close();return
      case 'home':if(this.equipment)this.showHardware();this.visit(this.opening);return
      case 'photo':this.showPhoto();return
      case 'magnify':{
        const zoom=$('.study-photo').classList.toggle('magnified')
        $('.study-photo header [data-guide=magnify]').innerHTML=icon(zoom?'ZoomOut':'ZoomIn',18)
        const box=$('.study-photo>div')
        box.scrollLeft=(box.scrollWidth-box.clientWidth)/2
        box.scrollTop=(box.scrollHeight-box.clientHeight)/2
        return
      }
      case 'dismiss':
        this.photo=undefined
        $('.study-photo').remove()
        $('.study').inert=$('.inspect').inert=false
        $('[data-guide=photo]').focus({preventScroll:true})
        return
      case 'expand':{
        const full=document.body.classList.toggle('study-expanded')
        $('[data-guide=expand]').innerHTML=icon(full?'Minimize':'Maximize',16)
        $('[data-guide=expand]').setAttribute('aria-label',full?'Show scene':'Expand reading area')
        this.clearPin()
        return
      }
      case 'library':if(this.slug)this.visit('');else $('#study-query').focus();return
      case 'first':$('.study-results .subject').click();return
      case 'plain':case 'technical':
        prefs.technical=cmd==='technical'
        settingsChanged()
        this.page.scroll=$('.study-scroll').scrollTop
        this.draw()
        $('[data-guide='+cmd+']').focus({preventScroll:true})
        return
      case 'back':{
        const old=this.visits.pop()
        if(old){
          this.clearPin();this.page=old
          if(this.equipment?.model==='rock'&&!this.state&&!old.slug)this.showHardware()
          else this.draw()
        }
        return
      }
    }
    const w=this.world()
    if(!w)return
    this.clearPin()
    const input=w.orbitInput
    if(cmd==='camera'){
      if(this.equipment){this.angle((this.equipment.index+1)%this.equipment.shots.length);return}
      if(this.state){w.next();this.setHint(['Tracking camera','Chase camera','Onboard camera'][w.mode])}
      else{
        Object.assign(w,{zoom:1,yaw:0,pitch:0,panX:0,panY:0})
        this.showcase=(this.showcase+1)%3
        $('.inspect-mode span').textContent=this.current
        this.opening=here(undefined,this.showcase)
        this.visit(this.opening)
      }
    }else if(cmd==='reset'&&this.equipment)this.equipment.reset()
    else if(cmd==='reset')Object.assign(input,{zoom:1,yaw:0,pitch:0,panX:0,panY:0})
    else if(cmd==='in'||cmd==='out')input.zoom=clamp(input.zoom*(cmd==='in'?.78:1/.78),.4,3)
  }
}
