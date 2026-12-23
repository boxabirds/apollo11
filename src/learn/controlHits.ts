import {Matrix4,Vector3} from 'three'
import type {Hit} from '../gpu/picker.ts'
import type {Frame} from '../gpu/geometry.ts'
import * as desk from '../../models/console.mjs'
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
const lmLamps=centres(lm.alerts.map(([x,y,r])=>[x,+y-8,47,r]),[
  'annunciator imu agc ags rcs-controls rcs-controls',
  'lunar-contact lm-radar lm-radar thrust-control lm-alarm annunciator',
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
// Columbia's face in mm, from the same table that draws it. Instruments with an
// edge come first. A switch, its two legends and its moving lever share one topic.
const within=({x,y,w,h}:{x:number,y:number,w:number,h:number},u:number,v:number,edge=2)=>
  Math.abs(u-x)<=w/2+edge&&Math.abs(v-y)<=h/2+edge
const ballRadius=92,dskySize={w:177,h:206},legendReach=14,switchReach=21
const counters:Record<keyof typeof desk.readouts,string>={mission:'cm-console',event:'launch-controls',deltaV:'sps-controls',oxid:'sps-controls',fuel:'sps-controls'}
function commandPanel(x:number,y:number){
  if(within({...desk.dsky,...dskySize},x,y))return 'dsky'
  if(desk.fdai.some(p=>Math.hypot(x-p.x,y-p.y)<ballRadius))return 'fdai'
  const lamp=desk.lamps.find(p=>within(p,x,y,1))
  if(lamp)return lamp.topic
  for(const [id,box] of Object.entries(desk.readouts))if(within(box,x,y))return counters[id as keyof typeof counters]
  const tape=desk.tapes.find(p=>within(p,x,y))
  if(tape)return tape.topic
  const round=[...desk.dials,...desk.knobs].find(p=>Math.hypot(x-p.x,y-p.y)<p.r+2)
  if(round)return round.topic
  const key=desk.switches.find(p=>Math.abs(x-p.x)<=legendReach&&y<=p.top+4&&y>=p.bottom-4)
  return key?.topic??nearest([...desk.poles,...desk.wheels,...desk.switches],x,y,switchReach)??'cm-console'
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
  harness:'harness',strapPiece:'harness',strapAdjuster:'harness',strapRelease:'harness',couch:'couch',headrestPad:'couch',armrests:'rcs-controls',coverLiner:'cabin-pressure',
  flightBall:'fdai',dskyDigit:'dsky',lmTape:'lm-tape',lmPointer:'lm-pointer',
  lpd:'lpd',lmStick:'lm-stick',lmLever:'lm-stick',lmThrottle:'lm-stick',
  lmGimbal:'lm-stick',lmCuff:'lm-stick',lmThrottleGlove:'lm-stick',lmStickGlove:'lm-stick',
  lmContact:'lunar-contact'
}
const dynamic=['toggle','selector','guard','meterNeedle','warningLight','cmToggle','cmCentre','cmCover','cmStripedCover','cmKnob','cmNeedle','cmPointer','lens']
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
    if(id==='instrumentPanel')return commandPanel(p.x,p.y)
    if(hit.id==='meterNeedle')return 'thrust-control'
    if(hit.id==='lens')return 'dsky' // Eagle's only lenses are the lamps of its computer
    if(hit.id==='warningLight')return nearest(lmLamps,p.x,p.y,19)??'annunciator'
    return nearest(lmKeys,p.x,p.y,23)??'lm-console'
  }
}
