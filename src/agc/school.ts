import {advanceComputer,displayReady,key,readDisplay,type Computer} from './computer.ts'
import type {Panel} from './dsky.ts'
import {load,antenna} from './trainingLoad.ts'
import {lessons,type Button,type Lesson} from './lessons.ts'
import {cyclesPerSecond} from './blockII.ts'
import {engineOn} from '../flight/loiComputer.ts'
import {rehearsal} from '../flight/rehearsal.ts'

// TIME2/TIME1 and TIG count hundredths on the same clock. A signed
// double word holds two 14-bit fractions in one's complement.
function timeToIgnition(c:Computer){
  const word=(a:number)=>{const r=c.core.ram[a];return r>0o37777?r-0o77777:r}
  const clock=(a:number)=>(word(a)*16384+word(a+1))/100
  return clock(c.craft==='cm'?0o3412:0o3441)-clock(0o24)
}
// Fly the preceding exercise to the countdown. No keypad state, mission
// time, relays or program counter are overwritten to produce a prompt.
export function prepareIgnition(lesson:Lesson){
  const prior=lessons(lesson.craft).find(l=>l.id===lesson.countdown)
  if(!prior||prior.countdown)throw Error('Missing exercise before '+lesson.id)
  const s=new School(prior)
  for(const [i,step] of prior.steps.entries()){
    for(const k of step.keys)s.input(k)
    for(let n=0;n<1000&&s.step===i;n++)s.tick(.05)
    if(s.step===i)throw Error(prior.id+' stopped at '+step.title)
  }
  const left=timeToIgnition(s.computer)
  if(!(left>12&&left<550))throw Error('Unexpected ignition clock '+left)
  advanceComputer(s.computer,left-12)
  return s.computer
}

// A step is a short observation or a meaningful operation. Its result
// comes from the computer. The suggested keys are used for hints and to
// demonstrate the operation on the same computer, never to grant success.
export class School{
  computer:Computer
  panel:Panel
  step=0
  typed:Button[]=[]
  crew=false
  paused=false
  free=false
  message=''
  attempts=0
  failed=false
  private readonly deadline?:number
  private steady=0
  // Watching a demonstration does not mark an exercise as flown.
  // Restore the earliest demonstrated step to let the learner take over.
  demonstrated?:number
  private nextKey=0
  private idle=0
  private readonly points:Computer[]=[]
  constructor(readonly lesson:Lesson,free=false){
    const initial=lesson.initial??rehearsal()?.computers?.[lesson.id]
    this.computer=initial?structuredClone(initial):lesson.countdown?prepareIgnition(lesson):load(lesson.craft,lesson.load)
    if(!free&&lesson.countdown)this.deadline=this.computer.core.cycles+Math.round(timeToIgnition(this.computer)*cyclesPerSecond)
    this.panel=readDisplay(this.computer)
    this.free=free
    this.points.push(structuredClone(this.computer))
  }
  // The trainee has an independent clock. The DSKY can still be
  // showing the previous second when the deadline passes.
  get countdown(){
    return this.deadline===undefined?undefined:Math.max(0,(this.deadline-this.computer.core.cycles)/cyclesPerSecond)
  }
  get current(){return this.free?undefined:this.lesson.steps[this.step]}
  get complete(){return !this.free&&!this.current}
  get next(){return this.current?.keys[this.typed.length]}
  get wrong(){return this.typed.some((k,i)=>k!==this.current?.keys[i])&&!this.free}
  get waiting(){
    return !!this.current&&!this.next&&!this.wrong
  }
  get status(){
    if(this.failed)return 'Ignition missed. The clock reached zero. Retry and press PRO while 99 flashes.'
    if(this.paused)return 'Computer paused'
    if(this.free)return this.panel.lights.includes('OPR ERR')?'OPR ERR · RSET acknowledges a rejected entry.':'Explore the keyboard. Reset restores the starting load.'
    if(this.complete)return this.lesson.result
    if(this.message)return this.message
    if(this.wrong){
      if(this.panel.lights.includes('OPR ERR'))return 'OPR ERR · The computer rejected an entry. RSET acknowledges it. Retry restores this step.'
      return 'Check the entry against the request. You can correct it or retry this step.'
    }
    if(this.waiting){
      if(this.idle>26)return 'Check the display. You can retry from the start of this step.'
      return this.current?.waiting??'Waiting for the computer'
    }
    return this.crew?'Crew demonstration':''
  }
  input(k:Button){
    if(this.paused||this.complete||this.crew||this.failed)return false
    if(this.deadline&&k==='PRO'&&this.step===0){
      this.message='Wait for the flashing 99.'
      return false
    }
    return this.send(k)
  }
  private send(k:Button){
    this.message=''
    if(k==='LR 1'){
      if(this.lesson.craft!=='lm')return false
      antenna(this.computer)
    }else if(!key(this.computer,k)){
      this.message='Wait for the previous key to clear.'
      return false
    }
    if(!this.free){
      const keys=this.current!.keys
      if((k==='VERB'||k==='CLR')&&keys[0]===k&&this.typed.length)this.typed=[]
      if(this.typed.length<48)this.typed.push(k)
    }
    this.idle=this.steady=0
    return true
  }
  restore(i:number){
    const snap=this.points[i]
    if(!snap||i>this.step||i<0)return false
    this.computer=structuredClone(snap)
    this.panel=readDisplay(this.computer)
    this.step=i
    if(this.demonstrated!==undefined&&i<=this.demonstrated)this.demonstrated=undefined
    this.points.length=i+1
    this.typed=[]
    this.message=''
    this.steady=this.idle=this.nextKey=0
    this.failed=this.paused=this.crew=false
    this.attempts++
    return true
  }
  retry(){return this.restore(this.complete?(this.demonstrated??this.step-1):this.step)}
  show(){
    if(!this.current)return false
    if(this.failed||this.typed.length)this.retry()
    this.paused=false
    this.crew=true
    this.nextKey=.25
    return true
  }
  tick(dt:number){
    if(this.failed||this.paused||this.complete)return
    if(this.crew&&this.next){
      this.nextKey-=dt
      if(this.nextKey<=0){
        this.send(this.next)
        this.nextKey=.47
      }
    }
    const c=this.computer
    if(this.deadline&&!engineOn(c)){
      // Resolve the strobe at the ignition tick without waiting for
      // another player's input or permitting a delayed command.
      const left=(this.deadline-c.core.cycles)/cyclesPerSecond
      advanceComputer(c,Math.min(dt,Math.max(0,left)))
      if(dt>=left&&!engineOn(c)){
        // ASTNFLAG (flag 108, word 7 bit 12) is the computer's
        // approval latch in both programs. Never accept a PRO contact
        // still waiting to be sampled. Luminary's actual engine output
        // can follow the latch and clock by just over one centisecond.
        if(c.core.ram[0o103]&0o4000)advanceComputer(c,.02)
        if(!engineOn(c)){this.failed=true;this.crew=false}
      }
    }else advanceComputer(c,dt)
    this.panel=readDisplay(c)
    if(this.failed)return
    const step=this.current
    if(!step)return
    this.idle+=dt
    // The two display relays and the digits settle on different ticks.
    // A transitory VERB/NOUN pairing is not a new request.
    // Verb/noun digits can match while the operator is still typing.
    // In particular V22 on a flashing 04 06 must not count before ENTR.
    const sent=!step.keys.length||this.typed.at(-1)===step.keys.at(-1)
    if(!sent||c.queue.length||c.pressed||!displayReady(c)||!step.test(this.panel,c)){
      this.steady=0
      return
    }
    this.steady+=dt
    if(this.steady<.2)return
    if(this.crew&&step.keys.length)this.demonstrated??=this.step
    this.step++
    this.crew=false
    this.points.push(structuredClone(c))
    this.typed=[]
    this.steady=this.idle=0
    this.message=''
  }
}
