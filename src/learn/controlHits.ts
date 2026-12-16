import {Matrix4,Vector3} from 'three'
import type {Hit} from '../gpu/picker.ts'
import type {Frame} from '../gpu/geometry.ts'
import cm from '../../models/console-layout.json' with {type:'json'}
import lm from '../../models/lm-layout.json' with {type:'json'}

// A switch is a separate Sculta instance. Its own local coordinates only
// tell us where the finger landed on the knob. Recover its mounting point
// on the console that actually flew in this frame, even when Eagle rolls.
type Face={x:number,y:number,topic:string}
function centres(layout:(string|number)[][],labels:string[]){
  return layout.flatMap(([x,y,step,names],j)=>{
    const row=String(names).split('|'),keys=labels[j].split(' ')
    return row.map((_,i)=>({x:+x+(i+.5-row.length/2)*+step,y:+y,topic:keys[i]??keys[0]}))
  })
}
const cmKeys=centres(cm.switches,[
  'scs thrust-control launch-controls',
  'launch-controls launch-controls rcs-controls rcs-controls',
  'scs','scs scs scs thrust-control thrust-control thrust-control',
  'sps-controls sps-controls sps-controls launch-controls sps-controls',
  'gdc gdc rcs-controls cabin-lights annunciator',
  'agc imu imu sextant',
  'imu imu sextant sextant',
  'cabin-lights',
  'inverter inverter inverter scs scs rcs-controls',
  'sps-controls sps-controls cryogenics cryogenics cryogenics',
  'sps-controls',
  'glycol suit-loop suit-loop cabin-pressure suit-loop',
  'rcs-controls','rcs-controls','rcs-controls','rcs-controls',
  'glycol cryogenics cryogenics glycol glycol glycol suit-loop annunciator',
  'fuel-cell fuel-cell fuel-cell dc-bus dc-bus inverter inverter inverter',
  'dc-bus dc-bus dc-bus dc-bus dc-bus battery battery battery',
  'intercom intercom intercom vhf s-band vhf telemetry',
  'vhf vhf s-band s-band telemetry telemetry intercom',
  'cryogenics cryogenics cabin-water',
  'fuel-cell cryogenics cryogenics','fuel-cell'
])
const lmKeys=centres(lm.switches,[
  'ags lm-programs lm-tape lm-pointer fdai',
  'fdai fdai fdai lm-radar glycol',
  'imu fdai scs scs lm-programs',
  'thrust-control thrust-control thrust-control suit-loop cabin-water',
  'rcs-controls rcs-controls thrust-control thrust-control thrust-control thrust-control thrust-control',
  'cabin-pressure cabin-lights lm-power lm-power lm-power lm-power lm-power',
  'lm-tape scs thrust-control ags lm-programs',
  's-band vhf vhf s-band lm-power',
  'scs','intercom intercom intercom vhf',
  'lm-stick lm-stick thrust-control lm-stick lm-stick thrust-control',
  'suit-loop suit-loop cabin-pressure suit-loop glycol cabin-pressure'
])
const meters=['sps-controls','scs','rcs-controls','cabin-pressure','cryogenics','cryogenics','dc-bus','dc-bus']
const cmLamps=centres(cm.annunciators.map(([x,y,r])=>[x,+y+8,63,r]),[
  'launch-controls',
  'sps-controls thrust-control agc imu gdc glycol',
  'rcs-controls rcs-controls suit-loop cabin-pressure glycol cryogenics',
  'dc-bus dc-bus inverter inverter fuel-cell battery'
])
const lmLamps=centres(lm.alerts.map(([x,y,r])=>[x,+y-8,47,r]),[
  'annunciator imu agc ags rcs-controls rcs-controls',
  'lunar-contact lm-radar lm-radar thrust-control lm-alarm lm-radar',
  'annunciator lm-power dc-bus lm-power inverter glycol',
  'suit-loop glycol cabin-water suit-loop scrubber cabin-pressure'
])
function nearest(list:Face[],x:number,y:number,r:number){
  let key:string|undefined,min=r*r
  for(const p of list){
    const d=(x-p.x)**2+(y-p.y)**2
    if(d<min){key=p.topic;min=d}
  }
  return key
}
function cmMeter(x:number){
  const j=cm.meters.findIndex(([u,,w])=>Math.abs(x-Number(u))<=Number(w)/2+4)
  return meters[j]??'meters'
}
function commandPanel(x:number,y:number){
  if(Math.abs(x+337)<105&&Math.abs(y-92)<126)return 'dsky'
  if(Math.abs(y-274)<12)return x<-476?'launch-controls':x<-217?'agc':x<333?'scs':x<824?'dc-bus':'fuel-cell'
  if(y>=206&&y<248&&cm.fdai.some(([u])=>Math.abs(x-u)<116))return 'fdai'
  if(y>=302&&y<370)return nearest(cmLamps,x,y-13,38)??'annunciator'
  if(cm.fdai.some(([u,v])=>Math.hypot(x-u,y-v)<116))return 'fdai'
  if(cm.meters.some(([u,v,w])=>Math.abs(x-Number(u))<Number(w)/2+3&&Math.abs(y-Number(v))<72))return cmMeter(x)
  return nearest(cmKeys,x,y,35)??'cm-console'
}
function lunarPanel(x:number,y:number,z:number){
  const a=Math.abs(x)
  if(a<86&&Math.abs(y+450)<102)return 'dsky'
  if(a<72&&y>=-6&&z>lm.faceZ+.03)return 'sextant'
  // Alert legends are 3 mm above the centreline, their illuminated
  // bars 8 mm below it. Align to the former when picking the artwork.
  if(y>=84&&y<149)return nearest(lmLamps,x,y-11,28)??'annunciator'
  if(Math.abs(a-360)<28&&Math.abs(y+579)<30)return 'lunar-contact'
  if(x< -214&&x> -311&&Math.abs(y+117)<87)return x> -242?'thrust-control':'lm-tape'
  if(lm.fdai.some(([u,v])=>Math.hypot(x-u,y-v)<61))return 'fdai'
  if(a<117&&Math.abs(y+91)<61)return 'lm-pointer'
  if(y< -620&&z>-.24&&a>435)return x<0?'thrust-control':'intercom'
  if(y< -609&&z> -.41)return 'lm-stick'
  return nearest(lmKeys,x,y,32)??'lm-console'
}

const direct:Record<string,string>={
  harness:'harness',couch:'couch',armrests:'rcs-controls',coverLiner:'cabin-pressure',
  flightBall:'fdai',dskyDigit:'dsky',lmTape:'lm-tape',lmPointer:'lm-pointer',
  lpd:'lpd',lmStick:'lm-stick',lmLever:'lm-stick',lmThrottle:'lm-stick',
  lmGimbal:'lm-stick',lmCuff:'lm-stick',lmThrottleGlove:'lm-stick',lmStickGlove:'lm-stick',
  lmContact:'lunar-contact'
}
const dynamic=['toggle','selector','guard','meterNeedle','warningLight']
export function controlTopic(hit:Hit,frame:Frame):string|undefined{
  const key=direct[hit.id]
  if(key)return key
  const [x,y,z]=hit.local
  switch(hit.id){
    case 'instrumentPanel':return commandPanel(x*1000,y*1000)
    case 'consoleLM':return lunarPanel(x*1000,y*1000,z)
    case 'lmPanes':case 'lmFront':return x<0?'lpd':'lm-console'
    case 'cabinLM':
      if(Math.abs(x)>.72&&y>.11)return 'lm-power'
      if(Math.abs(x)<.426&&y<-.76&&z<-.4)return 'cabin-pressure'
      return 'lm-console'
    case 'cabinHull':
      if(Math.abs(x)<.311&&Math.abs(y-1.05)<.23&&z<-.76)return 'sextant'
      if(Math.abs(x)>.831&&y>1&&y<1.4&&z<-.1)return 'dc-bus'
      if(y>1.35&&z>.62&&Math.abs(x)>.43)return 'cabin-lights'
      return 'cm-console'
  }
  if(!dynamic.includes(hit.id)||hit.index<0||hit.index>=frame.count)return
  // Walk back to the first parent panel. Both cabin renderers submit
  // the panel before its children. Names beyond frame.count are stale.
  for(let j=hit.index-1;j>=0;j--){
    const id=frame.names[j]
    if(id!=='instrumentPanel'&&id!=='consoleLM')continue
    const inv=new Matrix4().fromArray(frame.instances,24*j).invert()
    const p=new Vector3().fromArray(frame.instances,24*hit.index+12).applyMatrix4(inv).multiplyScalar(1000)
    const eagle=id==='consoleLM'
    if(hit.id==='meterNeedle')return eagle?'thrust-control':cmMeter(p.x)
    if(hit.id==='warningLight')return nearest(eagle?lmLamps:cmLamps,p.x,p.y,19)??'annunciator'
    return nearest(eagle?lmKeys:cmKeys,p.x,p.y,23)??(eagle?'lm-console':'cm-console')
  }
}
