import type {Matrix4} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {pos,type Actor} from './fieldKit.ts'
import {type Control,setPart,glove} from './handling.ts'
import {block,tubeBetween,locate,type Fixture} from './contactGeometry.ts'
import {panel,rodPanel} from './gloveContact.ts'
import {boxMass} from './handLoad.ts'
import {HandTool} from './handTool.ts'
import {hardware} from './loose.ts'
import {Throw,moveTo} from './carrier.ts'
import {Guide} from './guide.ts'
import {WorkStance} from './workStance.ts'
import {Manipulator} from './manipulator.ts'
import {smooth} from '../flight/math.ts'

const bar={point:V(0,.122,.337),axis:V(1),half:.046,span:.096,radius:.005}
const support={point:V(0,.146,.415),axis:V(1),half:.076,radius:.018}
const band={
  mass:.17,inertia:boxMass(.17,.073,.071,.575,V(0,.048,.063)),
  parts:[block(.0145,.017,.2875,M(0,.036,0)),
    ...[-1,1].flatMap(k=>[
      block(.048,.005,.0145,M(0,.024,k*.269)),
      tubeBetween(V(k*.096,.054,.19),V(k*.096,.122,.337),.0036)
    ]),
    tubeBetween(V(-.097,.054,.19),V(.097,.054,.19),.0045),
    tubeBetween(V(-.096,.122,.337),V(.096,.122,.337),.005)
  ],friction:.62,restitution:.087,ccd:true
}
const fixed=[
  block(.287,.095,.3335,M(0,.118)),
  tubeBetween(V(-.142,.146,.415),V(.142,.146,.415),.018),
  ...[-1,1].map(k=>tubeBetween(V(.13*k,.146,.371),V(.13*k,.146,.415),.013))
]
const travel=.036

/** Each bracket spans three folded leaves. The wire loop loads the
 * end of the whole bracket once the short withdrawing stroke is done. */
class Bracket{
  readonly pull:Throw
  private slide=new Guide(0)
  private lock:Matrix4
  private active=false
  private clear=false
  private support:Manipulator
  private get side(){return this.k>0}
  constructor(readonly k:number,base:Matrix4,ground?:Matrix4){
    this.lock=this.seat(base)
    const id=this.side?3:2
    this.support=new Manipulator(id^1)
    const tool=new HandTool('array retainer '+k,band,id,ground??this.lock)
    if(ground)tool.free=true
    this.pull=new Throw(tool,bar)
    this.slide.joints[id]=tool.joint
  }
  private seat(base:Matrix4){
    return child(base,this.k*.248,.494,.015)
  }
  reach(c:Control,pilot:Actor,base:Matrix4,t:number,parts:Fixture[],turn:boolean,brace=true){
    const {pull,k}=this
    const {tool}=pull,arm=this.side?'left':'right'
    this.lock=this.seat(base)
    tool.read(hardware()!)
    const u=t-(this.side?15.473:14.212)
    this.active=turn&&u>-.85&&u<1.23
    if(!this.active)return
    const lift=V(0,1).transformDirection(base)
    const start=bar.point.clone().applyMatrix4(this.lock)
    const out=pull.point.sub(start).dot(lift)
    if(out>=0.037&&tool.free)this.clear=true
    const goal=u<0?this.lock:moveTo(this.lock,bar,
      !this.clear?start.addScaledVector(lift,.122).addScaledVector(V(k).transformDirection(base),0.02):pos(pilot.frame,k*.93,0.982,0.224))
    // Keep the hand aligned to the mount. Chasing the live angle
    // twists the bearing farther after each small angular impulse.
    pull.reach(c,pilot,goal,parts,base)
    if(!tool.free){
      const panels=pilot.pose[arm==='left'?'panels':'rightPanels']??=[]
      const rod=child(tool.frame,0,.122,.337,0,0,Math.PI/2)
      panels.push(rodPanel(rod,.005,.096),panel(child(tool.frame,0,.036,0),.0145,.017,.2875))
      for(const side of [-1,1]){
        const stay=child(tool.frame,.096*side,.088,.2635,Math.atan2(.147,.068))
        panels.push(rodPanel(stay,.0036,Math.hypot(.147,.068)/2))
      }
    }
    if(!brace)return
    if(u<.34){
      const post=this.support.id===2?'shaftRight':'shaftLeft'
      this.support.drive(c,pilot.pose,{current:base,handle:support,seat:.018,
        barriers:c.space.obstacles(n=>/camera |coupling |hose |suit [234]/.test(n))})
      pilot.pose[post]={a:pos(base,-.142,.146,.415),b:pos(base,.142,.146,.415),r:.018}
    }else if(this.support.busy)this.support.drive(c,pilot.pose)
  }
  solve(c:Control,f:Frame){
    const {slide,pull}=this,{tool}=pull,id=tool.joint.id
    const hand=this.active&&pull.offered?glove(c.hands,id):undefined
    const frame=(q:number)=>child(this.lock,0,q,0)
    const dt=c.bench.dt,from=slide.q
    if(!tool.free&&!c.bench.paused){
      slide.drive(dt,{range:[0,travel],frame,hands:[{id,hand,...bar}],parts:band.parts,rate:1.16},c.space)
      tool.frame.copy(frame(slide.q))
    }
    const v=dt&&slide.q>from?V(0,1).transformDirection(this.lock).multiplyScalar((slide.q-from)/dt):undefined
    const world=hardware()!
    tool.solve(c,world,frame(slide.q),hand?bar:undefined,slide.q>=travel,true,v)
    world.afterStep(w=>{
      tool.read(w)
      setPart(f,'seismoStrap',tool.frame,+this.side)
    })
  }
}
export class Retainers{
  private stance=new WorkStance(true)
  private base:Matrix4
  readonly pair:Bracket[]
  readonly leaves:Matrix4[]=[]
  constructor(base:Matrix4,start:number,rest:(k:number)=>Matrix4){
    this.base=base
    this.pair=[-1,1].map(k=>new Bracket(k,base,start>(k<0?15.33:16.67)?rest(k):undefined))
  }
  unlocked(k:number){return this.pair[+(k>0)].pull.tool.free}
  reach(c:Control,f:Frame,pilot:Actor,base:Matrix4,t:number){
    this.base=base
    const [right,left]=this.pair
    const ready=right.pull.tool.free&&!right.pull.tool.held
    right.reach(c,pilot,base,t,fixed,!ready||right.pull.busy,!ready)
    left.reach(c,pilot,base,t,fixed,ready,!right.pull.busy)
    for(const a of this.pair)f.draw('seismoStrap',a.pull.tool.frame)
    if(t>13.27&&t<16.4){
      const {pose}=pilot,targets=[]
      if(pose.right)targets.push({point:pose.right,left:false})
      if(pose.left)targets.push({point:pose.left,left:true})
      const surfaces=fixed.map(p=>locate(p,base))
      for(const a of this.pair){
        const tool=a.pull.tool
        const path=child(tool.frame,0,0.052,0)
        for(const p of band.parts){
          surfaces.push(locate(p,tool.frame))
          if(!tool.free)surfaces.push(locate(p,path))
        }
      }
      this.stance.fit(c,pilot,targets,surfaces,smooth(13.27,13.49,t)*(1-smooth(15.88,16.27,t)))
    }
  }
  solve(c:Control,f:Frame){
    for(const a of this.pair)a.solve(c,f)
    if(!c.bench.get('seismic carrier'))c.space.add({name:'array support',parts:fixed,base:this.base})
    for(const [i,leaf] of this.leaves.entries()){
      c.space.add({name:'wing '+i,base:leaf,parts:[block(.009,.165,.3045)]})
    }
  }
}
