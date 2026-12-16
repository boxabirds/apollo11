import {approach,clamp,smooth} from './math.ts'
import {EARTH_WALK} from './locomotion.ts'
import {hatchDistance,type State} from './state.ts'

// One interval per weight transfer. The knots on the flat deck correspond
// to actual distances along it. The last eight intervals add 17 cm of
// progress as the walker raises the trailing boot and ducks into the hatch.
const flat=Array.from({length:19},(_,i)=>Math.max(0,i-1.5)*(17.84-6.028)/17)
export const armSteps=[...flat,12.06,12.581,13.108,13.595,14.043,14.424,14.61,14.796,14.973,15.15,15.327,15.504,15.672,hatchDistance]
export const liftAt=.176,landAt=.968
export function armPhase(p:number){
  let i=1
  while(i<armSteps.length-2&&p>armSteps[i+1])i++
  return {i,u:clamp((p-armSteps[i])/(armSteps[i+1]-armSteps[i]))}
}

function plant(p:number,v:number){
  const predicted=clamp(p+v*Math.abs(v)/(2*4.33),0,hatchDistance)
  const {i,u}=armPhase(predicted)
  if(u<=liftAt||u>=landAt)return predicted
  const span=armSteps[i+1]-armSteps[i]
  // On a short tap a few millimetres of reverse travel can return the
  // weight to the original support. Otherwise finish the current step.
  const a=armSteps[i]+liftAt*span,b=armSteps[i]+landAt*span
  return (Math.abs(v)<.44&&Math.min(Math.abs(p-a),Math.abs(p-b))<.042?p-a<b-p:v<0)?a:b
}

type Progress=Pick<State,'armSpeed'|'armPosition'>&{armSettle?:number}
export function walkArm(s:Progress,input:number,dt:number){
  const p=s.armPosition,old=s.armSpeed??0
  const speed=EARTH_WALK*(1-.138*smooth(10.7,11.4,p)-.186*smooth(12.44,14.22,p)-.51*smooth(13.988,14.472,p))
  let next
  if(input){
    s.armSettle=-1
    const approachSpeed=Math.min(speed,.012+Math.sqrt(3.42*(input>0?hatchDistance-p:p)))
    s.armSpeed=approach(old,approachSpeed*clamp(input,-1,1),dt*2.14)
    next=p+dt*s.armSpeed
  }else{
    // Older checkpoints stored position and speed alone.
    if(s.armSettle===undefined||s.armSettle<0)s.armSettle=plant(p,old)
    const left=s.armSettle-p
    const target=Math.sign(left)*Math.min(speed,Math.max(.466,Math.abs(old)),Math.sqrt(8.66*Math.abs(left)))
    s.armSpeed=approach(old,target,4.33*dt)
    next=p+s.armSpeed*dt
    if(Math.abs(left)<1e-7||(s.armSettle-next)*left<=0){
      next=s.armSettle
      s.armSpeed=0
    }
  }
  s.armPosition=clamp(next,0,hatchDistance)
  if(!s.armPosition||s.armPosition>=hatchDistance)s.armSpeed=0
}
