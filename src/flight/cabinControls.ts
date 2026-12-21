import * as desk from '../../models/console.mjs'
import {isKey,type Key} from '../agc/dsky.ts'

export type ControlKind='switch'|'motor'|'guard'|'wheel'|'key'|'fixed'
export interface CabinControl{
  id:string
  name:string
  panel:number
  x:number
  y:number
  kind:ControlKind
  positions:string[]
  initial:string
  detail:string
  topic:string
  key?:Key
}
type Switch=typeof desk.switches[number]
const live=new Map<Switch,CabinControl>()
const instruments:CabinControl[]=[]
const indicator=(panel:number,x:number,y:number,id:string,name:string,positions:string,initial:string,detail:string,kind:ControlKind='switch')=>{
  const [u,v]=desk.place(panel,x,y)
  const fit=desk.switches.find(s=>s.panel===panel&&s.x===u&&s.y===v)
  if(!fit)throw Error('Unplaced control '+name)
  // The same switch can have a different use during launch and a burn.
  const topic=id==='lv-sps-ind'?'meters':id==='ems-mode'?'sps-controls':fit.topic
  const item:CabinControl={id:'cm.p'+panel+'.'+id,name,panel,x:u,y:v,positions:positions.split('|'),initial,kind,detail,topic}
  live.set(fit,item)
  instruments.push(item)
  return item.id
}

// Apollo Operations Handbook, controls and displays, MDC-1 and MDC-3.
// Printed legends in console-layout.json fix each item's position. A
// guard locks the thrust toggle down. START is momentary on all motors.
function motor(u:number,axis:string,n:number){
  const primary=n===1?'primary':'backup'
  return indicator(1,u,1193,'sps-gimbal-motors.'+axis.toLowerCase()+n,'SPS GIMBAL MOTORS · '+axis+' '+n,
    'START|ON|OFF','OFF','Start the '+primary+' '+axis.toLowerCase()+' motor. The switch springs back to centre.','motor')
}
function drive(u:number,axis:string){
  return indicator(1,u,1259,'tvc-gimbal-drive.'+axis.toLowerCase(),'TVC GMBL DRIVE · '+axis,'1|AUTO|2','AUTO',
    'Let the drive engage its backup motor if the primary fails.')
}
function thrust(u:number,bus:string){
  return indicator(1,u,1117,'delta-v-thrust.'+bus.toLowerCase(),'ΔV THRUST · '+bus,'NORMAL|OFF','OFF',
    'Supply power to the engine start circuit and injector valves on bank '+bus+'.','guard')
}
function bmag(u:number,axis:string){
  return indicator(1,u,1084,'bmag-mode.'+axis.toLowerCase(),'BMAG MODE · '+axis,'RATE 2|ATT 1 / RATE 2|RATE 1','RATE 2',
    'Use the first gyro for attitude and the second for rate.')
}
function direct(u:number,n:number){
  return indicator(1,u,1015,'rot-contr-pwr.direct'+n,'ROT CONTR PWR · DIRECT '+n,'MNA / MNB|OFF|MN'+(n===1?'A':'B'),'OFF',
    'Feed the direct rotation controller from both main buses.')
}
function helium(u:number,n:number){
  return indicator(3,u,1036,'sps-he-valves.'+n,'SPS He VALVES · '+n,'AUTO|OFF|ON','AUTO',
    'Let the engine control the helium supply that pressurises the propellant tanks.')
}
function wheel(u:number,axis:string){
  const [x,y]=desk.place(1,u,1107)
  const id='cm.p1.sps-trim.'+axis.toLowerCase()
  instruments.push({id,x,y,name:'SPS GIMBAL · '+axis+' TRIM',panel:1,kind:'wheel',topic:'thrust-control',
    positions:Array.from({length:81},(_,i)=>trimLabel(40-i)),initial:trimLabel(0),
    detail:'Set the '+axis.toLowerCase()+' offset for the manual steering check in tenths of a degree.'})
  return id
}
export const trimLabel=(tenths:number)=>(tenths<0?'−':'+')+(Math.abs(tenths)/10).toFixed(1)+'°'
export const cm={
  indicator:indicator(1,1242,1259,'lv-sps-ind','LV/SPS IND','SII/SIVB|GPI','GPI','GPI shows nozzle pitch and yaw. SII/SIVB reads the launch vehicle, already gone.'),
  pitch:drive(1276,'PITCH'),yaw:drive(1310,'YAW'),
  pitch1:motor(1251,'PITCH',1),yaw1:motor(1321,'YAW',1),
  pitch2:motor(1286,'PITCH',2),yaw2:motor(1365,'YAW',2),
  trimP:wheel(1385,'PITCH'),trimY:wheel(1451,'YAW'),
  rollGyro:bmag(973,'ROLL'),pitchGyro:bmag(1014,'PITCH'),yawGyro:bmag(1057,'YAW'),
  bankA:thrust(1223,'A'),bankB:thrust(1296,'B'),he1:helium(184,1),he2:helium(218,2),
  direct1:direct(1054,1),direct2:direct(1106,2),
  rot2:indicator(1,1007,1015,'rot-contr-pwr.normal2','ROT CONTR PWR · NORMAL 2','AC/DC|OFF|AC','OFF','Power the second rotation controller.'),
  trans:indicator(1,1232,930,'trans-contr-pwr','TRANS CONTR PWR','ON|OFF','OFF','Supply power to the translation controller.'),
  sc:indicator(1,1178,1015,'sc-cont','SC CONT','CMC|SCS','CMC','Select the guidance computer to steer the spacecraft.'),
  limit:indicator(1,1129,930,'limit-cycle','LIMIT CYCLE','ON|OFF','ON','Disable the stabilisation limit cycle before firing.'),
  scale:indicator(1,1085,856,'fdai-scale','FDAI SCALE','5/1|5/5|50/15','5/5','With 50/15 the ball shows up to 50° roll error and 15° pitch or yaw error. The rate limits are 50° and 10° per second.'),
  ems:indicator(1,1342,592,'ems-mode','EMS MODE','NORMAL|STBY|BACKUP / VHF RNG','STBY','NORMAL counts down from 2910.8 ft/s. STBY holds the reading. The lower position is for entry backup or ranging.')
}
export const keyId=(key:Key)=>'cm.p2.dsky.'+({'−':'minus','+':'plus','KEY REL':'key-rel'}[key as string]??key.toLowerCase())
for(const [u,v,key] of desk.dskyKeys){
  if(!isKey(key))throw Error('Unknown DSKY key '+key)
  const [x,y]=desk.place(2,u,v)
  instruments.push({id:keyId(key),x,y,name:key,key,kind:'key',panel:2,positions:[],initial:'',topic:'agc',
    detail:key==='PRO'?'Accept the flashing request.':key==='ENTR'?'Send the entry to the computer.':'DSKY key · '+key})
}
export const interactive=instruments
export const fits=new Map<Switch,string>()
export const cabinControls=[...interactive]
for(const s of desk.switches){
  const active=live.get(s)
  const id=active?.id??'cm.p'+s.panel+'.'+(s.id??s.topic+'.'+Math.round(s.x)+'.'+Math.round(s.y))
  fits.set(s,id)
  if(!active)cabinControls.push({id,name:(s.above||s.below||s.topic).replaceAll('\n',' '),panel:s.panel,x:s.x,y:s.y,kind:'fixed',
    positions:[],initial:'',topic:s.topic,detail:'This control is outside the lunar orbit procedure.'})
}
export const controlById=new Map(cabinControls.map(v=>[v.id,v]))
export type Controls={
  position:Record<string,string>
  open:Record<string,boolean>
  motors:Record<string,boolean>
  releasedAt:Record<string,number>
  busTie:boolean
  servoPower:boolean
  controller:'locked'|'clockwise'|'neutral'|'armed'
}
export function newControls():Controls{
  const position:Controls['position']={}
  for(const v of interactive)if(v.kind!=='key')position[v.id]=v.initial
  return {position,open:{},motors:{},releasedAt:{},busTie:false,servoPower:false,controller:'locked'}
}
export function setControl(c:Controls,id:string,action:string,now:number){
  const item=controlById.get(id)
  if(!item||item.kind==='key'||item.kind==='fixed')return false
  if(item.kind==='guard'){
    if(action==='OPEN'||action==='CLOSE'){
      c.open[id]=action==='OPEN'
      if(!c.open[id])c.position[id]='OFF'
      return true
    }
    if(!c.open[id])return false
  }
  if(!item.positions.includes(action))return false
  if(item.kind==='motor'){
    if(action==='START'){
      c.motors[id]=c.busTie&&c.servoPower
      c.releasedAt[id]=now+.23
    }
    if(action==='OFF')c.motors[id]=false
    c.position[id]=action==='START'?'ON':action
  }else c.position[id]=action
  return true
}
export function motorReady(c:Controls,axis:'pitch'|'yaw'){
  const one=c.motors[axis==='pitch'?cm.pitch1:cm.yaw1]
  const two=c.motors[axis==='pitch'?cm.pitch2:cm.yaw2]
  const select=c.position[cm[axis]]
  return c.servoPower&&!!(select==='1'?one:select==='2'||c.controller==='clockwise'?two:one||two)
}
export function bankReady(c:Controls,bank:'A'|'B'){
  return c.position[bank==='A'?cm.bankA:cm.bankB]==='NORMAL'&&c.position[bank==='A'?cm.he1:cm.he2]!=='OFF'
}
