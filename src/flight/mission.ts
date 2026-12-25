import {recordTime} from './trueClock.ts'
import {activeCabin,beforeIgnition,cabinPace,guidanceStep,openInsertion,startBurn} from './cabinFlight.ts'
import {demonstrate,interrupted,lead,needsPlayer,operate,operateKey,stopped,tickCabin,type Stage} from './cabinJob.ts'
import type {Key} from '../agc/dsky.ts'
import {wireSeconds} from './cableSnags.ts'
import {filmEnd} from './goldFilm.ts'
import {Between} from './between.ts'
import {mobilityAllowance} from './mobility.ts'
import {meetingEnd,walkOut} from './firstMinutes.ts'
import {inspectionEnd} from './inspection.ts'
import {headingOut,putDown,pickUp,getCamera,photoOnWayBack} from './crater.ts'
import {crewAlignment,crewCommand,dwell,hearOut,routine,sequenced,stageWindow} from './checklist.ts'
export {sequenced,stageWindow} from './checklist.ts'
import {rehearsal,type Rehearsal} from './rehearsal.ts'
import {advanceSoil} from './regolith.ts'
import {hangStep,rig} from './hang.ts'
import {cutMains,flotationStep,contact,clockRatio} from './flotation.ts'
import {lee,windSpeed} from './sea.ts'
import {objective} from './eva.ts'
import {job,aligning} from './fieldwork.ts'
import {trimLaser} from './science.ts'
import {ascentCutoff,dockPitch,events,flyEncounter,planEncounter,releaseTime,separationMass,recoil,activePulse} from './rendezvous.ts'
import {gearTime} from './gear.ts'
import {translate,port,takeColumbia,lmRcs,smRcs,inspectTime,turnEnd,jetIsp} from './docking.ts'
import {earthVisible,lunarViews,PDI_RANGE,pdiStart} from './lunar.ts'
import { EARTH, MOON, coast, elements, fly, padOrbit, speed, type Orbit } from './dynamics.ts'
import {ventedCoast} from './venting.ts'
import { entryPace } from './entryPace.ts'
import {rcsShare,serviceLoss} from './serviceLedger.ts'
import {outwardVector,arrivalOrbit,separationArc,transferOrbit} from './transferFrame.ts'
import {dot,magnitude,plus} from './ephemeris.ts'
import { entryGamma } from './earthFigure.ts'
import { groundTrack } from './geography.ts'
import { EI, beginEntry, entryBank, bankStep, entryStep, recoveryEvent, updateMass } from './entry.ts'
import { DEG, G0, approach, clamp, TAU, smooth, mix } from './math.ts'
import {transferReady,transit,projectPath,travelEnd,clearanceSeconds} from './journey.ts'
import {adaptive,lastSunset,orbitWindow,ramp} from './pace.ts'
import { APS, DPS, P64, TAKEOVER, SURFACE_V } from './eagle.ts'
import { padPressure } from './launchAir.ts'
import { ascent, ESCAPE, RING, SEP1, SEP2, SECO, stack, TLI, TLI_END, pitchProgram } from './saturn.ts'
import { CSM, CM, GET, LB, LM, moonAt, propagate, relativeBurn, SPS, flightPath } from './transfer.ts'
import {flyingRate,quietSky,recoveryTime} from './recoveryForce.ts'
import {lunarCoast,localDatum} from './lunarGravity.ts'
import { brakingProgram,correction, descentOrbitBurn, pdiError, injectionTarget, captureBurn, captureTarget, circularization, longestRepair, powerStep, launchAttitude, returnVector, coursePulse, ejection, clearance, shortIsp, teiEngine, targetBurn, type Burn } from './guidance.ts'
import { lunarStep, terminalHandover } from './pilot.ts'
import {chuteTapes} from './tapeCalls.ts'
import {walkArm} from './gantry.ts'
import {restoreSuits,supportStep} from './lifeSupport.ts'
import {fieldClock} from './operations.ts'
import {porchTime,initialClock,padAt} from './firstStep.ts'
import {firstTime,hatchClose} from './missionTime.ts'
import {armFrom,asked,clearOfHills,isCutoff,launchSteps,lunarOrbit,margin,mine,moment,offered,pitchAuthority,standby,timed,untilMoment} from './handsOn.ts'
import {clearTime,handover,squared,startTurn,stepTurn} from './entryTurn.ts'
import { walk,evaAction,boardTime } from './eva.ts'
import { between, freshGame, hatchDistance, isCoast, isMoon, isDock, neutral, sequence, type Input, type Difficulty, type Phase, type Line, type State, type RadioEntry } from './state.ts'
import { loadPower, tickPower } from './power.ts'
import { ground } from './terrain.ts'

const queues:Partial<Record<Phase,Line>>={
  arm:'welcome',hatch:'boarded',ready:'check',count:'count',sic:'lift',
  tli:'restart',separate:'escape',extract:'contact',
  capture:'loi',orbit:'capture',pdi:'pdi',brake:'ignition',
  final:'terminal',landed:'landed',return:'back',
  rendezvous:'insert',link:'rejoin',service:'home',
  orient:'sm',entry:'entry',mains:'pilotOut',splash:'impact'
}
// Calls that the transcript places at a clock time rather than at a phase
// change: ground elapsed time in seconds (Apollo 11 Flight Journal and
// Lunar Surface Journal). A call fires on the step that crosses its time.
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const heard={
  stage:met(0,2,55),guidance:met(0,3,44),second:met(0,9,15),tli:met(2,26,38),extract:met(3,14,8),
  detach:met(4,16,45),moon:met(75,30,46),doi:met(101,18,0),approachMoon:met(102,42,8),
  tei:met(135,36,28),
  // Calls that exist only as tapes, or whose tape comes later than the scripted line.
  seco:met(0,11,42),park:met(0,11,51),separated:met(4,17,13),undock:met(100,18,1),wings:met(100,18,4),
  alarm1201:met(102,42,19),alarm1202:met(102,42,58),desolation:met(109,43,16),plaque:met(109,52,57),president:met(110,16,30),honor:met(110,17,44),
  // Air Boss reporting on scene over the capsule, 13 s after Swim 1's report (the journal gives no time).
  airBoss:met(195,19,0),
  // Houston cleared Eagle for takeoff 17 minutes before liftoff (Lunar Surface Journal 124:04:51).
  clearance:met(124,4,51),
  // The ascent call is tied to the liftoff, which the player's start can shift.
  apsAfterLiftoff:met(124,22,9)-GET.liftoff
}
/** Steps of 1/60 s enough for the whole moonwalk on auto play, with
 * room for the first minutes together, mobility, inspection and holds. */
export const evaTicks=92000+Math.ceil(60*(inspectionEnd+12+meetingEnd+walkOut+mobilityAllowance+putDown+pickUp+getCamera+photoOnWayBack+filmEnd+wireSeconds))
const crossed=(from:number,to:number,at:number)=>from<at&&to>=at
// The scripted lines that describe these phase changes, for a flight
// without tapes. Their tapes belong to the times above.
const scripted:Partial<Record<Phase,Line>>={transpose:'extract',approach:'approachMoon',doi:'doi',depart:'tei',park:'park'}
// Calls on tape during the climb and the descent to the sea, in ground elapsed time (seconds).
// Each plays once as its own tape. The commentary on the tower and on maximum dynamic pressure has no
// journal time, so those two are measured on the reel against Armstrong's roll call at 13 s.
const ascentTapes:[Line,number][]=[['clock',4],['towerClear',11.3],['maxq',94],['staging',met(0,2,44)],['skirt',met(0,3,13)],['visual',met(0,3,28)],['goStaging',met(0,8,52)]]
const entryTapes:[Line,number][]=[['aria',met(195,7,15)],['dsky',met(195,12,22)],['hornet',met(195,15,3)]]
const failures={stage:'Stage sequencer was not armed at cutoff',escape:'Escape tower still attached',fuel:'Insufficient propulsion reserve',entry:'Heat shield was not aligned at entry interface'}
// How much quicker an event passes when asked once, where the automatic
// clock has no pace of its own, and again when asked twice.
const hastenGain=3,rushGain=4
// Closing speed on an open decision, in seconds of flight per second left.
const decisionPace=2
// The camera needs 3.2 s from the hatch to the couch. Then the command module
// pilot and last the lunar module pilot climb in (src/world/ingressOrder.ts).
export const seatingTime=8
// Collins, not the commander, flew the second docking (Flight Journal 127:57:34).
const roleNotice='You now fly Columbia as command module pilot. Eagle holds still for you.',roleTime=12
const copy = (s:State):State=>structuredClone(s)
// Highest far end of a lunar orbit worth working out a repair for, in metres.
const farthestOrbit=1.5e6
// Below this far end the orbit runs so far ahead that the second burn cannot line it up.
const nearestFarEnd=170e3
// Service module jet propellant kept for attitude control on the way home, kg.
const jetReserve=60
// The correction that the planned cutoff leaves (4.8 ft/s, table 8.6-II), m/s.
const plannedCorrection=1.5
// How fast the clock runs while the computer finishes a turn, and when it takes over by itself.
const crewTurnRate=4,lastHandover=15
// How fast it runs while the crew finishes a burn that the player was offered.
const crewFinish=1.5
/** Nominal ramp time around a moment that is watched slowly (ramp in pace.ts). */
const slowing=1.72,hurriedSlowing=.7
/** The entry computer rolls Columbia when it sees fit, and the clock follows
 * the roll. It cannot slow down ahead of that, so it changes by no more than
 * this many e-foldings a screen second. The ramps to known events are gentler. */
const entryEase=5
const seconds=(v:number)=>Math.abs(v).toFixed(1)+' s '
const endAt:Partial<Record<Phase,number>>={
  count:0,sic:SEP1,sii:SEP2,sivb:SECO,park:TLI,tli:TLI_END,separate:GET.csm,extract:GET.extract,
  doi:GET.doi+30,low:GET.pdi,brake:GET.pdi+P64,approach:GET.pdi+TAKEOVER,
  orient:GET.entry,
}
const physicsStep=1/60
/** A shot of the bulk sample played faster than this is a distant one. The
 * hands and tools are then posed once a drawn frame, not on every step:
 * at 26x that was 25 times a frame, and the display fell to ten a second. */
const coarseAbove=3
const fromAfar=(a:State['astronaut'],rate:number)=>rate>coarseAbove&&a.work===job.bulk&&!a.staging
export function flightStep(s:State){
  // Oversample line stretch and reefed inflation so a 0.54× tracking
  // shot can still advance every display frame at 60 Hz.
  return s.phase==='entry'&&s.heat.switchAt>=0||s.phase==='drogue'&&s.age<1.75||
    s.phase==='mains'&&s.age<3?physicsStep*.5:physicsStep
}
export function coasting(s:State){
  if(activeCabin(s))return false
  const {phase:p,leg}=s
  return p==='landed'||p==='return'||isCoast(p)&&!(p==='orbit'&&leg===1)||p==='undock'&&leg===1||p==='link'||p==='tei'&&leg!==2
}
export const coastRate:Partial<Record<Phase,number>>={park:1,outward:1,orbit:1,low:1,rendezvous:1,inward:1}
export const earthViews=[
  {time:1185,label:'Canary Islands'},
  {time:1440,label:'Sahara'},
  {time:5715,label:'Gulf of Mexico'},
  {time:Math.floor(lastSunset)-17,label:'Orbital sunset'},
  {time:10130,label:'Pacific sunrise'}
]
/** Seconds before the ring lets go that the clock is already at real time. */
const stagingLead=4
/** Seconds the tower and cover stay in view after release (discarded.escape.visible in world/discard.ts). */
export const towerWatch=25
export const inputFree = ['count','tli','capture','doi','low','brake','approach','rise','rendezvous','depart','mains','splash'] as Phase[]

/** Mission director. All velocities/positions evolve in simulation time.
 * Checklist holds stop the clock. Accelerated coasts use the same force law. */
export const fieldNames={contingency:'Contingency sample',station:'Equipment bay',flag:'Mission flag',bulk:'Bulk sample',inspection:'Inspect Eagle',science:'Science package',crater:'Little West crater',cores:'Soil cores',basalt:'Basalt sample',boarding:'Board Eagle'} as const
export type FieldStart=keyof typeof fieldNames
const fieldJob:Record<FieldStart,number>={contingency:job.contingency,station:job.station,flag:job.flag,bulk:job.bulk,inspection:job.inspection,science:job.fetch,crater:job.coreA,cores:job.coreA,boarding:job.board,basalt:job.tools}
export function trainingPoint(point?:string|null):FieldStart|null{
  return point&&Object.hasOwn(fieldNames,point)?point as FieldStart:null
}

export class Mission {
  s:State
  checkpoint:State
  readonly practice=new Map<Stage,State>()
  get cabin(){
    const j=activeCabin(this.s)
    if(!j||this.s.failure)return
    return {
      set:(id:string,position:string,show=false)=>{
        const stage=j.stage,line=j.line
        const ok=operate(j,id,position,this.s.time,show)
        if(ok&&(stage!==j.stage||line!==j.line)){
          if(stage!==j.stage)this.cabinMark()
          else this.checkpoint=copy(this.s)
        }
        return ok
      },
      show:()=>demonstrate(j,this.s.time),
      key:(name:Key)=>operateKey(j,name,this.s.time)
    }
  }
  configureCabin(enabled=true){
    const s=this.s
    if(s.cabin||s.level==='easy')return
    s.cabinMode=enabled?s.level:undefined
    if(enabled&&s.phase==='loi'){
      if(!openInsertion(s,s.level,s.orbit))return this.fail('Lunar approach outside the capture corridor')
      s.signal=earthVisible(s)
      this.practice.set(s.cabin!.stage,copy(s))
    }
    this.checkpoint=copy(s)
  }
  // Cabin points contain only the current insertion, before any
  // moonwalk prints. They need no extra snapshot compression.
  get practicePoints(){
    return this.s.cabin?[...this.practice.values()].filter(p=>p.time<=this.s.time):undefined
  }
  restorePractice(points?:State[]){
    this.practice.clear()
    if(!this.s.cabin)return
    for(const p of [...points??[],this.checkpoint]){
      if(p.cabin&&p.time<=this.s.time&&!this.practice.has(p.cabin.stage))this.practice.set(p.cabin.stage,p)
    }
  }
  repeat(stage:Stage){
    const point=this.practice.get(stage)
    if(!point||!this.s.cabin||point.time>this.s.time)return false
    this.checkpoint=copy(point)
    if(this.checkpoint.cabin)this.checkpoint.cabin.crew=false
    this.retry()
    return true
  }
  private cabinMark(){
    const s=this.s,j=activeCabin(s)
    if(!j||!['program','prepare','align','test','enable','monitor','authorise','burn','secure','residuals','orbitCheck','confirmOrbit','idle'].includes(j.stage))return
    this.checkpoint=copy(s)
    this.practice.set(j.stage,this.checkpoint)
  }
  onPhase?: (s:State)=>void
  /** Interior 60 Hz steps between two displayed views of the EVA.
   * The final step is always available to the ordinary frame. */
  onSurfaceStep?: (s:State)=>void
  onRadio?: (line:Line,entry:RadioEntry)=>void
  accum=0
  private readonly between=new Between()
  /** Draw the walk at the moment of this display frame (between.ts). */
  drawn<T>(show:()=>T){return this.between.draw(this.s,this.accum/physicsStep,show)}
  rate=0
  fast=false
  /** A second request to hurry. Only has an effect together with fast. */
  rush=false
  private seated=0
  /** Wall seconds that a routine step has waited for the crew. */
  settled=0
  autoPlay=false
  setAutoPlay(value:boolean){
    if(value===this.autoPlay)return
    this.autoPlay=value
    const s=this.s
    if(activeCabin(s))s.cabin!.crew=value
    if(value&&s.phase==='eva')s.astronaut.pilotWalk=undefined
    if(!value){
      // Give the controls back in the same frame of reference.
      if(isDock(s.phase))s.docking.auto=false
      if(s.phase==='arm')s.walk=false
      if(s.phase==='eva')s.astronaut.move=false
      if(s.phase==='final'&&this.hard)s.descent.manual=true
      if(s.hands==='crew'&&timed(s)&&!activeCabin(s))s.hands=''
    }
  }
  /** The last thing to tell the player about a timed task. A new object each time. */
  told?:{text:string,seconds:number}
  private tell(text:string,seconds=9){this.told={text,seconds}}
  private switches=0
  constructor(level:Difficulty,flag='us') {
    this.s=freshGame(level,flag)
    loadPower(this.s.power,this.s.time)
    this.checkpoint=copy(this.s)
    this.transition('arm')
  }
  // A tag of 'line:tape' or 'line:script' limits the call to one kind of voice.
  call=(line:Line,tag:string=line,time?:number)=>{
    const s=this.s
    if(s.flags.includes(tag))return
    s.flags.push(tag)
    const only=tag.endsWith(':tape')?'tape':tag.endsWith(':script')?'script':undefined
    this.say(line,time,only)
  }
  // A call that a jump carried the clock past. Log it at its own time.
  private owed(line:Line,time:number){
    if(this.s.time>=time)this.call(line,line+':tape',time)
  }
  say(line:Line,time=this.s.time,only?:RadioEntry['only']) {
    const s=this.s
    const entry:RadioEntry={line,time,...(only?{only}:{})}
    s.log.push(entry)
    if(s.log.length>160)s.log.shift()
    this.onRadio?.(line,entry)
  }
  fail(reason:string) {
    this.s.failure=reason
    this.s.running=false
    this.s.hold=false
    return false
  }
  transition(next:Phase,hold=false) {
    const s=this.s
    const realTime=this.rate===1&&between(s.phase,'service','mains')&&between(next,'orient','splash')
    s.phase=next;s.age=0;s.order=false;s.approvedAt=0;s.leg=0;s.notice='';s.hold=hold
    s.hands='';s.moment=0;s.armed=0;s.turn=null
    s.target=endAt[next]??0
    s.running=!['hatch','ready','loi','undock','pdi','landed','return','link','tei','service','complete'].includes(next)
    if(next==='loi'&&s.cabinMode){
      if(!openInsertion(s,s.cabinMode,s.orbit))this.fail('Lunar approach outside the capture corridor')
      else s.cabin!.crew=this.autoPlay
    }
    if(next==='sii'&&s.level!=='easy')s.target=ESCAPE
    if(next==='outward'||next==='inward')s.transferOrigin={time:s.time,path:{...s.path!},mass:s.telemetry.mass,sps:s.sps,smRcs:s.smRcs}
    else s.transferOrigin=null
    if(next==='outward')s.target=GET.outboundFix
    if(next==='inward')s.target=GET.inboundFix
    if(isMoon(next))s.signal=earthVisible(s)
    if(next==='pdi'){
      Object.assign(s.descent,pdiStart())
      s.descent.h=s.orbit.r-localDatum
      s.descent.tilt=89.679695
      s.descent.vx=s.orbit.v-SURFACE_V
    }
    if(next==='orbit'){
      s.target=GET.loi2
      const start={...s.orbit}
      lunarCoast(start,s.time,GET.loi2)
      s.descent.circularizePitch=circularization(start,s.telemetry.mass).startAngle
    }
    if(next==='undock'){
      const start={...s.orbit}
      lunarCoast(start,s.time,GET.doi)
      s.descent.doiPitch=descentOrbitBurn(start,DPS.beforeDOI).startAngle
    }
    if(next==='rendezvous')s.target=events[0]
    if(next==='tei'){
      s.running=true
      s.target=s.time+releaseTime
    }
    if(next==='capture'||next==='depart'||next==='rise')s.target=s.time+s.burn!.duration
    if(next==='capture'&&s.cabin){
      s.hands='crew'
      s.target+=5 // watchdog only. P40 commands the actual cutoff.
    }
    if(next==='final')terminalHandover(s)
    if(next==='arm')s.time=firstTime
    if(next==='ready'&&s.time<hatchClose)this.clock(hatchClose)
    if(next==='count')s.time=-10
    if(next==='splash'){
      s.stats.waterAt=s.time;s.stats.splash=s.heat.speed
      const seconds=s.time-GET.splash
      s.sea=contact(s.stats.splash,seconds,undefined,seconds*windSpeed*lee.x,seconds*windSpeed*lee.z,s.heat.mains,s.heat.hang)
      s.power.afloat=true
    }
    if(next==='complete')s.running=false
    if(next==='park')s.trim=s.trimTarget=0
    if(next==='tli')s.manualInjection=false
    if(next==='separate'){
      s.manualInjection=false
      s.telemetry.pitch=pitchProgram(TLI_END)+s.trim
      s.orbit=transferOrbit(s.path!,s.time)
    }
    if(next==='extract'&&s.time>=GET.extract){s.target=s.time;s.running=false}
    if(isCoast(next))Object.assign(s.telemetry,{flow:0,thrust:0,drag:0,g:0,q:0,count:0})
    if(next==='entry'){
      s.entryAt=s.time
      s.trim=s.trimTarget=0
      beginEntry(s.orbit,s.heat,groundTrack({phase:next,time:s.time,orbit:s.orbit,path:s.path}))
      s.path=null
      Object.assign(s.telemetry,{g:s.heat.g,mach:s.heat.mach,q:s.heat.q})
    }
    if(next==='eva'){
      s.astronaut.heading=-Math.PI/2
      restoreSuits(s)
    }
    this.rate=realTime?1:0;this.fast=false
    this.accum=0
    const line=queues[next]
    // The report that the crew is aboard waits until it is true.
    if(line&&next!=='hatch')this.say(line)
    const own=scripted[next]
    if(own)this.call(own,own+':script')
    this.checkpoint=copy(s)
    this.cabinMark()
    this.onPhase?.(s)
  }
  retry() {
    this.s=copy(this.checkpoint)
    this.told=undefined;this.settled=0;this.rush=false;this.switches=0
    if(this.s.cabin)this.s.cabin.crew=this.autoPlay
    this.accum=0;this.rate=0;this.fast=false
    this.onPhase?.(this.s)
  }
  get guided(){return this.s.level==='easy'}
  get medium(){return this.s.level==='medium'}
  get hard(){return this.s.level==='hard'}
  get pending(){return this.s.target-this.s.time}
  get views(){
    const s=this.s
    if(!s.running||s.failure||s.hold||activeCabin(s))return []
    if(s.phase==='rendezvous'&&s.leg>=3){
      const windows=[
        {time:458306,label:'First course correction'},
        {time:459206,label:'Second course correction'},
        {time:460195,label:'Columbia in sight'},
        {time:460278,label:'Final braking'},
        {time:460530,label:'Docking attitude'}
      ]
      return windows.filter(v=>v.time>s.time+1&&v.time<s.target)
    }
    if(s.phase==='orbit'&&s.leg===1||s.phase==='rendezvous'&&activePulse(s))return []
    if(isMoon(s.phase))return lunarViews(s)
    if(s.phase!=='park'&&s.phase!=='tli')return []
    return earthViews.filter(view=>view.time>s.time+1&&(view.time<TLI||this.guided&&(s.phase==='tli'||s.order)))
  }
  advanceView(t:number){
    if(activeCabin(this.s))return
    if(!this.views.some(view=>view.time===t))return
    const s=this.s
    // Never pass a command window the player has yet to confirm. Use
    // the same coast propagator and thrust integration as live flight.
    if(isMoon(s.phase))this.step(t-s.time)
    if(s.phase==='park')this.step(Math.min(t,TLI)-s.time)
    while(s.time<t-1e-6&&s.phase==='tli'&&s.running&&!s.failure){
      this.step(Math.min(physicsStep,t-s.time))
    }
    this.accum=0
    this.rate=1
  }
  get travelling(){
    return !this.rate&&(!this.hard||this.fast||this.autoPlay)&&transferReady(this.s)
  }
  // Predict the rest of this actual flight, including the clearance and
  // correction impulses. The live spacecraft and resource ledger stay intact.
  trajectory(){
    const ghost=new Mission(this.s.level,this.s.flag)
    ghost.s=copy(this.s)
    const s=ghost.s,origin=s.transferOrigin,outbound=s.phase==='outward'
    // Retain the track already flown when resuming from a save or
    // switching back to the automatic crossing after a manual coast.
    if(origin){
      s.time=origin.time;s.age=0;s.leg=0;s.order=true;s.path={...origin.path}
      s.telemetry.mass=origin.mass??s.telemetry.mass
      s.sps=origin.sps??s.sps;s.smRcs=origin.smRcs??s.smRcs
      s.orbit=transferOrbit(s.path,s.time)
      s.target=outbound?GET.outboundFix:GET.inboundFix
    }
    const t=s.time,end=travelEnd(s)
    const samples=[projectPath(s.path!,s.time)]
    for(let i=1;i<=240;i++){
      const next=t+(end-t)*Math.min(.999999999,.5-.5*Math.cos(i*Math.PI/240))
      while(s.time<next-1e-7&&!s.failure&&s.path&&!s.hold){
        const prev=s.time,leg=s.leg
        ghost.step(next-s.time)
        if(s.time<=prev)break
        if(leg!==s.leg&&s.path&&s.time<next-1e-7)samples.push(projectPath(s.path,s.time))
      }
      if(s.failure||!s.path||s.hold||s.phase!==(outbound?'outward':'inward'))break
      samples.push(projectPath(s.path,s.time))
    }
    return samples
  }
  get compressRecovery(){return !this.rate&&(this.autoPlay||!this.hard&&(this.guided||this.s.sea.pumpAt>=0))}
  get indicatedRate(){
    return this.speedFactor*(this.s.phase==='splash'?clockRatio(this.s.sea,this.compressRecovery):1)
  }
  // What the last frame of an entry left the clock at. Any other state, after
  // a seek or a choice of speed, starts on the rate it asks for.
  private eased={state:undefined as State|undefined,time:0,fast:false,rate:0}
  private ease(from:number,wall:number){
    const e=this.eased,goal=this.askedRate
    e.state=goal&&!this.rate&&this.s.phase==='entry'?this.s:undefined
    e.time=this.s.time;e.fast=this.fast
    const most=Math.exp(entryEase*wall)
    e.rate=clamp(goal,from/most,from*most)
  }
  /** Flight seconds per second on the wall: what the clock runs at, and shows. */
  get speedFactor(){
    const e=this.eased,goal=this.askedRate
    return goal&&!this.rate&&e.state===this.s&&e.time===this.s.time&&e.fast===this.fast&&this.s.phase==='entry'?e.rate:goal
  }
  private get askedRate() {
    const s=this.s,p=s.phase
    if(!s.running||s.hold||s.failure)return 0
    // The ten seconds of the count are heard as recorded. Liftoff clears the
    // radio, so a faster clock would cut the tape at "ignition sequence start".
    if(p==='count')return 1
    const cabin=activeCabin(s)
    if(cabin)return cabinPace(cabin,s.time,this.fast,this.rate)
    if(s.cabin?.stage==='done'&&s.time-s.cabin.since<7)return 1
    if(this.travelling)return transit(s,0,this.fast).rate
    const coastSpeed=coastRate[p]
    const selected=this.rate
    const hurried=!selected&&this.fast
    const automatic=!selected&&(!this.hard||this.autoPlay||hurried)? entryPace(s,this.fast)||adaptive(s,this.fast,this.autoPlay):0
    let rate=selected||automatic||coastSpeed||(p==='tli'||p==='arm'||isDock(p)||p==='eva'||p==='splash'||isMoon(p)?1:
      p==='mains'?24:p==='drogue'?5:10)
    if(hurried){
      if(!automatic)rate*=hastenGain
      if(this.rush)rate*=rushGain
      // Slow down again in time for a decision that is still the player's.
      if(!this.guided&&!s.order&&!s.leg&&sequenced.includes(p))rate=Math.min(rate,Math.max(1,(this.pending-stageWindow)*decisionPace))
    }
    if(this.hard&&!this.autoPlay&&!selected&&!hurried)rate=Math.min(rate,coastSpeed||3)
    if(coastSpeed&&this.pending<50&&!s.order&&p!=='low'&&p!=='rendezvous'&&s.leg===0&&this.medium)rate=Math.min(rate,5)
    if(!this.hard&&['sic','sii','sivb'].includes(p)&&this.pending<18&&!s.order)rate=Math.min(rate,1.5)
    if(!selected&&this.hard&&((p==='sic'&&s.time<14)||(['sii','sivb','tli','rise','depart'].includes(p)&&s.age<4)))rate=1
    if(!this.hard&&p==='final'&&s.descent.h<20)rate=Math.min(rate,1)
    // Real time for the count, and for as long as the player has the task.
    if(timed(s)){
      const open=mine(this)||this.guided&&!s.hands&&!this.autoPlay
      const before=open?standby:p==='return'&&!hurried?armFrom+1:0
      if(before)rate=Math.min(rate,Math.max(1,(untilMoment(s)-before)*decisionPace))
      // The crew has just taken it over. Do not rush past the moment that was on offer.
      // Slow down before it. Until then only a crew that flies by itself is sure to take it.
      if((s.hands==='crew'||this.autoPlay)&&isCutoff(p)&&!hurried)rate=Math.min(rate,ramp(rate,untilMoment(s)-standby,slowing,crewFinish))
    }
    // The interstage ring and then the escape tower with its cover fly off here.
    // At a faster clock they are gone in a frame or two, so they are watched in real time.
    if(p==='sii')rate=Math.min(rate,ramp(rate,Math.max(RING-stagingLead-s.time,s.time-ESCAPE-towerWatch),hurried?hurriedSlowing:slowing))
    if(p==='orient'&&s.turn)rate=Math.min(rate,!s.shield?1:Math.abs(s.turn.off)>1?crewTurnRate:Infinity)
    // The first helicopters come in while Columbia hangs under its parachutes.
    if(p==='mains'&&!selected)rate=Math.min(rate,flyingRate(s.time-GET.splash))
    // On the water the checklist clock keeps to that limit. This one may add to it only while none is on its way.
    if(p==='splash'&&!selected)rate=mix(1,rate,quietSky(recoveryTime(s.sea)))
    const h=s.orbit.r-EARTH.radius
    if(selected&&!this.hard&&((p==='entry'&&h<9500&&!s.order)||(p==='drogue'&&h<3900&&!s.order)||(p==='mains'&&h<55)))rate=Math.min(rate,1)
    return rate
  }
  /** Collins and Aldrin are still climbing in. Nobody has to act yet. */
  get boarding(){return this.s.phase==='hatch'&&this.seated<seatingTime}
  advance(wall:number,controls:Input) {
    const boarding=this.boarding
    this.seated=this.s.phase==='hatch'?this.seated+wall:0
    if(boarding&&!this.boarding)this.call('boarded')
    if(!this.autoPlay){
      const busy=controls.x||controls.y||controls.z||controls.turn||controls.jump
      if(this.s.phase==='orient'&&!this.s.shield)this.s.turn??=startTurn(this.s.age)
      this.setSwitches(controls)
      this.settled=routine(this)&&!busy?this.settled+wall:0
      if(this.settled&&(this.fast||this.settled>=dwell(this.s))){this.settled=0;crewCommand(this)}
      return this.advanceClock(wall,controls)
    }
    const s=this.s
    if(!s.flags.includes('auto-play'))s.flags.push('auto-play')
    if(aligning(s))crewAlignment(s,wall)
    // Let the crew take their seats before they report the cabin ready.
    if(this.boarding)return
    // And hear the report and the radio check out, as at the player's pace.
    const waits=hearOut.includes(s.phase)
    this.settled=waits?this.settled+wall:0
    if(waits&&this.settled<dwell(s))return
    this.settled=0
    crewCommand(this)
    this.advanceClock(wall,neutral())
    // Complete any gate reached on this tick before exposing the frame.
    // advanceClock never steps over a change of phase or a contact stop.
    if(s.hold)crewCommand(this)
  }
  // The two launch switches are keys. Each press counts once.
  private setSwitches(i:Input){
    const down=(i.x<0?1:0)|(i.y<0?2:0),pressed=down&~this.switches
    this.switches=down
    if(this.s.phase!=='return'||!asked(this))return
    if(pressed&1)this.arm(0)
    if(pressed&2)this.arm(1)
  }
  private arm(step:number){
    const s=this.s,due=s.armed??0
    if(step<due)return
    if(step>due)return this.tell('First '+launchSteps[due]+'.',3)
    if(untilMoment(s)>armFrom)return this.tell('Wait for 5.',3)
    s.armed=step+1
  }
  // Easy asks first. The second press, and the only one at the other levels, cuts the engine.
  private cutEngine(){
    const s=this.s
    if(offered(this)){s.hands='player';return}
    if(!mine(this)||!isCutoff(s.phase))return
    if(untilMoment(s)>margin[s.phase][s.level].early)return this.tell(s.phase==='capture'?'Too soon. Columbia is still too fast.':'Too soon. Columbia is still too slow.',3)
    this.byHand=true
    this.stop()
  }
  private stop(){
    const s=this.s
    s.moment||=s.target
    s.target=s.time
    this.event()
  }
  /** The player stopped the engine, and not the crew at the last moment. */
  private byHand=false
  // Who stopped the engine, for the result. Read once.
  private cutter(){const hand=this.byHand;this.byHand=false;return hand?'Engine off ':'You missed the moment, so the crew stopped the engine '}
  /** The crew takes a timed task, even when it is already late. */
  crewTiming(){
    const s=this.s,late=!!s.moment&&s.time>=s.moment
    s.hands='crew'
    if(late&&isCutoff(s.phase))this.stop()
    else if(late)this.act()
  }
  /** How much faster than life the flight is being watched, for motion that must stay calm. */
  private pace=1
  private advanceClock(wall:number,controls:Input) {
    if(aligning(this.s)){
      // Turning a handle takes the job back from the crew.
      if(controls.x||controls.z)this.s.astronaut.crewAligns=false
      if(this.s.astronaut.crewAligns)crewAlignment(this.s,wall)
      else trimLaser(this.s,wall,controls)
    }
    if(this.s.phase==='eva'&&this.s.hold&&this.s.astronaut.exitTime===padAt&&controls.jump&&!this.s.astronaut.jumpHeld){
      this.s.astronaut.jumpHeld=true
      this.act()
    }
    if(this.s.phase==='eva'&&!controls.jump)this.s.astronaut.jumpHeld=false
    const rate=this.speedFactor
    if(!rate)return
    this.pace=rate
    const s=this.s,p=s.phase,leg=s.leg
    if(this.travelling){
      const {stop}=transit(s,wall,this.fast)
      // A frame can straddle the correction. Stop at its exact epoch,
      // apply the impulse and carry the unused time into the next leg.
      while(s.time<stop-1e-8&&s.phase===p&&s.running&&!s.hold&&!s.failure){
        const before=s.time
        this.step(stop-s.time)
        if(s.time<=before)break
      }
      this.accum=0
      return
    }
    const intervene=!this.rate&&(p==='final'&&(controls.x||controls.y||controls.z)||
      p==='entry'&&s.heat.speed>300&&controls.x)
    this.accum+=wall*(intervene?Math.min(1,rate):rate)
    // Powered flight, contact and entry use a fixed step, including during
    // time acceleration. Round to the nearest frame to avoid alternating
    // double steps and stationary frames on 16.6 / 16.7 ms display ticks.
    // Kepler coasts accept an arbitrary elapsed time exactly.
    const coast=coasting(s)
    for(let n=0;n<7201;n++){
      const dt=coast?Math.min(120,this.accum):flightStep(s)
      if(this.accum<(coast?1e-9:dt*.5))break
      this.accum-=dt
      if(n&&p==='eva'&&wall*rate<=.48&&!fromAfar(s.astronaut,rate))this.onSurfaceStep?.(s)
      // A time-warp frame can cross the entire legal arming interval.
      if(this.autoPlay&&!this.guided&&!s.order&&(p==='sic'||p==='sii'||p==='sivb'||p==='entry'||p==='drogue'))crewCommand(this)
      if(p==='eva')this.between.note(s)
      this.step(dt,controls)
      if(s.phase!==p||s.leg!==leg||s.failure||s.hold||!s.running){this.accum=0;break}
    }
    // This epoch travels with a save or rewind. The automatic ramp
    // depends on the speed choice, never on which camera is displayed.
    if(this.rate&&orbitWindow(s))s.lastFixedOrbit=s.time
    if(p==='entry')this.ease(rate,wall)
  }
  clock(t:number){
    if(t>this.s.time){
      const s=this.s
      if(between(s.phase,'landed','return'))s.orbit.theta-=MOON.omega*(t-s.time)
      if(s.phase==='undock'){
        const used=13.9*LB*(t-s.time)/(GET.doi-GET.undock+3)
        s.telemetry.mass-=used
        s.rcs-=used
      }
      const loss=serviceLoss(s.time,t)
      if(loss>0){
        s.smRcs-=loss*rcsShare
        if(s.smRcs<0)this.fail(failures.fuel)
        if(s.phase==='outward'||s.phase==='loi'&&s.cabin||s.phase==='orbit'&&s.leg!==1||s.phase==='link'||s.phase==='tei'||s.phase==='inward'){
          s.telemetry.mass-=loss
        }
      }
      tickPower(s.power,s.time,t)
    }
    this.s.time=t
  }
  coastTo(t:number,lunar=true) {
    const s=this.s
    if(s.phase==='outward'&&s.path&&s.time<GET.clearance&&t>=GET.clearance){
      propagate(s.path,s.time,GET.clearance)
      this.clock(GET.clearance)
      s.path.pulse={...clearance}
    }
    if(s.path) {
      const pulse=s.path.pulse
      const e=s.telemetry
      if(pulse&&pulse.span>0){
        const dt=clamp(Math.min(t,pulse.at+pulse.span)-Math.max(s.time,pulse.at),0,pulse.span)
        const dv=magnitude(pulse)*dt/pulse.span
        if(s.phase==='outward'){
          if(!this.useSps(dv))return
        }else if(s.phase==='inward'){
          const spent=e.mass*(1-Math.exp(-dv/(G0*jetIsp)))
          s.smRcs-=spent;e.mass-=spent
        }
      }
      propagate(s.path,s.time,t)
      s.orbit=transferOrbit(s.path,t)
      if(s.phase==='outward'||s.phase==='inward'){
        const isp=s.phase==='outward'?shortIsp:jetIsp
        const rate=pulse&&s.path.pulse?magnitude(pulse)/pulse.span:0
        Object.assign(e,{thrust:rate*e.mass,g:rate/G0,flow:rate*e.mass/(G0*isp),count:rate?(s.phase==='outward'?1:4):0})
      }

    }else if(s.phase==='orbit'||s.phase==='undock'||s.phase==='low')lunarCoast(s.orbit,s.time,t)
    else if(s.phase==='park')ventedCoast(s.orbit,s.time,t)
    else coast(s.orbit,lunar?MOON:EARTH,t-s.time)
    this.clock(t)
  }
  useSps(dv:number,mass=this.s.telemetry.mass){
    const fuel=mass*(1-Math.exp(-Math.abs(dv)/(G0*shortIsp)))
    this.s.sps-=fuel
    this.s.telemetry.mass-=fuel
    this.s.telemetry.prop=this.s.sps
    return this.s.sps>=0||this.fail(failures.fuel)
  }
  scalarMass(mass:number,stage=4,prop=this.s.sps,capacity=SPS.load) {
    Object.assign(this.s.telemetry,{mass,stage,flow:0,thrust:0,count:0,prop,capacity,g:0,q:0,mach:0,drag:0})
  }
  program(b:Burn,mass:number){
    this.s.burn=b
    this.s.burnMass=mass
    this.s.trim=this.s.trimTarget=0
  }
  /** Queue a checklist action for the right point on the path. Chapter
   * generation can still execute the same action at the boundary directly. */
  proceed(){
    const s=this.s
    if(s.failure||activeCabin(s))return
    if((s.phase==='separate'||s.phase==='extract')&&s.running){
      s.order=true
      return
    }
    if(s.phase==='undock'&&s.gear&&s.time<GET.doi){
      if(s.age<gearTime)return
      s.order=true
      if(!s.running||s.age>=inspectTime)this.leaveFormation()
      return
    }
    if(s.phase==='return'&&timed(s)){
      if(offered(this)){
        s.hands='player'
        if(this.checkpoint.phase==='return'&&this.checkpoint.order)this.checkpoint.hands='player'
      }else if(asked(this))this.arm(2)
      return
    }
    if(s.phase==='landed'||s.phase==='return'){
      const target=s.phase==='landed'?porchTime:GET.liftoff
      if(s.time<target){
        s.order=true;s.running=true;s.target=target
        return
      }
    }
    if(s.phase==='link'&&s.time<GET.discard){
      s.order=true;s.running=true;s.target=GET.discard
      return
    }
    if(s.phase==='tei'){
      if(s.age<2.2||s.order)return
      s.order=true
      if(!s.running)this.clearEagle()
      return
    }
    this.act()
  }
  private clearEagle(){
    const s=this.s
    s.running=true;s.leg=1;s.target=GET.finalSep
    this.rate=0;this.fast=false;this.accum=0
  }
  // The minus-X SM jets delivered 2.2 ft/s over 7.2 seconds at
  // 130:30:01 GET. Use the measured mean acceleration in the local
  // orbital frame, and charge the SM RCS for the corresponding impulse.
  private clearance(dt:number){
    const s=this.s,e=s.telemetry
    const a=2.2*.3048/clearanceSeconds
    for(let left=dt;left>1e-9;left-=physicsStep)fly(s.orbit,MOON.mu,Math.min(left,physicsStep),0,-a)
    const spent=-e.mass*Math.expm1(-a*dt/(G0*jetIsp))
    s.smRcs-=spent
    if(s.smRcs<0)return this.fail(failures.fuel)
    e.mass-=spent
    e.thrust=a*e.mass;e.count=4;e.flow=e.thrust/(G0*jetIsp);e.g=a/G0
    this.clock(s.time+dt)
    return true
  }
  private leaveFormation(){
    const s=this.s
    s.leg=1;s.running=true;s.target=GET.doi
    s.notice=''
    this.rate=0;this.fast=false;this.accum=0
  }
  // Player orders are separate from the event clock. The sequencer executes
  // only armed commands at their historical or computed cutoffs.
  act() {
    const s=this.s,p=s.phase
    if(s.failure||activeCabin(s))return
    s.notice=''
    if(sequenced.includes(p)){
      if(s.order||s.leg>0)return
      if(['sic','sii','sivb'].includes(p)&&!this.guided&&this.pending>stageWindow){
        if(this.hard)this.fail('Sequencer armed before the flight window')
        else s.notice='Wait for the final 15 seconds before arming.'
        return
      }
      s.order=true;s.approvedAt=s.time
      if(s.hold){s.hold=false;this.event()}
      return
    }
    switch(p){
      case 'arm': s.walk=!s.walk;break
      case 'hatch':this.call('boarded');s.hatch=true;this.transition('ready');break
      case 'ready':
        if(s.power.stacks.some(x=>!x)){s.notice='Connect all three fuel cells in Systems.';break}
        this.transition('count');break
      case 'tli':
        s.manualInjection=!s.manualInjection
        this.fast=false
        this.say(s.manualInjection?'manual':'aid')
        break
      case 'separate':
        this.coastTo(Math.max(s.time,GET.csm),false)
        s.docking=port(true);this.scalarMass(CSM,4,s.smRcs,smRcs)
        this.transition('transpose');break
      case 'transpose':case 'dock':
        if(s.docking.roll>0||s.docking.contactAge>=0)break
        if(this.hard){s.notice='RCS under manual control.';break}
        s.docking.auto=!s.docking.auto
        // Collins was alone in Columbia for the second docking, and the two
        // lines about the controls belong to the lunar module pilot.
        if(p==='transpose')this.say(s.docking.auto?'aid':'manual')
        break
      case 'extract':
        this.coastTo(Math.max(s.time,GET.extract),false)
        this.owed('detach',heard.detach)
        // A fitted net separation impulse is applied at adapter ejection.
        // Local RCS and docking motion are handled separately.
        s.path!.vx+=ejection.x;s.path!.vy+=ejection.y;s.path!.vz+=ejection.z
        s.orbit=transferOrbit(s.path!,s.time)
        this.scalarMass(s.telemetry.mass+LM)
        this.transition('outward');break
      case 'loi': {
        const target=captureTarget()
        const mass=s.telemetry.mass
        const burn=captureBurn(s.orbit,target,mass)
        if(!Number.isFinite(burn.duration+burn.startAngle+burn.endAngle)||burn.duration<270||burn.duration>430){this.fail('Lunar approach outside the capture corridor');break}
        this.program(burn,mass)
        this.transition('capture');break
      }
      case 'capture':case 'depart':this.cutEngine();break
      case 'undock':
        if(!s.gear){s.gear=true;s.running=true;s.age=0;break}
        if(s.age<gearTime&&s.running)break
        if(s.running&&s.age<inspectTime){this.step(inspectTime-s.age)}
        if(s.failure)break
        this.coastTo(Math.max(s.time,GET.doi))
        this.owed('undock',heard.undock);this.owed('wings',heard.wings)
        this.owed('doi',heard.doi)
        this.scalarMass(DPS.beforeDOI,5,DPS.fuel,DPS.fuel)
        this.program(descentOrbitBurn(s.orbit,s.telemetry.mass),s.telemetry.mass)
        this.transition('doi');break
      case 'pdi':
        Object.assign(s.descent,pdiStart())
        s.descent.h=s.orbit.r-localDatum
        s.descent.tilt=89.68
        s.descent.braking=brakingProgram(s.orbit,s.telemetry.mass,-PDI_RANGE)
        this.transition('brake');break
      case 'final':
        if(s.hold){s.hold=false;break}
        this.toggleManual();break
      case 'landed':
        this.clock(Math.max(s.time,porchTime))
        this.transition('eva');break
      case 'eva':evaAction(s);break
      case 'return':{
        this.clock(Math.max(s.time,GET.liftoff))
        // The clearance is owed if the player lifts off before the clock reaches it.
        this.call('rise','rise:tape',heard.clearance);this.call('rise','rise:script',heard.clearance)
        // The last five seconds of the count, as the burn begins.
        this.call('abortStage','abortStage:tape')
        if(mine(this))this.tell('Liftoff on time.')
        const target=ascentCutoff
        s.orbit={r:s.orbit.r,v:-MOON.omega*MOON.radius,u:0,theta:s.orbit.theta}
        s.descent.launchTheta=s.orbit.theta
        const pad=launchAttitude(s.descent.x,s.descent.z)
        this.program(targetBurn(s.orbit,target,APS.initial,[433,40,-4],{...APS,pad},10),APS.initial)
        s.telemetry.pitch=90+pad.pitch
        this.scalarMass(APS.initial,6,APS.fuel,APS.fuel)
        this.transition('rise');break
      }
      case 'link':
        this.coastTo(Math.max(s.time,GET.discard))
        this.scalarMass(separationMass)
        relativeBurn(s.orbit,-recoil,dockPitch/DEG)
        this.transition('tei');break
      case 'tei':{
        if(s.age<2.2&&s.running)break
        if(s.running&&!s.order)this.step(this.pending)
        if(s.time<GET.finalSep)this.coastTo(GET.finalSep)
        const remaining=GET.finalSep+clearanceSeconds-s.time
        if(remaining>1e-7&&!this.clearance(remaining))break
        this.scalarMass(s.telemetry.mass)
        this.coastTo(Math.max(s.time,GET.tei))
        // Consumables and attitude control between jettison and TEI.
        const mass=s.telemetry.mass=Math.min(s.telemetry.mass,36965.7*LB)
        this.program(targetBurn(s.orbit,injectionTarget(),mass,[151,-11,19],teiEngine),mass)
        this.transition('depart');break
      }
      case 'service':
        this.scalarMass(12107.4*LB,7,0,0)
        this.transition('orient');break
      case 'orient':
        if(!s.shield){
          if(s.turn&&!this.autoPlay&&s.hands!=='crew'&&!squared(s.turn)){
            this.tell(Math.abs(s.turn.off)>handover.angle?'The heat shield is not facing forward yet.':'Columbia is still turning. Stop the turn first.',3)
            break
          }
          if(s.turn&&s.hands!=='crew'&&!this.autoPlay)this.tell('Shield forward, '+Math.abs(s.turn.off).toFixed(0)+'° off. The computer holds it from here.')
          s.approvedAt=s.time;s.shield=true;s.hold=false
        }
        break
      case 'entry':case 'drogue':{
        const alt=s.orbit.r-EARTH.radius
        const max=p==='entry'?10000:4450
        if(!this.guided&&alt>max){
          if(this.hard)this.fail('Parachute released above the safe deployment envelope')
          else s.notice='Wait for the deployment window.'
          break
        }
        if(!s.order)s.approvedAt=s.time
        s.order=true
        s.hold=false
        break
      }
      case 'splash':{
        const b=s.sea
        if(b.stableAt>=0)this.transition('complete')
        else if(b.released<0)cutMains(b)
        else if(b.inverted&&b.pumpAt<0)b.pumpAt=b.elapsed
        break
      }
    }
  }
  toggleManual() {
    const s=this.s,d=s.descent
    if(this.hard||s.phase!=='final')return
    d.manual=!d.manual
    d.pilot=false
    d.tiltTarget=d.tilt
    d.powerTarget=d.throttle
    d.rollTarget=d.roll
    d.rod=clamp(s.orbit.u,-4,0)
    this.say(d.manual?'manual':'aid')
  }
  deploy(){
    if(this.s.phase==='entry'){
      this.s.heat.drogue=0
      updateMass(this.s.heat);this.s.telemetry.mass=this.s.heat.mass
      rig(this.s.heat)
      this.transition('drogue')
    }else{
      this.s.heat.mains=0
      updateMass(this.s.heat);this.s.telemetry.mass=this.s.heat.mass
      rig(this.s.heat)
      this.transition('mains')
    }
  }
  // A hold is a playable decision point, never an unpowered stationary orbit.
  require(condition:boolean,reason:string) {
    if(condition)return true
    if(this.guided)this.s.hold=true
    else this.fail(reason)
    return false
  }
  event(){
    const s=this.s,p=s.phase,e=s.telemetry
    const o=s.orbit
    // The player's engine keeps running until they stop it, or the crew does.
    if(isCutoff(p)&&mine(this)&&!s.moment){s.moment=s.target;s.target+=margin[p][s.level].late;return}
    const off=s.moment?s.time-s.moment:0,when=Math.abs(off)<.05?'on time. ':seconds(off)+(off<0?'early. ':'late. ')
    switch(p){
      case 'count':this.transition('sic');break
      case 'sic':
        if(!this.require(s.order,failures.stage))break
        Object.assign(e,stack(SEP1,0))
        this.transition('sii');break
      case 'sii':
        if(!this.guided&&!s.tower) {
          if(!this.require(s.order,failures.escape))break
          s.tower=true;s.order=false;s.target=SEP2;this.call('tower')
          this.checkpoint=copy(s)
          break
        }
        if(!this.require(s.order,failures.stage))break
        Object.assign(e,stack(SEP2,0))
        this.transition('sivb');break
      case 'sivb':{
        if(!this.require(s.order,failures.stage))break
        Object.assign(e,stack(SECO,0))
        const orbit=elements(EARTH,o)
        if(orbit.peri<125000||orbit.apo>290000){this.fail('Failed to achieve a stable parking orbit');break}
        this.transition('park')
        break
      }
      case 'park':
        if(!this.require(s.order,'Missed the injection window'))break
        this.transition('tli');break
      case 'tli':
        Object.assign(e,stack(TLI_END,0))
        if(Math.abs(speed(o)-10841.7)>28){this.fail('Injection velocity outside the transfer corridor');break}
        s.path=outwardVector(o)
        this.transition('separate');break
      case 'separate':case 'extract':
        s.running=false
        this.fast=false
        if(s.order)this.act()
        break
      case 'outward':case 'inward':{
        const lunar=p==='outward'
        if(s.leg===0){
          if(!this.require(s.order,'Midcourse correction window missed'))break
          const delta=correction(s.path!,lunar)
          if(!Number.isFinite(delta.mag)||delta.mag>75||delta.miss>.1){this.fail('Navigation solution outside the correction budget');break}
          if(!lunar&&e.mass*(1-Math.exp(-delta.mag/(G0*jetIsp)))>s.smRcs){this.fail(failures.fuel);break}
          s.path!.pulse=coursePulse(delta,lunar)
          s.mcc=delta.mag
          s.leg=1;s.order=false;s.target=lunar?GET.loi-(s.cabinMode?lead(s.cabinMode):0):GET.sm
          break
        }
        if(lunar) {
          // Project the remaining transfer to get the actual ignition
          // state. The job then integrates through the final coast in
          // the same lunar frame as the powered segment.
          if(s.cabinMode)propagate(s.path!,s.time,GET.loi)
          s.orbit=arrivalOrbit(s.path!,GET.loi)
          s.path=null
          this.scalarMass(e.mass)
          this.transition('loi')
        } else {
          if(o.r<EARTH.radius+2e6||o.r>EARTH.radius+5e6){this.fail('Missed the return corridor');break}
          this.transition('service')
        }
        break
      }
      case 'loi':
        if(s.cabin)startBurn(this,s.cabin)
        break
      case 'capture':
        if(s.moment){
          if(!this.judgeCapture(when))break
        }else if(elements(MOON,o).peri<50000 || elements(MOON,o).apo>380000) {this.fail('Lunar orbit insertion missed');break}
        this.scalarMass(e.mass)
        if(s.cabin)stopped(s.cabin,s.time)
        this.transition('orbit')
        break
      case 'orbit':{
        if(!s.leg){
          if(!this.require(s.order,'Circularization burn missed'))break
          s.cabin=undefined
          this.practice.clear()
          const burn=circularization(o,e.mass)
          if(!Number.isFinite(burn.startAngle)||burn.duration<5||burn.duration>longestRepair){this.fail('Lunar orbit outside the circularization corridor');break}
          this.program(burn,e.mass)
          s.leg=1;s.target=GET.loi2+burn.duration;s.order=false
          this.rate=0;this.fast=false
          break
        }else if(s.leg===1){
          s.leg=2;s.target=GET.undock-3;this.fast=false;this.rate=0
          this.scalarMass(e.mass)
          this.call('loi2')
          break
        }
        this.scalarMass(33683.5*LB,5,DPS.fuel,DPS.fuel)
        this.transition('undock')
        break
      }
      case 'doi': {
        const [dh,du]=pdiError(o)
        if(!Number.isFinite(dh+du)||Math.abs(dh)>.25||Math.abs(du)>12){
          this.fail('Descent orbit missed');break
        }
        this.transition('low')
        break
      }
      case 'low':this.transition('pdi');break
      case 'brake':this.transition('approach');break
      case 'approach':this.transition('final',true);break
      case 'rise':
        if(elements(MOON,o).peri<7500||elements(MOON,o).apo>151000){this.fail('Ascent missed Columbia’s orbital plane');break}
        s.encounter=planEncounter(o,e.mass,s.time)
        if(!s.encounter){this.fail('Ascent outside the rendezvous correction budget');break}
        this.scalarMass(e.mass,6,s.rcs,lmRcs)
        this.transition('rendezvous');break
      case 'rendezvous':
        if(s.leg<events.length-1){
          s.target=events[++s.leg]
          this.rate=0;this.fast=false
        }else{
          s.docking=port(false)
          // From here fly in Columbia's frame and evolve the local offset
          // with the translation controls. Keep the reference orbit moving.
          s.orbit=s.encounter!.columbia
          s.encounter=null
          takeColumbia(s)
          this.transition('dock')
          s.notice=roleNotice
        }
        break
      case 'return':
        if(mine(this)&&s.armed<launchSteps.length){
          this.fail('Liftoff missed. '+launchSteps[s.armed]+' was still outstanding at zero. Complete all three controls in the final five seconds.')
          break
        }
        this.act()
        break
      case 'landed':case 'link':
        this.act()
        break
      case 'tei':
        if(!s.leg){
          this.call('discard')
          if(s.order)this.clearEagle()
          else s.running=false
        }else if(s.leg===1){
          s.leg=2;s.target=GET.finalSep+clearanceSeconds
        }else if(s.leg===2){
          this.scalarMass(e.mass)
          s.leg=3;s.target=GET.tei
          // Predict the ignition attitude from this flight so the slew
          // finishes at the attitude that the guidance law will command.
          const predicted={...o}
          coast(predicted,MOON,GET.tei-s.time)
          s.burn=targetBurn(predicted,injectionTarget(),Math.min(e.mass,36965.7*LB),[151,-11,19],teiEngine)
        }else this.act()
        break
      case 'depart':{
        const target=injectionTarget()
        if(s.moment){
          if(!this.judgeReturn(when,off))break
        }else if(Math.hypot(o.u-target.u,o.v-target.v)>8){this.fail('Trans-Earth injection velocity missed');break}
        this.scalarMass(e.mass)
        s.path=returnVector(o,s.time)
        s.orbit=transferOrbit(s.path,s.time)
        this.transition('inward')
        break
      }
      case 'orient':
        if(!this.require(s.shield,failures.entry))break
        if(Math.abs(o.r-EARTH.radius-EI)>7500||Math.abs(flightPath(o)-entryGamma/DEG)>.72){
          this.fail('Entry angle outside the recovery corridor');break
        }
        this.transition('entry');break
    }
  }
  // What the player's cut has done is read from the orbit itself.
  private judgeCapture(when:string){
    const s=this.s,{low,high}=lunarOrbit(s.orbit),km=(m:number)=>Math.round(m/1000)+' km'
    if(low<clearOfHills)return this.fail('The engine ran too long. This orbit hits the Moon.')
    const start={...s.orbit}
    let repair=Infinity
    if(high<farthestOrbit&&high>nearestFarEnd){
      lunarCoast(start,s.time,GET.loi2)
      const burn=circularization(start,s.telemetry.mass)
      if(Number.isFinite(burn.startAngle))repair=burn.duration
    }
    if(!(repair<=longestRepair))return this.fail(high===Infinity?'Columbia did not slow down enough. The Moon did not capture it.':
      high>lunarOrbit(captureTarget()).high?'The engine stopped too early. This orbit is too high to reach the landing site.':
      'The engine ran too long. This orbit is too low to line up with the landing site.')
    this.tell(this.cutter()+when+'The orbit reaches '+km(high)+' on the far end. The plan is '+km(lunarOrbit(captureTarget()).high)+'.')
    return true
  }
  private judgeReturn(when:string,off:number){
    const s=this.s,path=returnVector(s.orbit,s.time)
    const early=off<0,reason='The engine stopped too '+(early?'early. Columbia is too slow to reach the Earth safely.':'late. Columbia will miss the way back into the atmosphere.')
    if(elements(MOON,s.orbit).a>0)return this.fail('The engine stopped too early. Columbia is still in orbit around the Moon.')
    propagate(path,s.time,GET.inboundFix)
    const delta=correction(path,false),fuel=s.telemetry.mass*(1-Math.exp(-delta.mag/(G0*jetIsp)))
    // Keep what the plan needs for the other uses of these jets.
    if(!(delta.mag<=75)||delta.miss>.1||fuel>s.smRcs-jetReserve)return this.fail(reason)
    this.tell(this.cutter()+when+'The course correction will need '+delta.mag.toFixed(0)+' m/s. The plan is '+plannedCorrection+' m/s.')
    return true
  }
  step(interval:number, i:Input=neutral()){
    const s=this.s,p=s.phase,e=s.telemetry,t=s.time
    // Asked to line up the reflector, the crew works while the clock waits.
    if(s.hold&&s.astronaut.crewAligns&&aligning(s))crewAlignment(s,interval)
    if(s.failure||!s.running||s.hold)return
    const cabin=activeCabin(s),stage=cabin?.stage,cabinLine=cabin?.line
    // A lunar rest can cover many hours in one frame. Split the coast
    // before the countdown so a missed liftoff retries the count itself.
    if(p==='return'&&s.order&&t<GET.liftoff-12&&t+interval>GET.liftoff-12){
      const first=GET.liftoff-12-t
      this.step(first,i)
      if(s.phase===p&&!s.failure)this.step(interval-first,i)
      return
    }
    if(cabin&&interval>physicsStep+1e-8){
      // Keep key contacts and sensor pulses at flight cadence even when
      // a caller asks for a large coast or an accelerated preview.
      const end=t+interval
      while(s.time<end-1e-8&&s.phase===p&&s.running&&!s.hold&&!s.failure&&activeCabin(s)){
        this.step(Math.min(physicsStep,end-s.time),i)
      }
      return
    }
    const dt=(s.target||p==='count')?clamp(this.pending,0,interval):interval
    const next=t+dt
    const o=s.orbit
    s.age+=dt
    s.flown+=dt
    if (s.power.overload>8){this.fail('Main bus voltage collapsed');return}
    if(p==='arm'){
      // An extended walk can hold the checklist at the historical first
      // closure. Never let the clock reach ignition with the crew outside.
      this.clock(Math.min(hatchClose,next))
      const v=i.z?i.z:s.walk?1:0
      walkArm(s,v,dt)
      if(s.armPosition>=hatchDistance){s.armSpeed=0;this.transition('hatch')}
      return
    }
    if(p==='splash'){
      const b=s.sea
      flotationStep(b,dt,this.guided,this.compressRecovery,s.power.main)
      s.power.pumps=b.amps
      this.clock(s.stats.waterAt+b.clock)
      if(crossed(t,s.time,heard.airBoss))this.call('airBoss','airBoss:tape')
      e.g=b.loads
      s.signal=!b.inverted||b.stableAt>=0
      if(b.released>=0&&b.elapsed>=1.4)this.call('freeMains')
      if(b.inverted)this.call('inverted')
      if(b.pumpAt>=0&&b.amps>0)this.call('compressors')
      if(b.inverted&&b.filled>.25&&b.pitch<87*DEG)this.call('rolling')
      if(b.stableAt>=0)this.call('water')
      return
    }
    if (p==='eva'){
      const wait=recordTime(s),outside=s.astronaut.ladder>=1,jumps=s.astronaut.jumps,pilotJumps=s.astronaut.pilotJumps??0
      if(this.autoPlay)crewAlignment(s,dt)
      walk(s,i,dt,(line,tag)=>{
        if(!outside)this.clock(Math.max(s.time,initialClock(s.astronaut.exitTime)))
        this.call(line,tag)
      })
      advanceSoil(s)
      this.clock(outside?Math.max(next,fieldClock(s)):Math.max(s.time,initialClock(s.astronaut.exitTime)))
      // Each tape is heard as the clock crosses it. The President's call needs
      // the flag, and both men: it waits with them (trueClock.ts).
      if(outside&&crossed(t,s.time,heard.desolation))this.call('desolation','desolation:tape')
      if(outside&&crossed(t,s.time,heard.plaque))this.call('plaque','plaque:tape')
      if(s.astronaut.flag&&crossed(wait,recordTime(s),heard.president))this.call('president','president:tape')
      if(s.astronaut.flag&&crossed(wait,recordTime(s),heard.honor))this.call('honor','honor:tape')
      const fault=supportStep(s,t,dt,s.astronaut.jumps-jumps,(s.astronaut.pilotJumps??0)-pilotJumps)
      if(fault)this.fail(fault)
      else if(s.astronaut.work===job.board&&s.astronaut.workAt>=boardTime){
        s.astronaut.done=job.board;s.astronaut.work=0;s.astronaut.workAt=0
        this.transition('return')
      }
      return
    }
    if(p==='landed'||p==='return'){
      // The crew spends these hours on the surface. Advance the Sun,
      // Earth, power system and MET, keeping the landing site fixed.
      this.clock(next)
      if(p==='return'&&s.order&&t<GET.liftoff-12&&s.time>=GET.liftoff-12)this.checkpoint=copy(s)
      if(p==='return'&&crossed(t,next,heard.clearance)){this.call('rise','rise:tape');this.call('rise','rise:script')}
      if(p==='return'&&crossed(t,next,GET.liftoff-armFrom))this.call('abortStage','abortStage:tape')
      if(next>=s.target-1e-6){s.time=s.target;this.event()}
      return
    }
    if(p==='undock'){
      this.coastTo(next)
      if(crossed(t,next,heard.doi))this.call('doi','doi:tape')
      if(crossed(t,next,heard.undock))this.call('undock','undock:tape')
      if(crossed(t,next,heard.wings))this.call('wings','wings:tape')
      s.signal=earthVisible(s)
      if(s.leg===1){
        if(next>=GET.doi-1e-6){s.running=false;this.act()}
        return
      }
      if(s.age>=gearTime)this.call('gear')
      if(s.age>=6)this.call('undock','undock:script')
      if(s.age>=inspectTime-1e-6){
        s.age=inspectTime;s.running=false
        if(s.order)this.leaveFormation()
      }
      return
    }
    if (isDock(p)){
      this.coastTo(next,p==='dock')
      const error=translate(s,i,dt,this.call)
      if(s.notice===roleNotice&&s.age>roleTime)s.notice=''
      if(error){this.fail(error);return}
      if(s.docking.locked){
        if(p==='transpose')this.scalarMass(e.mass)
        else this.scalarMass(e.mass+s.docking.held)
        this.transition(p==='dock'?'link':'extract')
      }
      return
    }
    if(p==='rendezvous'){
      const problem=flyEncounter(s,next)
      if(problem){this.fail(problem);return}
      this.clock(next)
    }else if(p==='loi'&&cabin){
      beforeIgnition(this,cabin,next,dt)
      if(s.failure)return
    }else if(p==='tei'||p==='link'){
      if(p==='tei'&&s.leg===2){
        if(!this.clearance(dt))return
      }else this.coastTo(next)
      if(p==='tei'&&s.age>=4.2)this.call('discard')
    }else if(isCoast(p)&&!(p==="orbit"&&s.leg===1)) {
      const pulsing=!!s.path?.pulse
      this.coastTo(next,p!=='park')
      if(p==='orbit'&&cabin)tickCabin(cabin,next,dt)
      if(p==='park'&&crossed(t,next,heard.tli))this.call('tli')
      if(p==='park'&&crossed(t,next,heard.seco))this.call('seco','seco:tape')
      if(p==='park'&&crossed(t,next,heard.park))this.call('park','park:tape')
      if(p==='outward'&&crossed(t,next,heard.separated))this.call('separated','separated:tape')
      if(p==='separate'&&crossed(t,next,heard.extract))this.call('extract','extract:tape')
      if(p==='extract'&&crossed(t,next,heard.detach))this.call('detach','detach:tape')
      if(p==='outward'&&s.age>10)this.call('detach','detach:script')
      // Armstrong reported the burn complete when the pulse ended.
      if((p==='outward'||p==='inward')&&s.leg===1&&pulsing&&s.path&&!s.path.pulse)this.call('fixed',p+'-fixed')
      if(p==='inward'&&crossed(t,next,heard.tei))this.call('tei','tei:tape')
      if(p==='park'){
        const pitch=mix(pitchProgram(SECO),0,smooth(SECO,SECO+22,next))+smooth(TLI-28,TLI,next)*pitchProgram(TLI)
        Object.assign(e,stack(Math.min(next,TLI-1e-6),0),{g:0,pitch})
      }
      if(p==='separate'){
        // Brief inertial hold, local horizontal, then the inertial TD&E
        // platform. Measure the arc in the launch plane.
        const a=s.orbit.theta/DEG
        const cutoff=pitchProgram(TLI_END)+s.trim+a
        e.pitch=mix(cutoff*(1-smooth(10223,10302,next)),a-separationArc,smooth(11103.9,11440,next))
      }
      if((p==='outward'||p==='inward')&&!s.order&&!s.leg&&this.pending<3600*2)this.call('fix',p+'-fix')
      if(p==='outward'&&s.leg&&crossed(t,next,heard.moon)&&this.pending>540)this.call('moon')
    }else if (p==='orient') {
      this.coastTo(next,false)
      e.mass=CM+(12107.4*LB-CM)*clamp(this.pending/(GET.entry-GET.sm))
      e.pitch=approach(e.pitch,s.shield?173.5:0,dt*2)
      if(s.shield&&this.pending<120)e.pitch=173.5
      if(s.turn){
        stepTurn(s.turn,s.age<clearTime?0:i.x,dt,s.level,s.shield,s.age>=clearTime)
        // The computer takes it just before the air does, if it is close enough.
        if(!s.shield&&this.pending<lastHandover&&squared(s.turn))this.act()
        // The air does not wait. In Easy the crew covers a turn left unfinished.
        else if(!s.shield&&this.guided&&this.pending<lastHandover){
          s.hands='crew';this.act()
          this.tell('You ran out of time, so the crew turned the heat shield forward.')
        }
      }
    }else{
      this.clock(next)
      if(between(p,'count','sivb')||p==='tli'){
        if(t<0){
          Object.assign(e,stack(next,padPressure))
          e.g=1
        }else{
          const cap=this.hard?5:this.medium?1.75:.38
          if(p==='tli'&&s.manualInjection){
            const max=pitchAuthority[s.level]
            const pitch=e.pitch+i.x*dt*(this.guided?.164:.31)
            s.trimTarget=s.trim=clamp(pitch-pitchProgram(next),-max,max)
          }else{
            s.trimTarget=i.x*cap
            s.trim=approach(s.trim,s.trimTarget,1.5*dt)
          }
          Object.assign(e,ascent(o,t,dt,s.trim))
          if(next>=13.2)this.call('roll')
          if(next>=83.4)this.call('maxq','maxq:script')
          for(const [line,at] of ascentTapes)if(crossed(t,next,at))this.call(line,line+':tape')
          if(next>=135.2)this.call('cut')
          if(next>=ESCAPE&&this.guided&&!s.tower){s.tower=true;this.call('tower')}
          if(p==='sii'&&crossed(t,next,heard.stage))this.call('stage')
          if(p==='sii'&&crossed(t,next,heard.guidance))this.call('guidance')
          if(p==='sivb'&&crossed(t,next,heard.second))this.call('second')
          if(o.r<EARTH.radius-1||e.q>49000||e.g>5.25){this.fail('Ascent exceeded structural limits');return}
        }
      }else if (p==='capture'||p==='depart'||p==='rise'||p==='orbit'){
        const burn=s.burn!
        const trim=i.x*(this.hard?6:this.medium?2:.3)
        const theta=o.theta,forward=o.v,mass=e.mass
        const a=powerStep(o,burn,s.burnMass,t-(cabin?GET.loi:moment(s)-burn.duration),dt,cabin?0:trim)
        const spent=Math.max(0,e.mass-a.mass)
        if(p==='rise'&&crossed(s.age-dt,s.age,heard.apsAfterLiftoff))this.call('aps')
        if(p==='rise'){
          // APS and interconnect jets share these tanks. Allow 12 lb
          // of other consumables in the gross mass change (table A-I).
          a.flow-=APS.other
          e.prop-=Math.max(0,spent-APS.other*dt)
        }else {s.sps-=spent;e.prop=s.sps}
        if(e.prop<-.01){this.fail(failures.fuel);return}
        Object.assign(e,a,{count:1,g:a.thrust/a.mass/G0})
        if(cabin&&!guidanceStep(this,cabin,next,dt,a.pitch,theta,forward,mass))return
        if(p==='capture'&&s.moment&&lunarOrbit(o).low<clearOfHills){this.event();return}
      }else if(p==='doi'){
        const a=powerStep(o,s.burn!,s.burnMass,t-GET.doi,dt)
        e.prop-=a.flow*dt
        s.rcs-=(s.burn!.auxiliary??0)*dt
        if(e.prop<0||s.rcs<0){this.fail(failures.fuel);return}
        Object.assign(e,a,{count:1,g:a.thrust/a.mass/G0})
      }else if (p==='brake'||p==='approach'||p==='final'){
        const tgo=t-GET.pdi
        if(tgo>=26)this.call('full')
        if(tgo>=286)this.call('radar')
        if(tgo>=317)this.call('alarm')
        if(tgo>=339)this.call('goalarm')
        if(tgo>=386)this.call('throttle')
        if(crossed(tgo,tgo+dt,heard.approachMoon-GET.pdi))this.call('approachMoon','approachMoon:tape')
        if(crossed(tgo,tgo+dt,heard.alarm1201-GET.pdi))this.call('alarm1201','alarm1201:tape')
        if(crossed(tgo,tgo+dt,heard.alarm1202-GET.pdi))this.call('alarm1202','alarm1202:tape')
        const error=lunarStep(s,i,tgo,dt,this.call,this.autoPlay)
        if(error){this.fail(error);return}
        if(s.descent.h<=0){this.transition('landed');return}
      }else if(between(p,'entry','mains')){
        const h=s.heat
        const bank=entryBank(o,h)
        const authority=this.guided?1:this.medium?8:180
        s.trim=clamp(s.trim+i.x*dt*14,-authority,authority)
        if(!i.x&&(!this.hard||this.autoPlay))s.trim=approach(s.trim,0,dt*9)
        const requested=clamp(bank+s.trim,-180,180)
        entryStep(o,h,dt,bankStep(h,requested,dt,!!i.x&&this.hard))
        hangStep(h,dt,this.pace)
        const alt=o.r-EARTH.radius
        Object.assign(e,{mass:h.mass,g:h.g,mach:h.mach,q:h.q,pitch:180+h.gamma/DEG})
        s.signal=!h.blackout
        if(h.blackout)this.call('hot')
        // Houston called through the aircraft after blackout and nobody answered until the drogues.
        for(const [line,at] of entryTapes)if(crossed(t,next,at))this.call(line,line+':tape')
        chuteTapes(alt,this.call)
        if(h.g>12||h.ablated>.03){this.fail('Excessive entry load');return}
        if(alt>EI+1e4||s.time-s.entryAt>1600){this.fail('Skipped out of the atmosphere');return}
        const deploy=recoveryEvent(h,s.order||this.guided)
        if(h.cover>=.08)this.call('clearCover')
        if(h.drogue>=1.5)this.call('drogues')
        if(h.mains>=2.79)this.call('reefed')
        if(h.mains>=12.86)this.call('mains')
        if(deploy){this.deploy();return}
        if((p==='entry'&&alt<5200&&h.switchAt<0)||(p==='drogue'&&alt<1650)){
          this.fail('Parachute deployment missed');return
        }
        if(alt<=0){
          if(h.speed>12||p!=='mains'){this.fail('Unsafe impact velocity');return}
          o.r=EARTH.radius;o.u=o.v=0;h.nav.h=0
          e.g=1;e.q=e.mach=0
          this.transition('splash')
          return
        }
      }
    }
    if(isMoon(p))s.signal=earthVisible(s)
    if((p==='inward'||p==='outward')&&s.path){
      const m=moonAt(s.time)
      const q=dot(m,s.path)/dot(s.path,s.path)
      s.signal=q<=0||q>=1||magnitude(plus(m,s.path,-q))>MOON.radius
    }
    s.stats.maxQ=Math.max(s.stats.maxQ,e.q)
    s.stats.g=Math.max(s.stats.g,e.g)
    s.stats.speed=Math.max(s.stats.speed,speed(s.orbit))
    s.stats.highest=Math.max(s.stats.highest,s.orbit.r-EARTH.radius)
    s.stats.maxHeat=Math.max(s.stats.maxHeat,s.heat.peakFlux)
    if(cabin){
      const failure=interrupted(cabin,next)
      if(failure){this.fail(failure);return}
    }
    if(cabin&&stage!==cabin.stage)this.cabinMark()
    else if(cabin&&cabinLine!==cabin.line&&needsPlayer(cabin))this.checkpoint=copy(s)
    if((s.target||p==='count')&&s.time>=s.target-1e-6){s.time=s.target;this.event()}
  }
  /** Hurry toward the next event without leaving out anything on the way.
   * Asking again hurries more. False where only a jump is available. */
  hasten(){
    const s=this.s,p=s.phase
    if(!s.running||s.hold||s.failure||this.travelling)return false
    if(p==='splash'&&s.sea.pumpAt<0||isDock(p)&&!s.docking.auto&&!s.docking.roll&&!this.guided)return true
    if(isDock(p)&&!s.docking.roll)s.docking.auto=true
    if(p==='outward'||p==='inward'){
      if(this.guided)s.order=true
      if(!s.order&&!s.leg)return false
    }
    if(p==='arm')s.walk=true
    if(offered(this))s.hands='crew'
    this.rush=this.fast
    this.fast=true;this.rate=0
    return true
  }
  /** Integrate forward to the next procedural boundary. This same method
   * generates the playable starting states for later chapters. */
  expedite(){
    const s=this.s, p=s.phase
    if(activeCabin(s)&&needsPlayer(s.cabin!))return
    if(s.running&&!s.hold&&!s.failure&&p==='transpose'&&s.docking.roll>0){
      while(s.docking.roll>0&&s.running&&!s.failure&&s.age<turnEnd+.1)this.step(physicsStep)
      this.accum=0
      return
    }
    if(!s.running||s.hold||s.failure||p==='eva'&&s.astronaut.work!==job.board||p==='final'||(!this.guided&&isDock(p)&&!s.docking.auto))return
    if(p==='splash'){
      const b=s.sea
      if(b.stableAt>=0){this.act();return}
      if(!this.guided&&(b.released<0||b.inverted&&b.pumpAt<0))return
      for(let n=0;n<54000&&b.stableAt<0&&!s.failure;n++){
        this.step(physicsStep)
        if(!this.guided&&b.inverted&&b.pumpAt<0)break
      }
      this.accum=0
      return
    }
    if(isDock(p))s.docking.auto=true
    if(p==='arm')s.walk=true
    if(!this.guided&&sequenced.includes(p)&&!s.order&&!s.leg&&this.pending<=13)return
    const leg=s.leg
    for(let n=0;n<75000&&s.phase===p&&!s.failure&&!s.hold&&s.running;n++){
      if(!this.guided&&sequenced.includes(p)&&!s.leg&&!s.order&&this.pending<=13)break
      if(!this.guided&&((p==='entry'&&s.orbit.r-EARTH.radius<9700)||(p==='drogue'&&s.orbit.r-EARTH.radius<4100))&&!s.order)break
      const auto=this.guided||s.order||s.leg||!sequenced.includes(p)
      this.step(coasting(s)?Math.max(.05,Math.min(600,this.pending-(auto?0:12))):flightStep(s))
      if(leg!==s.leg||activeCabin(s)&&needsPlayer(s.cabin!))break
    }
    this.accum=0
  }
  /** Replay the same EVA operations for a fieldwork start. Prior samples,
   * tool locations and boot prints come from the normal flight model. */
  static field(start:FieldStart,level:Difficulty,flag='us'){
    const saved=rehearsal()?.field[start]
    const m=saved?new Mission('easy',flag):Mission.start('eva','easy',flag)
    if(saved)m.s=copy(saved)
    else m.walkTo(start)
    m.s.level=level;m.s.start='eva';m.s.flag=flag
    m.s.log=[];m.checkpoint=copy(m.s)
    return m
  }
  private walkTo(start:FieldStart,firstTick=0,record?:(id:number,tick:number)=>void){
    const a=this.s.astronaut,id=fieldJob[start]
    let last=-1
    for(let i=firstTick;i<evaTicks;i++){
      if(record&&last!==a.done){last=a.done;record(last+1,i)}
      // Let the last assisted step decelerate before taking the checkpoint.
      // A prompt falling on this frame must not start the requested job.
      const arrived=start==='crater'?headingOut(this.s):objective(this.s).ready&&!headingOut(this.s)
      const braking=a.done===id-1&&!a.move&&!a.work&&arrived
      if(braking&&Math.hypot(a.dx,a.dz)<.037)return
      if(this.s.hold||!braking&&i%30===0&&a.ladder>=1&&!a.move&&!a.work)this.act()
      this.step(1/60)
    }
    throw Error('Could not reach the '+start+' checkpoint')
  }
  /** Leave enough approach for the player to see the horizon, the last
   * metres of descent and the first instant of the water landing. */
  static recovery(level:Difficulty,flag='us'){
    const m=Mission.start('mains','easy',flag)
    const s=m.s
    while(s.phase==='mains'&&s.running&&!s.failure&&s.time<GET.splash-5)m.step(flightStep(s))
    if(s.phase!=='mains'||!s.running||s.failure)throw Error('Could not reach the final parachute descent')
    s.level=level;s.start='splash'
    s.log=[]
    m.checkpoint=copy(s)
    return m
  }
  // The build and the uncached game call the same integrator. Capture
  // only complete steps before applying the player's difficulty changes.
  private playTo(phase:Phase,record?:(s:State)=>void){
    const m=this,s=m.s
    record?.(s)
    for(let j=0;j<150 && s.phase!==phase && !s.failure;j++){
      const p=s.phase
      if(p==='final'){
        if(s.hold)m.act()
        for(let i=0;i<27000&&m.s.phase==='final'&&!s.failure;i++)m.step(physicsStep)
      }else if(p==='eva'){
        for(let i=0;i<evaTicks&&m.s.phase==='eva';i++){
          if(i%60===0&&(s.hold||s.astronaut.ladder>=1&&!s.astronaut.move))m.act()
          m.step(1/60)
        }
      }else if(s.hold||!s.running||(sequenced.includes(p)&&!s.order&&s.leg===0)||(p==='orient'&&!s.shield))m.act()
      else m.expedite()
      if(s.phase!==p)record?.(s)
    }
    if(s.failure||s.phase!==phase)throw Error('Could not initialize '+phase+' at '+s.phase+' '+s.failure)
  }
  static rehearse():Pick<Rehearsal,'chapters'|'field'>{
    const chapters:Rehearsal['chapters']={},field:Rehearsal['field']={}
    const m=new Mission('easy')
    m.playTo('complete',s=>{chapters[s.phase]=copy(s)})
    // Field links use a different action cadence from chapter starts.
    // Fork before each approach so braking for a link never changes the
    // preceding steps used to construct a later one.
    const route=new Mission('easy')
    route.s=copy(chapters.eva!)
    route.s.start='eva';route.s.log=route.s.log.slice(-1)
    route.walkTo('boarding',0,(id,tick)=>{
      for(const name of (Object.keys(fieldJob) as FieldStart[]).filter(k=>fieldJob[k]===id)){
        const walk=new Mission('easy')
        walk.s=copy(route.s)
        walk.walkTo(name,tick)
        field[name]=walk.s
      }
    })
    return {chapters,field}
  }
  static start(phase:Phase,level:Difficulty,flag='us'){
    const m=new Mission('easy',flag)
    const saved=rehearsal()?.chapters[phase]
    if(saved){m.s=copy(saved);m.s.flag=flag}
    else m.playTo(phase)
    const s=m.s
    s.start=phase;s.level=level
    if(phase==='sii'&&level!=='easy')s.target=ESCAPE
    if(phase==='final')terminalHandover(s)
    if(s.log.length>1)s.log=s.log.slice(-1)
    m.checkpoint=copy(s)
    return m
  }
}
