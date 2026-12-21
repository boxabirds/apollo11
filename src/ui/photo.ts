import type {Renderer} from '../gpu/renderer.ts'
import type {State} from '../flight/state.ts'
import {signedGET} from '../flight/missionTime.ts'
import {PhotoLens,type Aim} from '../world/photoLens.ts'
import {icon,overlay,put} from './kit.ts'
import './photo.css'

const centre={x:.5,y:.5}
const aspect=()=>innerWidth/innerHeight
const at=(e:MouseEvent)=>({x:e.clientX/innerWidth,y:e.clientY/innerHeight})
function grip(points:Map<number,Aim>){
  const [a,b]=points.values()
  if(!b)return {focus:a,span:0}
  const span=Math.hypot((a.x-b.x)*innerWidth,(a.y-b.y)*innerHeight)
  return {focus:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},span}
}

export class PhotoMode {
  private lens:PhotoLens
  private root:HTMLElement
  private scene:HTMLElement
  private info:HTMLElement
  private hint:HTMLElement
  private status:HTMLElement
  private submit:HTMLButtonElement
  private points=new Map<number,Aim>()
  private dirty=true
  private count=0
  private clearStatus?:number
  private readonly name:string
  private readonly previousQuality:number
  readonly opened=performance.now()
  constructor(private r:Renderer,s:State,readonly bare:boolean){
    this.previousQuality=r.quality
    this.lens=new PhotoLens(r.frame.cam)
    const time=signedGET(s.time)
    this.name='Apollo-11-'+s.phase+'-'+time.replace('−','minus-').replace('+','plus-').replaceAll(':','-')
    document.body.classList.remove('presenting')
    document.body.classList.add('photo-open')
    overlay.innerHTML=`
    <section class="photo-mode" role="dialog" aria-modal="true" aria-label="Photo mode" tabindex="-1" aria-describedby="photo-help">
      <div class="photo-scene"></div>
      <header>
        <div class="photo-title">${icon('Camera',21)}<div><strong>Photo mode</strong><small>${signedGET(s.time,false)}</small></div></div>
        <button data-do="close">Done <kbd>Esc</kbd></button>
      </header>
      <div class="photo-controls">
        <div id="photo-help"><span class="fine">Drag to pan · Scroll to zoom</span><span class="touch">Drag to pan · Pinch to zoom</span></div>
        <div role="status"></div>
        <div class="photo-tools">
          <button data-photo="grid" aria-label="Rule of thirds grid" title="Grid (G)" aria-pressed="false">${icon('Grid3X3')}</button>
          <button data-photo="left" aria-label="Roll left" title="Roll left (Q)">${icon('RotateCcw')}</button>
          <button data-photo="right" aria-label="Roll right" title="Roll right (E)">${icon('RotateCw')}</button>
          <span class="photo-zoom">
            <button data-photo="out" aria-label="Zoom out" title="Zoom out (−)">${icon('Minus')}</button>
            <span class="photo-factor"></span>
            <button data-photo="in" aria-label="Zoom in" title="Zoom in (+)">${icon('Plus')}</button>
          </span>
          <button data-photo="reset" title="Reset framing (0)">Reset</button>
          <button data-photo="save" title="Download a clean PNG (Enter)">${icon('Download',18)}Save PNG</button>
        </div>
      </div>
    </section>`
    this.root=overlay.querySelector<HTMLElement>('.photo-mode')!
    this.scene=this.root.querySelector<HTMLElement>('.photo-scene')!
    this.info=this.root.querySelector<HTMLElement>('.photo-factor')!
    this.hint=this.root.querySelector<HTMLElement>('#photo-help')!
    this.status=this.root.querySelector<HTMLElement>('[role=status]')!
    this.submit=this.button('save')
    this.root.onclick=e=>{
      const tool=(e.target as Element).closest<HTMLElement>('[data-photo]')
      if(tool)this.action(tool.dataset.photo!)
    }
    this.scene.onpointerdown=e=>{
      if(e.button!==0||this.points.size>=2)return
      this.scene.setPointerCapture(e.pointerId)
      this.points.set(e.pointerId,at(e))
      this.root.focus({preventScroll:true})
    }
    this.scene.onpointermove=e=>{
      if(!this.points.has(e.pointerId))return
      const before=grip(this.points)
      this.points.set(e.pointerId,at(e))
      const after=grip(this.points)
      const scale=Math.max(6,after.span)/Math.max(6,before.span)
      this.lens.move(before.focus,after.focus,aspect(),scale)
      this.dirty=true
    }
    this.scene.onpointerup=this.scene.onpointercancel=this.scene.onlostpointercapture=e=>{this.points.delete(e.pointerId)}
    this.scene.addEventListener('wheel',e=>{
      e.preventDefault()
      const unit=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1
      this.lens.magnify(Math.exp(-.0018*e.deltaY*unit),aspect(),at(e))
      this.dirty=true
    },{passive:false})
    this.scene.ondblclick=()=>this.action('reset')
    this.root.focus({preventScroll:true})
  }
  private button(id:string){return this.root.querySelector<HTMLButtonElement>('[data-photo="'+id+'"]')!}
  private action(id:string){
    switch(id){
      case 'save':this.save();return
      case 'grid':this.button('grid').setAttribute('aria-pressed',String(this.scene.classList.toggle('grid')));return
      case 'reset':this.lens.reset();break
      case 'in':case 'out':this.lens.magnify(id==='in'?1.25:.8,aspect());break
      case 'left':case 'right':this.lens.roll(id==='left'?-2:2);break
      default:return
    }
    this.dirty=true
  }
  key(e:KeyboardEvent){
    if(e.key==='Tab'||(e.key==='Enter'||e.key===' ')&&e.target instanceof HTMLButtonElement)return
    e.preventDefault()
    const k=e.key.toLowerCase(),step=e.shiftKey?.012:.048
    if(k.startsWith('arrow')){
      const dx=k==='arrowleft'?step:k==='arrowright'?-step:0
      const dy=k==='arrowup'?step:k==='arrowdown'?-step:0
      this.lens.move(centre,{x:.5+dx/aspect(),y:.5+dy},aspect())
      this.dirty=true
    }else{
      if(e.repeat&&['enter','g','0'].includes(k))return
      const actions:Record<string,string>={enter:'save',g:'grid',q:'left',e:'right','0':'reset','+':'in','=':'in','-':'out'}
      this.action(actions[k])
    }
  }
  draw(force=false){
    const width=innerWidth*devicePixelRatio,height=innerHeight*devicePixelRatio
    const r=this.r
    if(!force&&!this.dirty&&r.canvas.width===Math.round(width)&&r.canvas.height===Math.round(height))return
    this.dirty=false
    // The packets, positions, light, time and suit poses are the last flight
    // frame. Reproject at native resolution, without advancing any simulation.
    r.quality=1
    r.resize(width,height,1)
    r.frame.cam=this.lens.build(aspect())
    r.render(true)
    const {zoom,widest,closest}=this.lens
    put(this.info,Number(zoom.toFixed(2))+'×')
    this.button('out').disabled=zoom<=widest
    this.button('in').disabled=zoom>=closest
  }
  private note(text:string){
    put(this.status,text)
    this.hint.hidden=!!text
    clearTimeout(this.clearStatus)
    if(text)this.clearStatus=window.setTimeout(()=>this.note(''),3000)
  }
  private save(){
    if(this.submit.disabled)return
    this.submit.disabled=true
    this.note('Preparing PNG…')
    const failed=()=>{this.submit.disabled=false;this.note('Couldn’t save this photo. Try again.')}
    try{
      // Read the current WebGPU texture in this very task, before the
      // browser presents it. The controls and grid are DOM siblings.
      this.draw(true)
      const c=this.r.canvas,width=c.width,height=c.height
      c.toBlob(blob=>{
        if(!blob){failed();return}
        const url=URL.createObjectURL(blob)
        const link=document.createElement('a')
        link.href=url
        link.download=this.name+'-'+String(++this.count).padStart(2,'0')+'.png'
        link.click()
        window.setTimeout(()=>URL.revokeObjectURL(url),30000)
        this.submit.disabled=false
        if(this.root.isConnected)this.note('PNG downloaded · '+width+' × '+height)
      },'image/png')
    }catch{failed()}
  }
  dispose(){
    clearTimeout(this.clearStatus)
    document.body.classList.remove('photo-open')
    this.r.frame.cam=this.lens.original
    this.r.frame.syncOutside()
    this.r.quality=this.previousQuality
    this.root.remove()
  }
}
