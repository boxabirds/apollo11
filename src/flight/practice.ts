import type {Mission} from './mission.ts'
import type {FlightPoint} from './snapshot.ts'
import type {State} from './state.ts'
import {activeCabin} from './cabinFlight.ts'
import {currentLine,needsPlayer,computerKey} from './cabinJob.ts'
import {request,routine,stageWindow} from './checklist.ts'
import {aligning,inspecting,isCore,tasks} from './fieldwork.ts'
import {isCutoff,standby,timed,untilMoment} from './handsOn.ts'
import {capture} from './recording.ts'

export type Perspective={mode:number,yaw:number,pitch:number,zoom:number,panX:number,panY:number}
type Mark={name:string,point:FlightPoint,view?:Perspective}
export type PracticeRow={index:number,key:string,shared:number,mark:Mark}
type Prompt={key:string,name?:string,retry?:boolean}

// A command such as VERB 37 ENTR 40 ENTR is one operation. Do not store
// partial key sequences, the spring return of a switch or a moving needle.
function prompt(m:Mission):Prompt|undefined{
  const s=m.s,p=s.phase,j=activeCabin(s)
  if(m.autoPlay||s.failure||p==='complete')return
  if(j){
    if(!needsPlayer(j)||(!computerKey(j)&&!currentLine(j))||j.cursor||j.wrongEntry||j.acceptedAt!==undefined)return
    return {key:'insertion/'+j.stage+'/'+j.line}
  }
  const kind=request(m)
  if(!kind||routine(m))return
  if(p==='eva'){
    const a=s.astronaut,site=tasks[a.done]?.name
    const key='walk/'+a.done+'/'
    if(a.ladder<1)return {key:'ladder/'+a.exitTime,retry:true}
    if(aligning(s))return {key:key+'aim',name:'Aim the laser reflector',retry:true}
    if(inspecting(s))return {key:key+'inspect',name:'Turn the rock in the light',retry:true}
    if(s.hold&&isCore(a.work))return {key:key+'hammer/'+a.workAt,name:site+' · Hammer',retry:true}
    if(a.pilotWalk?.active)return {key:key+'pilot',name:'Walk the pilot · '+site}
    return kind==='walk'?{key:key+'approach',name:'Walk to '+(tasks[a.done]?.walk??'Eagle'),retry:true}:
      {key:key+'act/'+a.work+'/'+(s.hold?a.workAt:0),name:site,retry:true}
  }
  if(timed(s)){
    const left=untilMoment(s)
    if(left<=0)return
    if(isCutoff(p))return left<=standby?
      {key:p+'/stop',name:p==='depart'?'Cut off the return burn':'Cut off the insertion burn',retry:left>8}:
      {key:p+'/watch',name:'Monitor the burn'}
    // The mission also stores an exact ignition checkpoint at T−12.
    return left<=12?{key:p+'/launch',name:'Launch Eagle'}:undefined
  }
  if(p==='sic'||p==='sii'||p==='sivb')return m.pending<=stageWindow?
    {key:p+'/'+s.tower,retry:m.pending>4}:undefined
  if(p==='splash'){
    const b=s.sea
    return {key:p+'/'+(b.stableAt>=0?'stable':b.released<0?'chutes':'pump'),retry:true}
  }
  if(p==='final')return {key:p,name:'Land Eagle',retry:s.hold}
  return {key:p,retry:p==='entry'||p==='drogue'||p==='orient'}
}

export const perspective=({mode,yaw,pitch,zoom,panX,panY}:Perspective)=>({mode,yaw,pitch,zoom,panX,panY})

// The most recent request stays in the flight save. Longer task history
// can be stored independently. The caller keeps the live return point.
export class PracticeLog{
  private readonly seen=new Map<string,Mark>()
  private current?:string
  private state?:State
  private readonly views=new WeakMap<State,Perspective>()
  private last?:Mark
  constructor(private append?:(row:PracticeRow)=>void){}
  reset(rows:PracticeRow[]=[]){
    this.seen.clear()
    this.last=this.current=this.state=undefined
    for(const {index,key,shared,mark} of rows){
      // Ignore any torn tail after a quota error. Never join prints from
      // two branches if the previous record has gone away.
      if(index!==this.size||this.seen.has(key))break
      const a=mark?.point?.s?.astronaut,prior=this.last?.point.s.astronaut.prints
      if(!a||!Array.isArray(a.prints)||shared>(prior?.length??0))break
      if(shared)a.prints=prior!.slice(0,shared).concat(a.prints)
      this.seen.set(key,mark)
      this.last=mark
    }
  }
  private add(key:string,mark:Mark){
    if(this.seen.has(key))return
    const index=this.size
    this.seen.set(key,mark)
    const before=this.last?.point.s.astronaut.prints
    this.last=mark
    if(!this.append)return
    // Settled footprints do not change. Save each common prefix just
    // once, even if many small tasks happen at the same field station.
    const point=mark.point,a=point.s.astronaut,now=a.prints
    let shared=0
    if(before)while(shared<now.length&&now[shared]===before[shared])shared++
    const s=shared?{...point.s,astronaut:{...a,prints:now.slice(shared)}}:point.s
    this.append({index,key,shared,mark:{...mark,point:{...point,s,checkpoint:s}}})
  }
  // Old saves and browsers without a history database still have the
  // cabin checkpoints from the primary flight save.
  recover(points:State[]|undefined,title:(s:State)=>string){
    if(!points)return
    for(const s of points){
      const j=activeCabin(s)
      if(!j||!needsPlayer(j)||(!computerKey(j)&&!currentLine(j)))continue
      this.add('insertion/'+j.stage+'/'+j.line,{name:title(s),point:{
        s,checkpoint:s,practice:points.filter(p=>p.time<=s.time)
      }})
    }
  }
  observe(m:Mission,title:()=>string,view?:Perspective){
    if(m.autoPlay)return
    const item=prompt(m)
    if(!item)return
    const {key,name,retry}=item,s=m.s
    if(key===this.current&&s===this.state)return
    this.current=key;this.state=s
    const look=view&&perspective(view)
    if(retry)m.checkpoint=capture(s)
    if(look&&!this.views.has(m.checkpoint))this.views.set(m.checkpoint,look)
    if(this.seen.has(key))return
    const count=s.cabin?.stage==='authorise'&&m.checkpoint.cabin?.stage==='authorise'||
      s.phase==='return'&&s.order&&m.checkpoint.phase==='return'&&m.checkpoint.order
    const point=capture(count?m.checkpoint:s)
    this.add(key,{name:name||title(),view:look,
      point:{s:point,checkpoint:point,practice:m.practicePoints,accum:m.accum}})
  }
  get entries(){return [...this.seen.values()].reverse()}
  get size(){return this.seen.size}
  viewFor(state:State){return this.views.get(state)}
  replay(i:number){
    const mark=this.entries[i]
    if(!mark)return
    // A retry must never write into the live branch or a saved mark.
    const s=structuredClone(mark.point.s)
    return {view:mark.view,point:{...mark.point,s,checkpoint:structuredClone(s)}}
  }
}
