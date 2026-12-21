import {plannedContact,retroWeight,seismicWeight} from './bootSoil.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import {job} from './jobs.ts'
import {bayElapsed,boulderStop,deploymentCrew,deploymentElapsed,offloadCrew,serviceTime,surveyTime,surveyWalkStart,walkingWithLoads} from './scienceSurvey.ts'
import {footWidth} from './locomotion.ts'
import {bayCrew,carryIn,scienceCrew,type Station} from './operations.ts'
import {deploySeconds,traverseSeconds,unloadSeconds,unloadClock,turned} from './science.ts'
import type {State} from './state.ts'

type Sole={x:number,z:number,yaw:number}
type Landing={from:Sole,to:Sole,up:number,down:number,lift:number,k:number}
type StepPlan={time:number,steps:Landing[]}
const sole=({x,z,heading}:Station,k:number):Sole=>({
  x:x+Math.cos(heading)*(footWidth+.025)*k,z:z-Math.sin(heading)*(footWidth+.025)*k,yaw:heading+k*.075
})
/** Resolve the first task supports before the first tool pose. */
export function startMarks(a:State['astronaut'],pilot:boolean){
  if(pilot&&a.carryRejoin)return carryMarks(a.carryRejoin)
  if(!a.staging||a.work!==job.fetch&&(a.work!==job.reflector||pilot))return
  const mark=a.work===job.fetch?bayCrew(pilot,0):scienceCrew(false,0)
  const x=pilot?a.partnerX:a.x,z=pilot?a.partnerZ:a.z
  if(Math.hypot(x-mark.x,z-mark.z)>.04)return
  return [sole(mark,-1),sole(mark,1)]
}
// Keep the two capsule-shaped overshoes on their respective sides
// of the ankle bisector during a shuffle. Allow space for toe-out as
// the support boot and the arriving boot point in different directions.
function placeBoot(next:Sole,rest:Sole,k:number){
  const turn=.5*angle(next.yaw-rest.yaw),yaw=rest.yaw+turn
  const nx=Math.cos(yaw)*k,nz=-Math.sin(yaw)*k
  const distance=nx*(next.x-rest.x)+nz*(next.z-rest.z)
  const width=.169+.1778*Math.abs(Math.sin(turn))
  if(distance<width){
    next.x+=(width-distance)*nx
    next.z+=(width-distance)*nz
  }
  return next
}
// Plot individual foot placements for both suited crew. During offload
// the pilot backs away from the bay, side-steps to the other rail and
// pivots under load. The pelvis' bearing cannot stand in for velocity.
function plan(path:(t:number)=>Station,duration:number,lead=.294){
  const steps:Landing[]=[]
  const feet=[sole(path(0),-1),sole(path(0),1)]
  const n=Math.ceil(duration*32)
  let time0=0,here=path(0),arc=0
  const points:[number,number][]=[]
  function run(){
    if(arc<.012)return
    // Lateral steps are shorter. Leave a short double support interval
    // during deliberate handling and a brief flight on fast traverses.
    const start=points[0][0],last=points[points.length-1][0]
    const elapsed=last-start
    const count=Math.max(2,Math.round(arc+.85))
    const a=path(start),b=path(last)
    const lateral=(b.x-a.x)*Math.cos(a.heading)-(b.z-a.z)*Math.sin(a.heading)
    let k=Math.abs(lateral)>.042?Math.sign(lateral):steps.length?-steps[steps.length-1].k:1
    const when=(u:number)=>{
      const dist=arc*clamp(u)
      let i=1
      while(i<points.length-1&&points[i][1]<dist)i++
      const [a,x]=points[i-1],[b,y]=points[i]
      const time=mix(a,b,(dist-x)/(y-x))
      return mix(time,mix(start,last,u),.233)
    }
    let speed=Math.hypot(b.x-a.x,b.z-a.z)/elapsed
    if(!Number.isFinite(speed))speed=0
    const flight=smooth(1,1.5,speed)
    for(let j=0;j<count;j++){
      const idx=+(k===1)
      const up=when(j/count),down=when((j+1)/count)
      const requested=sole(path(j>=count-2?last:when((j+1+lead)/count)),k)
      const goal=placeBoot(requested,feet[1-idx],k)
      const from=feet[idx]
      const stride=Math.hypot(goal.x-from.x,goal.z-from.z)
      const air=Math.min(.155,.028+.117*stride)
      if(stride>.012||Math.abs(angle(goal.yaw-from.yaw))>.046){
        steps.push({k,from,to:goal,up:Math.max(start,up-(down-up)*.14*flight),
          down:down-(down-up)*.093*(1-flight),lift:air})
        feet[idx]=goal
      }
      k=-k
    }
  }
  for(let j=1;j<=n;j++){
    const t=duration*j/n,next=path(t)
    const dx=next.x-here.x,dz=next.z-here.z
    const h=here.heading+angle(next.heading-here.heading)*.5
    const forward=Math.sin(h)*dx+Math.cos(h)*dz
    const lateral=Math.cos(h)*dx-Math.sin(h)*dz
    const speed=Math.abs(forward)/(t-time0)
    const pitch=mix(.328,.645,smooth(.47,1.42,speed))
    const ds=Math.hypot(forward/pitch,lateral/.164,angle(next.heading-here.heading)/.614)
    if(ds>.00017){
      if(!points.length)points.push([time0,0])
      arc+=ds;points.push([t,arc])
    }else if(points.length){
      run();points.length=0;arc=0
    }
    here=next;time0=t
  }
  if(points.length)run()
  return steps
}
const plans:(Landing[]|undefined)[]=[]
// A carrier takes weight slightly farther ahead to keep the
// trailing knee off its extension stop on a rising grade.
const carrySteps=()=>plans[4]??=plan(carryIn,traverseSeconds,.323)
function track(a:State['astronaut'],pilot:boolean):StepPlan|undefined{
  const id=a.work
  if(id===job.reflector&&a.gold)return
  if(pilot&&(walkingWithLoads(a)||a.done===job.fetch&&(id!==job.reflector||a.staging))){
    // Boots follow the live gait while walking around the commander.
    if(a.carryRejoin)return
    return {steps:carrySteps(),time:a.carryTime}
  }
  if(a.staging||(id!==job.fetch&&id!==job.reflector))return
  const bay=id===job.fetch
  // Distinct step plans for the two timelines. Use elapsed walking
  // seconds to plan stride length and keep both boot contacts in place
  // while the player pauses the work at a pin, handle or level.
  const index=(bay?0:2)+Number(pilot)+(a.survey?5:0)
  const length=bay?unloadSeconds:deploySeconds
  const duration=!a.survey?length:bay?bayElapsed(length)+(pilot?0:boulderStop):deploymentElapsed(length)
  const steps=plans[index]??=plan(u=>{
    const t=a.survey?serviceTime(id,u):u
    if(a.survey&&!pilot)return bay?offloadCrew(u):deploymentCrew(t,scienceCrew(false,Math.min(t,surveyWalkStart)))
    if(bay)return bayCrew(pilot,t)
    const stance=scienceCrew(pilot,t)
    if(pilot){
      // Stand just north of the two wire loops, then set the feet
      // farther behind the hips before leaning on the T. Transfer
      // support forward as the package rolls away about its heel.
      const setback=.098+.072*smooth(17.002,18.415,t)
      const back=turned(0,setback*smooth(11.8,13.721,t)*(1-smooth(19.05,20.665,t)))
      stance.x+=back.x;stance.z+=back.z
    }
    return stance
  },duration)
  return {steps,time:a.survey?surveyTime(a):a.workAt}
}
export function experimentPrints(s:State,pilot:boolean,dt:number,impact:number){
  const a=s.astronaut,p=track(a,pilot)
  if(!p)return false
  if(!dt||p.time===0)return true
  for(const {up,down,to,from,k,lift} of p.steps){
    if(down>p.time)break
    if(down>p.time-dt+1e-8){
      const time=s.age-p.time+down
      // Use the carried package weights as they transfer from the ground
      // to the gloves and back. The shoulder and trunk remain free to move.
      let weight=0
      if(pilot){
        const t=a.survey?serviceTime(a.work,down):down
        if(walkingWithLoads(a)||a.done===job.fetch&&(a.work!==job.reflector||a.staging))weight=seismicWeight+retroWeight
        else if(a.work===job.fetch){
          const u=unloadClock(t)
          const taken=smooth(26.68,28.037,u)
          const carried=(offset:number)=>smooth(9.07,10.51,u-offset)*(1-smooth(11.966,13.11,u-offset))
          weight=seismicWeight*(carried(0)+taken)+retroWeight*(carried(8.86)+taken)
        }else{
          weight=seismicWeight*(1-smooth(10.115,11.419,t))+retroWeight*(1-smooth(.365,1.669,t))
        }
      }
      const contact=plannedContact(from,to,lift,down-up,time,weight)
      a.prints.push({...to,foot:k,crew:Number(pilot),impact,time,contact})
    }
  }
  return true
}
/** Both soles of the instrument carry at a moment when neither swings,
 * so a free walk can end with the boots exactly where the plan has them. */
export function carryMarks(t:number):Sole[]|undefined{
  const marks=[-1,1].map(k=>{
    let at=sole(carryIn(0),k)
    for(const step of carrySteps()){
      if(step.k!==k||t<=step.up)continue
      if(t<step.down)return
      at=step.to
    }
    return at
  })
  return marks[0]&&marks[1]?[marks[0],marks[1]]:undefined
}
export function plantedFeet(a:State['astronaut'],pilot:boolean,showSwing=false){
  const p=track(a,pilot)
  if(!p)return
  const current=(k:number)=>{
    let at:Sole|undefined
    for(const step of p.steps){
      if(step.k!==k)continue
      const {up,down,from,to,lift}=step
      if(p.time<=up)return {...from,clearance:0}
      if(p.time<down){
        const u=(p.time-up)/(down-up),v=smooth(0,1,u)
        return {x:mix(from.x,to.x,v),z:mix(from.z,to.z,v),yaw:from.yaw+angle(to.yaw-from.yaw)*v,
          clearance:lift*Math.sin(u*Math.PI)**2,
          ...(showSwing?{swing:{origin:from,target:to,u,moving:true}}:{})}
      }
      at=to
    }
    const fallback=sole(pilot?{x:a.partnerX,z:a.partnerZ,heading:a.partnerAngle}:{x:a.x,z:a.z,heading:a.heading},k)
    return {...at??fallback,clearance:0}
  }
  return [current(-1),current(1)]
}
