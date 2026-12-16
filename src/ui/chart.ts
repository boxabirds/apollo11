import type {Mission} from '../flight/mission.ts'
import {V,type Frame} from '../gpu/geometry.ts'
import {DEG,TAU,smooth} from '../flight/math.ts'
import {lunarCoast} from '../flight/lunarGravity.ts'
import {MOON,EARTH,elements,coast} from '../flight/dynamics.ts'
import {approachAt,transferReady,transit,orbitMap,type Point} from '../flight/journey.ts'
import {shadowStart} from '../flight/pace.ts'
import {GET} from '../flight/transfer.ts'
import type {Renderer} from '../gpu/renderer.ts'
import {lunarCamera,transferCamera,projection,leavePort,type Controls} from '../world/navigation.ts'
import {Handover} from '../world/cameraPath.ts'
import type {World} from '../world/world.ts'
import {app,put,duration,icon} from './kit.ts'
import './chart.css'

const km=(d:number)=>Math.round(Math.max(0,d)*.001).toLocaleString('en-US')+' km'
const layout=`
<svg width="100%" height="100%" fill="none">
  <g stroke="#99bad5" stroke-opacity=".34" stroke-width=".8">
    <circle class="earth-rim"/><circle class="moon-rim"/>
  </g>
  <g class="plot" stroke-linejoin="round">
    <path class="umbra" stroke="#5c97ce" stroke-opacity=".30" stroke-width="7.5" stroke-linecap="round"/>
    <path class="planned" stroke="#cce2f7" stroke-width="1.35" stroke-opacity=".68" stroke-dasharray="4 5"/>
    <path class="travelled" stroke="#ff884d" stroke-width="2.5" stroke-linecap="round"/>
    <circle class="burn" r="4.2" fill="#0a1322" stroke="#deeafd" stroke-width="1.75"/>
  </g>
  <g class="pointer">
    <circle r="13" stroke="#ffad74" stroke-width="1.1" fill="#e05a163b"/>
    <circle r="5" fill="#fff" stroke="#ff742b" stroke-width="3"/>
  </g>
</svg>
<div class="epos">Earth</div><div class="mpos">Moon</div>
<div class="plot-caption"><span></span><b></b><i>Not to scale</i></div>`

type Lens=Controls&{mode:number}
const lens=({mode,yaw,pitch,zoom,panX,panY}:World):Lens=>({mode,yaw,pitch,zoom,panX,panY})
type Pixel={x:number,y:number,r:number}
const coord=(p:Pixel)=>p.x.toFixed(2)+' '+p.y.toFixed(2)
function path(points:(Pixel|undefined)[]){
  let data='',start=true
  for(const p of points){
    if(!p){start=true;continue}
    data+=(start?'M':'L')+coord(p)
    start=false
  }
  return data
}

// A pull-back this far along is already away from the ship.
const underway=.04

// Only the labels and vector linework use the overlay. The planets,
// spacecraft, light and camera all remain in the WebGPU flight scene.
export class FlightChart {
  private el?:HTMLElement
  private route:Point[]=[]
  private active=''
  private input?:Controls
  private leaving?:number
  private handover=new Handover()
  private clock=0
  private aboard=false
  private fast=false
  private prediction?:{source:object,time:number,theta:number}
  private share=1
  // The ship is seen from outside until the camera has come back to it.
  // Choosing the cockpit also replaces the look angles. Hold the ones the
  // outside view had, so that the camera doesn't swing as it comes back.
  private outside:Lens={mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0}
  private track(w:World,draw:()=>void){
    const chosen=lens(w)
    if(chosen.mode!==2)this.outside=chosen
    Object.assign(w,this.outside)
    try{draw()}finally{Object.assign(w,chosen)}
  }
  private caption?:HTMLElement
  private exit(){
    this.active=''
    this.caption?.remove()
    this.caption=undefined
    this.el?.remove()
    this.el=undefined
    app.classList.remove('charting','chart-order','earth-portrait')
  }
  reset(){
    this.exit()
    this.route=[]
    this.prediction=undefined
    this.input=this.leaving=undefined
  }
  after(f:Frame){
    if(this.leaving!=null)leavePort(f,this.leaving)
  }
  draw(m:Mission,r:Renderer,w:World,elapsed=0){
    const s=m.s,f=r.frame
    const dt=f.clock-this.clock
    this.clock=f.clock
    const revolution=orbitMap(s)
    // The crossing is back at the ship for the Moon's shadow, and stays with it.
    const shadow=m.travelling&&s.phase==='outward'&&s.time>=shadowStart&&transit(s,0,m.fast).eclipse
    const approach=shadow||s.phase==='outward'&&s.time>=approachAt
    const wide=!!this.active&&this.active!=='departure'
    const automatic=m.travelling&&!approach
    if(automatic)this.fast=m.fast
    // The map follows the clock of the flight, whatever its speed, so it
    // is still there to leave from after the crossing has been stopped.
    const leavingMap=wide&&this.active!=='orbit'&&!approach&&transferReady(s)
    let travel=automatic||leavingMap?transit(s,0,this.fast):undefined
    if(!automatic&&travel?.departure!=null)travel=undefined
    const wantsOrbit=!m.rate&&!m.hard&&revolution!=null
    const orbit=wantsOrbit||this.active==='orbit'?revolution:undefined
    this.leaving=travel?.departure
    // Finish going through the window before pulling away from the ship.
    const aboard=w.mode===2
    const exiting=!wide&&this.active!=='departure'&&(this.aboard||w.windows.progress!=null)
    this.aboard=aboard
    const wanted=!aboard&&(automatic||wantsOrbit)
    const kind=travel?.departure!=null?'departure':!wide&&(aboard||exiting)?'':travel?.lookBack!=null?'portrait':travel?s.phase:orbit!=null?'orbit':''
    if(!kind){
      if(this.active)this.reset()
      return false
    }
    if(kind!=='departure'){
      if(!wide)this.handover.join(this.active!=='departure'&&(travel?travel.lookBack!=null||travel.pull>underway:orbit!>underway))
      const share=this.handover.advance(wanted,dt)
      if(!wanted&&!share){
        // Show the window move its starting point outside the ship.
        this.reset()
        if(!aboard)return false
        this.track(w,()=>{
          w.draw(f,s,r.canvas.clientWidth/Math.max(1,r.canvas.clientHeight),elapsed,m.speedFactor)
          w.frameCamera(f,s)
        })
        return true
      }
      this.share=share
    }
    if(this.active!==kind||!this.el?.isConnected){
      this.exit()
      this.active=kind
      this.el=document.createElement('div')
      if(kind==='departure'){
        this.el.className='departure-pass'
        this.el.setAttribute('aria-hidden','true')
      }else if(kind==='portrait'){
        app.classList.add('earth-portrait')
        this.el.className='earth-pass'
        this.el.innerHTML='<button class="btn" data-do="marble:11" title="Explore the globe and compare the original photograph (B)">'+icon('Earth',18)+'<span>Earth from Columbia<small>17 July 1969</small></span>'+icon('ChevronRight',16)+'</button>'
      }else{
        this.el.setAttribute('aria-hidden','true')
        this.el.className='flight-chart'
        this.el.innerHTML=layout
        this.caption=this.el.querySelector<HTMLElement>('.plot-caption')!
        document.querySelector('.stack')?.append(this.caption)
      }
      app.prepend(this.el)
      app.classList.add('charting')
      if(kind!=='departure'){
        w.windows.reset()
        this.input??={yaw:w.yaw,pitch:w.pitch,panX:w.panX,panY:w.panY,zoom:w.zoom}
        if(travel&&!this.route.length)this.route=m.trajectory()
      }
    }
    if(kind==='departure')return false
    const width=Math.max(1,r.canvas.clientWidth),height=Math.max(1,r.canvas.clientHeight)
    w.windows.bypass=true
    try{
      this.track(w,()=>{
        w.draw(f,s,width/height,elapsed,m.speedFactor)
        w.frameCamera(f,s)
      })
    }finally{w.windows.bypass=false}
    const share=this.share,base=this.input!,view=this.outside
    const controls={yaw:view.yaw-base.yaw,pitch:view.pitch-base.pitch,panX:view.panX-base.panX,panY:view.panY-base.panY,zoom:view.zoom/base.zoom}
    const transfer=travel?transferCamera(f,s,travel,controls,share,this.handover):undefined
    const lunar=orbit!=null?lunarCamera(f,s,orbit*share,controls):undefined
    if(kind==='portrait')return true
    app.classList.toggle('chart-order',kind==='orbit'&&!s.order&&!s.leg)
    const el=this.el
    const node=(q:string)=>el.querySelector(q) as HTMLElement
    const project=projection(f.cam,width,height)
    const small=width<550||height<488
    const marker=(which:string,p?:Pixel)=>{
      const svg=node(which)
      svg.style.display=p?'':'none'
      if(p)svg.setAttribute('transform','translate('+coord(p)+')')
    }
    const ship=project(V())
    marker('.pointer',ship)
    const detail=(travel?Math.min(smooth(.52,.82,travel.pull),smooth(.43,.13,travel.arrive)):smooth(.82,.98,orbit!))*smooth(.82,.98,share)
    const visible=smooth(140,3400,f.cam.eye.length())
    node('.pointer').style.opacity=String(visible)
    node('.plot').style.opacity=String(detail)
    const note=this.caption!,caption=note.querySelector('span')!,value=note.querySelector('b')!
    note.style.opacity=String(detail)
    note.hidden=!detail
    const label=(earth:boolean,p?:Pixel)=>{
      const rim=node(earth?'.earth-rim':'.moon-rim')
      const text=node(earth?'.epos':'.mpos')
      const show=!!p&&p.r<Math.min(width,height)/6&&detail>0
      text.hidden=!show
      rim.style.display=show?'':'none'
      if(!show||!p)return
      const radius=Math.max(9,p.r+6)
      rim.setAttribute('cx',String(p.x));rim.setAttribute('cy',String(p.y))
      rim.setAttribute('r',String(radius))
      const over=!earth&&s.phase==='inward'||p.y>height*.73
      const edge=p.y+(over?-1:1)*(radius+(small?10:13))
      text.style.transform='translate('+p.x+'px,'+edge+'px) translate(-50%,'+(over?'-100%':'0')+')'
      text.style.opacity=rim.style.opacity=String(detail)
    }
    if(lunar){
      label(true);label(false)
      if(!detail)return true
      const a=s.orbit.theta,conic=elements(MOON,s.orbit)
      const p=(s.orbit.v*s.orbit.r)**2/MOON.mu
      const peri=a-Math.atan2(s.orbit.u*s.orbit.v*s.orbit.r/MOON.mu,p/s.orbit.r-1)
      const distance=(q:number)=>p/(1+conic.ecc*Math.cos(q-peri))
      const xy=(q:number)=>project(lunar.point(q,distance(q)))
      if(this.prediction?.source!==s||this.prediction.time!==s.target){
        const target={...s.orbit}
        if(s.phase==='orbit')lunarCoast(target,s.time,s.target)
        else coast(target,MOON,s.target-s.time)
        this.prediction={source:s,time:s.target,theta:target.theta}
      }
      marker('.burn',xy(this.prediction.theta))
      const curve=(n:number,from:number,span:number)=>path(Array.from({length:n+1},(_,i)=>xy(from+i*span/n)))
      node('.planned').setAttribute('d',curve(180,0,TAU))
      // Sun in the spacecraft tangent frame. Solve for both crossings
      // of the actual shadow cylinder on the osculating ellipse.
      const night=a+Math.atan2(-f.sun.x,-f.sun.y)
      const edge=(side:number)=>{
        let lo=0,hi=TAU/4
        for(let i=0;i<14;i++){
          const mid=(lo+hi)/2,q=night+side*mid
          const dot=f.sun.x*Math.sin(q-a)+f.sun.y*Math.cos(q-a)
          if(distance(q)*Math.sqrt(Math.max(0,1-dot*dot))<MOON.radius)lo=mid
          else hi=mid
        }
        return night+side*lo
      }
      const start=edge(-1)
      node('.umbra').setAttribute('d',curve(54,start,edge(1)-start))
      const trail=TAU*56/156
      node('.travelled').setAttribute('d',curve(56,a-trail,trail))
      const rev=Math.floor((a+167.88371*DEG)/TAU)+1
      const event=s.phase==='link'?'Eagle release':s.phase==='tei'?'Return burn':''
      put(caption,event?event+' in '+duration(m.pending):'Lunar revolution '+String(rev).padStart(2,'0'))
      put(value,km(s.orbit.r-MOON.radius)+' altitude')
    }else if(transfer){
      const {b,axes}=transfer,outbound=s.phase==='outward'
      label(true,project(b.earth,EARTH.radius));label(false,project(b.moon,MOON.radius))
      if(!detail)return true
      const fix=outbound?GET.outboundFix:GET.inboundFix
      const lines=this.route.map(p=>project(axes.point(p)))
      const impulse=this.route.findIndex(p=>p.time>=fix)
      marker('.burn',impulse>0?lines[impulse]:undefined)
      node('.planned').setAttribute('d',path(lines))
      const end=this.route.findIndex(p=>p.time>=s.time)
      node('.travelled').setAttribute('d',path([...lines.slice(0,end<0?lines.length:end),ship]))
      const remaining=outbound?b.moon.length()-MOON.radius:b.earth.length()-EARTH.radius
      put(caption,s.leg?'Course corrected · '+s.mcc.toFixed(1)+' m/s':'Midcourse correction armed')
      put(value,km(remaining)+' to '+(outbound?'the Moon':'Earth'))
    }
    return true
  }
}
