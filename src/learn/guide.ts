import {checklist} from '../ui/surfaceChecklist.ts'
import {Hardware,hardwareFor,indexAngles,inspectName,linked} from './hardware.ts'
import {trajectory,grainLab} from './grains.ts'
import {Caliper,marks,projectMarks} from './caliper.ts'
import {V,baseUrl,type Frame} from '../gpu/geometry.ts'
import {Picker,type Hit} from '../gpu/picker.ts'
import type {SceneMap} from '../gpu/sceneMap.ts'
import type {Renderer} from '../gpu/renderer.ts'
import type {World} from '../world/world.ts'
import {phases,type State} from '../flight/state.ts'
import {clamp,DEG} from '../flight/math.ts'
import {canvas,overlay,met,icon,esc,load,store,prefs,settingsChanged,type Icon} from '../ui/kit.ts'
import {library,pickedPlace,search,topic} from './library.ts'
import {stagingPlate} from './launch.ts'
import {arrange,labelBox,mouseStyle,nearestCell,overlaps,shortName,survey,touchStyle,type Box,type Label,type Region,type Spot} from './markers.ts'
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
const labelOf=(slug:string)=>shortName(slug,library[slug].title)
// Articles that have been opened, kept between visits so the labels show progress.
const explored=new Set(load<string[]>('explored',[]))
const coarse=()=>matchMedia('(pointer:coarse)').matches
const dragStart=5 // CSS pixels of movement that turn a click into a drag
const settleTime=110 // ms without camera movement before the labels are chosen again
const reach={mouse:4.5,touch:10} // CSS pixels around the pointer that still catch a narrow part
const skyDistance=1e5 // metres, far enough that the ship's own size does not move the point
const chartMarks=[['chart','.pointer'],['earth','.earth-rim'],['moon','.moon-rim']] as const
const walls=['cabinHull','cabinLM','lmFront','lmPanes']
const shareCells=3,shareGround=6
const gas=-100 // this code and lower ones are translucent effects
const frost=-201 // vapour around the umbilicals, not the arms themselves
const labelPadding=20 // CSS pixels beside the name, as in guide.css
/** One exposure of the scene and the article of each cell in it. */
interface Survey{key:string,map:SceneMap,grid:(string|undefined)[]}
interface Marker{label:Label,el:HTMLButtonElement,at:()=>{x:number,y:number}|undefined}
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
  private survey?:Survey
  private markers:Marker[]=[]
  private reserved:Box[]=[]
  private viewKey=''
  private movedAt=0
  private surveying=false
  private hovered=''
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
      <div class="markers" role="group" aria-label="Parts in the picture with information"></div>
      <div class="inspect-point" hidden></div>
      <div class="inspect-hover" aria-hidden="true" hidden></div>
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
      <nav class="study-scene" aria-label="In this scene"><p><b>In this scene</b> ${coarse()?'Tap':'Click'} a label, or a name here.</p><div></div></nav>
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
      else if(el.dataset.marker)this.openMarker(el.dataset.marker)
    },{signal})
    this.dragThroughMarkers(signal)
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
      if(h?.model==='boot'&&input.id==='boot-angle'){
        h.ankle=input.valueAsNumber
        $('output[for=boot-angle]').textContent=h.ankle+'°'
        this.clearPin()
        this.viewKey=''
      }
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
        this.viewKey='' // the fingers moved, though the camera did not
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
    canvas.addEventListener('pointerleave',()=>this.hover(),{signal})
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerType==='mouse')this.hover(this.pointers.size?undefined:e)
      if(!this.pointers.has(e.pointerId))return
      if(this.start&&Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)<dragStart)return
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
    this.watch()
  }
  /** Keep the labels on their parts, and choose them again once the view rests. */
  private watch=()=>{
    if(this.abort.signal.aborted)return
    requestAnimationFrame(this.watch)
    const r=this.renderer()
    if(!r?.target||this.failed||!canvas.clientWidth)return
    const f=r.frame,now=performance.now()
    const key=[f.mode,f.count,canvas.clientWidth,canvas.clientHeight,...f.cam.vp.elements,...f.outside?.cam.vp.elements??[]].join()
    if(key!==this.viewKey){
      this.viewKey=key;this.movedAt=now
      this.hover()
      this.place()
    }else if(!this.surveying&&!this.pointers.size&&this.survey?.key!==key&&(!this.survey||now-this.movedAt>settleTime))void this.look(r,key)
  }
  private async look(r:Renderer,key:string){
    this.surveying=true
    try{
      const map=await pick(r).map()
      if(this.abort.signal.aborted||key!==this.viewKey)return
      const grid:Survey['grid']=[],chart=this.charting
      // A footprint or a dust ray takes a search through thousands of records.
      // Ask once per block of cells, and again only where another part begins.
      for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++){
        const share=map.ground(x,y)?shareGround:shareCells,i=x-x%share,j=y-y%share
        grid.push((i!==x||j!==y)&&map.code(x,y)===map.code(i,j)?grid[j*map.cols+i]:this.article(map.hit(x,y),r.frame,chart))
      }
      this.survey={key,map,grid}
      this.mark(r.frame)
    }catch(e){
      console.error('Scene labels failed',e)
      this.survey={key,map:undefined!,grid:[]}
    }finally{this.surveying=false}
  }
  /** Take the labels away when another subject replaces the picture. */
  private clearMarkers(){
    this.markers=[];this.survey=undefined;this.viewKey=''
    $('.markers').replaceChildren()
    $('.study-scene div').replaceChildren()
  }
  private get charting(){return !this.equipment&&!!document.querySelector('.flight-chart')}
  /** The article of the thing under a point, or nothing. */
  private article(hit:Hit,f:Frame,chart=this.charting){
    if(this.equipment&&hit.kind<0)return
    const slug=topic(hit,f)
    if(chart&&!['earth','moon','clouds','atmosphere','terminator'].includes(slug??''))return 'chart'
    return slug
  }
  private mark(f:Frame){
    const {map,grid}=this.survey!,bounds=canvas.getBoundingClientRect(),{width,height}=bounds
    const reserved=this.reserved=['.inspect-mode','.inspect-actions','.inspect-status','.flight-chart .plot-caption'].flatMap(sel=>{
      const b=document.querySelector(sel)?.getBoundingClientRect()
      return b?.width?[{x:b.x-bounds.x,y:b.y-bounds.y,w:b.width,h:b.height} as Box]:[]
    })
    // An exhaust plume opens the article of its engine, and vapour that of the
    // umbilicals. The label belongs on the hardware wherever that can be seen.
    const code=(i:number)=>map.code(i%map.cols,Math.floor(i/map.cols))
    const solid=new Set(grid.filter((_,i)=>code(i)>0))
    // The cabin wall opens the article of its panel, for the same reason.
    const wall=(i:number)=>walls.includes(map.hit(i%map.cols,Math.floor(i/map.cols)).id)
    const regions:Region[]=survey(grid.map((slug,i)=>code(i)===frost||code(i)<=gas&&solid.has(slug)||
      (slug==='cm-console'||slug==='lm-console')&&wall(i)?undefined:slug),map.cols,map.rows)
    // Cells share an answer with their neighbours, so ask again at each point itself.
    for(const r of regions)r.spots=r.spots.filter(p=>this.article(map.hit(p.x,p.y),f)===r.slug)
    // The chart covers the whole sky and its worlds can be a few pixels wide.
    // Its labels belong at the ship and inside the two rings.
    const drawn=new Map<string,()=>{x:number,y:number}>()
    if(!this.equipment)for(const [slug,mark] of chartMarks){
      const el=document.querySelector('.flight-chart '+mark)
      if(!el?.getBoundingClientRect().width)continue
      const at=()=>{
        const b=el.getBoundingClientRect()
        return {x:b.x+b.width/2-bounds.x,y:b.y+b.height/2-bounds.y}
      }
      const {x,y}=at(),spot={x:Math.floor(x*map.cols/width),y:Math.floor(y*map.rows/height),depth:1}
      if(spot.x<0||spot.y<0||spot.x>=map.cols||spot.y>=map.rows)continue
      const i=regions.findIndex(r=>r.slug===slug)
      if(i>=0)regions.splice(i,1)
      regions.push({slug,cells:grid.length,spots:[spot]})
      drawn.set(slug,at)
    }
    const layer=$('.markers'),pen=document.createElement('canvas').getContext('2d')!
    const shape=coarse()?touchStyle:mouseStyle,look=getComputedStyle(layer)
    pen.font=look.fontWeight+' '+look.fontSize+' '+look.fontFamily
    const style={...shape,text:(name:string)=>Math.ceil(pen.measureText(name).width)+labelPadding}
    const labels=arrange(regions,map.cols,map.rows,width,height,reserved,style,labelOf,this.opening)
    // A close-up of one thing needs no label for that thing.
    if(this.equipment&&labels.length<2)labels.length=0
    const old=new Map(this.markers.map(m=>[m.label.slug,m.el])),focus=document.activeElement as HTMLElement|null
    const list=$('.study-scene div'),listed=list.contains(focus)?focus!.dataset.marker:undefined
    this.markers=labels.map(label=>{
      const el=old.get(label.slug)??document.createElement('button')
      el.type='button';el.className='marker';el.dataset.marker=label.slug;el.dataset.side=label.side
      if(!el.firstChild)el.innerHTML='<i>'+icon('Check',11)+'</i><span>'+esc(labelOf(label.slug))+'</span>'
      el.style.width=label.box.w+'px';el.style.height=label.box.h+'px'
      return {label,el,at:drawn.get(label.slug)??this.follow(label.spot,f,map)}
    })
    layer.replaceChildren(...this.markers.map(m=>m.el))
    if(focus?.isConnected&&focus.matches('.marker'))focus.focus({preventScroll:true})
    list.innerHTML=this.markers.map(({label:{slug}})=>'<button type="button" data-marker="'+slug+'">'+icon('Check',12)+'<span>'+esc(labelOf(slug))+'</span></button>').join('')
    if(listed)list.querySelector<HTMLElement>('[data-marker="'+listed+'"]')?.focus({preventScroll:true})
    this.place()
    this.progress()
  }
  /** Hold on to the point of the scene seen in a cell, and say where it is in later views. */
  private follow({x,y}:Spot,f:Frame,map:SceneMap){
    const hit=map.hit(x,y),r=this.renderer()!
    const frame=()=>hit.kind<0||hit.outside?f.outside??f:f
    const c=frame().cam,slope=Math.tan(.5*c.fov*DEG)
    const ray=c.forward.clone().addScaledVector(c.right,slope*(2*hit.u-1-c.shift)*c.aspect).addScaledVector(c.up,slope*(1-2*hit.v)).normalize()
    const sky=hit.kind<0&&hit.kind>=-6
    // Gas and water have no stored depth. Assume that of the subject until the view rests.
    const point=hit.kind>=0?V(...hit.position):c.eye.clone().addScaledVector(ray,c.eye.distanceTo(c.target))
    return ()=>{
      if(r!==this.renderer())return
      const {cam}=frame(),p=sky?cam.eye.clone().addScaledVector(ray,skyDistance):point
      if(p.clone().sub(cam.eye).dot(cam.forward)<=0)return
      const {x,y}=cam.ndc(p)
      return {x:(x+1)/2*canvas.clientWidth,y:(1-y)/2*canvas.clientHeight}
    }
  }
  private place(){
    const w=canvas.clientWidth,h=canvas.clientHeight,shape=coarse()?touchStyle:mouseStyle
    for(const {label,el,at} of this.markers){
      const p=at(),across=label.side==='left'||label.side==='right'
      const box=p&&labelBox(p.x,p.y,label.side,across?label.box.w-2*shape.dot:label.box.w,shape)
      // While the view turns, a label gives way to the buttons and the edge.
      const free=!!p&&p.x>0&&p.y>0&&p.x<w&&p.y<h&&!this.reserved.some(b=>overlaps(b,box!))
      el.style.visibility=free?'visible':'hidden'
      if(!free||!box)continue
      el.style.transform='translate('+box.x.toFixed(1)+'px,'+box.y.toFixed(1)+'px)'
    }
  }
  /** Show which labels have been opened and which one is being read. */
  private progress(){
    for(const el of overlay.querySelectorAll<HTMLElement>('[data-marker]')){
      const slug=el.dataset.marker!,seen=explored.has(slug)
      el.classList.toggle('seen',seen)
      el.classList.toggle('over',slug===this.hovered)
      if(slug===this.slug)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current')
      el.setAttribute('aria-label',labelOf(slug)+(seen?', opened before':''))
    }
    $('.study-scene').hidden=!this.slug||this.failed||!!this.survey&&!this.markers.length
    $('.inspect').classList.toggle('measuring',!!this.ruler)
  }
  private openMarker(slug:string){
    const m=this.markers.find(m=>m.label.slug===slug),r=this.renderer()
    this.clearPin()
    const hit=m&&this.survey?.map.hit(m.label.spot.x,m.label.spot.y)
    this.visit(slug,hit&&r&&slug!=='chart'?pickedPlace(hit,r.frame.outside??r.frame):undefined,true)
    this.setHint(library[slug].title)
    overlay.querySelector('.study-scene [data-marker="'+slug+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  /** The cell under a point, with the same reach for a look and for a click. */
  private under(u:number,v:number,touch:boolean){
    const s=this.survey
    if(s?.key!==this.viewKey||!s.map)return
    return s.map.near(u,v,Math.max(1,Math.round((touch?reach.touch:reach.mouse)*s.map.cols/canvas.clientWidth)))
  }
  private hover(e?:PointerEvent){
    const r=this.renderer(),tip=$('.inspect-hover')
    let slug:string|undefined
    if(e&&r&&!this.ruler){
      const b=canvas.getBoundingClientRect(),x=e.clientX-b.x,y=e.clientY-b.y
      const hit=this.under(x/b.width,y/b.height,false)
      slug=hit&&this.article(hit,r.frame)
      if(slug){
        tip.textContent=labelOf(slug)
        tip.style.transform='translate('+x+'px,'+y+'px)'
        tip.classList.toggle('flip',x>b.width*.7)
      }
    }
    tip.hidden=!slug
    document.body.classList.toggle('study-hit',!!slug)
    if(this.hovered===(slug??''))return
    this.hovered=slug??''
    this.progress()
  }
  /** A drag, a pinch or the wheel works the camera also when it starts on a label. */
  private dragThroughMarkers(signal:AbortSignal){
    const layer=$('.markers')
    let down:PointerEvent|undefined
    layer.addEventListener('pointerdown',e=>{down=e},{signal})
    layer.addEventListener('pointermove',e=>{
      if(!down||e.pointerId!==down.pointerId||Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)<dragStart)return
      const {pointerId,pointerType,isPrimary,shiftKey,button,buttons,clientX,clientY}=down
      down=undefined
      // The canvas captures the pointer in controls.ts, so the label gets no click.
      canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId,pointerType,isPrimary,shiftKey,button,buttons,clientX,clientY,bubbles:true}))
    },{signal})
    for(const end of ['pointerup','pointercancel'] as const)layer.addEventListener(end,()=>{down=undefined},{signal})
    layer.addEventListener('wheel',e=>{
      e.preventDefault()
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:e.deltaY,cancelable:true}))
    },{passive:false,signal})
  }
  dispose(){
    const w=this.world()
    if(w)w.studyOrbit=undefined
    document.body.classList.remove('hardware')
    this.abort.abort()
    this.sequence++
    document.body.classList.remove('learning','study-expanded','study-only','study-hit')
    this.restore?.()
    const focus=this.previousFocus as HTMLElement|null
    if(focus&&focus!==document.body)queueMicrotask(()=>focus.isConnected&&focus.focus({preventScroll:true}))
  }
  unavailable(){
    this.failed=true
    document.body.classList.add('study-only')
    this.setHint('WebGPU is unavailable. Browse the library here.')
    this.progress()
  }
  private setHint(message=''){
    this.hint=message||this.ruler?.hint||(this.failed?'WebGPU is unavailable. Browse the library here.':
      coarse()?'Tap a label · Drag to turn':'Click a label or a part · Drag to turn')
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
      // The name shown under the mouse comes from the same survey, so a click
      // opens what was named. A moving view or the ruler needs its own exposure.
      const hit:Hit=!this.ruler&&this.under(u,v,touch)||await pick(r).read(u,v,touch)
      if(ticket!==this.sequence)return
      if(this.ruler){
        if(hit.id!=='sample10072'){this.setHint('Choose a point on the rock');return}
        this.ruler.mark(hit.local)
        const out=$('#measured-length')
        if(out)out.textContent=this.ruler.length===undefined?'…':this.ruler.length.toFixed(1)+' mm'
        this.setHint()
        return {hit,slug:this.slug}
      }
      let found=hit,slug=this.article(hit,r.frame)
      const s=this.survey
      if(!slug&&s?.map&&s.key===this.viewKey){
        const near=nearestCell(s.grid,s.map.cols,s.map.column(u),s.map.row(v))
        if(near){slug=near.slug;found=s.map.hit(near.x,near.y)}
      }
      if(!slug){this.setHint('Choose a name from the library');this.act('library');return}
      this.visit(slug,pickedPlace(found,r.frame.outside??r.frame),true)
      const dot=$('.inspect-point')
      dot.hidden=false
      dot.style.left=(100*found.u)+'%'
      dot.style.top=(100*found.v)+'%'
      this.setHint(library[slug].title)
      return {hit:found,slug}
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
    this.progress()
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
    this.clearMarkers()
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
    </section>`:h.model==='boot'?`<section class="grain-lab grip-lab" aria-label="Overshoe movement">
      <label>Ankle bend<output for="boot-angle">${h.ankle}°</output><input type="range" id="boot-angle" min="-20" max="45" value="${h.ankle}"></label>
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
    if(slug&&!explored.has(slug)){explored.add(slug);store('explored',[...explored])}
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
        ${this.slug==='surface-checklist'?checklist(this.state):''}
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
    this.progress()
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
      if(this.state){
        // Each camera has its own origin, so the old points mean nothing on the way.
        this.markers=[];$('.markers').replaceChildren()
        if(this.survey)this.survey.key=''
        this.viewKey=''
        w.next();this.setHint(['Tracking camera','Chase camera','Onboard camera'][w.mode])}
      else{
        Object.assign(w,{zoom:1,yaw:0,pitch:0,panX:0,panY:0})
        this.showcase=(this.showcase+1)%3
        this.clearMarkers()
        $('.inspect-mode span').textContent=this.current
        this.opening=here(undefined,this.showcase)
        this.visit(this.opening)
      }
    }else if(cmd==='reset'&&this.equipment)this.equipment.reset()
    else if(cmd==='reset')Object.assign(input,{zoom:1,yaw:0,pitch:0,panX:0,panY:0})
    else if(cmd==='in'||cmd==='out')input.zoom=clamp(input.zoom*(cmd==='in'?.78:1/.78),.4,3)
  }
}
