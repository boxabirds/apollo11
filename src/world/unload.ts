import type {Matrix4} from 'three'
import {M,V,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import type {GripJoint} from './gripJoint.ts'
import {Guide} from './guide.ts'
import {locate,proximity,drum,block,tubeBetween} from './contactGeometry.ts'
import {Manipulator,type Request} from './manipulator.ts'
import type {Handle} from './handLoad.ts'
import {glove,setPart,type Bench,type Control,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {release} from './loose.ts'
import {RigidDrop} from './rigidDrop.ts'
import {seated,pullFrame} from './stereoParts.ts'
import {barrel,cover,capParts,stereoParts,spool,cutterParts,catchParts} from './stereoBody.ts'
import {between,origin,pos,type Actor} from './fieldKit.ts'
import {lanyard} from '../data/alscc.ts'

const cord={point:V(0,-lanyard.tip),axis:V(0,0,1),radius:lanyard.radius,half:0,span:lanyard.width/2}
const pullParts=[block(.005,.026,.009,M(0,-.076)),tubeBetween(V(0,-.093,-.012),V(0,-.093,.012),.005)]
const lift={point:V(0,.215),axis:V(1),radius:.007,half:0,span:.035}
const red={point:V(.026,.046),axis:V(0,1),radius:.007,half:0,span:.012}
const lock={point:V(.052),axis:V(1),radius:.006,half:0,span:.011}
const stroke=0.482,clearance=.115,cut=1.73,open=1.91
const capSpec={mass:cover.mass.mass,parts:capParts,friction:.71,restitution:.13,spin:.27,ccd:true}
const rim=Array.from({length:12},(_,i)=>V(Math.cos(i*Math.PI/6)*.077,0,Math.sin(i*Math.PI/6)*.077))
const hull=[...rim,...rim.map(p=>p.clone().setY(.166)),V(-.037,.222),V(.037,.222)]
function falling(at:Matrix4,velocity=V(),angular=V()){
  return new RigidDrop(at,{center:cover.mass.com,dimensions:V(.158,.218,.158),hull,velocity,angular})
}

// Successive thumbnail requests at the same site share just the
// nominal fall. Live covers always start with their own velocities.
let preview:{at:Matrix4,fall:RigidDrop}|undefined
function thumbnail(at:Matrix4){
  if(!preview?.at.equals(at))preview={at,fall:falling(at)}
  return preview.fall
}

// The order is from the Lunar Surface Procedures, printed p. 67.
// The gloves, pull lengths and where the cover lands are estimates.
// https://apollojournals.org/alsj/a11/a11flsp.pdf#page=83
type Stage='first'|'second'|'lift'|'carry'|'discard'|'cut'|'unlock'|'extract'|'offer'
const clearOf=(at:Matrix4,frame:Matrix4,h:Handle,along:number)=>
  pos(at,h.point.x,h.point.y,h.point.z).applyMatrix4(frame.clone().invert()).y>along

/** One free hand operates the lanyards, sleeve and both levers. The
 * mission clock initializes a seek. In continuous motion the latch,
 * the slide and the departing cassette decide when to change jobs. */
export class Unload{
  stage:Stage
  readonly cords=[new Guide(0),new Guide(0)]
  readonly slide:Guide
  readonly knife:Guide
  readonly catch:Guide
  private arm=new Manipulator(3)
  private opening=false
  private drop?:RigidDrop
  private released=0
  private target?:Matrix4
  private seat?:Matrix4
  private transfer?:GripJoint
  private live=false
  private taking:boolean
  constructor(t:number,private site:Matrix4,age?:number){
    this.stage=t>=29.26?'offer':t>=28.16?'extract':t>=27.265?'unlock':t>=26.02?'cut':
      t>=24.42?'carry':t>=23.24?'lift':t>=22.49?'second':'first'
    this.slide=new Guide(clearance*smooth(23.65,24.42,t))
    this.knife=new Guide(cut*smooth(26.59,27.06,t))
    this.catch=new Guide(open*smooth(27.65,28.07,t))
    this.taking=t>=28.77
    if(t>=26.02){
      this.drop=age===undefined?thumbnail(this.discard()):falling(this.discard())
      this.released=(age??0)-(t-26.02)
    }
  }
  get unseated(){return this.stage!=='first'&&this.stage!=='second'&&this.stage!=='lift'}
  get unlocked(){return this.stage==='extract'||this.stage==='offer'}
  get offered(){return this.stage==='offer'}
  // The cover travels far enough to clear the retaining arm before
  // swinging to the outside of the pilot's left boot.
  private discard(){return child(this.site,.494,.932,.47)}
  // A timeline thumbnail has no preceding grips. Seed it from the same
  // free cover and guide positions used when starting at this instant.
  snapshot(camera:Matrix4,t:number){
    const parts=seated(camera)
    parts.cutter.multiply(Y(-this.knife.q))
    parts.catchArm.multiply(Z(this.catch.q))
    const raised=child(parts.cover,0,this.slide.q,0)
    parts.cover=this.drop?this.drop.at(t-26.02):between(raised,this.discard(),smooth(24.42,26.02,t))
    return parts
  }

  offer(control:Control,p:Actor,seed:Matrix4,goal:Matrix4){
    const film=control.bench.items.get(spool.name)
    const current=film?.frame??seed
    const obstacles=control.bench.dt?control.space.obstacles(n=>/hose |coupling |camera |suit /.test(n)):[]
    this.arm.drive(control,p.pose,{current,goal,held:film?.joints[3].holding,handle:barrel,
      barriers:obstacles,carrying:true})
  }
  request(control:Control,p:Actor,t:number,camera:Matrix4){
    const {bench,space}=control
    if(bench.paused)return
    const actual=bench.items.get('stereo')?.frame??camera
    const seat=seated(actual),guide=this.slide
    const blade=(q:number)=>seat.cutter.clone().multiply(Y(-q))
    const lever=(q:number)=>seat.catchArm.clone().multiply(Z(q))
    const sleeve=(q:number)=>child(seat.cover,0,q,0)
    const body=bench.items.get(cover.name)
    const film=bench.items.get(spool.name)
    const cap=body?.frame??sleeve(guide.q)
    const aim=this.discard()
    if(!this.live){
      this.live=true
      if(this.stage==='carry')this.seat=between(cap,aim,smooth(24.42,26.02,t))
    }
    if(this.stage==='offer'||t>31.49)return
    if(this.stage==='carry'&&body?.joints[3].holding&&origin(cap).distanceTo(origin(aim))<.043)this.stage='discard'
    if(this.stage==='extract'&&film?.joints[3].holding&&clearOf(film.frame,seat.cassette,barrel,.094)){
      this.stage='offer'
      return
    }
    const housing=stereoParts.map(part=>locate(part,actual))
    const magazine=spool.parts.map(part=>locate(part,seat.cassette))
    const guards=[...housing]
    if(!this.unseated)guards.push(locate(drum(.077,.081,M(0,.081)),cap),...capParts.slice(13).map(p=>locate(p,cap)))
    else if(!this.unlocked)guards.push(...magazine)
    const skins=bench.dt?space.obstacles(n=>/hose |coupling |camera |suit /.test(n)):[]
    const hand=this.arm
    const drive=(r:Request)=>{
      const goal=r.handle.point.clone().applyMatrix4(r.current)
      const barriers=[...skins,...guards.filter(b=>proximity(goal,b,V())>.024)]
      hand.drive(control,p.pose,{barriers,faces:guards,clearance:0.019,seat:0.018,...r})
      p.pose.obstaclesLeft?.shapes.push(...guards)
    }
    const turn=(g:Guide,frame:(q:number)=>Matrix4,handle:Handle,end:number,rate:number,taken:boolean,pinch=true)=>{
      const step=rate*bench.dt
      // Ask for one step of tangent travel and take up any lag.
      // Only measured palm displacement advances the real guide.
      const lead=g.q+Math.min(step*(1+Math.max(0,1-g.speed/rate)),g===guide?.02:0.29)
      const goal=frame(Math.min(end,lead))
      if(lead>end){
        const extra=handle.point.clone().applyMatrix4(frame(lead)).sub(handle.point.clone().applyMatrix4(goal))
        goal.setPosition(origin(goal).add(extra))
      }
      drive({handle,current:frame(g.q),goal,
        held:g.joints[3].holding,open:this.opening,pinch,carrying:taken})
    }
    if(this.stage==='first'||this.stage==='second'){
      const i=this.stage==='first'?0:1
      turn(this.cords[i],q=>pullFrame(cap,i,q),cord,stroke,6.8,false)
      p.pose.palmLeft=V(0,-0.45,i?-0.84:0.84).normalize().transformDirection(actual)
    }else if(this.stage==='lift'){
      turn(guide,sleeve,lift,clearance,0.44,t>=23.65,false)
    }else if(this.stage==='carry'||this.stage==='discard'){
      this.target=aim
      drive({handle:lift,current:this.seat??cap,goal:aim,held:body?.joints[3].holding,
        open:this.stage==='discard',carrying:true})
    }else if(this.stage==='cut')turn(this.knife,blade,red,cut,10,t>=26.59)
    else if(this.stage==='unlock')turn(this.catch,lever,lock,open,10,t>=27.65)
    else if(this.stage==='extract'){
      const current=film?.frame??child(seat.cassette,0,.116*smooth(28.77,29.26,t),0)
      drive({handle:barrel,current,goal:child(seat.cassette,0,.132,0),
        held:film?.joints[3].holding,carrying:this.taking})
    }
  }

  solve(bench:Bench,t:number,age:number,body:Matrix4,rigs:Hands,space:HandSpace,f:Frame){
    const slot=seated(body)
    const dt=bench.dt
    const grab=(h:Handle)=>({...h,id:3,hand:glove(rigs,3)})
    const liftCap=(q:number)=>child(slot.cover,0,q,0)
    const blade=(q:number)=>slot.cutter.clone().multiply(Y(-q))
    const lever=(q:number)=>slot.catchArm.clone().multiply(Z(q))
    const held=(g:Guide)=>g.joints[3].holding
    const active=t<=31.49
    const operate=(state:Stage,next:Stage,g:Guide,h:Handle,frame:(q:number)=>Matrix4,end:number)=>{
      if(this.stage!==state||bench.paused)return
      const parts=h===cord?pullParts:h===red?cutterParts:catchParts
      g.drive(dt,{range:[this.opening?end:0,end],frame,parts,rate:8.7,hands:active?[grab(h)]:[]},space)
      if(g.q>=end*.976&&held(g)){
        g.q=end
        this.opening=true
      }
      if(this.opening&&!held(g)){
        this.opening=false
        this.stage=next
      }
    }
    for(let i=0;i<2;i++){
      const g=this.cords[i],state=i?'second':'first'
      const frame=(q:number)=>pullFrame(slot.cover,i,q)
      operate(state,i?'lift':'second',g,cord,frame,stroke)
      if(this.stage!==state&&dt>0&&g.q>0){
        g.speed*=Math.exp(-dt*3)
        g.drive(dt,{range:[0,stroke],frame,parts:pullParts,hands:[],free:{inertia:.0073,com:V(0,-.077)}},space)
      }
    }
    let at=slot.cover
    if(this.stage==='lift'){
      const g=this.slide
      if(!bench.paused)g.drive(dt,{range:[0,clearance],frame:liftCap,rate:.69,
        parts:capParts,hands:active?[grab(lift)]:[],free:{inertia:1,com:cover.mass.com}},space)
      at=liftCap(g.q)
      if(g.q>=clearance-.001&&held(g)){
        this.seat=at
        this.stage='carry'
        this.transfer=g.joints[3]
      }
    }
    if(this.unseated&&!this.drop){
      const cap=bench.run(cover,{transfer:this.transfer,aim:this.seat??this.target??at,hands:active?[grab(lift)]:[]},space)
      at=cap.frame
      this.seat=undefined
      this.transfer=undefined
      if(!cap.active.length&&!bench.paused){
        this.released=age
        this.drop=falling(at,cap.body.velocity.clone(),cap.body.spin.clone())
        this.stage='cut'
      }
    }
    if(this.drop){
      const drop=this.drop
      at=release({key:'stereo cover',spec:capSpec,initial:drop.initial,age:age-this.released,frame:u=>drop.at(u)})
    }
    setPart(f,'goldCover',at)
    for(let i=0;i<2;i++){
      const base=pullFrame(slot.cover,i,this.cords[i].q)
      setPart(f,'coverPull',base,i)
      space.add({name:'stereo pull '+i,base,parts:pullParts})
    }
    operate('cut','unlock',this.knife,red,blade,cut)
    operate('unlock','extract',this.catch,lock,lever,open)
    setPart(f,'goldKnife',blade(this.knife.q))
    setPart(f,'goldCatch',lever(this.catch.q))
    if(this.unseated){
      space.add({name:cover.name,base:at,parts:capParts})
      space.add({name:'film knife',base:blade(this.knife.q),parts:cutterParts})
      space.add({name:'film catch',base:lever(this.catch.q),parts:catchParts})
    }
    if(this.stage!=='offer')setPart(f,'goldCassette',slot.cassette)
  }
}
