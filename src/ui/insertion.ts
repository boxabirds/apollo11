import type {Brief} from './task.ts'
import {currentLine,needsPlayer,targetControl,targetAction,type CabinJob,type Stage} from '../flight/cabinJob.ts'
import {cm,controlById} from '../flight/cabinControls.ts'
import {lunarOrbit,moonReach} from '../flight/handsOn.ts'
import {GET} from '../flight/transfer.ts'
import type {State} from '../flight/state.ts'
import {gimbalReadings} from '../world/cabinAim.ts'
import {readDisplay} from '../agc/computer.ts'

const pages:Record<Stage,string>={
  program:'2',prepare:'3',align:'4',test:'4',stroke:'4',enable:'4',count:'4',monitor:'4',authorise:'5',ready:'5',
  burn:'5',secure:'6',residuals:'6',orbitCheck:'6',confirmOrbit:'7',idle:'7',done:'7'
}
// The trim check spans two pages. EMS MODE at the bottom of F5-4
// separates the two countdowns. V82 is on F5-6 and its result on F5-7.
function checklistPage(j:CabinJob){
  if(j.stage==='prepare'&&j.line>=10)return '4'
  if(j.stage==='count'&&j.control.position[cm.ems]==='NORMAL')return '5'
  return pages[j.stage]
}
const test='A pivoting nozzle steers Columbia. The computer swings it both ways before you commit to six minutes of thrust. Verb 50 asks you to do something. Noun 25 gives the code. 00204 means the engine steering test.'
const prop='The engine must point forward to slow Columbia down. P40 is the computer program that runs this burn. The crew has already entered the time and change of velocity.'
const ignition='Verb 99 asks permission to fire. Noun 40 shows the countdown, the velocity still to change and the change already measured. Press PRO before zero. The computer holds your approval and starts the engine on time.'
const check='The computer measures acceleration. It stops the engine when the required change of velocity has been delivered. Leaving the engine on for longer would lower the far side of the orbit.'
const residual='The three signed rows under 16 85 are the remaining velocity change along each axis, in tenths of a foot per second. A few counts are small enough to leave for the next burn.'
const signed=(n:number)=>(n<-.05?'−':'+')+Math.abs(n).toFixed(1)+'°'

export function insertionResult(s:State){
  const {low,high}=lunarOrbit(s.orbit)
  return 'In lunar orbit · '+Math.round(low/1000)+' × '+Math.round(high/1000)+' km'
}
export function insertionIntro(level:string){
  return level==='hard'?'You’ll set up Columbia’s engine and fly the burn with the computer.':'You’ll test engine steering and authorise ignition.'
}
export function insertionBrief(s:State,j:CabinJob):Brief{
  const t=GET.loi-s.time,asked=needsPlayer(j),line=currentLine(j),want=targetAction(j)
  const id=targetControl(j),item=id?controlById.get(id):undefined
  const page='F5-'+checklistPage(j)
  const p=readDisplay(j.flight.computer)
  let pressure=page+' · '+(item?'Panel '+item.panel:'Columbia')
  let title='',goal='',detail='',action=asked&&want?want:''
  if(asked&&line&&item){
    title=item.name
    goal=want==='OPEN'?'Lift the guard on '+title:title+' → '+line.to
    detail=line.why+(item.detail!==line.why?' '+item.detail:'')
    if(want==='OPEN')action='Lift guard'
    if(j.stage==='burn')detail='Bank A is firing. '+detail+' '+check
    if(j.stage==='residuals')detail=residual+' '+detail
    if(j.stage==='prepare'&&j.line===0)detail=prop+' '+detail
  }else switch(j.stage){
    case 'program':
      title='Select program 40'
      goal='Select P40 · VERB 37  ENTR  40  ENTR'
      detail=prop+' VERB 37 changes program. Press ENTR after the verb, then type 40 and press ENTR again. An OPR ERR lamp means the computer rejected an entry. Press RSET to clear it.'
      break
    case 'align':
      title='Check the burn attitude'
      goal='50 18 · Confirm the turn with ENTR'
      detail='The crew has turned the engine into the direction of travel. The three rows show the required platform angles. ENTR tells P40 that the manoeuvre is complete.'
      break
    case 'test':
      title='Test engine steering'
      goal=asked?'50 25 · 00204 · Press PRO to test engine steering':'Crew checking engine steering'
      detail=test
      break
    case 'stroke':{
      const g=gimbalReadings(j)
      title='Watch both needles'
      goal='Watch for ±2° · Pitch '+(j.pitchChecked?'checked':signed(g.pitch))+'   Yaw '+(j.yawChecked?'checked':signed(g.yaw))
      if(j.pitchChecked&&j.yawChecked)goal='Both axes at trim · Waiting for 06 40'
      detail=test+' Both needles should travel about two degrees either side of zero, then settle.'
      break
    }
    case 'prepare':case 'enable':
      title='Engine checks'
      goal=j.level==='medium'?'Pitch and yaw checked · Crew preparing ignition':j.crewStep||'Crew setting up the engine'
      detail=line?.why??prop
      break
    case 'monitor':
      title='Check the entry monitor'
      goal='Crew setting the entry monitor to NORMAL'
      detail='The computer has blanked the countdown. The separate entry monitor measures the change in speed.'
      break
    case 'count':
      title='Watch the countdown'
      goal=t>45?'Steering checked · Crew preparing ignition':t>30?'The display blanks briefly at 35 seconds. Keep watching.':'Wait for flashing 99 40 at about five seconds'
      detail='The display blanks while the computer finishes preparing for ignition. '+ignition
      break
    case 'authorise':
      title='Authorise ignition'
      goal=j.handover==='request'?'99 40 · Press PRO before zero':'Wait for 99 40 to flash, then press PRO'
      detail=ignition
      break
    case 'ready':
      title='Ignition authorised'
      goal='The computer will fire at zero'
      detail=ignition
      break
    case 'burn':
      title='Lunar orbit insertion'
      if(j.level==='medium'){
        const {high}=lunarOrbit(s.orbit)
        goal=high>moonReach?'Engine firing · Still on a flyby':'Orbit closed · Watch the far end fall'
      }else goal=j.line?'Engine firing · Both banks on':'Ignition · Bank A firing'
      detail=check
      break
    case 'secure':
      title='Engine stopped'
      goal=asked?'16 40 · Press PRO to check residuals':insertionResult(s)
      detail=check+' '+residual
      break
    case 'residuals':
      title='Read the residuals'
      goal=asked?'16 85 · Check the three rows and press PRO':insertionResult(s)
      detail=residual
      break
    case 'orbitCheck':
      title='Check the orbit'
      goal=asked?'Display orbit · VERB 82 ENTR':insertionResult(s)
      detail='Before leaving P40, call up the orbit the computer calculated from the accelerometers. The crew used Verb 82 for this check.'
      break
    case 'confirmOrbit':
      title='Read the orbit'
      goal=asked&&j.heights?'Far '+j.heights[0].toFixed(1)+' · Near '+j.heights[1].toFixed(1)+' nmi · PRO':insertionResult(s)
      detail='16 44 shows apolune and perilune in tenths of a nautical mile above the landing site datum. The flight model uses kilometres above the mean lunar radius. Its gravity model and the navigation estimate differ slightly.'
      break
    case 'idle':
      title='Return to idle'
      goal=asked?'VERB 37 · Enter 00 and press ENTR':insertionResult(s)
      detail='The flashing 37 asks for the next program. Program 00 ends the manoeuvre. '+insertionResult(s)+'.'
      break
    case 'done':
      title='Engine secure'
      goal=insertionResult(s)
      detail=residual
      break
  }
  if(asked&&!want&&!line){
    if(j.stage==='secure')goal=j.acceptedAt===undefined?'Wait for flashing 16 40':'Waiting for the residuals'
    if(j.stage==='residuals')goal=j.acceptedAt===undefined?'Wait for flashing 16 85':'Waiting for the program request'
    if(j.stage==='confirmOrbit')goal='Releasing the orbit display'
    if(j.stage==='idle')goal='Returning to program 00'
  }
  if(j.stage==='burn'||j.stage==='secure'||j.stage==='residuals'){
    const speed=j.ems.toFixed(1).replace('-','−')
    pressure+=' · EMS '+speed+' ft/s'
    if(j.stage==='residuals')detail+=' The separate EMS counts down from a slightly lower setting to allow for thrust after shutdown. A small negative reading is expected.'
  }
  if(asked&&j.wrongEntry){
    goal=j.stage==='orbitCheck'||j.stage==='program'?'Repeat the command from VERB':'Check the display or retry this step'
    detail='The entry didn’t match the flight plan. Retry restores the instrument before this step. '+detail
  }
  if(p.lights.includes('OPR ERR')&&asked){
    goal='OPR ERR · Press RSET to clear the rejected entry'
    detail='Clear the operator error, then repeat the entry. '+detail
  }
  if(!asked)action=''
  return {kind:'pilot',held:false,title,pressure,detail,action,goal,key:'Enter',watch:[]}
}
