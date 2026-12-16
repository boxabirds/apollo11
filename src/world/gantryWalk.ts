import {M,V,X,Y} from '../gpu/geometry.ts'
import {DEG,mix,smooth} from '../flight/math.ts'
import {armPhase,armSteps,landAt,liftAt} from '../flight/gantry.ts'
import {armLevel} from './access.ts'
import type {Pose} from './body.ts'

const axis=Y(-Math.PI*.5)
const ramp=16.3*DEG
type Contact={x:number,y:number,z:number,tilt:number}
type Footfall={base:Contact,pad:Contact}
const centres=(id:number)=>{
  const first=17.84+id*1.53,level=17+id*2
  // X increases away from the hatch. A cabin boot has a 208 mm toe and a
  // 77 mm heel behind its ankle. Leave the heel free over the nosing and
  // place the toe short of the following vertical face.
  const x=[first,first,...Array.from({length:level},(_,j)=>mix(first,6.028,(j+1)/level)),5.532,4.986]
  if(id===2)x.push(4.986)
  else if(id===1)x.push(4.551,4.194,3.907,3.714,3.558,3.454,3.454)
  else x.push(4.477,3.985,3.316,3.251,2.981,2.973,2.735,2.727,2.489,2.481,2.243,2.17)
  while(x.length<armSteps.length)x.push(x[x.length-1])
  const line=(p:number)=>(id===0?0:id===1?.22:-.215)*(1-smooth(8.69,5.96,p))
  const pads=x.map((p,j)=>{
    const y=p>=6?0:p>5?.074+.012/Math.cos(ramp)+(5.43-p)*Math.tan(ramp):
      j<25||id!==0 ? .1575 : .4595+.256*Math.floor((j-25)/2)
    const tilt=p<6&&p>5?-ramp:0
    return {x:p,y:y+armLevel,z:line(p)+(j%2?1:-1)*.128,tilt}
  })
  return pads.map((pad,i):Footfall=>{
    const other=pads[i-1]??pad
    const x=mix(other.x,pad.x,other.tilt<0 ? .346 : .5)
    return {pad,base:{x,y:other.y,z:line(x),tilt:0}}
  })
}
const lanes=[centres(0),centres(1),centres(2)]

// Monotone Hermite interpolation keeps root speed continuous even where
// walking changes to shorter step spacing at the ladder to the hatch.
function centre(path:Footfall[],i:number,u:number,axis:'x'|'z'){
  const slope=(i:number)=>(path[i+1].base[axis]-path[i].base[axis])/(armSteps[i+1]-armSteps[i])
  const tangent=(i:number)=>{
    if(i<=1)return slope(1)
    if(i>=path.length-1)return 0
    const a=slope(i-1),b=slope(i)
    return a*b>0?2*a*b/(a+b):0
  }
  const width=armSteps[i+1]-armSteps[i]
  return mix(path[i].base[axis],path[i+1].base[axis],u*u*(3-2*u))+
    width*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1))
}

const sole=(p:Contact)=>M(p.x,p.y,p.z).multiply(axis).multiply(X(p.tilt))
// The pad rolls on a fixed heel or toe. Changing the ankle
// pitch must preserve the corresponding support point in world space.
function arc(u:number){
  return .484*smooth(-.356,.201,u)*(1-smooth(.248,.649,u))
    -.168*smooth(.617,.953,u)*(1-smooth(.953,1.238,u))
}
function rock(p:Contact,roll:number){
  const pivot=roll<0?-.061:.192
  const tilt=p.tilt+roll
  return sole({
    x:p.x+pivot*(Math.cos(tilt)-Math.cos(p.tilt)),
    y:p.y+pivot*(Math.sin(tilt)-Math.sin(p.tilt)),z:p.z,tilt
  })
}
function advance(a:Contact,b:Contact,u:number,roll:number){
  if(u<=liftAt)return rock(a,roll)
  if(u>=landAt)return rock(b,roll)
  const q=(u-liftAt)/(landAt-liftAt)
  const dh=b.y-a.y
  const leg=Math.min(1,(a.x-b.x)/.54)
  const riser=smooth(.2,.26,dh)
  const ramp=smooth(.04,.08,dh)*(1-riser)
  // Raise the toe first, then move it over the steel edge. On a return
  // traversal the trailing foot lowers only after clearing the edge.
  const swing=Math.sin(Math.PI*q)**2
  const d=smooth(.435*riser+.085*ramp,.992,q)
  const toe=.433*riser*swing
  const rampRoll=a.tilt<0 ? .196 : smooth(.02,.06,-b.tilt)*.197
  const x=mix(a.x,b.x,d)-.195*(1-Math.cos(toe))
  const y=mix(a.y,b.y,smooth(0,1-.362*riser,q))+swing*(leg*.073-.007*riser+.048*ramp)+.205*Math.sin(toe)+(a.tilt<0 ? .189 : .078)*rampRoll*swing
  const tilt=mix(a.tilt,b.tilt,d)+toe+swing*(.073*leg+.018*ramp+rampRoll)
  return rock({x,z:mix(a.z,b.z,d),y,tilt},roll)
}

export function gantryWalk(position:number,speed:number,id=0){
  const {i,u}=armPhase(position)
  const path=lanes[id],a=path[i-1].pad,b=path[i].pad,c=path[i+1].pad
  const x=centre(path,i,u,'x'),z=centre(path,i,u,'z')
  const rise=b.y-a.y,stairs=id?0:smooth(13.715,14.424,position)
  const y=a.y+rise*smooth(.064,.837,u)
  const step=(i-1+u)*Math.PI
  const sign=i%2?1:-1
  const weight=smooth(0,.26,position)*(1-stairs)*(id===2?1-smooth(24.45,25,i+u):1)
  const roll=weight*arc(u)
  const support=rock(b,weight*(arc(u-1)+arc(u+1))),swing=advance(a,c,u,roll)
  const treads=sign===1?[swing,support]:[support,swing]
  const transition=sign*(2*smooth(0,.51,u)-1)
  const loading=smooth(0,.89,i-1+u)*(1-smooth(path.length-2,path.length-1,i+u))
  const transfer=id===0?1:1-smooth(id===2?24:28,id===2?25:29,i+u)
  const shift=transition*(.012+.049*stairs)*loading*transfer
  const fold=id?0:smooth(14.994,15.51,position)
  const seat=id?0:smooth(15.657,15.84,position)
  const duck=.417*fold+.583*seat
  const pose:Pose={
    step,move:Math.min(Math.abs(speed),1.26-stairs*1.04)*transfer,eva:false,deck:true,treads,shift,
    crouch:.77*seat,reach:.719*seat,deckLean:.099*stairs+.878*fold-.207*seat,deckSetback:.088*fold+.097*seat
  }
  if(!id&&position>15.495){
    pose.right=V(1.774,armLevel+1.745,-.471)
    pose.reachRight=smooth(15.495,15.805,position)
    pose.left=V(1.905,armLevel+1.748,.465)
    pose.reachLeft=smooth(15.563,15.818,position)
  }
  return {base:M(x,y,z).multiply(axis),pose,x,y,duck}
}
