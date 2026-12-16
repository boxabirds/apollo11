import {dustAngle,erosionColumns,erosionRadius,radialColumn,type Source} from '../flight/erosion.ts'
import {bins,solidDensity} from '../flight/regolith.ts'
import type {State} from '../flight/state.ts'

const row=(label:string,value:string,slug:string)=>({label,value,slug})
export const through=(tau:number)=>(Math.exp(-tau)*100).toFixed(1)+'%'

// Only evaluated when this page is opened. Use the original quadrature
// and sampled radii. GPU storage rounds each of these samples to binary16.
export function thickestRing(q:Source){
  let depth=0,radius=0
  for(let i=0;i<erosionColumns;i++){
    const r=(i+.5)*erosionRadius/erosionColumns
    const {tau}=radialColumn(q,r)
    if(tau>depth){depth=tau;radius=r}
  }
  if(!depth)return
  // The area per kg is different in each size class. Invert them one at
  // a time before summing. This is an areal density, no cell size assumed.
  let mass=0
  for(let i=0;i<bins.length;i++){
    const speeds=q.speeds.map((v,j)=>i===j?v:{...v,factor:0})
    const {tau}=radialColumn({...q,speeds},radius)
    mass+=tau*bins[i][0]*solidDensity/1.5e6
  }
  return {radius,depth,mass}
}

export function ejectaReadings(q:Source|undefined,s:State){
  const firing=s.phase==='final'&&s.telemetry.thrust>0
  const active=firing&&q&&q.off===0
  const mass=active?q.mass:0
  const rows=[
    row('Thrust',(firing?s.telemetry.thrust/1000:0).toFixed(2)+' kN','descent-engine'),
    row('Soil lifted',mass>0&&mass<.01?'< 0.01 kg/s':mass.toFixed(2)+' kg/s','regolith')
  ]
  if(!q)return rows
  if(active){
    const mean=q.speeds.reduce((v,b)=>v+b.v*b.fraction,0)/Math.cos(dustAngle)
    rows.push(row('Nozzle to soil',q.height.toFixed(2)+' m','descent-engine'),
      row('Mean launch speed',mean.toFixed(2)+' m/s','lunar-gravity'))
  }else rows.push(row('Since cutoff',q.off.toFixed(2)+' s','lunar-contact'))
  const ring=thickestRing(q)
  if(ring)rows.push(row('Densest ring',ring.radius.toFixed(2)+' m out','regolith'),
    row('Mass above ground',(ring.mass*1000).toFixed(2)+' g/m²','grain-size'),
    row('Light through ring',through(ring.depth),'plume'))
  return rows
}

export function eagleReadings(s:State,q?:Source){
  const e=s.telemetry
  const ascent=s.phase==='rise'
  const rows=[
    row('Thrust',(e.thrust/1000).toFixed(2)+' kN','burn'),
    row('Propellant flow',e.flow.toFixed(2)+' kg/s','propulsion'),
    row('Vehicle mass',e.mass.toFixed(1)+' kg','lander')
  ]
  if(!ascent&&s.phase!=='doi')rows.push(row('Throttle',(s.descent.throttle*100).toFixed(1)+'%','thrust-control'))
  if(s.phase==='final'&&q)rows.push(row('Soil lifted',q.mass.toFixed(2)+' kg/s','ejecta'))
  return rows
}
