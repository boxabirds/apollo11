import {Quaternion} from 'three'
import {earthPhotos,type EarthPhoto} from '../data/earthPhotos.ts'
import {clamp} from '../flight/math.ts'
import {baseUrl,V} from '../gpu/geometry.ts'
import type {Renderer} from '../gpu/renderer.ts'
import {drawMarble,initialLens} from '../world/marble.ts'
import {overlay,icon,prefs,tool,type Icon} from './kit.ts'
import './marble.css'

type Point={x:number,y:number}
const control=(id:string,name:Icon,label:string)=>
  '<button data-mb="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(name,19)+'</button>'

export class EarthGallery{
  private id:EarthPhoto
  private lens=initialLens()
  private scan=false
  private root:HTMLElement
  private img:HTMLImageElement
  private points=new Map<number,Point>()
  private moved=0
  private idle=0
  private archived={x:0,y:0,zoom:1}
  constructor(private r:Renderer,id:EarthPhoto){
    this.id=id
    overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="earth-title" class="marble" tabindex="-1">
      <div class="earth-negative" hidden><img draggable="false" alt=""></div>
      <header><div aria-live="polite"><div class="earth-date"></div><h2 id="earth-title"></h2></div>
        <div class="earth-switch" role="group" aria-label="Photograph">
          <button data-mb="11">Apollo 11</button><button data-mb="17">Apollo 17</button>
        </div>
        ${tool('close','Return (Esc)','X',21)}
      </header>
      <footer>
        <div class="earth-credit"><a target="_blank" rel="noopener"></a><span></span></div>
        <div class="earth-switch" role="group" aria-label="Display">
          <button data-mb="globe">${icon('Earth',17)}3D globe</button>
          <button data-mb="scan">${icon('Camera',17)}NASA scan</button>
        </div>
        <div class="earth-actions">${control('out','ZoomOut','Zoom out (−)')}${control('in','ZoomIn','Zoom in (+)')}${control('reset','RotateCcw','Restore framing (0)')}</div>
      </footer>
    </section>`
    this.root=overlay.querySelector('.marble')!
    this.img=this.root.querySelector('img')!
    this.update()
    this.interact()
    this.root.focus({preventScroll:true})
  }
  private update(){
    const p=earthPhotos[this.id],root=this.root
    this.r.loadPortrait(this.id)
    root.querySelector('.earth-date')!.textContent='Apollo '+this.id+'  /  '+p.date
    root.querySelector('h2')!.textContent=p.title
    const link=root.querySelector('a')!
    link.href='https://images.nasa.gov/details/'+p.id.toLowerCase()
    link.textContent='NASA · '+p.id+' ↗'
    link.title=p.detail
    const view=root.querySelector('.earth-credit span')!
    view.textContent=this.scan?'Full film scan · Drag to pan':'Drag to rotate · Pinch or scroll to zoom'
    if(this.scan){
      this.img.alt=p.title+'. '+p.detail
      if(this.img.getAttribute('src')!==baseUrl+p.src)this.img.src=baseUrl+p.src
    }
    this.img.parentElement!.hidden=!this.scan
    for(const b of root.querySelectorAll<HTMLElement>('.earth-switch button')){
      const key=b.dataset.mb!
      b.setAttribute('aria-pressed',String(key===String(this.id)||key===(this.scan?'scan':'globe')))
    }
    this.wake()
  }
  private wake(){
    this.idle=performance.now()+5100
    this.root.classList.remove('quiet')
  }
  private pan(dx:number,dy:number){
    const l=this.scan?this.archived:this.lens
    const cap=Math.max(.45,l.zoom*.42)
    l.x=clamp(l.x+dx/innerWidth,-cap,cap)
    l.y=clamp(l.y+dy/innerHeight,-cap,cap)
  }
  private zoom(ratio:number){
    const l=this.scan?this.archived:this.lens
    const scale=clamp(l.zoom*ratio,this.scan?.75:.57,this.scan?12:8)/l.zoom
    l.zoom*=scale
    l.x*=Math.min(1,scale)
    l.y*=Math.min(1,scale)
  }
  private rotate(dx:number,dy:number){
    if(this.scan)return this.pan(dx,dy)
    const angle=4.25*prefs.sensitivity/(Math.min(innerWidth,innerHeight)*this.lens.zoom)
    const axis=V(-dy,-dx,0)
    const rotation=new Quaternion().setFromAxisAngle(axis.clone().normalize(),angle*axis.length())
    this.lens.rotation.multiply(rotation).normalize()
  }
  private select(which:string){
    this.wake()
    if(which==='in'||which==='out')return this.zoom(which==='in'?1.28:1/1.28)
    if(which==='11'||which==='17'){
      if(this.id===+which)return
      if(!this.scan)this.r.transition(.72)
      this.id=which==='11'?11:17
    }else if(which==='globe'||which==='scan'){
      this.scan=which==='scan'
      this.update()
      return
    }
    this.lens=initialLens()
    this.archived={x:0,y:0,zoom:1}
    this.update()
  }
  private interact(){
    const root=this.root,points=this.points
    root.addEventListener('click',e=>{
      const action=(e.target as HTMLElement).closest<HTMLElement>('[data-mb]')
      if(action)this.select(action.dataset.mb!)
    })
    root.addEventListener('pointerdown',e=>{
      if((e.target as HTMLElement).closest('button,a')||e.button===2)return
      root.setPointerCapture(e.pointerId)
      this.moved=points.size?5:0
      points.set(e.pointerId,{x:e.clientX,y:e.clientY})
      root.classList.add('moving')
    })
    root.addEventListener('pointermove',e=>{
      const p=points.get(e.pointerId)
      if(!p){
        if(e.pointerType==='mouse'&&(e.movementX||e.movementY))this.wake()
        return
      }
      const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y
      this.moved+=Math.hypot(dx,dy)
      const other=points.size>1?[...points.values()].find(v=>v!==p):undefined
      if(other){
        this.zoom(Math.hypot(x-other.x,y-other.y)/Math.max(4,Math.hypot(p.x-other.x,p.y-other.y)))
        this.pan(dx*.5,dy*.5)
      }else if(e.shiftKey||e.buttons===4)this.pan(dx,dy)
      else this.rotate(dx,dy)
      p.x=x;p.y=y
      if(this.moved>=4)this.wake()
    })
    root.addEventListener('pointerup',e=>{
      if(!points.has(e.pointerId))return
      if(this.moved<4){
        if(root.classList.contains('quiet'))this.wake()
        else root.classList.add('quiet')
      }
    })
    root.addEventListener('lostpointercapture',e=>{
      points.delete(e.pointerId)
      if(!points.size)root.classList.remove('moving')
    })
    root.addEventListener('wheel',e=>{
      e.preventDefault()
      this.wake()
      this.zoom(Math.exp(-e.deltaY*(e.deltaMode?.03:.0013)))
    },{passive:false})
    root.addEventListener('focusin',()=>this.wake())
    root.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return
      this.wake()
      const key=e.key
      const dx=key==='ArrowLeft'?-45:key==='ArrowRight'?45:0
      const dy=key==='ArrowUp'?-45:key==='ArrowDown'?45:0
      if(dx||dy){
        if(e.shiftKey)this.pan(dx,dy)
        else this.rotate(dx,dy)
      }else if(key==='+'||key==='=')this.select('in')
      else if(key==='-')this.select('out')
      else if(key==='0')this.select('reset')
      else return
      e.preventDefault()
    })
  }
  draw(aspect:number){
    if(performance.now()>this.idle&&!this.points.size&&!this.root.querySelector(':focus-visible'))this.root.classList.add('quiet')
    if(this.scan){
      const a=this.archived
      this.img.style.transform='translate('+a.x*100+'vw,'+a.y*100+'vh) scale('+a.zoom+')'
    }
    drawMarble(this.r.frame,aspect,this.id,this.lens)
  }
}
