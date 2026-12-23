import type {Matrix4,Vector3} from 'three'
import {V,M,child} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {type Control,glove} from './handling.ts'
import {pos,origin,type Actor} from './fieldKit.ts'
import {boxMass,padContacts} from './handLoad.ts'
import {block,tubeBetween,locate} from './contactGeometry.ts'
import {panel,ringPanel} from './gloveContact.ts'
import {WorkStance} from './workStance.ts'
import {Manipulator} from './manipulator.ts'
import {HandTool} from './handTool.ts'
import {pressurePoint} from './gripJoint.ts'
import {hardware} from './loose.ts'
import type {LooseWorld} from './looseWorld.ts'

const eye=V(-.088,.026,.21)
export const web=.061 // m
const radius=.038,span=.051
const bar={point:V(0,radius),axis:V(1),half:0,span,radius:.005}
const plate=[block(.2415,.0095,.239)]
// The curved ends leave the centre open to the fingers. An enclosing
// box or convex hull fills the hole and traps the releasing glove.
const hoop=[]
for(const k of [-1,1]){
  hoop.push(tubeBetween(V(-span,k*radius),V(span,k*radius),bar.radius))
  const arc=(a:number)=>V(k*(span+radius*Math.sin(a)),radius*Math.cos(a))
  for(let i=0;i<6;i++)hoop.push(tubeBetween(arc(Math.PI*i/6),arc(Math.PI*(i+1)/6),bar.radius))
}
const finish={friction:.64,restitution:.085,ccd:true}
// The cover and hoop masses are estimates.
const sheet={...finish,mass:.4,inertia:boxMass(.4,.483,.019,.478),parts:plate}
const wire={...finish,mass:.046,parts:hoop}
const optic=[block(.24,.042,.24,M(0,0,-.216))]
const cap=(panel:Matrix4)=>child(panel,0,.061,-.216)
export class DustCover{
  readonly ring:HandTool
  readonly lid:HandTool
  get frame(){return this.lid.frame}
  private stance=new WorkStance()
  private wrist=new Manipulator(0)
  private caught=false
  private released=false
  private launched=false
  private pulling=false
  private last?:Vector3
  private velocityOut=V()
  constructor(at:Matrix4,loop:Matrix4,away=false){
    this.lid=new HandTool('reflector cover',sheet,0,at)
    this.ring=new HandTool('cover ring',wire,0,loop)
    this.released=this.ring.free=this.lid.free=away
  }
  get seat(){return eye.clone().applyMatrix4(this.frame)}
  get end(){return pos(this.ring.frame,0,-radius,0)}
  get point(){return pos(this.ring.frame,0,radius,0)}
  read(world:LooseWorld){
    this.ring.read(world)
    this.lid.read(world)
  }
  reach(c:Control,actor:Actor,panelAt:Matrix4,t:number,unlocked:boolean){
    const {space}=c
    const {pose,frame}=actor
    const held=this.ring.held
    if(t>10.12||t<6.7||!unlocked)return
    const arm=glove(c.hands,0)
    const inv=frame.clone().invert()
    const current=this.ring.frame
    const hand=arm?pressurePoint(arm):this.point
    const here=hand.clone().applyMatrix4(inv)
    const lift=this.lid.free?origin(this.frame).distanceTo(origin(cap(panelAt))):0
    if(held){
      this.caught=true
      if(t>7.846)this.pulling=true
      if(lift>.18&&here.x<-.37)this.launched=true
    }
    if(this.caught&&!held)this.released=true
    if(held&&this.launched&&here.x<-0.46)this.released=true
    const {dt}=c.bench
    if(dt&&!this.released){
      if(this.last)this.velocityOut.lerp(hand.clone().sub(this.last).divideScalar(dt).clampLength(0,1.65),.27)
      this.last=hand
    }
    if(t>9.78||this.released){
      if(this.wrist.busy)this.wrist.drive(c,pose,undefined,undefined,this.velocityOut)
    }else{
      const out=V(0,1).transformDirection(panelAt)
      const target=this.launched?pos(frame,-.895,1.35,.56)
        :pos(frame,-.51,.908,.445).addScaledVector(out,.09*(1-smooth(.035,.23,lift)))
      const goal=held&&this.pulling?current.clone().setPosition(target.addScaledVector(V(0,1).transformDirection(current),-radius)):current
      const barriers=space.obstacles(n=>/camera |suit |coupling |hose /.test(n))
      // The leading fingertips encounter the crossbar before it has
      // settled into the fist. Begin flexing on contact. A load still
      // needs an opposed grip at the material point to come away.
      const touch=arm&&!held&&hand.distanceTo(this.point)<.072&&padContacts(arm,current,bar).fingers>=1
      this.wrist.drive(c,pose,{current,goal,held,handle:bar,carrying:this.pulling,seat:touch?.048:.016,barriers,
        speed:held?1.34:1.63,lead:.032,faces:[locate(plate[0],this.frame),...barriers]})
      const middle=this.point,dir=V(1).transformDirection(current)
      if(held||middle.distanceTo(hand)<.07){
        pose.shaftRight={a:middle.clone().addScaledVector(dir,-span),b:middle.clone().addScaledVector(dir,span),r:bar.radius}
      }
      // Ask IK to avoid the fixed fixtures. Once free, Rapier sees
      // the actual moving pads. A second immovable copy at last tick's
      // position would drive the hand and the load apart twice.
      const protect=pose.rightPanels??=[]
      if(!this.ring.free)protect.push(ringPanel(child(current,0,0,0,Math.PI/2,0,Math.PI/2),radius,bar.radius,span))
      if(!this.lid.free)protect.push(panel(this.frame,.2415,.0095,.239))
    }
    const targets=[{point:this.released?hand:this.point,left:false}]
    if(pose.left)targets.push({point:pose.left,left:true})
    const surfaces=[...optic.map(f=>locate(f,panelAt)),locate(plate[0],this.frame)]
    this.stance.fit(c,actor,targets,surfaces,smooth(6.7,7,t)*(1-smooth(9.63,10.1,t)))
  }
  solve(c:Control,panelAt:Matrix4,folded:Matrix4,t:number){
    const {space,hands}=c,world=hardware()!
    const hand=glove(hands,0)
    const here=cap(panelAt)
    const taking=t>6.898&&t<9.78&&(!this.released||this.ring.held)
    this.ring.solve(c,world,folded,taking?bar:undefined,true,true)
    if(this.pulling&&hand&&this.ring.held&&this.end.distanceTo(this.seat)>web-.003&&
      pressurePoint(hand).distanceTo(this.seat)>web+2*radius-.004)
      this.lid.free=true
    this.lid.solve(c,world,here,undefined,false,false)
    if(this.ring.free)world.tie(this.lid.name,eye,this.ring.name,V(0,-radius),web)
    space.add({name:'optics',base:panelAt,parts:optic})
    this.read(world)
  }
}
