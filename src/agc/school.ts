import {advanceComputer,displayReady,key,readDisplay,type Computer} from './computer.ts'
import type {Panel} from './dsky.ts'
import {load,antenna} from './trainingLoad.ts'
import type {Button,Lesson} from './lessons.ts'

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
  private steady=0
  private nextKey=0
  private idle=0
  private readonly points:Computer[]=[]
  constructor(readonly lesson:Lesson,free=false){
    this.computer=load(lesson.craft,lesson.load)
    this.panel=readDisplay(this.computer)
    this.free=free
    this.points.push(structuredClone(this.computer))
  }
  get current(){return this.free?undefined:this.lesson.steps[this.step]}
  get complete(){return !this.free&&!this.current}
  get next(){return this.current?.keys[this.typed.length]}
  get wrong(){return this.typed.some((k,i)=>k!==this.current?.keys[i])&&!this.free}
  get waiting(){
    return !!this.current&&!this.next&&!this.wrong
  }
  get status(){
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
    if(this.paused||this.complete||this.crew)return false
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
    this.points.length=i+1
    this.typed=[]
    this.message=''
    this.steady=this.idle=this.nextKey=0
    this.paused=this.crew=false
    this.attempts++
    return true
  }
  retry(){return this.restore(this.complete?this.step-1:this.step)}
  show(){
    if(!this.current)return false
    if(this.typed.length)this.retry()
    this.paused=false
    this.crew=true
    this.nextKey=.25
    return true
  }
  tick(dt:number){
    if(this.paused||this.complete)return
    if(this.crew&&this.next){
      this.nextKey-=dt
      if(this.nextKey<=0){
        this.send(this.next)
        this.nextKey=.47
      }
    }
    const c=this.computer
    advanceComputer(c,dt)
    this.panel=readDisplay(c)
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
    this.step++
    this.crew=false
    this.points.push(structuredClone(c))
    this.typed=[]
    this.steady=this.idle=0
    this.message=''
  }
}
