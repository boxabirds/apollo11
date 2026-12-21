// Apollo 11 CSM Operations Checklist F5-2 through F5-7. See the Flight
// Journal times and handbook notes in docs/audit/guidance-computer.md.
import {advanceComputer,displayReady,key,readDisplay} from '../agc/computer.ts'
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
  releaseAt?:number
  interruptedAt?:number
  recoveryAt?:number
  entryAt?:number
  message:string
  messageAt:number
  handover:string
  nextCrew:number
  crewStep:string
  crewAt:number
  cutoff:number
  ems:number
  trimChecked:boolean
  sweep:{pitch:number,yaw:number}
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
const monitor=[line(cm.ems,'NORMAL','The countdown goes blank 35 seconds before ignition. Start the independent velocity monitor.',-35)]
const second=[line(cm.bankB,'NORMAL','After ignition enable the second bank of injector valves. The crew did this about four seconds into the burn.',4)]
const after:Line[]=[
  line(cm.bankA,'OFF',secure,1),line(cm.bankB,'OFF',secure,2),
  line(cm.pitch1,'OFF',off,5),line(cm.yaw1,'OFF',off,6),
  line(cm.pitch2,'OFF',off,7),line(cm.yaw2,'OFF',off,8)
]
const reset:Line[]=[
  line(cm.direct1,'OFF','Isolate direct rotation power after thrusting.',14),
  line(cm.direct2,'OFF','Isolate the second direct rotation supply.',15)
]
export function lines(stage:Stage){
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
  if(job.acceptedAt!==undefined&&!job.wrongEntry)return
  switch(job.stage){
    case 'program':return p40[job.cursor]
    case 'align':return 'ENTR'
    case 'test':case 'authorise':return 'PRO'
    case 'secure':case 'residuals':return currentLine(job)||job.handover!=='read' ? undefined:'PRO'
    case 'orbitCheck':return v82[job.cursor]
    case 'confirmOrbit':return 'PRO'
    case 'idle':return idle[job.cursor]
  }
}
export function targetControl(job:CabinJob){
  const k=computerKey(job)
  return k?keyId(k):currentLine(job)?.id
}
export const needsPlayer=(job:CabinJob)=>!job.crew&&!job.demonstrated&&job.stage!=='done'&&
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
  job.interruptedAt=job.releaseAt=job.recoveryAt=undefined
  job.acceptedAt=job.entryAt=job.wrongEntry=job.demonstrated=undefined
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
    nextCrew:t+.5,crewStep:'',crewAt:0,cutoff:0,trimChecked:false,sweep:{pitch:0,yaw:0},pitchChecked:false,yawChecked:false,
    // Collins set the Entry Monitor System to the PAD value. Its own
    // accelerometer counts propulsive impulse down in feet per second.
    ems:2910.8,remaining:[],startOrbit:{...at},burn,mass}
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
  if(!byCrew&&(j.crew||j.demonstrated||j.level!=='hard'))return say(j,t,'The crew handles this switch.')
  if(!setControl(c,id,to,t))return say(j,t,item.kind==='guard'?'Lift the guard first.':'Check the switch position.')
  j.message=''
  if(!next||next.id!==id)return say(j,t,item.name+' · '+to+'. Check the current line.')
  if(to==='OPEN')return true
  if(!check(c,id,next.to))return say(j,t,next.to==='START'?'The motor needs servo power and START.':next.why)
  if(byCrew)crew(j,t,'Crew · '+item.name+' '+to)
  if(byCrew)j.crewSteps++;else j.pilotSteps++
  j.line++
  j.demonstrated=undefined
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
  if(k==='PRO'&&j.acceptedAt!==undefined&&!j.wrongEntry)return false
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
    if(!p.flash||p.verb!=='16'||p.noun!==noun||!displayReady(computer))return say(j,t,'Wait for flashing 16 '+noun+'.')
  }
  if(k==='ENTR'&&j.entryAt!==undefined&&t-j.entryAt<.25)return false
  if(!key(computer,k))return say(j,t,'Let the computer finish the previous entry.')
  if(k==='PRO'&&expected===k)j.acceptedAt=t
  if(!byCrew&&k!==expected&&k!=='RSET'&&k!=='KEY REL'&&k!=='CLR'&&!j.wrongEntry)j.errors++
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
  }else if(k==='RSET'||k==='KEY REL')j.wrongEntry=false
  return true
}
/** Let the crew perform one entire operation on the live controls.
 * A guard and its switch form one line. A program entry spans several
 * keystrokes. Completion comes from the same feedback as a manual try. */
export function demonstrate(j:CabinJob,t:number){
  if(!needsPlayer(j)||!targetControl(j)||j.wrongEntry||j.acceptedAt!==undefined)return false
  j.demonstrated=true
  j.nextCrew=t+.48
  j.message=''
  crew(j,t,'Crew demonstration')
  return true
}
function automatic(j:CabinJob,t:number){
  if(needsPlayer(j)||t<j.nextCrew)return
  const c=j.flight.computer
  if(j.crew&&(j.wrongEntry||j.releaseAt!==undefined)){
    if(c.queue.length||c.pressed)return
    if(j.releaseAt===undefined){
      // Acknowledge before giving a monitor its display back. A program
      // change is a different matter and cannot be undone with RSET.
      j.recoveryAt??=t
      key(c,'RSET')
      j.releaseAt=t+.35
      crew(j,t,'Crew · Acknowledging the entry')
    }else if(t>=j.releaseAt){
      key(c,'KEY REL')
      crew(j,t,'Crew · Returning the display to the program')
      j.releaseAt=j.wrongEntry=j.entryAt=j.acceptedAt=undefined
      j.cursor=0
      j.nextCrew=t+.8
    }
    return
  }
  const line=currentLine(j)
  if(line){
    const due=(j.cutoff||GET.loi)+line.at
    if(j.demonstrated||t>=due||j.crew&&j.stage==='enable'&&t>GET.loi-65){
      const action=targetAction(j)!
      if(operate(j,line.id,action,t,true)&&action==='OPEN'){
        crew(j,t,'Crew · Guard lifted')
        j.nextCrew=t+.55
      }
    }
    return
  }
  const k=computerKey(j)
  if(!k)return
  if(j.stage==='authorise'&&(j.handover!=='request'||t<GET.loi-3.6))return
  if(j.stage==='test'&&!j.demonstrated&&t<GET.loi-208)return
  if(j.stage==='align'){
    const p=readDisplay(c)
    if(!p.flash||p.verb!=='50'||p.noun!=='18')return
  }
  if(j.acceptedAt!==undefined&&!j.wrongEntry)return
  if(j.stage==='confirmOrbit'&&t-j.since<4&&!j.demonstrated)return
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
    // The checklist requires both excursions on both axes and a return
    // to trim. Seeing one peak or a dead motor at zero is insufficient.
    for(const axis of ['pitch','yaw'] as const){
      const powered=motorReady(j.control,axis)
      const v=f[axis]
      if(powered&&Math.abs(Math.abs(v)-2)<.1)j.sweep[axis]|=v<0?1:2
      j[axis==='pitch'?'pitchChecked':'yawChecked']=powered&&j.sweep[axis]===3&&Math.abs(v)<.05
    }
  }
  if(j.stage==='count'&&t>=GET.loi-12)go(j,'authorise',t)
  if(stage==='program'||stage==='align'||stage==='test'||stage==='stroke'||stage==='authorise'||j.cutoff&&stage!=='done'){
    const p=readDisplay(c)
    if(stage==='program'&&p.program==='40'&&p.flash&&p.verb==='50'&&p.noun==='18')go(j,'prepare',t)
    if(stage==='align'&&p.flash&&p.verb==='50'&&p.noun==='25'&&p.registers[0].trim()==='00204')go(j,'test',t)
    if(stage==='test'&&j.acceptedAt!==undefined&&!p.flash&&t-j.since>.05)go(j,'stroke',t)
    if(stage==='stroke'&&p.verb==='06'&&p.noun==='40'&&j.pitchChecked&&j.yawChecked){
      go(j,'enable',t)
      crew(j,t,'Pitch and yaw checked · Both back at trim')
    }
    if(stage==='authorise'&&p.verb==='99'&&p.noun==='40'&&p.flash)j.handover='request'
    // The one-second display refresh briefly drops FLASH even when
    // the request is outstanding. Require a key and a settled response.
    if(stage==='authorise'&&j.acceptedAt!==undefined&&j.handover==='request'&&!p.flash&&
      (t-j.acceptedAt>.12||engineOn(c)))go(j,'ready',t)
    if((stage==='secure'||stage==='residuals')&&!currentLine(j)){
      const ready=p.flash&&p.verb==='16'&&p.noun===(stage==='secure'?'40':'85')&&displayReady(c)
      j.handover=ready?'read':stage
    }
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
    if(stage==='idle'&&p.program==='00'&&!p.flash&&!p.verb.trim()&&displayReady(c))go(j,'done',t)
  }
  // P00 can need several seconds to release the last display and
  // finish its restart work. Keep the accepted line clear of further
  // suggestions until a rejection or a genuinely stalled transaction.
  if(j.level==='hard'&&j.entryAt!==undefined&&!j.wrongEntry&&
    (t-j.entryAt>6||t-j.entryAt>.3&&readDisplay(c).lights.includes('OPR ERR'))){
    j.wrongEntry=true
    j.cursor=0
    j.entryAt=undefined
  }
  automatic(j,t)
}
export function interrupted(j:CabinJob,t:number){
  if(j.stage==='done')return
  if(j.stage==='stroke'&&t-j.since>24){
    const axis=!j.pitchChecked&&!j.yawChecked?'Pitch and yaw':j.pitchChecked?'Yaw':'Pitch'
    return axis+' did not complete the steering check. Check motor power and run the test again.'
  }
  if(j.stage==='test'&&j.acceptedAt===undefined){
    const p=readDisplay(j.flight.computer)
    if(!p.flash&&p.verb==='06'&&p.noun==='40'){
      return 'Steering test bypassed. At 50 25 and 00204, ENTR skips the test. Press PRO to move the nozzle.'
    }
  }
  if(j.stage!=='program'){
    const p=j.flight.computer.core.relays[11]
    // During the lamp test PROG reads 88. Normal blanking at T−35
    // leaves 40 in this register. Check the decoded program only on
    // unexpected pairs, so an interrupted P40 cannot wait indefinitely.
    if(p!==15*32+21&&p!==29*32+29){
      const program=readDisplay(j.flight.computer).program
      if(/^\d\d$/.test(program)&&program!=='40'&&program!=='88'&&!(program==='00'&&j.stage==='idle')){
        j.interruptedAt??=t
        if(t-j.interruptedAt>.6)return 'Program '+program+' replaced P40. Retry the step and follow the flashing request.'
      }
    }else j.interruptedAt=undefined
  }
  if(j.crew&&j.recoveryAt!==undefined&&t-j.recoveryAt>18&&
    ['program','align','secure','residuals','orbitCheck','confirmOrbit','idle'].includes(j.stage)){
    return 'The crew could not recover the requested display. Retry the step before making a new entry.'
  }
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
