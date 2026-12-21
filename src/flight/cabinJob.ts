// Apollo 11 CSM Operations Checklist F5-3 through F5-6. See the Flight
// Journal times and handbook notes in docs/audit/guidance-computer.md.
import {advanceComputer,key,readDisplay} from '../agc/computer.ts'
import type {Key} from '../agc/dsky.ts'
import {type Orbit} from './dynamics.ts'
import {type Burn} from './guidance.ts'
import {GET} from './transfer.ts'
import {cm,keyId,controlById,motorReady,bankReady,newControls,setControl,trimLabel,type Controls} from './cabinControls.ts'
import {engineOn,insertion,steering,type Insertion} from './loiComputer.ts'

export type CabinMode='medium'|'hard'
export type Stage='program'|'prepare'|'align'|'test'|'stroke'|'enable'|'count'|'monitor'|'authorise'|'ready'|'burn'|'secure'|'residuals'|'orbitCheck'|'confirmOrbit'|'idle'|'done'
export interface CabinJob {
  level:CabinMode
  control:Controls
  flight:Insertion
  stage:Stage
  since:number
  line:number
  cursor:number
  crew:boolean
  pilotSteps:number
  crewSteps:number
  errors:number
  demonstrated?:boolean
  acceptedByCrew?:boolean
  wrongEntry?:boolean
  entryAt?:number
  message:string
  messageAt:number
  handover:string
  nextCrew:number
  crewStep:string
  crewAt:number
  cutoff:number
  trimChecked:boolean
  pitchChecked:boolean
  yawChecked:boolean
  remaining:string[]
  heights?:[number,number]
  acceptedAt?:number
  startOrbit:Orbit
  burn:Burn
  mass:number
}
export const lead=(level:CabinMode)=>level==='medium'?215:510
const p40:Key[]=['VERB','3','7','ENTR','4','0','ENTR']
const v82:Key[]=['VERB','8','2','ENTR']
const idle:Key[]=['0','0','ENTR']
type Line={id:string,to:string,why:string,at:number}
const line=(id:string,to:string,why:string,at:number):Line=>({id,to,why,at})
const drive='Check AUTO so a backup drive can take over.'
const start='Hold START to energise the motor. It returns to centre.'
const gyro='Keep attitude and rate on independent gyro channels.'
const off='Remove power from the motor now that the engine is off.'
const secure='Remove the enable signal and check that the thrust light is out.'
const power='Supply both rotation circuits in case one bus fails.'
const helium='Check that helium can pressurise the propellant tanks automatically.'
const before:Line[]=[
  line(cm.pitch,'AUTO',drive,-484),line(cm.yaw,'AUTO',drive,-482),
  line(cm.trans,'ON','Supply the translation controller for the backup steering test.',-450),
  line(cm.rot2,'AC','Supply the second rotation controller from AC for the check.',-443),
  line(cm.pitch1,'START',start,-309),line(cm.yaw1,'START',start,-307),
  line(cm.pitch2,'START',start,-281),line(cm.yaw2,'START',start,-279),
  line(cm.trimP,trimLabel(10),'Set pitch trim on the backup steering channel.',-266),
  line(cm.trimY,trimLabel(-2),'Set yaw trim and observe the manual offset.',-264),
  line(cm.rot2,'AC/DC','Restore both supplies after the manual steering check.',-242),
  line(cm.sc,'CMC','Check that the computer can steer the engine.',-236),
  line(cm.rollGyro,'ATT 1 / RATE 2',gyro,-228),
  line(cm.pitchGyro,'ATT 1 / RATE 2',gyro,-226),
  line(cm.yawGyro,'ATT 1 / RATE 2',gyro,-224),
  line(cm.indicator,'GPI','Check the two dual scales display gimbal position for the stroke test.',-222)
]
const enable:Line[]=[
  line(cm.direct1,'MNA / MNB',power,-182),line(cm.direct2,'MNA / MNB',power,-180),
  line(cm.he1,'AUTO',helium,-174),line(cm.he2,'AUTO',helium,-172),
  line(cm.limit,'OFF','End limit cycling for powered flight.',-170),
  line(cm.scale,'50/15','Use the wide error and rate scales during thrusting.',-167),
  line(cm.bankA,'NORMAL','Enable the first bank of injector valves for ignition.',-120)
]
const monitor=[line(cm.ems,'NORMAL','The blank countdown is expected. Start the independent entry monitor to measure velocity change.',-35)]
const second=[line(cm.bankB,'NORMAL','Bring in the backup bank after ignition.',4)]
const after:Line[]=[
  line(cm.bankA,'OFF',secure,1),line(cm.bankB,'OFF',secure,2),
  line(cm.pitch1,'OFF',off,5),line(cm.yaw1,'OFF',off,6),
  line(cm.pitch2,'OFF',off,7),line(cm.yaw2,'OFF',off,8)
]
const reset:Line[]=[
  line(cm.direct1,'OFF','Isolate direct rotation power after thrusting.',14),
  line(cm.direct2,'OFF','Isolate the second direct rotation supply.',15)
]
function lines(stage:Stage){
  switch(stage){
    case 'prepare':return before
    case 'enable':return enable
    case 'monitor':return monitor
    case 'burn':return second
    case 'secure':return after
    case 'residuals':return reset
    default:return []
  }
}
export const currentLine=(job:CabinJob):Line|undefined=>lines(job.stage)[job.line]
export const computerKey=(job:CabinJob):Key|undefined=>{
  if(job.level==='hard'&&job.wrongEntry){
    if(readDisplay(job.flight.computer).lights.includes('OPR ERR'))return 'RSET'
    if(job.stage==='program'||job.stage==='orbitCheck')return 'VERB'
  }
  switch(job.stage){
    case 'program':return p40[job.cursor]
    case 'align':return 'ENTR'
    case 'test':case 'authorise':return 'PRO'
    case 'secure':case 'residuals':return currentLine(job)?undefined:'PRO'
    case 'orbitCheck':return v82[job.cursor]
    case 'confirmOrbit':return 'PRO'
    case 'idle':return idle[job.cursor]
  }
}
export function targetControl(job:CabinJob){
  const k=computerKey(job)
  return k?keyId(k):currentLine(job)?.id
}
export const needsPlayer=(job:CabinJob)=>!job.crew&&job.stage!=='done'&&
  (job.level==='hard'||job.stage==='test'||job.stage==='authorise')
export function targetAction(job:CabinJob){
  const item=currentLine(job)
  if(!item)return computerKey(job)
  if(controlById.get(item.id)?.kind==='guard'&&!job.control.open[item.id])return 'OPEN'
  return item.to
}
function go(job:CabinJob,stage:Stage,t:number){
  if(['program','align','test','authorise','secure','residuals','orbitCheck','confirmOrbit','idle'].includes(job.stage)){
    if(job.acceptedByCrew)job.crewSteps++;else job.pilotSteps++
  }
  job.stage=stage;job.line=job.cursor=0;job.since=t
  job.nextCrew=t+.45
  job.handover=stage
  job.acceptedAt=job.entryAt=job.wrongEntry=undefined
  job.message=''
}
export function say(job:CabinJob,t:number,text:string){
  if(!job.crew&&(job.message!==text||t-job.messageAt>1))job.errors++
  job.message=text;job.messageAt=t
  return false
}
function crew(job:CabinJob,t:number,what:string){
  job.crewStep=what;job.crewAt=t
}
function supplies(job:CabinJob,t:number){
  job.control.busTie=true
  crew(job,t,'Crew · Main bus tie connected')
}
function servoCheck(job:CabinJob,t:number){
  job.control.servoPower=true
  job.control.controller='neutral'
  crew(job,t,'Crew · TVC servo power 1 and 2 on')
}
export function cabinJob(level:CabinMode,at:Orbit,burn:Burn,mass:number):CabinJob{
  const t=GET.loi-lead(level),medium=level==='medium'
  const job:CabinJob={level,control:newControls(),flight:insertion(at,burn,mass,t,medium),
    stage:medium?'test':'program',since:t,line:0,cursor:0,crew:false,pilotSteps:0,crewSteps:0,errors:0,message:'',messageAt:0,handover:'start',
    nextCrew:t+.5,crewStep:'',crewAt:0,cutoff:0,trimChecked:false,pitchChecked:false,yawChecked:false,
    remaining:[],startOrbit:{...at},burn,mass}
  if(medium){
    supplies(job,t)
    servoCheck(job,t)
    for(const task of before)setControl(job.control,task.id,task.to,GET.loi+task.at)
    job.trimChecked=true
    crew(job,t,'Crew · Engine and computer ready')
  }
  return job
}

function readyForPress(j:CabinJob){
  const r=j.flight.computer.core.relays
  return !!(j.flight.computer.core.channels[0o11]&32)&&
    (j.stage==='test'?r[10]===30*32+21&&r[9]===25*32+30:
      j.stage==='authorise'?r[10]===31*32+31&&r[9]===15*32+21:true)
}
function check(c:Controls,id:string,to:string){
  return to==='START'?!!c.motors[id]:c.position[id]===to
}
export function operate(j:CabinJob,id:string,to:string,t:number,byCrew=false){
  const item=controlById.get(id),c=j.control,next=currentLine(j)
  if(!item||item.kind==='fixed')return say(j,t,item?.detail??'Unknown control.')
  if(item.key)return operateKey(j,item.key,t,byCrew)
  if(!byCrew&&(j.crew||j.level!=='hard'))return say(j,t,'The crew handles this switch.')
  if(!setControl(c,id,to,t))return say(j,t,item.kind==='guard'?'Lift the guard first.':'Check the switch position.')
  j.message=''
  if(!next||next.id!==id)return say(j,t,item.name+' · '+to+'. Check the current line.')
  if(to==='OPEN')return true
  if(!check(c,id,next.to))return say(j,t,next.to==='START'?'The motor needs servo power and START.':next.why)
  if(byCrew)crew(j,t,'Crew · '+item.name+' '+to)
  if(byCrew)j.crewSteps++;else j.pilotSteps++
  j.line++
  j.nextCrew=t+.6
  if(j.stage==='prepare'){
    if(id===cm.yaw&&(!j.crew||t>=GET.loi-462)){
      if(!c.busTie)supplies(j,t)
      servoCheck(j,t)
    }
    if(id===cm.yaw1){c.controller='clockwise';crew(j,t,'Crew · Checking backup steering')}
    if(id===cm.trimY){c.controller='neutral';j.trimChecked=true;crew(j,t,'Crew · Controller neutral. Check the zero reading.')}
    if(j.line===before.length)go(j,'align',t)
  }else if(j.stage==='enable'&&j.line===enable.length||j.stage==='monitor')go(j,'count',t)
  else if(j.stage==='secure'&&j.line===after.length){
    c.servoPower=c.busTie=false
    crew(j,t,'Crew · Servo power off. Main bus tie disconnected.')
  }
  return true
}
export function operateKey(j:CabinJob,k:Key,t:number,byCrew=false){
  if(!byCrew&&!needsPlayer(j))return say(j,t,j.crew?'The crew has control.':'Wait for the computer’s next request.')
  if(j.stage==='authorise'&&t>=GET.loi)return false
  if(k==='PRO'&&['ready','stroke','burn'].includes(j.stage))return false
  const expected=computerKey(j),computer=j.flight.computer
  if(j.level==='medium'&&k!==expected)return say(j,t,'Use PRO to accept the flashing request.')
  if(j.stage==='test'&&k==='PRO'&&j.control.position[cm.indicator]!=='GPI'){
    return say(j,t,'Set LV/SPS IND to GPI to see both gimbals.')
  }
  if((j.stage==='test'||j.stage==='authorise'&&j.handover!=='request')&&k==='PRO'&&!readyForPress(j)){
    return say(j,t,j.stage==='test'?'Wait for 50 25 and the test code 00204.':'Wait for flashing 99 40.')
  }
  if(k==='PRO'&&(j.stage==='secure'||j.stage==='residuals')){
    const p=readDisplay(computer),noun=j.stage==='secure'?'40':'85'
    if(currentLine(j))return say(j,t,'Finish the switch checks before accepting the display.')
    if(!p.flash||p.verb!=='16'||p.noun!==noun)return say(j,t,'Wait for flashing 16 '+noun+'.')
  }
  if(k==='PRO'&&j.acceptedAt!==undefined&&t-j.acceptedAt<1)return false
  if(k==='ENTR'&&j.entryAt!==undefined&&t-j.entryAt<.25)return false
  if(!key(computer,k))return say(j,t,'Let the computer finish the previous entry.')
  if(k==='PRO')j.acceptedAt=t
  j.acceptedByCrew=byCrew
  if(byCrew)crew(j,t,'Crew · '+k)
  j.nextCrew=t+.4
  j.message=''
  if(j.stage==='program'||j.stage==='orbitCheck'||j.stage==='idle'){
    if(k==='VERB'&&j.stage!=='idle'){
      j.wrongEntry=false
      j.cursor=1
    }else if(k==='RSET'||k==='CLR'){
      j.wrongEntry=false
      j.cursor=0
    }else if(k===expected)j.cursor++
    else{
      j.wrongEntry=true
      j.cursor=0
    }
    if(!computerKey(j))j.entryAt=t
    else j.entryAt=undefined
  }else if(k!==expected&&k!=='RSET'&&k!=='KEY REL'){
    j.wrongEntry=true
  }else if(k==='RSET')j.wrongEntry=false
  return true
}
function automatic(j:CabinJob,t:number){
  if(needsPlayer(j)||t<j.nextCrew)return
  const line=currentLine(j)
  if(line){
    const due=(j.cutoff||GET.loi)+line.at
    if(t>=due||j.crew&&j.stage==='enable'&&t>GET.loi-65){
      operate(j,line.id,targetAction(j)!,t,true)
    }
    return
  }
  const k=computerKey(j)
  if(!k)return
  if(j.stage==='authorise'&&t<GET.loi-3.6||j.stage==='test'&&t<GET.loi-208)return
  if(j.stage==='confirmOrbit'&&t-j.since<4)return
  if(j.stage==='secure'||j.stage==='residuals'){
    const p=readDisplay(j.flight.computer)
    if(!p.flash||p.verb!=='16'||p.noun!==(j.stage==='secure'?'40':'85'))return
  }
  operateKey(j,k,t,true)
}
// The checklist follows the computer response. A keystroke alone
// never advances a computer line or authorises the engine.
export function tickCabin(j:CabinJob,t:number,dt:number){
  const f=j.flight,c=f.computer,stage=j.stage
  if(!j.control.busTie&&!j.cutoff&&t>=GET.loi-491)supplies(j,t)
  if(!j.control.servoPower&&!j.cutoff&&t>=GET.loi-462)servoCheck(j,t)
  if(!j.cutoff&&t>=GET.loi-114&&j.control.controller!=='armed'){
    j.control.controller='armed'
    crew(j,t,'Crew · Hand controllers armed')
  }
  if(stage==='count'&&t>=GET.loi-35&&j.control.position[cm.ems]!=='NORMAL'){
    go(j,'monitor',t)
  }
  if(!j.cutoff&&stage!=='burn')steering(f,dt)
  if(j.cutoff)advanceComputer(c,dt)
  if(stage==='stroke'){
    if(Math.abs(f.pitch)>1.7&&motorReady(j.control,'pitch'))j.pitchChecked=true
    if(Math.abs(f.yaw)>1.7&&motorReady(j.control,'yaw'))j.yawChecked=true
  }
  if(j.stage==='count'&&t>=GET.loi-12)go(j,'authorise',t)
  if(stage==='program'||stage==='align'||stage==='test'||stage==='stroke'||stage==='authorise'||j.cutoff&&stage!=='done'){
    const p=readDisplay(c)
    if(stage==='program'&&p.program==='40'&&p.flash&&p.verb==='50'&&p.noun==='18')go(j,'prepare',t)
    if(stage==='align'&&p.flash&&p.verb==='50'&&p.noun==='25'&&p.registers[0].trim()==='00204')go(j,'test',t)
    if(stage==='test'&&j.acceptedAt!==undefined&&!p.flash&&t-j.since>.05)go(j,'stroke',t)
    if(stage==='stroke'&&p.verb==='06'&&p.noun==='40'&&j.pitchChecked&&j.yawChecked)go(j,'enable',t)
    if(stage==='authorise'&&p.verb==='99'&&p.noun==='40'&&p.flash)j.handover='request'
    // The one-second display refresh briefly drops FLASH even when
    // the request is outstanding. Require a key and a settled response.
    if(stage==='authorise'&&j.acceptedAt!==undefined&&j.handover==='request'&&!p.flash&&
      (t-j.acceptedAt>.12||engineOn(c)))go(j,'ready',t)
    if(stage==='secure'&&!currentLine(j)&&p.flash&&p.verb==='16'&&p.noun==='85'&&
      p.registers.every(v=>/^[+−]\d{5}$/.test(v))){
      j.remaining=[...p.registers]
      go(j,'residuals',t)
    }
    if(stage==='residuals'&&!currentLine(j)&&p.flash&&p.verb==='37')go(j,'orbitCheck',t)
    if(stage==='orbitCheck'&&p.flash&&p.verb==='16'&&p.noun==='44'&&p.registers.slice(0,2).every(v=>/^[+−]\d{5}$/.test(v))){
      const height=(i:number)=>Number(p.registers[i].replace('−','-'))/10
      j.heights=[height(0),height(1)]
      go(j,'confirmOrbit',t)
    }
    if(stage==='confirmOrbit'&&p.flash&&p.verb==='37')go(j,'idle',t)
    if(stage==='idle'&&p.program==='00')go(j,'done',t)
  }
  if(j.level==='hard'&&j.entryAt!==undefined&&t-j.entryAt>2&&!j.wrongEntry){
    j.wrongEntry=true
    j.cursor=0
    j.entryAt=undefined
  }
  automatic(j,t)
}
export function ignitionFailure(j:CabinJob){
  if(!j.pitchChecked||!j.yawChecked)return 'The engine steering check was incomplete. Run the test and watch both axes return to trim.'
  if(j.control.position[cm.sc]!=='CMC')return 'The spacecraft was under backup control. Select CMC before the test.'
  if(!bankReady(j.control,'A'))return 'Bank A had no power. Lift its guard and set ΔV THRUST A to NORMAL.'
  if(!motorReady(j.control,'pitch')||!motorReady(j.control,'yaw'))return 'The engine could not steer. Start a motor for both pitch and yaw.'
  if(j.acceptedAt===undefined&&j.stage!=='ready')return 'Ignition missed. Press PRO while 99 40 flashes, before zero.'
  // The clock resolves hundredths. Sample the command strobe for this
  // tick without allowing another player input or moving mission time.
  if(!engineOn(j.flight.computer))advanceComputer(j.flight.computer,.01)
  if(!engineOn(j.flight.computer))return 'Ignition missed. Press PRO a little earlier while 99 40 flashes.'
  return ''
}
export function lighting(j:CabinJob,t:number){
  go(j,'burn',t)
  j.control.controller='armed'
}
export function stopped(j:CabinJob,t:number){
  j.cutoff=t
  go(j,'secure',t)
}
