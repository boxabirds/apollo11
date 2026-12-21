import type {Matrix4} from 'three'
import {V,child} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import type {Control} from './handling.ts'
import {between,origin,pos,type Actor} from './fieldKit.ts'
import {Manipulator,type Request} from './manipulator.ts'
import {Guide} from './guide.ts'
import {locate} from './contactGeometry.ts'
import type {Utility} from './stereoParts.ts'
import {utilitySurfaces,utilityLoad,spool} from './utilityWork.ts'

export const tab={point:V(0,-.066,.018),axis:V(1),radius:.006,half:0,span:.022}
export const hemGrip={point:V(0,0,.09),axis:V(1),radius:.006,half:0.068,span:.086}
export const loop={point:V(0,.063),axis:V(1),radius:.004,half:0,span:.014}
export const barrel={point:V(0,-.012),axis:V(0,1),radius:.024,half:0}

export const utilityGuide=(control:Control,q:number)=>control.bench.keep('utility flap',()=>new Guide(q))
/** Where to start when a viewer enters a job part way through. During
 * playback only observed contact, release and seating advance the work. */
export class Transfer{
  private right=new Manipulator(0)
  private left=new Manipulator(1)
  private pilot=new Manipulator(3)
  private taken=false
  private braced=false
  private feeding=false
  private letGo=false
  private latched=false
  private seated=false
  private withdrawn=false
  private exchange=false
  private approach=false
  private fresh=true
  lean=0
  slide=false
  catch=false
  feed=false
  support=false
  closing=false
  constructor(t:number){
    this.exchange=t>=38.5
    this.lean=smooth(40.72,41.56,t)*(1-smooth(43.46,44.26,t))
    this.taken=t>=39.42
    this.braced=t>=40.55
    this.approach=t>=40.77
    this.feeding=t>=41.7
    this.letGo=t>=42.87
    this.seated=t>=43.35
    this.withdrawn=t>=43.7
    this.closing=t>=44.32
    this.latched=t>=46.5
  }
  command(control:Control,c:Actor,p:Actor,t:number,at:(q:number)=>Utility,offered:Matrix4,seed:Matrix4){
    const {bench,space}=control
    const guide=utilityGuide(control,p.pose.utility??0)
    const bay=at(guide.q)
    const body=bench.items.get('stereo film'),film=body?.frame??seed
    if(bench.paused)return film
    const held=(i:number)=>!!body?.joints[i].holding
    const onFlap=(i:number)=>guide.joints[i].holding
    const load=utilityLoad(bench,t)
    if(guide.q>.97)this.exchange=true
    if(held(1))this.taken=true
    if(onFlap(3))this.braced=true
    if(this.braced&&!onFlap(0))this.approach=true
    if(load.inside&&held(1))this.letGo=true
    if(load.seat)this.seated=true
    if(this.seated&&!onFlap(3))this.withdrawn=true
    const forward=this.approach&&!this.seated
    this.lean=clamp(this.lean+(forward?1:-1)*bench.dt*1.33)
    if(this.withdrawn&&onFlap(0))this.closing=true
    if(this.closing&&guide.q<=.004)this.latched=true

    const groups=utilitySurfaces(bay)
    const pouch=groups[0].parts.map(f=>locate(f,bay.pocket))
    const barriers=bench.dt?space.obstacles(n=>/hose|coupling|camera |suit /.test(n)):[]
    const lift=!this.withdrawn
    const opening=t>=36
    const drive=opening&&(!this.seated||this.closing)
    const step=0.63*bench.dt
    const q=clamp(guide.q+(drive?(lift?step:-step):0))
    this.slide=t>35&&!this.latched&&(!this.braced||this.withdrawn&&this.lean<.17)
    this.support=this.taken&&!this.seated&&!held(3)
    this.feed=this.exchange&&!this.letGo
    this.catch=!this.taken||held(3)

    const request:Request|undefined=this.slide?{
      handle:tab,current:bay.apron,goal:at(q).apron,held:onFlap(0),pinch:true,
      barriers,faces:pouch,carrying:opening
    }:undefined
    this.right.drive(control,c.pose,request)
    const brace:Request|undefined=this.support?{
      handle:hemGrip,current:bay.pocket,held:onFlap(3),pinch:true,faces:pouch,barriers,
      carrying:this.braced
    }:undefined
    if(!this.catch)this.pilot.drive(control,p.pose,brace)
    else if(this.taken)p.pose.gripLeft=Math.max(.09,(control.hands[1]?.limbs[1].curl??1)-bench.dt*7.1)

    // Approach along the pocket axis. The rim cannot be released until
    // both sides of the slot contain it. A dropped cassette stays free.
    const entry=child(bay.mouth,.021,.099,.043)
    const local=origin(film).applyMatrix4(bay.mouth.clone().invert())
    const aligned=Math.abs(local.x-.021)<.032&&Math.abs(local.z-.043)<.015&&local.y<.116
    if(this.approach&&aligned)this.feeding=true
    const staging=pos(offered,0,0,0)
    const progress=smooth(0,Math.max(.01,staging.distanceTo(origin(entry))),staging.distanceTo(origin(film)))
    const aim=this.feeding?child(bay.mouth,.021,-.051,.043):this.approach?entry:offered
    const target=this.approach?between(offered,aim,progress).setPosition(origin(aim)):aim

    this.left.drive(control,c.pose,this.feed?{
      handle:loop,current:film,goal:target,held:held(1),pinch:true,
      barriers,faces:[...pouch,...spool.parts.slice(0,3).map(part=>locate(part,film))],carrying:this.taken
    }:undefined)
    const goal=this.fresh?seed:target
    this.fresh=false
    return goal
  }
}
