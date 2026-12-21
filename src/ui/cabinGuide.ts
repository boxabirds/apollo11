import {cm,controlById,interactive,keyId,type CabinControl} from '../flight/cabinControls.ts'
import {currentLine,lines,targetControl,type CabinJob,type Stage} from '../flight/cabinJob.ts'

export const helpOptions=['Automatic','Guided','Hints','Checklist'] as const
export type CabinHelp=typeof helpOptions[number]
export type Guidance=Exclude<CabinHelp,'Automatic'>
type Choices={cabinHelp:CabinHelp,cabinSkill:number}
export function assistance(j:CabinJob,p:Choices):Guidance{
  if(j.level==='medium')return 'Guided'
  if(p.cabinHelp!=='Automatic')return p.cabinHelp
  return p.cabinSkill<=0?'Guided':p.cabinSkill===1?'Hints':'Checklist'
}
// The button remains usable before the request, so an early press can
// get feedback. Only mark it due when Comanche has asked for approval.
export function cueDue(j:CabinJob){
  return j.stage!=='authorise'||j.handover==='request'
}
export function nextSkill(j:CabinJob,p:Choices){
  if(p.cabinHelp!=='Automatic'||j.level!=='hard'||j.crew)return p.cabinSkill
  if(j.errors||j.wrongEntry)return Math.max(0,p.cabinSkill-1)
  if(j.stage==='done'&&j.pilotSteps&&!j.crewSteps)return Math.min(2,p.cabinSkill+1)
  return p.cabinSkill
}

// Index zero on each thumbwheel is the most positive trim. Only light
// the Set button after the operator has selected the requested value.
export function trimAction(wheel:CabinControl,position:string,want?:string){
  if(wheel.kind!=='wheel'||!want)return
  const p=wheel.positions.indexOf(position),target=wheel.positions.indexOf(want)
  if(p<0||target<0)return
  return p===target?'act':target<p?'panel:up':'panel:down'
}

export const directions:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}
export function neighbour(v:CabinControl,dir:string){
  const [a,b]=directions[dir]
  let best=v,distance=Infinity
  for(const p of interactive){
    const x=p.x-v.x,y=p.y-v.y
    const reach=a*x+b*y
    if(reach<4)continue
    const off=Math.abs(b*x-a*y)
    const score=Math.hypot(x,y)+off*2+off*off/reach
    if(score<distance){best=p;distance=score}
  }
  return best
}

const anchor=(panel:number)=>panel===2?keyId('VERB'):panel===3?cm.he1:cm.sc
/** Separate what the procedure asks for from keyboard focus. A manual
 * checklist never secretly operates the answer when Enter is pressed. */
export class CabinFocus{
  private token=''
  private job?:CabinJob
  private errors=0
  private reveal=false
  private selected=''
  previous?:string
  changed=false
  reset(){
    this.job=undefined
    this.previous=undefined
  }
  get manual(){return !!this.selected}
  get found(){return this.reveal}
  find(){this.reveal=true;this.selected=''}
  select(id:string){this.selected=id}
  target(j:CabinJob,help:Guidance){
    const id=targetControl(j)
    const token=j.stage+'/'+j.line+'/'+j.cursor
    this.changed=this.job!==j||this.token!==token
    if(this.changed){
      if(this.job!==j)this.previous=undefined
      if(this.selected&&this.job===j)this.previous=this.selected
      this.job=j;this.token=token
      this.errors=j.errors
      this.reveal=false;this.selected=''
    }
    if(help==='Guided'||help==='Hints'&&(j.errors>this.errors||j.wrongEntry))this.reveal=true
    return this.selected||(this.reveal?id:undefined)
  }
  start(j:CabinJob){
    const panel=controlById.get(targetControl(j)??'')?.panel??2
    const prev=this.previous?controlById.get(this.previous):undefined
    return prev&&prev.panel===panel?prev.id:anchor(panel)
  }
}

// Include the neighbouring calls on the expanded checklist. Timing in
// the flight journal refers to different crew members. The trainee can
// practise all three main panels in one seat.
const descriptions:Partial<Record<Stage,string>>={
  program:'Select P40',align:'Confirm the attitude',test:'Accept the steering test',
  stroke:'Check pitch and yaw',count:'Watch the countdown',authorise:'Authorise ignition',
  ready:'Watch for ignition',secure:'Accept cutoff readings',residuals:'Release the residuals',
  orbitCheck:'Compute the orbit',confirmOrbit:'Accept the orbit',idle:'Select P00',done:'In lunar orbit'
}
const order:Stage[]=['program','prepare','align','test','stroke','enable','monitor','authorise','ready','burn','secure','residuals','orbitCheck','confirmOrbit','idle','done']
const calls=order.flatMap(stage=>{
  const list=lines(stage).map((line,i)=>({stage,i,text:controlById.get(line.id)!.name+' '+line.to}))
  const description=descriptions[stage]
  if(description)list.push({stage,i:list.length,text:description})
  return list
})
export function neighbours(j:CabinJob){
  const stage=j.stage==='count'?(j.control.position[cm.ems]==='NORMAL'?'authorise':'monitor'):j.stage
  const i=calls.findIndex(c=>c.stage===stage&&c.i===j.line)
  const v=controlById.get(targetControl(j)??'')
  const line=currentLine(j)
  const result=line&&v?(line.to==='START'?'ON after START':line.to):''
  return {before:i>0?calls[i-1].text:'',next:i>=0?calls[i+1]?.text:'',result}
}
