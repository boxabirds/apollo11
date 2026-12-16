import {MOON_G} from '../flight/dynamics.ts'
import {DEG} from '../flight/math.ts'
import {inventory,type Soil} from '../flight/regolith.ts'
import type {Frame} from '../gpu/geometry.ts'
import type {Hit} from '../gpu/picker.ts'

/** Integrate the visible column at the paused pointer, in the same units
 * as regolith.wgsl. A sparse wisp leaves the object behind it selectable. */
export function opticalDepth(f:Frame,hit:Hit){
  const c=f.cam,eye=c.eye
  const slope=Math.tan(.5*c.fov*DEG)
  const view=c.forward.clone().addScaledVector(c.right,slope*(2*hit.u-1-c.shift)*c.aspect)
    .addScaledVector(c.up,slope*(1-2*hit.v)).normalize()
  const {x,y,z}=view
  const [a,b,d]=hit.position
  const far=hit.kind<0?Infinity:x*(a-eye.x)+y*(b-eye.y)+z*(d-eye.z)
  const p=f.grains
  let tau=0
  for(let k=0;k<8*f.grainCount;k+=8){
    const u=p[k]-eye.x,v=p[k+1]-eye.y,w=p[k+2]-eye.z
    const along=u*x+v*y+w*z,r=p[k+3]
    if(along+r<=c.near||along-r>=far)continue
    const chord=1-((u-x*along)**2+(v-y*along)**2+(w-z*along)**2)/(r*r)
    if(chord<=0)continue
    const span=Math.sqrt(chord)
    const lo=Math.max(-span,(c.near-along)/r),hi=Math.min(span,(far-along)/r)
    if(hi>lo)tau+=15/(8*Math.PI)*(hi-lo)*(chord-(hi*hi+hi*lo+lo*lo)/3)*p[k+4]/(r*r)
  }
  return tau
}

export function dustReadings(id:string,d:Soil){
  const row=(label:string,value:string,slug:string)=>({label,value,slug})
  const mg=(n:number)=>(Math.max(0,n)*1e6).toFixed(1)+' mg'
  const {suit,air,equipment}=inventory(d)
  if(id==='dust'){
    const rows=[row('In flight',mg(air),'grain-size'),row('Stuck to suits',mg(suit),'residue'),row('On equipment',mg(equipment),'residue')]
    if(d.last)rows.unshift(row('Last scuff',mg(d.last.mass),'overshoe'),row('Front speed',d.last.speed.toFixed(2)+' m/s','lunar-gravity'))
    return rows
  }
  const sum=(m:number[])=>m.reduce((a,b)=>a+b,0)
  return [row('Commander’s boots',mg(d.boot[0]+d.boot[1]),'overshoe'),row('Pilot’s boots',mg(d.boot[2]+d.boot[3]),'overshoe'),
    row('Legs',mg(sum(d.leg)),'suit'),row('Gloves',mg(sum(d.glove)),'glove'),
    row('Sampling tools',mg(sum(d.tools)),'contingency'),row('Eagle’s pads',mg(sum(d.pads)),'footpad')]
}

export function arc(speed:number,angle:number){
  const vx=speed*Math.cos(angle*DEG),vy=speed*Math.sin(angle*DEG)
  const seconds=2*vy/MOON_G
  return {seconds,range:vx*seconds,peak:vy*seconds/4}
}
export function trajectory(speed:number,angle:number){
  const {range,peak,seconds}=arc(speed,angle)
  // Keep horizontal and vertical scales equal. Small hops are easier
  // to compare with a boot sole of known length beside the range bar.
  const scale=Math.min(296/Math.max(.376,range),78/Math.max(.001,peak))
  const w=range*scale,h=peak*scale,base=.3302*scale
  const curve='M12 95 Q'+(12+w/2)+' '+(95-2*h)+' '+(12+w)+' 95'
  const distance=(n:number)=>n>=1?n.toFixed(2)+' m':(n*100).toFixed(n<.01?2:1)+' cm'
  return `<svg viewBox="0 0 320 137" aria-label="Grain flight over flat soil at lunar gravity" role="img">
    <path d="M12 95H308" stroke="#86a2b7" opacity=".5"/>
    <path d="M${12+w/2} 95v${-h}" stroke="#ff944f" stroke-dasharray="2 3"/>
    <path d="${curve}" stroke="var(--aqua)" stroke-width="2" fill="none"/>
    <circle cx="12" cy="95" r="3" fill="var(--aqua)"/>
    <circle cx="${12+w/2}" cy="${95-h}" r="3.3" fill="#ff944f"/>
    <circle cx="${12+w}" cy="95" r="3" fill="var(--aqua)"/>
    <path d="M12 106v8m0-4h${base}m0-4v8" stroke="#bdcee0" stroke-width="1.5"/>
    <text x="12" y="131" fill="#c4d4e4">One boot length · 33 cm</text>
  </svg><dl aria-live="polite"><div><dt>Flight</dt><dd>${seconds.toFixed(2)} s</dd></div><div><dt>Height</dt><dd>${distance(peak)}</dd></div><div><dt>Range</dt><dd>${distance(range)}</dd></div></dl>`
}
export function grainLab(speed=.9,angle=30){
  const v=Math.min(1.8,Math.max(.01,Math.round(speed*100)/100))
  return `<section class="grain-lab"><h3>Try a scuff</h3>
    <p>A single grain starts and lands at the same height. Drag either control to change its path.</p>
    <div class="grain-arc">${trajectory(v,angle)}</div>
    <label>Speed <output for="grain-speed">${v.toFixed(2)} m/s</output>
      <input id="grain-speed" type="range" min=".01" max="1.8" step=".01" value="${v}"></label>
    <label>Angle <output for="grain-angle">${angle}°</output>
      <input id="grain-angle" type="range" min="1" max="85" step="1" value="${angle}"></label>
  </section>`
}
