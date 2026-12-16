import type {Mission} from '../flight/mission.ts'
import {Euler} from 'three'
import {DEG,TAU,clamp,mix,smooth,smoother} from '../flight/math.ts'
import {lunarCoast} from '../flight/lunarGravity.ts'
import {MOON,EARTH,elements,coast} from '../flight/dynamics.ts'
import {approachAt,transit,projectPath,orbitMap,chartPoint,type Point} from '../flight/journey.ts'
import {GET,moonAt} from '../flight/transfer.ts'
import type {Renderer} from '../gpu/renderer.ts'
import {chartSky} from '../world/celestial.ts'
import type {World} from '../world/world.ts'
import {drawMarble,initialLens} from '../world/marble.ts'
import {app,put,duration,icon} from './kit.ts'
import './chart.css'

const km=(d:number)=>Math.round(Math.max(0,d)*.001).toLocaleString('en-US')+' km'
const layout=`
<svg width="100%" height="100%" fill="none">
  <defs>
    <pattern id="plot-grid" width="54" height="54" patternUnits="userSpaceOnUse">
      <path stroke="#abcbe4" stroke-opacity=".11" d="M54 0H0V54"/>
      <path stroke="#abcbe4" stroke-opacity=".2" d="M0 4V0H4"/>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#plot-grid)" class="chart-grid"/>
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
<div class="plot-caption"><span></span><b></b></div>`

/** Hardware-rendered globes with the same thin vector linework as the
 * docking reticle. Display diameters and orbital clearance are enlarged
 * for legibility. The trajectory itself comes from the flight integrator. */
export class FlightChart {
  private el?:HTMLElement
  private route:Point[]=[]
  private active=''
  private key=''
  private panX=0
  private panY=0
  private zoom=1
  private yaw=0
  private pitch=0
  private lens=initialLens()
  private prediction?:{source:object,time:number,theta:number}
  private exit(){
    this.active=''
    this.route=[]
    this.prediction=undefined
    this.key=''
    this.el?.remove()
    this.el=undefined
    app.classList.remove('charting','chart-order','earth-portrait')
  }
  reset(){this.exit()}
  draw(m:Mission,r:Renderer,w:World){
    const s=m.s
    const orbit=m.rate||m.hard?undefined:orbitMap(s)
    const approach=s.phase==='outward'&&s.time>=approachAt
    const travel=m.travelling&&!approach?transit(s,0,m.fast):undefined
    const kind=travel?.portrait!==undefined?'portrait':travel?.departure!==undefined?'departure':travel?s.phase:orbit!=null?'orbit':''
    if(!kind){
      if(this.active){r.transition(.83);this.exit()}
      return false
    }
    const f=r.frame
    if(this.active!==kind||!this.el?.isConnected){
      const returning=this.active==='portrait'&&kind==='outward'
      const saved=this.route
      this.exit()
      r.transition(kind==='departure'?1.42:returning||kind==='portrait'?1.04:.78)
      this.active=kind
      this.el=document.createElement('div')
      if(kind==='departure'){
        this.el.className='departure-pass'
        this.el.setAttribute('aria-hidden','true')
      }else if(kind==='portrait'){
        app.classList.add('earth-portrait')
        this.yaw=w.yaw;this.pitch=w.pitch
        this.el.className='earth-pass'
        this.el.innerHTML='<button class="btn" data-do="marble:11" title="Explore the globe and compare the original photograph (B)">'+icon('Earth',18)+'<span>Earth from Columbia<small>17 July 1969</small></span>'+icon('ChevronRight',16)+'</button>'
      }else{
        this.el.setAttribute('aria-hidden','true')
        this.el.className='flight-chart'
        this.el.innerHTML=layout
      }
      app.prepend(this.el)
      app.classList.add('charting')
      this.panX=w.panX;this.panY=w.panY;this.zoom=w.zoom
      if(kind!=='orbit'&&kind!=='departure')this.route=(returning||kind==='portrait')&&saved.length?saved:m.trajectory()
    }
    if(kind==='departure')return false
    app.classList.toggle('chart-order',kind==='orbit'&&!s.order&&!s.leg)
    const el=this.el
    const node=(q:string)=>el.querySelector(q) as HTMLElement
    const width=Math.max(1,r.canvas.clientWidth),height=Math.max(1,r.canvas.clientHeight)
    const small=width<550||height<488
    const outbound=kind==='outward'
    const moving=!matchMedia('(prefers-reduced-motion: reduce)').matches
    if(travel?.portrait!==undefined){
      const lens=this.lens
      lens.rotation.setFromEuler(new Euler(w.pitch-this.pitch,w.yaw-this.yaw,0,'YXZ'))
      lens.zoom=clamp(this.zoom/w.zoom,.52,3)
      lens.x=(this.panX-w.panX)*height/width
      lens.y=w.panY-this.panY
      drawMarble(f,width/height,11,lens,{s,u:moving?travel.portrait:1})
      return true
    }
    const center=orbit!=null?(small?.49:.444):small&&height>520?.53:.502
    const midX=width*.5-height*(w.panX-this.panX),midY=height*center+height*(w.panY-this.panY)
    const extra=clamp(this.zoom/w.zoom,.5,3)
    // Use a narrow lens for a nearly orthographic chart. Position on
    // the celestial sphere by inverting the sky shader's projection.
    const lens=9
    const focal=height*.5/Math.tan(lens*DEG*.5)
    f.cam.fov=lens;f.cam.eye.set(0,0,0);f.cam.target.set(0,0,-1)
    f.cam.build(width/height)
    f.mode=7;f.air=0;f.menu=false;f.altitude=4e8
    f.earthSize=f.moonSize=0
    f.latitude=0;f.longitude=0
    const tilt=.865*smooth(1.08,2.14,height/width)
    chartSky(f,s,tilt,orbit!=null)
    function globe(earth:boolean,x:number,y:number,rad:number){
      const b=earth?f.earth:f.moon
      b.set(x-width*.5,height*.5-y,-focal)
      const size=clamp(rad/b.length(),0,.998)
      b.normalize()
      if(earth)f.earthSize=size
      else f.moonSize=size
      const rim=node(earth?'.earth-rim':'.moon-rim')
      rim.setAttribute('cx',String(x));rim.setAttribute('cy',String(y))
      rim.setAttribute('r',String(rad))
      const label=node(earth?'.epos':'.mpos')
      label.hidden=false
      // On the homeward arc the plotted path leaves below the Moon.
      // Place its label on the clear side, including on portrait screens.
      const over=!earth&&!outbound
      const edge=y+(over?-1:1)*(rad+(small?13:19))
      label.style.transform='translate('+x+'px,'+edge+'px) translate(-50%,'+(over?'-100%':'0')+')'
    }
    const planned=node('.planned'),flown=node('.travelled'),pointer=node('.pointer'),burn=node('.burn')
    const caption=node('.plot-caption span'),value=node('.plot-caption b')
    let ax=0,ay=0,opacity=1
    if(orbit!=null){
      const a=s.orbit.theta
      const radial=Math.min(width*.385,height*(small?.289:.306))*extra
      const zoom=moving?Math.exp((1-orbit)*1.24):1
      const R=radial*zoom
      const c=Math.cos(a),k=Math.sin(a)
      const conic=elements(MOON,s.orbit)
      const p=(s.orbit.v*s.orbit.r)**2/MOON.mu
      const peri=a-Math.atan2(s.orbit.u*s.orbit.v*s.orbit.r/MOON.mu,p/s.orbit.r-1)
      const distance=(q:number)=>p/(1+conic.ecc*Math.cos(q-peri))
      const radius=(q:number)=>R*(1+2.4*(distance(q)/conic.a-1))
      const x=midX-c*radius(a)*(1-1/zoom),y=midY-k*radius(a)*(1-1/zoom)
      ax=x+c*radius(a);ay=y+k*radius(a)
      globe(false,x,y,R*.672)
      node('.epos').hidden=true
      node('.mpos').hidden=true
      // Coasting leaves the next ignition at the same point. Compute
      // it once per orbit segment, including a seek or restored flight.
      if(this.prediction?.source!==s||this.prediction.time!==s.target){
        const target={...s.orbit}
        if(s.phase==='orbit')lunarCoast(target,s.time,s.target)
        else coast(target,MOON,s.target-s.time)
        this.prediction={source:s,time:s.target,theta:target.theta}
      }
      const marker=this.prediction.theta
      burn.style.display=''
      burn.setAttribute('transform','translate('+(x+Math.cos(marker)*radius(marker))+' '+(y+Math.sin(marker)*radius(marker))+')')
      const make=(count:number,step:number,from:number)=>{
        let d=''
        for(let i=0;i<=count;i++){
          const q=from+i*step,L=radius(q)
          d+=(i?'L':'M')+(x+Math.cos(q)*L).toFixed(2)+' '+(y+Math.sin(q)*L).toFixed(2)
        }
        return d
      }
      const tag=width+'/'+height+'/'+extra+'/'+x+'/'+y+'/'+s.leg+'/'+Math.floor(s.time/120)
      if(this.key!==tag){planned.setAttribute('d',make(180,TAU/180,0));this.key=tag}
      // Locate both crossings of the physical shadow cylinder on the
      // conic. Only then enlarge the displayed orbital clearance.
      const night=Math.atan2(f.sun.y,-f.sun.x)
      const edge=(side:number)=>{
        let lo=0,hi=TAU/4
        for(let i=0;i<14;i++){
          const mid=(lo+hi)/2,q=night+side*mid
          const dot=f.sun.x*Math.cos(q)-f.sun.y*Math.sin(q)
          if(distance(q)*Math.sqrt(Math.max(0,1-dot*dot))<MOON.radius)lo=mid
          else hi=mid
        }
        return night+side*lo
      }
      const start=edge(-1),finish=edge(1)
      node('.umbra').setAttribute('d',make(54,(finish-start)/54,start))
      flown.setAttribute('d',make(56,TAU/156,a-TAU*56/156))
      const rev=Math.floor((a+167.88371*DEG)/TAU)+1
      const event=s.phase==='link'?'Eagle release':s.phase==='tei'?'Return burn':''
      put(caption,event?event+' in '+duration(m.pending):'Lunar revolution '+String(rev).padStart(2,'0'))
      put(value,km(s.orbit.r-MOON.radius)+' altitude')
      opacity=smooth(0,.32,orbit)
    }else{
      const q=travel!.position
      const k=Math.min(smoother(0,.255,q),smoother(1,.753,q))
      const focus=moving?1-k:0
      const zoom=Math.exp(2.48*focus)
      // On a portrait device rotate the entire projection together.
      // This uses the tall dimension without stretching the actual arc.
      const u=Math.cos(tilt),v=Math.sin(tilt)
      const span=Math.min(width*(small?.70:.703)/u,height*1.68)*extra*zoom
      const earthRadius=mix(.078,.041,focus),moonRadius=mix(.036,.026,focus)
      const margin=Math.max(.006,7/span)
      const project=(p:Point)=>chartPoint(p,earthRadius+margin,moonRadius+margin)
      const ship=project(projectPath(s.path!,s.time))
      // Zoom about the marker in screen space. Interpolating the
      // camera centre first can put both planets outside the viewport.
      const hold=1-(1-focus)/zoom
      const centre=(outbound?.088:-.068)*(1-smooth(.25,.75,tilt))
      const dx=mix(.5,ship.x,hold),dy=mix(centre,ship.y,hold)
      const x=midX-span*(u*dx-v*dy),y=midY+span*(v*dx+u*dy)
      const X=(p:Point)=>x+span*(u*p.x-v*p.y),Y=(p:Point)=>y-span*(v*p.x+u*p.y)
      ax=X(ship);ay=Y(ship)
      globe(true,x,y,span*earthRadius)
      globe(false,x+u*span,y-v*span,span*moonRadius)
      const fix=outbound?GET.outboundFix:GET.inboundFix
      const lines=this.route.map(project)
      const coord=(p:Point)=>X(p).toFixed(2)+' '+Y(p).toFixed(2)
      const tag=x+'/'+y+'/'+span
      if(this.key!==tag){
        planned.setAttribute('d','M'+lines.map(coord).join('L'))
        const pulse=lines.find(p=>p.time>=fix)
        burn.style.display=!pulse||lines[0].time>=fix?'none':''
        if(pulse)burn.setAttribute('transform','translate('+coord(pulse)+')')
        this.key=tag
      }
      let done=''
      for(const p of lines){
        if(p.time>=s.time)break
        done+=coord(p)+'L'
      }
      flown.setAttribute('d','M'+done+coord(ship))
      const moon=moonAt(s.time)
      const remaining=outbound?Math.hypot(s.path!.x-moon.x,s.path!.y-moon.y,s.path!.z-moon.z)-MOON.radius:s.orbit.r-EARTH.radius
      put(caption,s.leg?'Course corrected · '+s.mcc.toFixed(1)+' m/s':'Midcourse correction armed')
      put(value,km(remaining)+' to '+(outbound?'the Moon':'Earth'))
      opacity=smooth(.014,.133,Math.min(q,1-q))
      node('.epos').style.opacity=node('.mpos').style.opacity=''+smooth(.4,.92,k)
    }
    pointer.setAttribute('transform','translate('+ax+' '+ay+')')
    el.style.opacity=String(opacity)
    return true
  }
}
