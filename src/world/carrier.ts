import type {Matrix4,Vector3} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {block,tubeBetween,drum,locate,type Fixture} from './contactGeometry.ts'
import {panel,rodPanel,ringPanel} from './gloveContact.ts'
import {pos,origin,type Actor} from './fieldKit.ts'
import {glove,setPart,type Control} from './handling.ts'
import {boxMass,type Handle} from './handLoad.ts'
import {pressurePoint} from './gripJoint.ts'
import {Guide} from './guide.ts'
import {WorkStance} from './workStance.ts'
import {Manipulator} from './manipulator.ts'
import {HandTool} from './handTool.ts'
import {hardware} from './loose.ts'

function loop(r:number,at=M()){
  const p=(i:number)=>pos(at,r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8),0)
  return Array.from({length:16},(_,i)=>tubeBetween(p(i),p(i+1),.004))
}
// Same axes and dimensions as the hardware in models/instruments.mjs.
// The two radii of the elbow and the openings through the rings matter
// for the fingers, the bracket and the first bounce. Masses estimated.
const finish={friction:.59,restitution:.095,ccd:true}
const hockey={...finish,mass:.4,inertia:boxMass(.4,.04,.29,.239,V(0,.025,.072)),parts:[
  tubeBetween(V(0,-.175),V(0,.073),.013),
  tubeBetween(V(0,-.141),V(0,-.011),.016),
  tubeBetween(V(0,.073),V(0,.101,.023),.013),
  tubeBetween(V(0,.101,.023),V(0,.101,.225),.013),
  block(.0245,.021,.0275,M(0,.101,.212)),
  tubeBetween(V(0,.099,.25),V(0,.099,.251),.014),
  ...loop(.026,M(0,-.179,.028))
]}
const wire={...finish,mass:.02,inertia:boxMass(.02,.067,.084,.008,V(0,-.014)),parts:[
  tubeBetween(V(0,-.075),V(0,-.025),.004),...loop(.032)
]}
const shaft={point:V(0,-.076),axis:V(0,1),half:.022,radius:.016}
const red={point:V(0,.032),axis:V(1),half:0,span:.025,radius:.004}
const stroke=.054
const up=V(0,1)
// Split the upper rim at each pin bore. A single enclosing block
// fills the bore and makes the inserted steel shank overlap its guide.
function deck(w:number,h:number,d:number,x:number,y:number){
  const parts:Fixture[]=[]
  const box=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number)=>{
    if(y1>y0)parts.push(block((x1-x0)/2,(y1-y0)/2,(z1-z0)/2,M((x1+x0)/2,(y1+y0)/2,(z1+z0)/2)))
  }
  box(-w,w,.023,h,-d,d-.038)
  box(-w,x-.006,.023,h,d-.038,d)
  box(x+.006,w,.023,h,d-.038,d)
  box(x-.006,x+.006,.023,y-.007,d-.038,d)
  box(x-.006,x+.006,y+.007,h,d-.038,d)
  return parts
}
const rim=deck(.325,.088,.33,.072,.066)
const truck=[...rim,
  block(.2415,.058,.239,M(0,.149,-.003))]
const sensor=[
  ...deck(.287,.213,.3335,.247,.095),drum(.142,.124,M(0,.349,-.036)),
  block(.03,.005,.021,M(.025,.481,.189)),
  ...[-1,1].flatMap(k=>[
    block(.002,.0155,.021,M(.025+k*.028,.497,.189)),
    tubeBetween(V(.025+k*.012,.228,.257),V(.025+k*.012,.477,.189),.0045)
  ])
]
export const moveTo=(body:Matrix4,handle:Handle,target:Vector3)=>{
  const here=handle.point.clone().applyMatrix4(body)
  return body.clone().setPosition(origin(body).add(target).sub(here))
}

export class Throw{
  private motor:Manipulator
  private last?:Vector3
  private speed=V()
  private clear?:Vector3
  get busy(){return this.motor.busy}
  private lettingGo=false
  constructor(readonly tool:HandTool,readonly grip:Handle){
    this.motor=new Manipulator(tool.joint.id)
  }
  get offered(){return !this.lettingGo||this.tool.held}
  get point(){return this.grip.point.clone().applyMatrix4(this.tool.frame)}
  reach(c:Control,a:Actor,goal:Matrix4,parts:Fixture[],base:Matrix4){
    const {tool,grip:handle}=this,id=tool.joint.id
    const left=!!(id&1),{pose}=a,{frame:current,held}=tool
    const hand=glove(c.hands,id)
    const at=hand?pressurePoint(hand):this.point
    const {dt}=c.bench
    const local=at.clone().applyMatrix4(a.frame.clone().invert())
    if(tool.free&&(!held||(left?local.x:-local.x)>0.49)){
      if(!this.lettingGo&&hand)this.clear=V(0,1.5,-1).transformDirection(hand.glove).multiplyScalar(0.06)
      this.lettingGo=true
    }
    if(dt&&!this.lettingGo){
      if(this.last)this.speed.lerp(at.clone().sub(this.last).divideScalar(dt).clampLength(0,1.65),.27)
      this.last=at
    }
    if(this.lettingGo){
      if(this.motor.busy){
        const line=handle.axis.clone().transformDirection(current),span=handle.span??.072
        if(at.distanceTo(this.point)<.126)
          pose[left?'shaftLeft':'shaftRight']={a:this.point.addScaledVector(line,-span),b:this.point.addScaledVector(line,span),r:handle.radius}
        this.motor.drive(c,pose,undefined,this.clear,this.speed)
      }
      return
    }
    const barriers=c.space.obstacles(n=>/camera |coupling |hose |suit [234]/.test(n))
    this.motor.drive(c,pose,{current,goal,held,handle,barriers,
      faces:[...parts.map(f=>locate(f,base)),...barriers],
      speed:held?1.56:1.75,seat:.018,lead:.038})
    const point=this.point,r=handle.radius
    const span=handle.span??.072
    const n=handle.axis.clone().transformDirection(current)
    if(held||at.distanceTo(point)<0.152)
      pose[left?'shaftLeft':'shaftRight']={a:point.clone().addScaledVector(n,-span),b:point.addScaledVector(n,span),r}
    if(tool.free||handle!==shaft&&handle!==red)return
    const guards=pose[left?'panels':'rightPanels']??=[]
    if(left)guards.push(ringPanel(child(current,0,0,0,0,Math.PI/2),.032,.004),rodPanel(child(current,0,-.049,0),.004,.029))
    else guards.push(rodPanel(child(current,0,-.054,0),.013,.127),rodPanel(child(current,0,-.076,0),r,.073))
  }
}

/** The same two releases on the two instruments. With the pin across
 * its seat, even a valid grip on the carrier cannot move it. */
export class Carrier{
  private stance:WorkStance
  private slide=new Guide(0)
  readonly pin:Throw
  readonly boom:Throw
  private base:Matrix4
  private hole:Matrix4
  private rack:Matrix4
  private walls:Fixture[]
  private time=0
  constructor(readonly pse:boolean,base:Matrix4,ground?:[Matrix4,Matrix4]){
    this.base=base
    this.walls=pse?sensor:truck
    this.stance=new WorkStance(pse)
    this.hole=this.eye(base)
    this.rack=this.seat(base)
    const label=pse?'seismic ':'laser ',id=pse?2:0
    this.boom=new Throw(new HandTool(label+'boom',hockey,id,ground?.[0]??this.rack),shaft)
    this.pin=new Throw(new HandTool(label+'pin',wire,id+1,ground?.[1]??this.hole),red)
    this.slide.joints[id+1]=this.pin.tool.joint
    if(ground){
      this.boom.tool.free=this.pin.tool.free=true
      this.slide.q=stroke
    }
  }
  private eye(base:Matrix4){
    return this.pse?child(base,.247,.097,.397,1.54):child(base,.072,.087,.378,1.23)
  }
  private seat(base:Matrix4){
    return this.pse?child(base,.025,.406,.401,0,Math.PI):child(base,-.061,.312,.317,0,Math.PI)
  }
  reach(c:Control,actor:Actor,base:Matrix4,u:number){
    this.time=u
    this.base=base
    this.hole=this.eye(base)
    this.rack=this.seat(base)
    const {pin,boom}=this
    if(u<(this.pse?-.736:-.98)||u>1.83)return
    const world=hardware()!
    boom.tool.read(world)
    pin.tool.read(world)
    const active=[boom,pin].filter(t=>t.offered)
    const surfaces=this.walls.map(f=>locate(f,base))
    for(const t of [pin,boom]){
      const {tool}=t
      for(const part of tool.spec.parts!)surfaces.push(locate(part,tool.frame))
    }
    const lift=(this.pse?V(0,1):V(0,0,1)).transformDirection(base)
    const pinGoal=u<0?this.hole:pin.tool.free?
      moveTo(pin.tool.frame,red,pos(actor.frame,.804,1.19,.485)):child(this.hole,0,stroke+.027,0)
    const palm=boom.point
    const clear=palm.clone().sub(shaft.point.clone().applyMatrix4(this.rack)).dot(lift)
    const boomGoal=!pin.tool.free?this.rack:moveTo(boom.tool.frame,shaft,
      clear<(this.pse?.05:.094)?palm.addScaledVector(lift,.163):pos(actor.frame,-.862,1.207,.512))
    boom.reach(c,actor,boomGoal,this.walls,base)
    if(!this.pse||u>-.45)pin.reach(c,actor,pinGoal,this.walls,base)
    const guard=panel(child(base,0,this.pse?.118:.055,0),this.pse?.287:.325,this.pse?.095:.033,.33)
    ;(actor.pose.rightPanels??=[]).push(guard)
    ;(actor.pose.panels??=[]).push(guard)
    const targets=active.map(t=>({point:t.point,left:t===pin}))
    const weight=(this.pse?smooth(-.736,-.373,u):smooth(-.98,-.64,u))*(1-smooth(1.47,1.83,u))
    this.stance.fit(c,actor,targets,surfaces,weight)
  }
  solve(c:Control,f:Frame){
    const {pin,boom,base,slide,time}=this
    const world=hardware()!
    const id=pin.tool.joint.id
    const handle=time<1.83
    const fingers=handle&&pin.offered&&(!this.pse||time>-.45)?glove(c.hands,id):undefined
    const start=slide.q,dt=c.bench.dt
    const frame=(x:number)=>child(this.hole,0,x,0)
    if(!pin.tool.free&&!c.bench.paused){
      slide.drive(dt,{range:[0,stroke],frame,hands:[{id,hand:fingers,...red}],parts:wire.parts,rate:1.35},c.space)
      pin.tool.frame.copy(frame(slide.q))
    }
    const v=dt&&slide.q>start?up.clone().transformDirection(this.hole).multiplyScalar((slide.q-start)/dt):undefined
    pin.tool.solve(c,world,frame(slide.q),fingers?red:undefined,slide.q>=stroke,true,v)
    boom.tool.solve(c,world,this.rack,handle&&boom.offered?shaft:undefined,pin.tool.free)
    c.space.add({name:this.pse?'seismometer':'laser pallet',parts:this.pse||time<2?this.walls:rim,base})
    world.afterStep(w=>{
      boom.tool.read(w)
      pin.tool.read(w)
      setPart(f,'scienceBoom',boom.tool.frame,+this.pse)
      setPart(f,'sciencePin',pin.tool.frame,+this.pse)
    })
  }
}
