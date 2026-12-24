import type {Matrix4,Vector3} from 'three'
import {V,M,X,child,type Frame} from '../gpu/geometry.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import access from '../data/egress.json' with {type:'json'}
import {body} from '../flight/locomotion.ts'
import {surfaceFrame} from './lander.ts'
import {Guide} from './guide.ts'
import {pivotClearance} from './limbContact.ts'
import {GripJoint,attitude,palmPoint} from './gripJoint.ts'
import {Footwork} from './footwork.ts'
import type {State} from '../flight/state.ts'
import {pickStand,magazineOff,lockFilm,recoverFilm} from '../flight/closeout.ts'
import {clamp,smooth} from '../flight/math.ts'
import {block,locate,tubeBetween} from './contactGeometry.ts'
import {replayDrop} from './loose.ts'
import {boxMass,HandLoad} from './handLoad.ts'
import {origin,between,type Actor} from './fieldKit.ts'
import {drawMagazine,magazineBehind,magazineGate} from './dataCamera.ts'
import {glove,type Bench,type Hands} from './handling.ts'
import {CarryMotor} from './carryMotor.ts'
import type {HandSpace} from './handSpace.ts'
import type {Work,Support} from './workpiece.ts'

// Apollo 11 LM stowage list, magazine, lunar surface Hasselblad, 1.4 lb.
// A11MagS-1 shows the captive loop. The loaded hook angle is inferred.
const mass=boxMass(.635,.09,.088,.070,V(0,-.006,0))
const parts=[block(.045,.044,.035,M(0,-.006,0)),block(.017,.019,.01,M(0,-.008,-.044))]
// Fixed supports and the wire gate on magazine S. A single cuboid
// joining the two sides would put a solid wall through the handle.
const guides=[parts[0],
  ...[-1,1].map(s=>tubeBetween(V(s*.016,-.016,-.034),V(s*.016,.009,-.052),.0019)),
  tubeBetween(V(-.015,.011,-.053),V(.015,.011,-.053),.0019),
  tubeBetween(V(-.011,-.016,-.036),V(.011,-.016,-.036),.0028)]
const jaw=[tubeBetween(V(.016,.009,-.053),V(.016,-.026,-.053),.0019),
  tubeBetween(V(-.015,-.027,-.053),V(.015,-.027,-.053),.0019)]
const name='magazine'
const hardware=(q:number)=>{
  const hinge=magazineGate(q)
  const links=jaw.map(p=>({...p,at:hinge.clone().multiply(p.at)}))
  const parts=[...guides,...links]
  return {name,mass,parts,free:{mass:mass.mass,parts,links,friction:.79,restitution:.086,ccd:true}}
}
const closed=hardware(0),openGate=hardware(1)
const clip=(q:number)=>!q?closed:q===1?openGate:hardware(q)
const rear={entry:V(0,0,-.093),shell:parts,point:V(-.043,-.008,-.014),axis:V(0,1,0),radius:.044,half:0,span:.044,play:0,lever:true,force:54}
const deck=[block(.242,.101,.139,M(0,.101,0))]
const steel=[V(-.127,.158,-.136),V(-.128,.188,-.169),V(-.126,.207,-.197),V(-.071,.207,-.197),V(-.065,.186,-.169),V(-.063,.16,-.135)]
const bar=steel.slice(1).map((tip,i)=>tubeBetween(steel[i],tip,.0036))
const socket=(key:string,at:Matrix4):Support=>({key,at,range:.014,angle:.173})
// Contact at the middle of the 7.2 mm bar on rockBox. Rotate
// the back until its shoulder bears against the two bent sides.
const eye=V(0,-.0105,-.046)
const ring=V(-.0985,.207,-.197)
// Physical lower stop against the sloped steel legs. Present the
// open mouth to the bar outside the box, then let the back swing.
const stop=2.073
const insertAngle=3.32
const pivot=(a:number)=>M().setPosition(ring).multiply(X(a)).multiply(M(0,-eye.y,-eye.z))
export const attached=(box:Matrix4,a=stop)=>box.clone().multiply(pivot(a))
// He opens the gate this near the hook, and keeps it open until the magazine is home or he has taken it
// this far away again, m. The hand wavers on its way: opened by the distance alone, the gate flapped.
const gateOpens=.07,gateKept=.3
const pendulum={com:mass.com,inertia:mass.inertia.x/mass.mass+eye.distanceToSquared(mass.com)}
type Seed=NonNullable<Work['seed']>
export type Film={holder:Matrix4,back:Matrix4,hit:number}
type Plan={first:Support,second:Support,camera:Support,travel:number,goal:Matrix4,seed?:Seed}
const gap=(a:Matrix4,b:Matrix4)=>origin(a).distanceTo(origin(b))
// A time link into the fall has no previous carry state. Restore
// momentum from the moving case and replay collisions on the actual
// local ground, including the stones and the final resting attitude.
export function droppedBack(s:State,t:number,caseAt:(t:number)=>Matrix4){
  if(t<0||t>recoverFilm-magazineOff+1.369)return
  const dt=1/60,at=(time:number)=>attached(caseAt(time))
  const before=at(-dt/2),start=at(0),after=at(dt/2)
  const body=new HandLoad(mass,start)
  body.velocity.copy(mass.com.clone().applyMatrix4(after)).sub(mass.com.clone().applyMatrix4(before)).divideScalar(dt)
  const dq=attitude(after).multiply(attitude(before).invert())
  body.spin.set(dq.x,dq.y,dq.z).multiplyScalar((dq.w<0?-2:2)/dt)
  let hit=-1
  const replay=replayDrop(s,world=>{
    const count=Math.round(t/dt)
    for(let j=0;j<=count;j++){
      const time=j*dt
      // Sample at a complete step boundary, including the last step.
      world.begin(dt)
      if(j){
        const vy=body.velocity.y
        world.readFree(name,body)
        if(hit<0&&vy<-.39&&body.velocity.y-vy>.24)hit=Math.max(0,t-time)
      }
      if(j===count||world.stats().asleep)break
      const frame=body.frame(),part=clip(1-clamp(8*(time-.2)))
      world.place({key:name,spec:{...part.free,inertia:mass},age:time,frame:()=>frame,
        initial:{center:mass.com,velocity:body.velocity,angular:body.spin}})
      world.end([])
    }
  })
  if(replay)return {frame:body.frame(),velocity:body.velocity,spin:body.spin,hit}
}
const faceUp=(at:Matrix4)=>{
  const up=V(0,1).transformDirection(at.clone().invert())
  const [axis]=[V(0,0,-1),V(0,0,1),V(0,-1),V(0,1),V(-1),V(1)].sort((a,b)=>b.dot(up)-a.dot(up))
  // Keep the captive hook exposed. When it faces up, take the
  // upper edge of the adjacent side instead of covering the gate.
  if(axis.z<-.5)return {...rear,entry:V(),axis:V(0,1),point:V(-.043,-.006,0).addScaledVector(axis,.018)}
  return {...rear,entry:V(),axis:Math.abs(axis.x)>.5?V(0,0,1):V(1),
    point:axis.multiplyScalar(.043).add(V(0,-.006,0))}
}

/** The same piece of film moves between a camera and two gated clips.
 * Only a fully seated loop can close the gate. The first gate is left
 * unlocked, as described in the EVA debrief at 111:31:04. */
class Magazine{
  arm=new CarryMotor(name,.017)
  walk=new Footwork()
  offset=V()
  brace=new GripJoint(1)
  supported=false
  private lifted=false
  rail?:Matrix4
  stance(s:State,a:Actor,t:number,rest?:Matrix4){
    const {bench}=a.control!
    const load=bench.items.get(name)
    const d=s.descent
    this.rail=child(surfaceFrame(d.x,d.floor,d.z),-access.railHalfWidth,.891,
      access.railBaseZ-(.891-access.railBase)*access.railSlope)
    const frame=rest??(this.released?load?.frame:undefined)
    if(t<magazineOff||t>lockFilm+1||!frame)return
    const p=origin(frame)
    if((t<recoverFilm||rest)&&p.y-ground(p.x,p.z)<.14){
      const at=V(s.descent.x+pickStand.x,0,s.descent.z+pickStand.z)
      // Stand over the load, right hand outside the knee. The other
      // hand must still reach the sloped ladder upright. Project the
      // preferred stance into the horizontal reach of the bracing arm.
      const step=p.clone().setY(0).add(V(-.297,0,.51))
      const shoulder=V(-body.shoulder*1.65,0,-body.shoulderY-.075)
      const rail=origin(this.rail).setY(0)
      // Leave the toe box outside the working area while the last
      // stride is still in progress. Approach from the open side.
      const stop=1-smooth(recoverFilm-1.18,recoverFilm-.076,t)
      const arm=step.add(shoulder).sub(rail).clampLength(0,.604+.14*stop)
      this.offset.copy(arm).add(rail).sub(shoulder).sub(at).clampLength(0,.69)
      this.offset.z=Math.max(this.offset.z,p.z+.428-at.z)
      this.offset.x=Math.min(this.offset.x,p.x-.18-at.x)
      // Check the reach again after clearing the toe. The bracing
      // shoulder protracts as the crew member leans over the magazine.
      // Reserve 113 mm from wrist to palm centre in the closed glove.
      const shoulderX=at.x+this.offset.x-body.shoulder*.45
      const span=body.humerus+body.forearm+.113
      const range=Math.sqrt(Math.max(0,span*span-(rail.x-shoulderX)**2))
      const limit=rail.z+body.shoulderY+.069+range
      this.offset.z=Math.min(this.offset.z,limit-at.z)
    }
    if(this.offset.lengthSq()>1e-5)
      this.walk.shift(s,a,bench.dt,this.offset.clone().multiplyScalar(1-smooth(recoverFilm+4.62,lockFilm-1.46,t)),!!rest&&t>=recoverFilm)
  }
  private alternate?:Vector3
  handle=rear
  plan?:Plan
  locked=false
  impact?:Vector3
  hit=-1
  gate=0
  private opened=false
  catch=0
  private released=false
  private extracting=true
  private securing=false
  private align?:string
  private swing=new Guide(stop)
  private insert(at:Matrix4,s:Support){
    const aim=child(s.at,0,.078,.017)
    if(gap(at,aim)<.045&&attitude(at).angleTo(attitude(s.at))<.37)this.align=s.key
    if(this.align!==s.key)return aim
    // The round stock can catch on the outside of the bottom bend.
    // Aim through the mouth before loading the crown.
    const p=eye.clone().applyMatrix4(s.at).applyMatrix4(at.clone().invert())
    if(p.y<-.022&&p.y>-.061&&p.z<-.045&&Math.abs(p.x)<.025)
      return child(s.at,0,.012,-.007)
    return s.at
  }
  private carry?:Matrix4
  approach(a:Actor,film:Film,prep:number,travel:number,bulk:Matrix4,documented:Matrix4,seed?:Seed){
    const control=a.control!,{bench}=control
    const load=bench.items.get(name)
    const camera=socket('back',child(bench.items.get('camera')?.frame??film.holder,0,0,-magazineBehind))
    const first=socket('first',attached(bulk,insertAngle)),second=socket('second',attached(documented,insertAngle))
    const at=load?.frame??seed?.frame??camera.at
    const held=!!load?.joints[0].holding
    const stand=load?.stand??seed?.stand
    if(seed){
      if(travel>recoverFilm+1.369)this.lifted=true
      this.released=travel>=magazineOff
      if(film.hit>=0){this.hit=film.hit;this.impact=origin(at)}
      if(travel<=magazineOff)this.gate=clamp(6*(travel-magazineOff+.18))
      this.extracting=prep<10.83
      this.secureSeed(travel)
    }
    const picking=travel>=recoverFilm&&travel<lockFilm+1.12
    const taking=travel===0&&(prep<12.13||held)
    let goal=at
    let grip=false
    if(taking&&stand?.key!=='first'){
      if(origin(at).applyMatrix4(camera.at.clone().invert()).z<-.074)this.extracting=false
      if(held)goal=this.extracting?child(camera.at,0,0,-.096):this.insert(at,first)
      grip=true
    }else if(picking){
      if(!held&&stand?.key!=='second'&&!this.securing)this.handle=this.lifted
        ?{...rear,entry:V(),axis:V(0,1,0),point:V(-.043,-.006,0)}
        :faceUp(at)
      const palm=glove(control.hands,0)
      if(!held&&palm&&!this.lifted&&!this.securing&&stand?.key!=='second'){
        // On a plain face both pairs of edges are usable. If the
        // approach rolls the palm away from the housing, try the
        // perpendicular pair before closing. Leave the clip side free.
        const up=V(0,1).transformDirection(at.clone().invert())
        const normal=V(0,0,1).transformDirection(palm.glove)
        if(up.z<=.5)this.alternate=undefined
        else if(!this.alternate&&this.supported&&normal.y>0&&palmPoint(palm).distanceTo(origin(at))<.26){
          const face=this.handle.point.clone().add(V(0,.006,0)).normalize()
          this.alternate=face.cross(this.handle.axis).normalize()
        }
        if(this.alternate)this.handle={...this.handle,axis:this.alternate}
      }
      if(held&&!this.carry)this.carry=a.frame.clone().invert().multiply(at)
      if(held&&this.supported)this.lifted=true
      if(this.carry&&this.lifted){
        // Preserve the orientation at pickup as the torso straightens.
        // Reorienting the load too soon would twist it out of the palm.
        const align=smooth(recoverFilm+1.54,recoverFilm+3.33,travel)
        const start=a.frame.clone().multiply(this.carry)
        const hand=start.clone().setPosition(V(-.348,1.036,.357).applyMatrix4(a.frame))
        goal=between(start,hand,align,.054)
        // Turn the hook toward its bar as the operator approaches. Leave
        // the last part for the wrist once the hand is over the case.
        if(travel<lockFilm-1.06){
          const fold=smooth(.33,.125,gap(goal,second.at))
          goal=between(goal,second.at.clone().setPosition(origin(goal)),0.17*fold)
        }
        if(travel>=lockFilm-1.06)goal=stand?.key==='second'?stand.at:this.insert(at,second)
      }
      grip=!this.locked
    }
    // Finish bending with the free hand above the housing until
    // the opposite glove has actually closed on the ladder rail.
    const waiting=this.released&&!this.lifted&&!this.supported&&!held
    const handle=waiting?{...this.handle,point:this.handle.point.clone().addScaledVector(
      V(0,1).transformDirection(at.clone().invert()),pivotClearance)}:this.handle
    const aim=this.arm.aim(control,goal,grip?[{owner:a,hand:0,handle,open:waiting}]:[],at)
    this.plan={first,second,camera,travel,goal:aim??goal,seed}
    if(!grip)this.arm.release(control,0,a)
  }
  private secureSeed(t:number){
    this.locked=t>=lockFilm+.94
    this.catch=smooth(lockFilm+.726,lockFilm+.94,t)
    this.securing=this.catch>0
  }
  solve(b:Bench,film:Film,f:Frame,hands:Hands,space:HandSpace){
    const {camera,first,second,travel,goal,seed}=this.plan!
    if(this.rail&&travel>=recoverFilm&&travel<recoverFilm+3.3){
      this.brace.drive(glove(hands,1),this.rail,{point:V(),axis:V(0,1,-access.railSlope).normalize(),
        radius:.022,half:.047,span:.103},b.dt)
      this.supported=this.brace.holding
    }else{
      this.brace.release()
      this.supported=false
    }
    const previous=b.items.get(name)
    const key=previous?.stand?.key??seed?.stand?.key
    const mounted=key==='back'
    const hook=travel<magazineOff?first:second
    const dt=b.dt
    if(key==='first'||key==='second'){
      const support=key==='first'?first:second
      const box=support.at.clone().multiply(pivot(insertAngle).invert())
      const frame=(a:number)=>attached(box,a)
      const held=previous?.joints[0].holding
      support.at=this.swing.drive(held?0:dt,{range:[stop,Math.PI+.53],frame,hands:[],
        free:pendulum,parts:[parts[0]],ignore:key=>key.startsWith('magazine ')},space)
    }
    if(key==='first'&&dt&&previous&&!this.locked&&travel>=magazineOff){
      // The timing of the historical slip is a cue. Release with the
      // velocity of this moving support, including the magazine swing.
      const old=previous.frame
      const velocity=mass.com.clone().applyMatrix4(first.at).sub(mass.com.clone().applyMatrix4(old)).divideScalar(dt)
      const dq=attitude(first.at).multiply(attitude(old).invert())
      const spin=V(dq.x,dq.y,dq.z).multiplyScalar((dq.w<0?-2:2)/dt)
      previous.unhook(velocity,spin)
      this.released=true
    }
    const onCamera=mounted&&b.items.get('camera')?.stand?.key!=='rail'
    const requested=this.arm.handles[0]
    const braced=!this.released||this.supported||this.lifted
    const pickup=braced&&requested?[{...requested,id:0,hand:glove(hands,0)}]:[]
    const contact=previous?.joints[0].holding
    const captured=previous?.stand?.key===hook.key
    const available=contact&&this.gate>=.785&&(!this.released||travel>=recoverFilm)
    const support=onCamera?camera:available||captured?hook:undefined
    const before=previous?.body.velocity.y
    const loaded=clip(this.gate)
    const load=b.run(loaded,{aim:goal,seed,hands:pickup,support,source:mounted?camera:undefined},space)
    const back=load.frame
    const seated=load.stand?.key===hook.key
    if(seated&&key!==hook.key){this.swing.q=insertAngle;this.swing.speed=0}
    const near=gap(back,hook.at)
    if(dt>0){
      const slip=!this.locked&&travel>=magazineOff-.18&&(key==='first'||(
        this.released&&gap(back,first.at)<.145&&travel<recoverFilm))
      this.opened=!seated&&load.joints[0].holding&&near<(this.opened?gateKept:gateOpens)
      const open=slip||this.opened
      this.gate=clamp(this.gate+(open?6:-8)*dt,0,1)
      if(seated&&hook===second&&travel>lockFilm&&load.joints[0].holding){
        this.securing=true
        if(this.gate===0)this.catch=clamp(this.catch+4.7*dt,0,1)
        this.locked=this.catch===1
      }
      if(this.hit>=0)this.hit+=dt
      else if(!load.stand&&before!==undefined&&before<-.39&&load.body.velocity.y>before+.24){
        const p=origin(back)
        if(p.y-ground(p.x,p.z)<.104){this.hit=0;this.impact=p}
      }
    }
    const hand=glove(hands,0)
    if(hand&&'faces' in hand&&this.arm.handles[0])hand.faces=[...clip(this.gate).parts.map(p=>locate(p,back)),...space.obstacles(n=>/bail |case |camera /.test(n))]
    film.back=back
    film.hit=this.hit
    if(this.impact)impactDust(f,this.impact,this.hit)
    drawMagazine(f,back,this.gate,this.catch,this.impact?.723:1)
    space.add({name,base:back,parts:clip(this.gate).parts})
    return load
  }
}
export function walkToMagazine(s:State,a:Actor,t:number,rest?:Matrix4){
  a.control?.bench.keep(name,()=>new Magazine()).stance(s,a,t,rest)
}
export function steerMagazine(a:Actor,film:Film,prep:number,travel:number,bulk:Matrix4,documented:Matrix4,seed?:Seed){
  const {bench}=a.control!
  const task=bench.keep(name,()=>new Magazine())
  task.approach(a,film,prep,travel,bulk,documented,seed)
}
export function magazineWork(b:Bench,f:Frame,station:{box:Matrix4,bulkBox:Matrix4,film?:Film},hands:Hands,space:HandSpace){
  const task=b.get<Magazine>(name)
  if(!task?.plan||!station.film)return
  space.replace({name:'bulk case',base:station.bulkBox,parts:deck})
  space.replace({name:'sample case',base:station.box,parts:deck})
  space.add({name:'bulk bail',base:station.bulkBox,parts:bar})
  space.add({name:'sample bail',base:station.box,parts:bar})
  task.walk.tracks(f)
  return task.solve(b,station.film,f,hands,space)
}

// Individual ballistic grains start at the measured point of first impact.
export function impactDust(f:Frame,where:Vector3,hit:number){
  if(hit<=0||hit>=.765)return
  const {x,z}=where
  const y=ground(x,z)
  for(let j=0;j<63;j++){
    const t=hit-.029*(j%3)
    const az=j*2.447,range=.26+.186*Math.cos(4.22*j)
    const h=(.312+.161*Math.sin(3.83*j))*t-.5*MOON_G*t*t
    if(t<=0||h<0)continue
    const width=.003+.004*Math.sin(az)**2
    f.draw('scoria',M(x+Math.sin(az)*range*t,y+h,z+Math.cos(az)*range*t).scale(V(width,width,width)),.848)
  }
}
