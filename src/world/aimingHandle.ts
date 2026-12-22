import type {Matrix4} from 'three'
import {M,V,child} from '../gpu/geometry.ts'
import {laserElevation} from '../flight/science.ts'
import {clamp,smooth} from '../flight/math.ts'
import {Guide} from './guide.ts'
import {Manipulator} from './manipulator.ts'
import {WorkStance} from './workStance.ts'
import {block,locate,tubeBetween} from './contactGeometry.ts'
import {panel,rodPanel} from './gloveContact.ts'
import {type Control,glove} from './handling.ts'
import {pos,type Actor} from './fieldKit.ts'

// EASEP-MT-01, 3-13 and 4-10(e,f). The second tie-down is released
// by turning the T, then extending it. Only then does it tilt the
// plate about its trunnion. Travel and rates are reconstructed.
const roll=.051,extension=.2413,tilt=laserElevation*.36
const stops=[0,roll,roll+extension,roll+extension+tilt]
const speed=[.136,.315,.106]
const handle={point:V(-0.05),axis:V(1),half:0,span:.022,radius:.017}
const hardware=[
  tubeBetween(V(-.07),V(.07),.017),
  tubeBetween(V(0,0,-.091),V(),.011),
  block(.0105,.0145,.0115,M(0,0,-.035))
]
const array=[block(.24,.042,.24,M(0,0,-.216))]
const end=stops[3]
const third=(q:number,i:number)=>clamp((q-stops[i])/(stops[i+1]-stops[i]))

export class AimingHandle{
  private follower=new Guide(0)
  private arm=new Manipulator(0)
  private stance=new WorkStance()
  private stage=0
  private pivot=M()
  private open=false
  constructor(complete=false){
    if(complete){this.follower.q=end;this.stage=3}
  }
  get travel(){return this.follower.q}
  get ready(){return this.stage===3}
  get held(){return this.follower.joints[0].holding}
  attach(pallet:Matrix4){
    this.pivot=child(pallet,0,.136,.213)
  }
  panel(q=this.travel){return child(this.pivot,0,0,0,laserElevation*third(q,2))}
  crank(q=this.travel){
    const turn=third(q,0),slide=third(q,1)
    return child(this.panel(q),-.206,.051,.144+extension*slide-.027*turn,0,0,turn*Math.PI/4)
  }
  direct(c:Control,a:Actor,t:number,unlocked:boolean){
    this.open=unlocked&&t>10.763
    if(t<9.98||t>13.64)return
    const {pose}=a,current=this.crank(),{stage,held}=this
    const tip=handle.point.clone().applyMatrix4(current)
    const tray=this.panel()
    const faces=array.map(p=>locate(p,tray))
    const barriers=c.space.obstacles(n=>/camera |suit |coupling |hose /.test(n))
    if(this.ready){
      if(this.arm.busy)this.arm.drive(c,pose,undefined,V(0,0,1).transformDirection(tray).multiplyScalar(.118))
    }else{
      const lead=0.009
      const target=this.open?this.crank(Math.min(stops[stage+1],this.travel+lead)):current
      this.arm.drive(c,pose,{current,goal:target,held,handle,barriers,faces,
        speed:held?.66:1.77,lead,seat:.016})
    }
    if(!this.ready||held){
      pose.shaftRight={a:pos(current,-.072,0,0),b:pos(current,.072,0,0),r:.017}
      const guards=pose.rightPanels??=[]
      guards.push(rodPanel(child(current,0,0,0,0,0,Math.PI/2),.017,.072),
        rodPanel(child(current,0,0,-.0455,Math.PI/2),.011,.0455),
        panel(child(current,0,0,-.035),.0105,.0145,.0115),
        panel(child(tray,0,0,-.216),.24,.042,.24))
    }
    const targets=[{point:tip,left:false}]
    if(pose.left)targets.push({point:pose.left,left:true})
    this.stance.fit(c,a,targets,[...faces,...hardware.map(p=>locate(p,current))],
      smooth(9.98,10.46,t)*(1-smooth(13.21,13.64,t)))
  }
  solve(c:Control,t:number){
    const {stage,follower}=this
    if(t>13.64&&this.held)follower.release()
    if(t>=9.98&&t<=13.64&&!c.bench.paused){
      if(!this.ready){
        const lo=stops[stage],hi=stops[stage+1]
        follower.drive(c.bench.dt,{
          frame:q=>this.crank(q),range:[lo,this.open?hi:lo],
          hands:[{...handle,id:0,hand:glove(c.hands,0)}],
          rate:speed[stage],parts:hardware,
          links:stage===2?q=>[{base:this.panel(q),parts:array}]:undefined
        },c.space)
        if(this.open&&follower.active.length&&!follower.stopped&&hi-follower.q<.0015){
          follower.q=hi
          this.stage++
        }
      }else follower.release()
    }
    c.space.add({name:'aiming handle',base:this.crank(),parts:hardware})
  }
}
