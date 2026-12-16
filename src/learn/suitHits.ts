import {ports} from '../data/umbilicals.ts'
import type {Hit} from '../gpu/picker.ts'

const connectors:Record<keyof typeof ports,string>={
  electrical:'Communications connector',water:'Cooling water',emergency:'Emergency oxygen inlet',
  inlet:'Primary oxygen inlet',purge:'Purge valve',return:'Gas return'
}
const windows=[['Oxygen flow',.0705,.2659],['Suit pressure',.051,.2659],['Ventilation',.0315,.2659],
  ['Feedwater',.0705,.2461],['Carbon dioxide',.0315,.2461]] as const
type Topic=[string,string?]
// Measurements in the same local coordinates as the Sculta assemblies.
export function suitHit(h:Hit):Topic|undefined{
  const [x,y,z]=h.local
  if(h.id==='rcuNeedle')return ['oxygen-dial','Oxygen pointer']
  if(h.id==='rcu'){
    if(x<-.081&&y>.33)return ['portable-oxygen','Emergency oxygen actuator']
    if(z>.284&&y<.5&&y>.389&&Math.abs(x+.005)<.023)return ['film-magazine','Camera shoe']
    if(y>.49){
      if(x<-.03)return ['suit-radio','Radio mode selector']
      if(x<.022)return ['oxygen-dial','Primary oxygen']
      for(const [name,u,v] of windows)if(Math.abs(x-u)<.0083&&Math.abs(z-v)<.0078)return ['rcu',name+' flag']
      if(z<.251)return ['rcu','Ventilation fan']
    }
    if(y<.345&&x<.01)return ['suit-radio','Dual volume control']
    if(x>.029&&y<.371)return z>.241?['suit-radio','Push to talk']:['rcu','Cooling water pump']
    if(x<-.04&&z>.281&&y>.37&&y<.46)return ['rcu',h.variant?'Lunar module pilot':'Commander']
    return ['rcu']
  }
  if(h.id==='lifeSupport'){
    if(y>.723&&z<-.12)return y>.96?['suit-radio','Antenna']:['portable-oxygen']
    if(z>-.152&&y<.535)return ['suit-hoses']
  }
  if(h.id==='torso'&&z>.165&&y<.336&&y>.098&&Math.abs(x)<.15){
    let nearest=.049,label:string|undefined
    for(const key of Object.keys(connectors) as (keyof typeof ports)[]){
      const [u,v]=ports[key],delta=Math.hypot(x-u,y-v)
      if(delta<nearest){nearest=delta;label=connectors[key]}
    }
    if(label)return ['suit-hoses',label]
  }
}
