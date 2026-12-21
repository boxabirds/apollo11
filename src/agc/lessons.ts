import type {Panel,Key} from './dsky.ts'
import type {Computer} from './computer.ts'
import {engineOn} from '../flight/loiComputer.ts'
import type {Craft} from './programs.ts'
import type {CabinJob} from '../flight/cabinJob.ts'
import type {Load} from './trainingLoad.ts'

export type Button=Key|'LR 1'
export type Test=(p:Panel,c:Computer)=>boolean
export interface Exercise{
  title:string
  detail:string
  keys:Button[]
  test:Test
  waiting?:string
}
export interface Lesson{
  id:string
  title:string
  craft:Craft
  countdown?:string
  initial?:Computer
  load:Load
  steps:Exercise[]
  result:string
}
const shorthand:Record<string,Key>={V:'VERB',N:'NOUN',E:'ENTR',P:'PRO',C:'CLR',R:'RSET',K:'KEY REL','-':'−'}
export function operation(keys:string):Button[]{
  return keys==='LR 1'?['LR 1']:Array.from(keys,k=>shorthand[k]??k as Key)
}
const step=(keys:string,title:string,detail:string,test:Test,waiting?:string):Exercise=>({title,detail,keys:operation(keys),test,waiting})
const lamp=(name:string):Test=>p=>p.lights.includes(name)
const out=(name:string):Test=>p=>!p.lights.includes(name)
const reading=(vn:string,flash?:boolean,program?:string):Test=>p=>p.verb+p.noun===vn&&(flash===undefined||p.flash===flash)&&(!program||p.program===program)
const all=(...conditions:Test[]):Test=>(p,c)=>conditions.every(test=>test(p,c))
const row=(i:number,s:string):Test=>p=>p.registers[i].trim()===s
const filled=(n=3):Test=>p=>p.registers.slice(0,n).every(v=>/^[+− ]\d\d[\d ]\d\d$/.test(v))
const clock:Test=p=>p.registers.every((r,i)=>/^\+\d{5}$/.test(r)&&Number(r)<[1000,60,6000][i])
const request=(code:string)=>all(reading('5025',true),row(0,code))
const change:Test=p=>p.flash&&p.verb==='37'
const idle=step('V37E00E','Select the idle program','VERB 37 changes program. ENTR sends it. When 37 flashes, key 00 and ENTR. Look for 00 under PROG.',p=>p.program==='00'&&!p.flash&&!p.verb.trim())
const release=step('K','Give the display back','KEY REL returns the display to the waiting program. Watch its request come back.',out('KEY REL'))
const checkAlarms=step('V05N09E','Check the alarm history','Verb 05 reads three octal components. Noun 09 contains the alarm codes. Check all three rows are zero.',all(reading('0509'),row(0,'00000'),row(1,'00000'),row(2,'00000')))
const readClock=step('V16N65E','Watch the clock run','16 monitors a changing value. Noun 65 samples the computer clock. The rows show hours, minutes and hundredths of a second.',all(reading('1665',false),clock))
const terminate=step('V34E','End the monitor','Terminate the display you called up. The last readings stay on the panel.',reading('3465',false))
const selectCraft=step('V82E','Check the orbit','Verb 82 asks which vehicle to use. Noun 12 shows an option code in row one and the selection in row two. 00001 selects Eagle.',all(reading('0412',true),row(1,'00001')))
const checkOrbit=step('P','Confirm Eagle','Watch for 16 44. The first two rows are the high and low points above the landing datum, in tenths of a nautical mile.',all(reading('1644',true),filled(2)),'Computing the orbit')
const finishOrbit=step('P','Release the display','PRO accepts this result and ends the monitor. The major program is still 00.',p=>p.program==='00'&&!p.flash&&!p.verb.trim()&&p.registers.every(r=>!r.trim()))
function overload(code:'1201'|'1202'):Exercise[]{
  const meaning=code==='1201'?'All five vector work areas were busy.':'The computer had no free core set to hold a job.'
  const intro='Training setup. '+meaning+' Request an orbit calculation and watch the PROG lamp.'
  return [
    ...(code==='1201'?[{...selectCraft,detail:intro},step('P','Request the calculation','Select Eagle and watch for PROG. The computer must allocate a vector work area to calculate the orbit.',lamp('PROG'))]:
      [step('V82E','Request an orbit calculation',intro,lamp('PROG'))]),
    step('V05N09E','Read the alarm before resetting','05 09 shows three octal codes. Check the first row. This exercise fills the same resource that ran out during Apollo 11, in a quiet orbit.',all(reading('0509'),row(0,'0'+code))),
    step('R','Acknowledge '+code,meaning+' The executive has already restarted. RSET acknowledges the warning. On the real descent the crew checked that guidance continued before proceeding.',out('PROG')),
    {...selectCraft,detail:'Confirm the computer accepts a new request. Look for 04 12 with 00001 in the second row.'},
    checkOrbit,finishOrbit
  ]
}
function realign(craft:Craft){
  return [
    step('V37E52E','Start realignment','Program 52 realigns the inertial platform. The second row is the proposed alignment option.',all(reading('0406',true,'52'),row(1,'00002'))),
    step('V22E','Change the second row','Verb 22 loads the second component of the current noun. Wait for 22 06 to flash.',all(reading('2206',true),row(1,''))),
    step('00003E','Use the stored reference','Option 3 realigns to the existing reference matrix. This option is octal, so enter five digits without a sign.',all(reading('0406',true),row(1,'00003'))),
    step('P','Accept option 3','Look for checklist code 00015. The next decision is how to select stars for a fine alignment.',request('00015')),
    step('P','Let the computer select','Check the star code in the first register. '+(craft==='lm'?'Eagle’s code includes the telescope detent.':'Columbia uses its optical sight.'),all(reading('0170',true),filled(1)),'Looking for alignment stars'),
    step('V34E','Stop before the optical marks','Terminate this exercise before taking a sighting. The computer will ask for a new program.',change),
    step('00E','Return to idle','37 is already flashing. Enter program 00.',idle.test)
  ]
}

const burn=[
  step('V37E30E','Review the target','Program 30 displays the target sent to the spacecraft. Compare 06 33 to the simulator ignition time of 75 h 49 min 50.40 s.',all(reading('0633',true,'30'),row(0,'+00075'),row(1,'+00049'),row(2,'+05040'))),
  step('P','Confirm the time','Check 06 81. These are three signed changes of velocity in the local frame. One count is a tenth of a foot per second.',all(reading('0681',true),filled())),
  step('V25E','Practise a manual load','Reload this simulator target by hand. Verb 25 loads all three components of the current noun.',reading('2181',true)),
  step('-28894E','Load the forward component','Enter −2,889.4 ft/s. The minus sign means the velocity change opposes flight. Flashing 22 requests the next row.',all(reading('2281',true),row(0,'−28894'))),
  step('-03905E','Load the second component','Enter −390.5 ft/s for this orbit. Leading zeros keep the decimal point in the right place.',all(reading('2381',true),row(1,'−03905'))),
  step('-00779E','Load the third component','Enter −77.9 ft/s. Verify all three rows when 06 81 returns. These are simulator values for this particular approach.',all(reading('0681',true),row(0,'−28894'),row(1,'−03905'),row(2,'−00779'))),
  step('P','Ask for the orbit estimate','Noun 42 treats the entire impulse as instantaneous. That approximation gives a negative low point for this long burn. The final check is Verb 82 after the engine stops.',all(reading('0642',true),filled()),'Calculating the instantaneous impulse'),
  step('P','Check time to ignition','Noun 45 shows the time to the event in minutes and seconds in row two. A minus sign counts down.',all(reading('1645',true),filled())),
  step('P','Finish the target review','PRO accepts the review. Wait for the flashing 37 that asks for the next program.',change),
  step('40E','Select the main engine program','Flashing 37 is already a program request. Select P40. The three rows under 50 18 are the required platform angles.',all(reading('5018',true,'40'),filled()),'Calculating burn attitude'),
  step('E','Acknowledge the turn','In this exercise the crew has the turn. ENTR acknowledges the attitude. Check for 50 25 and code 00204.',request('00204')),
  step('P','Request the steering test','Look for 06 40 after the test. The velocity required is in the middle register. The flight chapter puts the actual steering indications and ignition under your control.',all(reading('0640',false,'40'),row(1,'+29167')),'Testing engine steering')
]
const startEngine=[
  step('V37E40E','Select program 40','VERB 37 asks for a program. Enter 40 and ENTR. Check for the attitude request, 50 18, with three angles.',all(reading('5018',true,'40'),filled()),'Calculating burn attitude'),
  ...burn.slice(-2)
]
const afterEngine=[
  step('P','Release the cutoff display','P40 has stopped the engine. At flashing 16 40 press PRO to read the remaining velocity change on the three axes.',all(reading('1685',true,'40'),filled()),'Computing residuals'),
  step('P','Read the three residuals','Under 16 85, each count is one tenth of a foot per second. These small errors can wait for the next burn. Press PRO and look for a flashing 37.',change),
  step('V82E','Check the orbit before leaving P40','Use VERB 82 and ENTR while 37 flashes. Look for 16 44. The first two rows show the far and near points above the landing site reference.',all(reading('1644',true,'40'),filled(2)),'Computing the orbit'),
  step('P','Read the high and low points','Read both heights in tenths of a nautical mile. A positive low point here confirms the path clears the surface. The next burn will lower the high point. Release with PRO.',change),
  step('00E','Return to idle','37 is already flashing. Enter 00 and press ENTR. Wait for the program number to change to 00.',idle.test,'Returning to idle')
]
const auto=step('E','Confirm automatic guidance','Code 00203 requests the primary guidance system, automatic mode and automatic thrust control. The crew has set them on this training rig. Acknowledge with ENTR.',p=>!p.flash)
const descent=[
  step('V37E63E','Calculate descent ignition','Program 63 runs braking guidance. Watch COMP ACTY. When 06 61 flashes, read braking time, countdown and cross range. This training orbit has its own computed ignition time.',all(reading('0661',true,'63'),filled()),'Solving the descent trajectory'),
  step('P','Accept the calculation','The second row counts down to ignition. Accept the result and look for 00014, the fine alignment option.',request('00014')),
  step('E','Use the existing alignment','The platform is aligned. ENTR keeps this solution. PRO here would start an additional fine alignment.',all(reading('5018',true),filled())),
  step('E','Confirm the attitude','The training rig holds the requested attitude. Confirm and look for code 00500. The computer is checking a real input line for the landing radar antenna.',request('00500')),
  step('LR 1','Position the landing radar','Move the antenna to position 1. The display keeps asking until you confirm with PRO.',(p,c)=>!(c.core.channels[0o33]&0o40)&&p.flash),
  step('P','Ask for the antenna check','The computer samples the switch again. Code 00203 asks you to check the guidance and throttle modes.',request('00203')),
  {...auto,test:all(reading('0662',false,'63'),filled()),waiting:'Setting up the descent burn'}
]
const ascent=[
  step('V37E12E','Set up ascent','Program 12 starts lunar ascent. Verify 124 hours, 22 minutes and 0.80 seconds on the computer clock for ignition.',all(reading('0633',true,'12'),row(0,'+00124'),row(1,'+00022'),row(2,'+00080'))),
  step('P','Review the ascent target','Noun 76 gives desired horizontal speed, radial speed and cross range. Check for about 5,509 ft/s horizontally and 19.5 ft/s upwards.',all(reading('0676',true),filled()),'Calculating the orbit target'),
  step('P','Accept the target','Look for checklist code 00203. The ascent engine needs primary guidance in automatic mode.',request('00203')),
  {...auto,test:all(reading('0674',false,'12'),filled()),waiting:'Preparing the ascent clock'}
]

export function lessons(craft:Craft):Lesson[]{
  const list:Lesson[]=[]
  const add=(id:string,title:string,load:Load,steps:Exercise[],result:string)=>list.push({id,title,craft,load,steps,result})
  add('display','Lights and digits','idle',[
    step('V35E','Test the display','A verb tells the computer what to do. Choose VERB, 3, 5 and ENTR. Check for eights in every digit and all the lamps on.',all(reading('8888',true),p=>p.program==='88'&&p.registers.every(s=>s==='+88888'))),
    step('','Watch the test finish','The computer runs this check for several seconds. Watch the lamps go out and program 00 return.',p=>!p.flash&&p.program==='00'&&!p.lights.length,'Lamp test in progress'),
    step('V06N36E','Read the clock','A noun tells the computer which quantity to use. Verb 06 displays decimal numbers. Noun 36 is the clock. The last two digits are hundredths of a second.',all(reading('0636',false),clock))
  ],'You ran the lamp test and read the hours, minutes and seconds on the three registers.')
  add('release','Monitor and release','idle',[
    readClock,
    step('V','Interrupt the monitor','Begin a new verb but leave it unfinished. The monitor wants its display back. Watch for KEY REL.',all(lamp('KEY REL'),p=>!p.verb.trim()),'Waiting for the monitor'),
    {...release,test:all(release.test,readClock.test)},terminate
  ],'You returned the display to a running monitor and ended it yourself.')
  add('entry','Enter a time and correct it','idle',[
    step('V25N36E','Set a practice clock','Verb 25 asks for three components. Noun 36 is the clock. Watch 21 flash for the first input.',reading('2136',true)),
    step('8','Try an invalid digit','Without a sign the computer expects octal digits, 0 through 7. Deliberately try 8. Check for OPR ERR.',lamp('OPR ERR')),
    step('R','Reset the warning','RSET acknowledges the error. The same request should still be flashing.',all(out('OPR ERR'),reading('2136',true))),
    step('+00','Start a decimal entry','A sign selects decimal entry. Type plus and two zeros, then pause before finishing the number.',row(0,'+00')),
    step('C','Clear the partial entry','CLR erases the number you are entering. Check that the top register is blank before starting again.',all(row(0,''),reading('2136',true))),
    step('+00001E','Load one hour','Give the sign, five digits and ENTR. Watch for 22 to request the second component.',all(row(0,'+00001'),reading('2236',true))),
    step('+00002E','Load two minutes','The second register is minutes. Verb 23 asks for the last component.',all(row(1,'+00002'),reading('2336',true))),
    step('+00300E','Load three seconds','The last register counts hundredths. Three seconds is 00300. Watch the flashing stop.',all(row(2,'+00300'),reading('2336',false))),
    {...readClock,test:all(readClock.test,row(0,'+00001'),row(1,'+00002'))}
  ],'The clock is running from 01:02:03. You recovered from an invalid digit and corrected an unfinished entry.')
  add('octal','Read an address','idle',[
    step('V11N01E','Monitor an octal word','Verb 11 monitors one word in octal. Noun 01 asks you for an address. Check that both fields flash.',reading('1101',true)),
    step('00025E','Find the clock counter','Enter the unsigned octal address 00025. TIME1 counts hundredths of a second. Read the changing octal word above its address.',all(reading('1101',false),row(2,'00025'),filled(1))),
    {...terminate,test:reading('3401',false)}
  ],'You read a changing computer word in base eight.')
  add('start','Recover from a cold start','cold',[
    step('V05N09E','Identify the alarm','PROG is lit. Read the codes before resetting. An empty phase table after a cold start produces 01107.',all(reading('0509'),row(0,'01107'))),
    step('R','Acknowledge the warning','The phase table records which jobs to restart. This rig starts with cleared memory. In flight an unexpected 01107 would require a check of that memory.',out('PROG')),
    idle,checkAlarms
  ],'The computer is in P00 with no alarm waiting.')
  add('align','P52 · Select alignment stars',craft==='lm'?'descent':'insertion',realign(craft),'You selected the reference matrix and requested a star. The exercise ends before the optical sighting.')
  if(craft==='cm'){
    add('target','P30 to P40 · Set up the burn','insertion',burn,'P40 has reached the countdown. Fly Lunar orbit insertion with Cabin controls to test the engine, authorise ignition and measure the orbit.')
  }else{
    add('orbit','V82 · Check Eagle’s orbit','descent',[selectCraft,checkOrbit,finishOrbit],'You checked the high and low points of the descent orbit.')
    add('imu','P63 · Missing inertial reference','idle',[
      step('V37E63E','Try descent without the platform','The inertial unit is off for this exercise. Select P63 and watch the PROG lamp.',all(lamp('PROG'),p=>p.program==='63')),
      step('V05N09E','Identify the missing instrument','Code 00210 means the inertial unit is not operating. A reset alone cannot supply an attitude reference.',all(row(0,'00210'),reading('0509'))),
      release,step('R','Acknowledge the alarm','Release the warning. The crew must restore the platform before descent.',out('PROG')),idle
    ],'You recognised an unsafe start and returned to P00. Use the aligned setup for descent.')
    add('descent','P63 · Prepare to descend','descent',descent,'06 62 shows speed, time to ignition and the measured velocity change. This exercise ends before engine start.')
    for(const code of ['1202','1201'] as const)add(code,code+' · Recover from overload',code,overload(code),'Luminary recovered and produced an orbit solution. During the landing the crew and Houston checked that guidance was still running.')
    add('ascent','P12 · Prepare for liftoff','ascent',ascent,'06 74 shows the countdown and the yaw and pitch planned after vertical rise. This exercise ends before liftoff.')
  }
  const ignition=(before:string,code:string,noun:string,engine:string,extra='')=>{
    const base=list.find(item=>item.id===before)!
    const row=noun==='62'?'middle':'top'
    list.push({
      craft,id:'ignite-'+before,title:code+' · Authorise '+engine,load:base.load,countdown:before,
      steps:[
        step('','Watch for 99 '+noun,'The crew has prepared the engine. Watch the '+row+' row. When 99 flashes with about five seconds left, press PRO once. '+extra,
          all(reading('99'+noun,true,code.slice(1)),out('PROG')),'Counting down to the request'),
        step('P','99 '+noun+' · Press PRO before zero','PRO authorises ignition at the planned time. Watch the verb return to 06 while the computer waits.',
          (_p,c)=>engineOn(c),'Waiting for the engine command')
      ],
      result:'The computer sent the start signal for '+engine+'. This exercise ends at ignition. Repeat the last step to practise the five-second decision.'
    })
  }
  if(craft==='cm'){
    add('engine','P40 · Request the steering test','insertion',startEngine,'The computer ran the engine steering test. Watch the two indicators in flight to check direction and trim.')
    ignition('target','P40','40','lunar orbit insertion')
    add('cutoff','P40 · Verify the orbit after cutoff','cutoff',afterEngine,'The computer measured a captured orbit. You read the residuals, checked the two heights and returned to P00.')
  }
  else{
    ignition('descent','P63','62','powered descent','ALT means there is no radar height yet. The computer is using the inertial estimate.')
    ignition('ascent','P12','74','liftoff')
  }
  return list
}

// A practice copy belongs to a single flight command. Start a partial
// entry again at its checkpoint. Ignition always gets the full approach
// to the prompt, even if help was opened just before the deadline.
export function flightExercise(j:CabinJob,checkpoint?:CabinJob):Lesson|undefined{
  const timed=j.stage==='authorise'
  const source=(timed||j.cursor||j.wrongEntry)&&checkpoint?.stage===j.stage?checkpoint:j
  const initial=source.flight.computer
  if(timed){
    const l=lessons('cm').find(l=>l.id==='ignite-target')!
    return {...l,initial}
  }
  const commands={program:startEngine[0],align:startEngine[1],test:startEngine[2],
    secure:afterEngine[0],residuals:afterEngine[1],orbitCheck:afterEngine[2],confirmOrbit:afterEngine[3],idle:afterEngine[4]}
  if(!(j.stage in commands))return
  const item=commands[j.stage as keyof typeof commands]
  return {id:'line',title:item.title,craft:'cm',load:'insertion',initial,steps:[item],
    result:'You completed the command on a copy. Your flight is paused at the original step.'}
}
