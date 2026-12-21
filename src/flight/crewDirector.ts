import type {State} from './state.ts'
import {surfaceWork} from './surfaceWork.ts'
import {view,type Group,followsOne} from './crewViews.ts'
import {job} from './jobs.ts'
import {bulkStroke} from './bulk.ts'
import {onScoop,onHandle} from './cableSnags.ts'
import {onFilm} from './goldFilm.ts'
import {exchanges,liftGold,setCamera} from './inspection.ts'
import {posing} from './crater.ts'
import {inMacro} from './fieldwork.ts'

export type Interval=0|20|30
type Role='commander'|'pilot'
const {commander,pilot,together,director}=view
const other=(id:number)=>id===pilot?commander:pilot
const role=(id:number):Role=>id===pilot?'pilot':'commander'
// Leave a little more than the longest 3.6 s flyover, even at high speed.
const settle=6
const pilotWork=new Set(['bulk-prep','scuff','science-bay','traverse','seismometer','second-box','recover-foil'])
const between=(t:number,start:number,end:number)=>t>=start-3.6&&t<=end+.6
export function protectedMoment(s:State){
  const a=s.astronaut,t=a.workAt
  if(s.hold||s.failure||a.ladder<1||a.staging||posing(s))return true
  if(a.work===job.inspection)return exchanges.some(pass=>between(t,pass.offer[0],pass.take[1]))||
    between(t,setCamera[0],liftGold[1])
  return onScoop(a)||onHandle(a)||onFilm(a)||inMacro(s)||a.work===job.board&&a.workAt>1
}

// The active row supplies both subject and end of shot. At the sample
// site each scoop is a complete physical job, even though the checklist
// has one row for the whole bag. Camera state never enters a flight save.
function action(s:State){
  const tasks=surfaceWork.filter(q=>q.read(s)==='doing')
  const item=(id:number)=>{
    const key=tasks.find(q=>q[role(id)])?.id
    return key==='bulk'?key+bulkStroke(s.astronaut.workAt):key
  }
  const prefer=tasks.some(q=>pilotWork.has(q.id))||!item(commander)&&item(pilot)?pilot:commander
  return {item,prefer}
}
export class CrewDirector{
  delay:Interval=0
  shot:number=director
  private state?:State
  private lastTime=-Infinity
  private since=-Infinity
  private at=-Infinity
  private lastOne=0
  private job?:string
  reset(){
    this.state=undefined
    this.shot=director
    this.job=undefined
    this.lastOne=0
    this.at=this.since=this.lastTime=-Infinity
  }
  update(s:State,group:Group,wall:number,held=false){
    if(!this.delay||s.phase!=='eva'||group==='solo'){
      if(this.state)this.reset()
      return director
    }
    if(s!==this.state||s.time<this.lastTime||wall<this.at){this.reset();this.state=s}
    this.lastTime=s.time
    if(held||protectedMoment(s))return this.shot
    // The loupe, film transfer and boarding close-ups already follow
    // both crew. Leave the approach and exit from each to that lens.
    if(s.astronaut.work>=job.tools||s.astronaut.done>=job.tools)return this.shot=director
    if(group==='together'){
      if(this.shot!==together){this.shot=together;this.at=wall;this.job=undefined}
      return this.shot
    }
    const {item,prefer}=action(s)
    const ready=wall-this.at>=settle,due=s.time-this.since>=this.delay
    let next:number=prefer
    if(followsOne(this.shot)){
      const current=item(this.shot),target=other(this.shot)
      this.job??=current
      if(!ready||!due||current&&current===this.job||!item(target)){
        this.job=current
        return this.shot
      }
      next=target
    }else if(!ready)return this.shot
    else if(this.lastOne&&!due)next=this.lastOne
    this.at=wall
    this.since=s.time
    this.job=item(next)
    return this.shot=this.lastOne=next
  }
}
