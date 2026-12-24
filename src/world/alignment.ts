import {type Matrix4} from 'three'
import {M,V,child} from '../gpu/geometry.ts'
import {smooth,clamp} from '../flight/math.ts'
import {glove,type Control} from './handling.ts'
import {pos,type Actor} from './fieldKit.ts'
import {Manipulator} from './manipulator.ts'
import {Guide} from './guide.ts'
import {rodPanel} from './gloveContact.ts'
import {WorkStance} from './workStance.ts'
import {block,locate,tubeBetween} from './contactGeometry.ts'

const stop=.079
const first=stop+6*.0254
// On the middle of the bar. Any nearer the trigger and the bar is in his palm, which then sits beside its hold.
const grip={point:V(.071),axis:V(1),radius:.025,span:.041,half:0}
const post=[
  tubeBetween(V(0,-.255),V(0,-.018),.013),tubeBetween(V(0,-.033),V(),.018),
  tubeBetween(V(-.109),V(.109),.016),tubeBetween(V(-.089),V(.089),.018)
]
const trigger=tubeBetween(V(-.021),V(.021),.0038)
const panel=[block(.2415,.058,.239,M(0,.149,-.003))]
export const triggerAt=(grip:Matrix4,press:number)=>child(grip,.083,-.031+.008*press,0)

/** Turn the crossbar, pull six inches and keep a grip
 * on the crossbar while using the other hand on the optical panel.
 * Travel is measured along the two mechanical degrees of freedom. */
export class Alignment{
  private palm=new Manipulator(1)
  private stance=new WorkStance()
  private rail=new Guide(0)
  private pressed=0
  private turned=false
  private grip!:(q:number)=>Matrix4
  private active=false
  constructor(complete=false){
    if(complete){this.turned=true;this.rail.q=first}
  }
  get held(){return this.rail.joints[1].holding}
  get extended(){return this.rail.q>=first}
  get travel(){return this.rail.q}
  get trigger(){return this.pressed}
  attach(get:(travel:number,lock:number)=>Matrix4){
    this.grip=q=>get(clamp((q-stop)/(first-stop)),clamp(q/stop))
  }
  frame(){return this.grip(this.travel)}
  reach(c:Control,a:Actor,pallet:Matrix4,t:number,unlocked:boolean){
    const {pose}=a,at=this.frame()
    this.active=unlocked&&t>=5.57&&t<13.46
    if(!this.active){
      if(this.palm.busy)this.palm.drive(c,pose,undefined,V(0,0,1).transformDirection(pallet).multiplyScalar(.134))
      return
    }
    const limit=this.turned?first:stop
    const next=this.grip(Math.min(this.travel+.016,limit))
    const surfaces=panel.map(p=>locate(p,pallet))
    const barriers=c.space.obstacles(n=>/camera |suit |coupling |hose /.test(n))
    this.palm.drive(c,pose,{current:at,goal:next,held:this.held,handle:grip,
      carrying:this.extended,barriers,faces:surfaces,seat:.018,lead:.015,speed:this.held?.54:1.55})
    const bias=-.0084+.0043*this.pressed
    pose.shaftLeft={a:pos(at,-.112,bias,0),b:pos(at,.112,bias,0),r:.018-bias}
    const guards=pose.panels??=[]
    guards.push(rodPanel(child(at,0,0,0,0,0,Math.PI/2),.018,.109),
      rodPanel(child(at,0,-.132,0),.013,.132),
      rodPanel(child(triggerAt(at,this.pressed),0,0,0,0,0,Math.PI/2),.0038,.021))
    const targets=[{point:grip.point.clone().applyMatrix4(at),left:true}]
    if(pose.right)targets.push({point:pose.right,left:false})
    if(t<7.12)this.stance.fit(c,a,targets,surfaces,smooth(5.57,5.98,t)*(1-smooth(6.68,7.12,t)))
  }
  solve(c:Control){
    const {rail,active}=this
    if(!c.bench.paused){
      const hand=active?glove(c.hands,1):undefined
      const lo=this.extended?first:this.turned?stop:0,hi=this.turned?first:stop
      if(!hand)rail.release()
      else{
        const move=!this.turned||this.pressed>.78
        rail.drive(c.bench.dt,{frame:this.grip,range:[lo,move?hi:lo],
          hands:[{...grip,id:1,hand}],parts:post,rate:this.turned?.243:.157},c.space)
        if(!rail.stopped&&this.held&&hi-rail.q<.002){
          rail.q=hi
          this.turned=true
        }
      }
      // The plunger is under the outer fingers. It can be depressed
      // only by a hand enclosing the crossbar over the button.
      const force=hand&&this.held?smooth(.57,.93,hand.curl):0
      const stroke=c.bench.dt*12
      this.pressed+=clamp(force-this.pressed,-stroke,stroke)
    }
    const at=this.frame()
    c.space.add({name:'alignment handle',base:at,parts:post})
    c.space.add({name:'alignment release',base:triggerAt(at,this.pressed),parts:[trigger]})
  }
}
