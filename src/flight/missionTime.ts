// NASA SP-4029, Apollo 11 timeline. Ground elapsed time is relative to
// range zero. The hold-downs and umbilical released 0.30 and 0.63 s later.
// https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm
const epoch=Date.UTC(1969,6,16,13,32,0)
export const firstTime=-9300,lastTime=703575 // through CM uprighting
// Mass of lunar samples returned, kg. NASA SP-4029 mission summary.
export const recordSampleMass=21.55
export const hatchClose=-(2*3600+7*60+11) // launch director recording index

const pad=(n:number,w=2)=>String(n).padStart(w,'0')
export const millis=(t:number)=>Math.round(t*1000)/1000

/** Hours are elapsed, continuous across day boundaries. Round once so
 * e.g. a fractional second never formats as a spurious :60. */
export function signedGET(time:number,precise=true){
  const t=precise?millis(time):Math.floor(time+.00001)
  const whole=Math.floor(Math.abs(t)),fraction=Math.round(Math.abs(t)*1000)%1000
  return (t<0?'T−':'T+')+pad(Math.floor(whole/3600),3)+':'+pad(Math.floor(whole/60)%60)+':'+pad(whole%60)+
    (fraction?'.'+pad(fraction,3).replace(/0+$/,''):'')
}

export function readGET(raw:string):number|null{
  const value=raw.trim().replace(/^[Tt]\s*/,'').replace(/^([+−-])\s*/,'$1')
  // The compact form lets a phone user enter GET without a colon key.
  const match=/^([+−-]?)(\d{1,3})(:?)([0-5]\d)\3([0-5]\d)([.,]\d{1,3})?$/.exec(value)
  if(!match)return null
  const [,sign,h,,m,s,f]=match
  const t=millis((+h*3600+ +m*60+ +s+Number(f?.replace(',','.')||0))*(sign&&sign!=='+'?-1:1))
  return t>=firstTime&&t<=lastTime?t||0:null
}

export function missionUTC(time:number){
  const iso=new Date(epoch+Math.round(time*1000)).toISOString()
  const clock=iso.slice(11,-1).replace(/0{1,3}$/,'').replace(/\.$/,'')
  return iso.slice(8,10)+' Jul 1969 · '+clock+' UTC'
}

export type Landmark={time:number,name:string,model?:boolean,end?:number}
const at=(get:string,name:string,model?:boolean):Landmark=>({time:readGET(get)!,name,model})
// An event that lasts, such as a television broadcast, names the time
// only until it ends.
const span=(get:string,end:string,name:string):Landmark=>({...at(get,name),end:readGET(end)!})
// Keep the published instants independent of the integrator. The UI
// identifies estimated gameplay markers and reports the actual simulated
// phase at the selected time, including differences from the record.
export const landmarks:Landmark[]=[
  at('-002:35:00','Crew ingress',true),
  at('-002:07:11','First hatch closure'),
  at('-000:00:10','Final countdown',true),
  at('-000:00:08.9','Engine start command'),
  at('000:00:00','Range zero'),
  at('000:00:00.63','Liftoff'),
  at('000:01:23','Maximum dynamic pressure'),
  at('000:02:42.3','First stage separation'),
  at('000:03:17.9','Escape tower jettison'),
  at('000:09:09','Second stage separation'),
  at('000:11:49.33','Earth orbit insertion'),
  at('002:44:16.2','S-IVB restart'),
  at('002:50:13.03','Translunar injection'),
  at('003:17:04.6','Columbia separation burn'),
  at('003:24:03.7','Docking with Eagle'),
  at('004:17:03','Eagle extraction'),
  // SP-4029 gives the evasive burn and the S-IVB slingshot events. The stage is not drawn after it falls behind.
  at('004:40:01.72','Evasive burn'),
  at('005:03:07.6','S-IVB oxygen dump'),
  at('005:37:47.6','S-IVB slingshot burn'),
  // SP-4029 lists the transmissions to the minute: 010:32 to 010:48, recorded
  // at Goldstone and replayed to Houston at 011:26. Flight Journal 010:32:24 shows Earth.
  span('010:32:00','010:48:00','Television from Columbia: the Earth'),
  // Flight Journal 010:58:19, Collins: "PTC is started now". The slow roll that evens out the Sun's heating.
  at('010:58:19','Slow thermal roll begins'),
  at('026:44:58.64','Outbound correction'),
  // SP-4029 033:59 to 034:35. Flight Journal: the Earth from the left-hand
  // window, then the cabin and the crew.
  span('033:59:00','034:35:00','Television from Columbia: Earth and the cabin'),
  // Flight Journal 055:09:00 to 056:44:10 (SP-4029 ends it at 055:30), and 055:36:20 to 055:38:42 for the hatch.
  span('055:09:00','056:44:10','Television from Columbia and Eagle'),
  at('055:38:42','Entering Eagle'),
  // Flight Journal 071:34:00. The Sun is at the Moon's edge and the crew try for the corona.
  at('071:34:00','Corona photographs'),
  at('075:49:50.37','Lunar orbit insertion'),
  at('080:11:36.75','Circularization'),
  at('100:12:00','Eagle undocking'),
  at('101:36:14','Descent orbit insertion'),
  at('102:33:05.01','Powered descent'),
  at('102:41:32','Landing approach'),
  at('102:43:22','Final descent'),
  at('102:45:39.9','Lunar landing'),
  at('109:07:33','Hatch open'),
  at('109:16:34','Begin egress',true),
  at('109:19:16','Eagle porch'),
  at('109:21:09','Release MESA'),
  at('109:21:18','MESA deployed'),
  at('109:24:15','First step'),
  // The air-to-ground transcript times the transmission separately.
  at('109:24:23','One small step'),
  at('109:33:58','Contingency sample'),
  at('109:43:16','Second crew member on surface'),
  // SP-4029: plaque unveiled 109:52:19, read 109:52:40. The 109:51:35 row beside them is the television focus.
  at('109:52:19','Plaque unveiled'),
  at('109:52:40','Plaque read aloud'),
  at('110:03:20','Solar wind experiment'),
  at('110:09:43','Flag deployment'),
  // SP-4029: 110:16:02 is the end of the pilot's mobility test. The message from the White House began at 110:16:30.
  at('110:16:30','Call from the President'),
  at('110:20:06','Bulk sampling'),
  at('110:55:42','Seismometer deployment'),
  at('111:03:57','Laser reflector'),
  at('111:11:00','Documented samples'),
  at('111:35:51','Sample transfer complete'),
  at('111:39:13','Eagle hatch closure'),
  at('124:22:00.79','Lunar liftoff'),
  at('125:19:35','Coelliptic sequence'),
  at('126:17:49.6','Height adjustment'),
  at('127:03:51.8','Terminal phase'),
  at('128:03:00','Rendezvous docking'),
  at('130:09:31.2','Eagle jettison'),
  at('135:23:42.28','Transearth injection'),
  at('150:29:57.4','Return correction'),
  // Flight Journal 155:36:16 to 155:53:55, with food and the water gun shown.
  span('155:36:16','155:53:55','Television from Columbia: eating and drinking'),
  at('194:49:12.7','Service module separation'),
  at('195:03:05.7','Entry interface'),
  at('195:12:06.9','Drogue deployment'),
  at('195:12:57','Main parachutes',true),
  at('195:18:35','Splashdown'),
  at('195:26:15','Columbia upright'),
]

/** The event that names a moment: the last one before it, passing over
 * any broadcast that has already ended. */
export function eventAt(t:number){
  const i=landmarks.findLastIndex(e=>e.time<=t)
  const e=landmarks.slice(0,i+1).findLast(e=>e.end===undefined||t<e.end)
  return (e??landmarks[0]).name
}

// The progress bar gives each stretch between two events a width by the
// logarithm of its length. On a scale of hours the return to Earth would
// fill the last 0.2 % of the bar, and the launch and the landing nothing.
const shortest=30 // seconds, below which a stretch takes hardly any width
const widest=6 // so that a coast of three days is no wider than half an hour
const stops=[firstTime,...landmarks.map(e=>e.time).filter(t=>t>firstTime&&t<lastTime),lastTime]
const marks=[0]
for(let i=1;i<stops.length;i++)marks.push(marks[i-1]+Math.min(widest,Math.log2(1+(stops[i]-stops[i-1])/shortest)))
const whole=marks[marks.length-1]
const between=(x:number,from:number[],to:number[])=>{
  if(x<=from[0])return to[0]
  const i=from.findIndex(v=>v>=x)
  if(i<0)return to[to.length-1]
  return to[i-1]+(to[i]-to[i-1])*(x-from[i-1])/(from[i]-from[i-1])
}
/** Share of the progress bar at a mission time, from 0 to 1. */
export const progressAt=(t:number)=>between(t,stops,marks)/whole
export const timeAtProgress=(u:number)=>between(u*whole,marks,stops)
