import {M,V,type Frame} from '../gpu/geometry.ts'
import type {Matrix4} from 'three'
import {smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {pocketDimensions as p} from '../data/pocket.ts'
import {neck,type Pouch} from '../cloth/pouch.ts'
import {ringCuts,type contingency} from './contingency.ts'
import {drawPocket,type Pocket} from './thighPocket.ts'
import {Sampler,SampleHoop} from './samplerWork.ts'
import {PocketWork} from './pocketWork.ts'
import {pos} from './fieldKit.ts'
import {boxMass} from './handLoad.ts'
import {block,tubeBetween} from './contactGeometry.ts'
import {earlySoil} from './soilSamples.ts'
import {pickup,type Hands,type Bench} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import type {Support} from './workpiece.ts'

type Plan=ReturnType<typeof contingency>
const bag={
  name:'contingency pouch',rolling:5.5,
  mass:boxMass(1.04,.094,.094,.164,V(0,0,-.1)),
  parts:[tubeBetween(V(0,0,-.053),V(0,0,-.118),.046),tubeBetween(V(),V(0,0,-.044),.016)]
}
const xAxis=V(1),yAxis=V(0,1)
const reach=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))

export function pocketSurfaces(bay:Pocket,space:HandSpace){
  const mid=(p.mouth+p.floor)/2,half=(p.mouth-p.floor)/2
  const side=(p.x*2*bay.depth)-p.x
  const width=(side+p.x)/2
  const center=width-p.x
  const parts=[
    block(.0035,half,p.z,M(-p.x-.0035,mid)),
    block(.0035,half,p.z,M(side+.0035,mid)),
    block(width,.0035,p.z,M(center,p.floor-.0035)),
    ...[-1,1].map(k=>block(width,half,.0035,M(center,mid,k*(p.z+.0035))))
  ]
  space.add({name:'thigh pocket',base:bay.pocket,parts})
  space.add({name:'flap',base:bay.cover,parts:[block(p.cover*bay.reach/2,.003,.098,M(p.cover*bay.reach/2))]})
  space.add({name:'pocket lip',base:bay.apron,parts:[block(.003,p.apron/2,.097,M(0,-p.apron/2))]})
}

// The mouth is a real aperture. Only a load passing between both tapes
// and resting against the floor seam may subsequently ride on the leg.
export class PocketLoad{
  inside=false
  seat?:Matrix4
  observe(bay:Pocket,frame:Matrix4,released:boolean){
    const local=bay.pocket.clone().invert().multiply(frame)
    const a=pos(local,0,0,-.118),b=pos(local,0,0,-.053)
    const side=2*p.x*bay.depth-p.x
    const width=.046-.002
    const fits=(q:typeof a)=>q.x> -p.x+width&&q.x<side-width&&Math.abs(q.z)<p.z-width
    if(!this.inside&&bay.angle>1.47&&a.y<=p.mouth&&fits(a))this.inside=true
    if(this.inside&&(!fits(a)||a.y>p.mouth+.001))this.inside=false
    if(this.inside&&released&&fits(b)&&b.y<p.mouth-.046&&Math.abs(a.y-.046-p.floor)<.0025){
      this.seat=local
    }
  }
}

export function carryPouch(bench:Bench,aim:Matrix4,source:Support,t:number,bay:Pocket,rigs:Hands,space:HandSpace,load:PocketLoad){
  const under=reach(t,19.077,20.162,21.68,22.354)
  const support=t<17.863?source:load.seat?{key:'pocket',at:bay.pocket.clone().multiply(load.seat)}:undefined
  const hands=[]
  if(t<23.081){
    // The palm rolls from the hem to the belly of the flexible bag.
    hands.push({...pickup(rigs,1,V(),xAxis,.016+.018*under),
      attachment:M(.058,.012,-.012-.085*under)})
  }
  if(t>21.89&&t<27.84)hands.push(pickup(rigs,0,V(-.049,0,-.134),yAxis,.037))
  if(t>26.94&&t<31.63)hands.push({...pickup(rigs,1,V(),yAxis,.011),
    attachment:M().setPosition(neck(t))})
  const pouch=bench.run(bag,{aim,hands,support,source},space)
  if(!load.seat)load.observe(bay,pouch.frame,!pouch.active.length)
  return pouch
}

export function sampleWork(bench:Bench,s:State,f:Frame,plan:Plan,hands:Hands,space:HandSpace,cloth?:Pouch){
  const {t,elapsed,rocks,closing}=plan
  const leg=hands[0]?.limbs[1].leg.upper
  if(!leg||s.phase!=='eva')return
  const flap=bench.keep('hip flap',()=>new PocketWork(t))
  const load=bench.keep('hip pocket',()=>{
    const load=new PocketLoad()
    if(t>31.6){
      load.seat=plan.pocket.clone().invert().multiply(plan.pouch)
      load.inside=true
    }
    return load
  })
  const tool=bench.keep('sampler',()=>new Sampler(plan))
  const bay=flap.step(bench.dt,t,leg,hands,tool.exposed&&!load.inside,!!load.seat)
  drawPocket(f,bay)
  pocketSurfaces(bay,space)
  plan.pocket=bay.pocket
  plan.tab=bay.tab
  plan.flapAngle=bay.angle
  const goal=plan.grip,tip=plan.handle
  const grip=tool.run(bench,s,plan,bay,hands,space)
  tool.draw(f,plan,grip)
  const aim=plan.pouch
  const source={key:'hoop',at:plan.handle}
  const pouch=t>=16.64&&tool.exposed?carryPouch(bench,aim,source,t,bay,hands,space,load):undefined
  if(pouch){
    if(pouch.stand?.key!=='hoop')tool.separated=true
    plan.pouch=pouch.frame
  }
  const hoop=bench.keep('sample ring',()=>new SampleHoop(t))
  if(tool.separated){
    plan.ring=t<20.45?plan.pouch:hoop.step(bench,s,plan,hands,space)
  }
  f.draw('fieldRing',plan.ring)
  ringCuts(f,s,rocks,t,tool.cuts)
  const {fill,support}=earlySoil(s,f,rocks,elapsed,plan.pouch,true,tool.cuts)
  plan.fill=fill
  if(fill)tool.payload=fill/5
  const tied=tool.separated&&hoop.free
  const walls=load.inside||!tool.exposed?bay:undefined
  cloth?.advance(plan.pouch,s.age,plan.unfold,tied?closing:0,fill/5,walls,support,neck(t))
  return {flap,load,pouch,bay,aim,tool,goal,tip,hoop}
}
