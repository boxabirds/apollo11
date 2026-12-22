import type {Matrix4} from 'three'
import {M,V,Y,child} from '../gpu/geometry.ts'
import {smooth,clamp,mix} from '../flight/math.ts'
import {pos,origin,type Actor} from './fieldKit.ts'
import {block,tubeBetween,drum,locate,type Fixture} from './contactGeometry.ts'
import {rodPanel} from './gloveContact.ts'
import {glove,type Control} from './handling.ts'
import {Manipulator} from './manipulator.ts'
import {WorkStance} from './workStance.ts'
import {Guide} from './guide.ts'
import {triggerAt} from './alignment.ts'

const half=Math.PI/2
const T={point:V(.071,-.007),axis:V(1),radius:.025,span:.041,half:0}
const cross={point:V(-.074),axis:V(1),radius:.018,span:.038,half:0}
const stem={point:V(0,-0.181),axis:V(0,1),radius:.013,half:0.031,span:.102}
const rail=[
  tubeBetween(V(-.108),V(.108),.016),tubeBetween(V(-.089),V(.089),.018),
  tubeBetween(V(0,-.258),V(0,-.021),.013),tubeBetween(V(0,-.027),V(),.018)
]
const pallets:Fixture[][]=[
  [block(.325,.033,.33,M(0,.055)),block(.2415,.058,.239,M(0,.149,-.003))],
  [block(.287,.095,.3335,M(0,.118)),drum(.142,.124,M(0,.349,-.036)),
    tubeBetween(V(-.142,.146,.415),V(.142,.146,.415),.018),
    ...[-1,1].map(k=>block(.028,.165,.319,M(k*.258,.347)))]
]
export const socketAt=(pallet:Matrix4,pse:boolean)=>child(pallet,pse?-.18:.283,pse?.148:.091,.122)
const elevation=Math.atan2(.837,.641)
export const lowAngle=12*Math.PI/180
const drop=elevation-lowAngle

/** The T is on a sliding tube mounted on a swivel. The optics handle
 * has two detents (6 and 27 inches). The seismic T unlocks by a
 * quarter-turn and stands 30 inches above the seated pallet. */
export function telescope(pallet:Matrix4,pse:boolean,yaw:number,first:number,full:number,bend:number,twist:number,fall=0){
  const stowed=pse?.283:Math.hypot(.255,.034)
  const detent=pse?.44:stowed+6*.0254
  const rise=30*.0254-.148-.005
  const run=.571
  const length=mix(mix(stowed,detent,first),pse?Math.hypot(rise,run):detent+27*.0254,full)
  const up=V(0,pse?.196:.034,.255+.1524*first).transformDirection(pallet)
  const outward=fall?V(0,Math.sin(elevation-fall),Math.cos(elevation-fall)):
    V(0,mix(.985,pse?rise:.837,full),(pse?-1:1)*mix(.348,pse?run:.641,full))
  up.lerp(outward.transformDirection(Y(yaw)),bend).normalize()
  const end=origin(socketAt(pallet,pse)).addScaledVector(up,length)
  const z=V().crossVectors(V(1).transformDirection(pallet),up).normalize()
  return M().makeBasis(V().crossVectors(up,z),up,z).setPosition(end).multiply(Y(twist))
}

// Stroke along the deployment path. First draw out the T and lift it
// clear of the rim. The second portion of the pull rotates the load
// about its lower skid. Both are driven by movement at the crossbar.
const knee=.32
const slope=half/(1-knee)
const remain=(q:number)=>clamp((q-knee)/(1-knee))
export class SetDown{
  private rail:Guide
  private swivel:Guide
  private main:Manipulator
  private second=new Manipulator(3)
  private stance:WorkStance
  private hand=false
  private brace=false
  private press=0
  private command=false
  private place!:(tilt:number)=>Matrix4
  private frames=new Map<number,Matrix4>()
  private yaw=0
  after?:()=>void
  get held(){return this.rail.joints[this.main.id].holding}
  get braced(){return this.rail.joints[3].holding}
  get trigger(){return this.press}
  get seated(){return this.rail.q===1}
  get travel(){return this.rail.q}
  get fallen(){return this.swivel.q}
  constructor(readonly pse:boolean,done=false,resting=false){
    this.rail=new Guide(+done)
    this.swivel=new Guide(resting?drop:0)
    this.stance=new WorkStance(pse)
    this.main=new Manipulator(pse?2:0)
  }
  attach(yaw:number,at:(tilt:number)=>Matrix4){
    this.yaw=yaw
    this.place=at
    this.frames.clear()
    this.after=undefined
    return this.pallet()
  }
  pallet(q=this.travel){
    const tip=remain(q)
    let frame=this.frames.get(tip)
    if(!frame)this.frames.set(tip,frame=this.place(tip))
    return frame
  }
  grip(q=this.travel,fall=this.fallen){
    const {pse}=this
    const first=pse?clamp(q/.244):1
    const full=pse?clamp((q-.244)/.694):clamp(q/.952)
    const bend=smooth(0,pse?.594:.48,q)
    const turn=pse?half*(1-clamp(q/.436)):0
    return telescope(this.pallet(q),pse,this.yaw,first,full,bend,turn,fall)
  }
  direct(c:Control,a:Actor,t:number,ready:boolean){
    const {pse,main,second,held,braced}=this
    const start=pse?18.06:15.77,end=pse?24.97:19.26
    this.hand=t>=start&&t<end&&ready
    this.brace=pse&&t>17.88&&t<21.42&&ready
    this.command=t>=(pse?18.56:16.12)&&ready
    if(!this.hand&&!this.brace&&!main.busy&&!second.busy)return
    const {pose}=a,current=this.grip(),at=this.pallet()
    const bar=pse?cross:T
    const guards=rail.map(f=>locate(f,current))
    const faces=pallets[+pse].map(p=>locate(p,at))
    const barriers=c.space.obstacles(n=>/camera |suit |coupling |hose |utility /.test(n))
    const move=this.command&&(!pse||this.travel>=knee||braced)
    const goal=move?this.grip(Math.min(this.travel+.048,1)):current
    if(move&&!this.seated&&this.travel>.979){
      const tangent=origin(this.grip(this.travel+.0003)).sub(origin(current))
      goal.setPosition(origin(current).add(tangent.setLength(0.034)))
    }
    const targets=[]
    if(this.hand){
      main.drive(c,pose,{current,goal,handle:bar,held,barriers,faces,carrying:this.seated,lead:.051,
        speed:held?1.69:1.86,seat:.021})
      targets.push({point:bar.point.clone().applyMatrix4(current)})
      const bias=pse?0:-.0084+.0043*this.press
      pose.shaftRight={a:pos(current,-.112,bias,0),b:pos(current,.112,bias,0),r:.018-bias}
      pose.axisWeightRight=46
      if(!pse)(pose.rightPanels??=[]).push(rodPanel(child(triggerAt(current,this.press),0,0,0,0,0,half),.0038,.021))
    }else if(main.busy)main.drive(c,pose,undefined,V(-.14,.047,-.09).transformDirection(a.frame).multiplyScalar(.13))
    if(this.brace){
      second.drive(c,pose,{current,goal,handle:stem,held:braced,barriers,faces:[...faces,...guards.slice(0,2)],seat:.022,lead:.05,
        speed:braced?1.57:1.77})
      targets.push({point:stem.point.clone().applyMatrix4(current),left:true})
      pose.shaftLeft={a:pos(current,0,-.258,0),b:pos(current,0,-.018,0),r:.013}
    }else if(second.busy)second.drive(c,pose,undefined,V(.156,.047,-.13).transformDirection(a.frame).multiplyScalar(.145))
    const weight=smooth(start-.14,start+.312,t)*(1-smooth(end-.44,end+.33,t))
    if(weight)this.stance.fit(c,a,targets,[...faces,...guards],weight)
  }
  solve(c:Control){
    const {pse,main,rail:guide,swivel}=this
    const {dt,paused}=c.bench
    const hand=this.hand?glove(c.hands,main.id):undefined
    const other=this.brace?glove(c.hands,3):undefined
    if(!paused){
      const bar=pse?cross:T
      const grips=[{...bar,hand,id:main.id}]
      if(other)grips.push({...stem,hand:other,id:3})
      // A free pallet on edge falls back if its centre of mass is
      // still over the upright foot. Beyond balance it settles flat.
      const free=this.travel>knee&&!this.seated?{com:V(0,pse?.195:.12),inertia:(pse?.207:.164)*slope*slope}:undefined
      const canMove=this.command&&(pse?this.braced||this.travel>=knee:this.press>.78)
      const speed=pse?0.29:0.615
      guide.drive(dt,{frame:q=>this.grip(q),range:[this.seated?1:free?knee:0,canMove||free?1:this.travel],
        hands:grips,minimum:pse&&this.travel<knee?2:1,rate:speed,
        links:q=>[{base:this.pallet(q),parts:pallets[+pse]},{base:this.grip(q),parts:rail}],body:q=>this.pallet(q),free,deflection:0.0015},c.space)
      if(this.travel>1-.0018&&!guide.stopped)guide.q=1
      if(!pse){
        const force=hand&&this.held?smooth(.57,.93,hand.curl):0
        this.press+=clamp(force-this.press,-dt*12,dt*12)
        if(this.seated&&!this.held&&this.fallen<drop){
          // Once released, the tube swings freely around its socket.
          // COM in the lever frame and moment about the socket per kg.
          swivel.drive(dt,{frame:angle=>this.grip(1,angle),range:[0,drop],parts:rail,
            free:{com:V(0,-.535),inertia:.397},hands:[]},c.space)
        }
      }
    }
    this.after?.()
    const grip=this.grip()
    c.space.add({name:pse?'seismic post':'alignment handle',base:grip,parts:rail})
    const strut=tubeBetween(origin(socketAt(this.pallet(),pse)),pos(grip,0,-.24,0),.018)
    c.space.add({name:pse?'seismic stem':'alignment stem',base:M(),parts:[strut]})
  }
}
