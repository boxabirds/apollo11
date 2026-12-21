import {activeCabin} from '../flight/cabinFlight.ts'
import {insertionResult,insertionIntro} from './insertion.ts'
import type {Mission} from '../flight/mission.ts'
import {offered,timed} from '../flight/handsOn.ts'
import {isDock,phases,sequence,type Phase} from '../flight/state.ts'
import {keyLead,keyStarts,type Tension} from '../world/tension.ts'
import {brief} from './task.ts'
import {firstView} from '../flight/firstStep.ts'
import {posing} from '../flight/crater.ts'

/** What the screen shows, from least to most asked of the player. The
 * director's tension (tension.ts, read through the leash) decides which.
 * - key: a key moment the crew flies. One caption, everything else steps back.
 * - quiet: the crew flies. A grey label says so and what comes next.
 * - free: the player walks. Orange corners and label, the job, the keys.
 * - task: the player has a job with a goal. The same, with the goal, a gauge
 *   where there is one, the keys that work now and Esc to hand it back. */
export type Mode='key'|'quiet'|'free'|'task'
/** Who has the controls now. An offer leaves them with the crew. */
export type Owner='crew'|'offer'|'player'
/** The handover. given: the crew has said "You have control" and waits for
 * the player's first input, which is the confirmation. yours: confirmed.
 * returning: the job has ended or was handed back, and the crew takes over. */
export type Step='crew'|'given'|'yours'|'returning'

// One handover for each big moment. Control stays with the player through
// the whole of it, including the routine steps the crew does inside it.
const jobs:Partial<Record<Phase,string>>={
  arm:'gangway',hatch:'launch',ready:'launch',sic:'staging',sii:'staging',sivb:'staging',tli:'tli',
  separate:'dock1',transpose:'dock1',extract:'dock1',capture:'capture',pdi:'landing',brake:'landing',approach:'landing',final:'landing',
  eva:'moonwalk',return:'liftoff',dock:'dock2',depart:'home',service:'shield',orient:'shield',
  entry:'chutes',drogue:'chutes',mains:'chutes',splash:'splash',
}
export const jobOf=(p:Phase)=>jobs[p]??p
/** Jobs that are the player's in Easy. Medium and Hard also give the fuel
 * cells, the staging, the parachutes and the recovery (routine() in checklist.ts). */
const easyJobs=['gangway','tli','dock1','capture','landing','moonwalk','liftoff','dock2','home','shield']
const harderJobs=[...easyJobs,'launch','staging','chutes','splash']
/** In Easy these are offered and not given. Above Easy only the burn for the Moon is. */
const easyOffers=['tli','capture','landing','liftoff','home']
export const playerJob=(job:string,level:string)=>(level==='easy'?easyJobs:harderJobs).includes(job)
const offeredJob=(job:string,level:string)=>job==='tli'||level==='easy'&&easyOffers.includes(job)
const jobNames:Record<string,string>={
  gangway:'The access arm',launch:'Launch readiness',staging:'Staging',tli:'The burn for the Moon',dock1:'Docking',
  capture:'Lunar orbit insertion',landing:'The landing',moonwalk:'The moonwalk',liftoff:'Liftoff',dock2:'Docking',
  home:'The burn home',shield:'The heat shield turn',chutes:'The parachutes',splash:'Splashdown',
}
// What the player will do, said before the turn comes.
const tasks:Record<string,[string,string]>={// [offered, given]
  launch:['','You’ll check the fuel cells.'],staging:['','You’ll arm it.'],tli:['You can steer it.','You’ll steer it.'],
  dock1:['','You’ll fly it.'],capture:['You can stop the engine.','You’ll stop the engine.'],landing:['You can take over.','You’ll fly it.'],
  moonwalk:['','You’ll walk it.'],liftoff:['You can launch Eagle.','You’ll launch Eagle.'],dock2:['','You’ll fly Columbia.'],
  home:['You can stop the engine.','You’ll stop the engine.'],shield:['','You’ll fly it.'],chutes:['','You’ll arm them.'],
  splash:['','You’ll make Columbia safe.'],gangway:['','You’ll walk it.'],
}
export function headsUp(job:string,level:string){
  const [offer,given]=tasks[job]??['','']
  return jobNames[job]+' is next. '+(offeredJob(job,level)?offer:given)
}
// The result of a job, said first when the crew takes back. Where the
// mission has already said how it went (Mission.told), that is used.
const results:Record<string,string>={
  gangway:'The crew is aboard.',launch:'Ready for launch.',staging:'In Earth orbit.',tli:'On the way to the Moon.',
  dock1:'Docked, and Eagle is out of the third stage.',capture:'In lunar orbit.',landing:'Eagle has landed.',
  moonwalk:'Both astronauts are back in Eagle.',liftoff:'Eagle is climbing to orbit.',dock2:'Docked with Eagle.',
  home:'On the way home.',shield:'Heat shield forward.',chutes:'Parachutes out.',splash:'Columbia is safe.',
}
export const resultOf=(job:string)=>results[job]??''

/** Seconds of the return: the result alone, then "Computer has control". */
export const resultSeconds=2.5,returnSeconds=5
const computerControl='Computer has control'
/** Wall-clock seconds before the turn that the heads-up is shown. */
export const headsUpSeconds=20
/** Without input for this long the player may be stuck, and the keys come back. */
export const stuckSeconds=20
// Untouched, these tasks would change on their own as the clock runs: the
// docking offsets settle and the steam vent pushes the capsule round. The
// mission waits for the player's first input instead. Walks wait anyway, and
// engine cutoffs and the liftoff from the Moon cannot wait (handsOn.ts).
const holdsClock:Phase[]=['transpose','dock','orient']

const next=(p:Phase)=>sequence[sequence.indexOf(p)+1]
/** The next big moment that is the player's, if it follows this scene. */
function coming(m:Mission,job:string,had:boolean){
  const p=m.s.phase,level=m.s.level
  if(!had&&playerJob(job,level)&&!m.s.failure)return job
  // The approach to the Moon passes in a moment, so look beyond it.
  let after=next(p)
  if(after&&passing.includes(after))after=next(after)
  if(after&&after!=='complete'&&jobOf(after)!==job&&playerJob(jobOf(after),level))return jobOf(after)
}
/** Scenes the crew passes through in a moment, too short for a heads-up. */
const passing:Phase[]=['loi']

export interface Cue{
  mode:Mode,owner:Owner,step:Step
  /** The words of the label. */
  label:string
  /** The label is the player's: orange, with the corners. */
  yours:boolean
  /** One line under the label: the heads-up, the result or the caption of a key moment. */
  line:string
  /** The mission clock waits for the player's first input. */
  holding:boolean
  /** The key reminders shrink to "?". */
  compact:boolean
  /** Inside the player's job the crew does a step he cannot steer, so only
   * the camera is his. Grey, and not a change of control. */
  look:boolean
}
/** On the surface, a step the crew does by itself inside the player's
 * moonwalk: a job, settling into place for one, or the crater photographs.
 * Anything that waits for the player (an alignment, the rock under the
 * lens, a hammer blow, the flag) is a task and not this. */
export const scripted=(m:Mission,task:boolean)=>{
  const s=m.s,a=s.astronaut
  return s.phase==='eva'&&a.ladder>=1&&!task&&(a.work>0||a.staging||posing(s)||firstView(s))
}

/** Who has control and how the screen says so. One object per flight. Pure
 * logic: main.ts feeds it the tension, the input and the time, hud.ts draws it. */
export class Control{
  step:Step='crew'
  private job=''
  private had=false
  private pilot=false
  private age=0
  private idle=0
  private used=false
  private result=''
  private toldBefore?:Mission['told']
  /** The job the player gave back with Esc. The crew flies it to its end. */
  ceded=''
  /** Something to announce politely to a screen reader, once. */
  said=''
  /** Play the one soft tone of a handover, once. */
  chime=false
  cue:Cue={mode:'quiet',owner:'crew',step:'crew',label:'',yours:false,line:'',holding:false,compact:false,look:false}
  /** The player did something: a key, a control, an action. */
  touched(){
    this.idle=0;this.poked=true
    if(this.step==='given'){this.step='yours';this.age=0}
    if(this.step==='yours')this.used=true
  }
  // An action taken between two updates, such as accepting an offer.
  private poked=false
  /** The "?" in place of the keys: show them again until they are used. */
  peek(){this.used=false}
  /** Esc: the crew takes the job and flies it to its end. */
  cede(m:Mission){
    if(this.step!=='given'&&this.step!=='yours')return false
    this.ceded=this.job
    this.giveBack('')
    // Asked for, so there is no result to wait for.
    this.age=resultSeconds
    this.cue=this.describe(m,'quiet','crew')
    return true
  }
  private giveBack(result:string){
    this.step='returning';this.age=0;this.result=result
    this.said=(result?result+' ':'')+computerControl+'.'
  }
  /** Leave the job behind, as after a jump in time or a new flight. */
  reset(){this.pilot=false;this.step='crew';this.job='';this.had=false;this.age=this.idle=0;this.used=false;this.ceded=''}
  /** `until`: wall-clock seconds to the next key moment or the end of the scene (leash.ts). */
  update(m:Mission,tension:Tension,dt:number,input:boolean,until=Infinity):Cue{
    const s=m.s,job=activeCabin(s)?'capture':jobOf(s.phase)
    if(job!==this.job){
      // A new object each time, so one from an earlier job is not mistaken for this one's.
      const fresh=m.told!==this.toldBefore?m.told?.text:undefined
      if(this.step==='given'||this.step==='yours')this.giveBack(this.job==='capture'&&s.cabin?.stage==='done'?insertionResult(s):fresh??resultOf(this.job))
      this.toldBefore=m.told
      this.job=job;this.had=false;this.used=false;this.ceded=''
    }
    this.age+=dt
    input||=this.poked
    if(input)this.touched();else this.idle+=dt
    this.poked=false
    const task=m.autoPlay?undefined:brief(m,['',''])
    // On the surface the moonwalk is the player's, even while the crew does a
    // routine step of it, as after starting at one of its tasks.
    const surface=job==='moonwalk'&&s.astronaut.ladder>=1&&!m.autoPlay
    const now:Owner=!task?surface?'player':'crew':task.kind==='optional'||offered(m)?'offer':'player'
    if(now==='player'&&this.step!=='given'&&this.step!=='yours'&&!s.failure){
      this.step=input?'yours':'given';this.had=true;this.age=this.idle=0;this.used=input;this.chime=true
      this.said='You have control.'+(!task?'':' '+(task.goal&&task.goal!==task.title?task.goal:task.title))
    }
    if(this.step==='returning'&&this.age>=returnSeconds)this.step='crew'
    if(s.failure&&(this.step==='given'||this.step==='yours'))this.step='crew'
    const owner:Owner=this.step==='given'||this.step==='yours'?'player':now
    const mode:Mode=owner==='player'?tension==='free'?'free':'task':tension==='key'&&this.step!=='returning'?'key':'quiet'
    const pilot=surface&&!!s.astronaut.pilotWalk?.active
    if(this.pilot!==pilot){
      this.pilot=pilot
      if(surface&&(!s.astronaut.pilotWalk||pilot)){
        this.chime=true
        this.said=pilot?'You control the pilot.':'You control the commander.'
      }
    }
    this.cue=this.describe(m,mode,owner,until,!!task)
    return this.cue
  }
  private describe(m:Mission,mode:Mode,owner:Owner,until=Infinity,task=false):Cue{
    const upcoming=until<keyLead
    const s=m.s,p=s.phase,step=this.step
    // The result comes first, still in the player's colours. Then the crew
    // says "Computer has control" and label and corners fade to grey.
    const told=step==='returning'&&this.age<resultSeconds
    const look=owner==='player'&&!told&&scripted(m,task)
    const yours=(owner==='player'||told)&&!look
    let label='',line=''
    if(yours)label=this.pilot?'You control the pilot':s.astronaut.pilotWalk?'Pilot selected':'You have control'
    if(look)label=s.astronaut.pilotWalk?'Pilot selected · Crew working':'You can look around'
    if(step==='returning'){
      if(!told)label=computerControl
      line=this.result
    }else if(!yours&&!look){
      const ahead=!m.autoPlay?coming(m,this.job,this.had):undefined
      const after=next(p)
      // The heads-up names the player's next job, so the label need not.
      const warn=owner==='crew'&&!!ahead&&until<headsUpSeconds
      label=owner==='offer'?'Crew flying · Your choice':'Crew flying'+(!warn&&after&&after!=='complete'?' · Next: '+phases[after]:'')
      if(warn)line=ahead==='capture'&&s.cabinMode?insertionIntro(s.level):headsUp(ahead!,s.level)
      if(mode==='key')line=(upcoming?keyStarts[next(p)]:keyStarts[p])??phases[p]
    }
    if(activeCabin(s)){
      if(s.cabin?.demonstrated)label='Crew demonstration'
      else if(owner==='crew')label='Crew flying'
      else if(!told)label=s.cabin?.stage==='burn'&&!s.cabin.line?'You have control':task?'You have control':'Crew working'
      if(mode==='key')line=s.cabin?.cutoff?insertionResult(s):'Lunar orbit insertion · Ignition'
    }
    const holding=step==='given'&&holdsClock.includes(p)&&!timed(s)
    // Keep all axes in view while docking or walking. The first input
    // can be the separation command, before any translation key is used.
    const compact=(yours||look)&&this.used&&this.idle<stuckSeconds&&p!=='eva'&&!isDock(p)
    return {mode,owner,step,label,yours,line,holding,compact,look}
  }
}
