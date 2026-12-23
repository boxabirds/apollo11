import {block} from './contactGeometry.ts'
import {Guide} from './guide.ts'
import {pressurePoint} from './gripJoint.ts'
import {displace,instance,pickup,type Bench,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import type {Matrix4} from 'three'
import access from '../data/egress.json' with {type:'json'}
import type {State} from '../flight/state.ts'
import {bootContact} from '../flight/bootContact.ts'
import {footWidth} from '../flight/locomotion.ts'
import {footSite,facingEagle} from '../flight/firstStep.ts'
import {clamp,smooth} from '../flight/math.ts'
import {onPad,plaque,plaqueTime,unveiling,uncovered} from '../flight/plaque.ts'
import {M,V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import type {Pose} from './body.ts'
import {blendFrame} from './boarding.ts'
import {grasp,origin,pos,type Actor} from './fieldKit.ts'
import {ladderLeg,padContact,plaqueCoverAt,surfaceFrame} from './lander.ts'
import {loose,release,retain,type LooseSpec} from './loose.ts'
import {RigidDrop} from './rigidDrop.ts'

// The commander on the front footpad while he unveils and reads the plaque
// (flight/plaque.ts has the record). His boots go up onto the pad where the
// first step put them, and come down again to the soil at the foot of the
// ladder. His left glove holds the ladder's left rail meanwhile.
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const lift=.11 // m a boot clears the rim of the pad by, at most
// Right boot first going up, left first coming down.
const boots=(t:number)=>[-1,1].map(k=>{
  const [a,b]=plaque.up,[c,d]=plaque.down,first=k<0
  const up=first?smooth(a,a+.65*(b-a),t):smooth(a+.35*(b-a),b,t)
  const down=first?smooth(c+.35*(d-c),d,t):smooth(c,c+.65*(d-c),t)
  return up*(1-down)
})
const leg=(s:State)=>ladderLeg(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z))
/** The commander's frame and boots while he is on or stepping onto the pad. */
export function padActor(s:State,walking:()=>Actor):Actor|undefined{
  const a=s.astronaut,t=plaqueTime(a)
  if(!unveiling(a)||onPad(t)<=0)return
  const d=s.descent,cabin=surfaceFrame(d.x,d.floor,d.z)
  const {shoe}=padContact(ladderLeg(cabin),undefined,d.impact)
  const shoeFrame=shoe.clone().multiply(Y(Math.PI))
  // From where his boots stand on the soil, so that nothing jumps.
  const afoot=walking(),planted=afoot.pose.treads
  const soles=boots(t).map((u,i)=>{
    const k=i?1:-1
    const floor=planted?.[i]??bootContact(s,{x:footSite,z:k*footWidth,yaw:facingEagle+.075*k,clearance:0},i)
    // Where the first step left each boot on the pad (moonwalk.ts firstDescent).
    const onIt=pos(shoe,-k*.173,.163,4.478)
    const p=origin(floor).lerp(onIt,u)
    p.y+=lift*Math.sin(Math.PI*u)
    return blendFrame(floor,shoeFrame,u).setPosition(p).multiply(X(.1*Math.sin(Math.PI*u)))
  })
  const center=origin(soles[0]).lerp(origin(soles[1]),.5)
  // The first step starts from his walking stance, and the last ends in it.
  const pose:Pose={...afoot.pose,step:0,move:0,treads:soles,work:true,
    crouch:.25*Math.sin(Math.PI*clamp(boots(t)[0]))+.25*Math.sin(Math.PI*clamp(boots(t)[1]))}
  const frame=blendFrame(afoot.frame,M(center.x,center.y,center.z).multiply(Y(facingEagle)),onPad(t))
  return {frame,pose,gait:{...pose},clock:s.age}
}

// The cover: closed, swinging open on its hinge in the right glove, lifted
// off its pins and let go. It falls to the soil beside the strut, where
// AS11-40-5900 shows it. Mass and the push of the hand are estimates.
const openAngle=1.9 // rad
const pinLift=.012 // m
const coverSpec:LooseSpec={mass:.15,hull:[0,-.1,0, .205,-.1,0, 0,.1,0, .205,.1,0, .1,-.1,.059, .1,.1,.059],friction:.6,restitution:.15,ccd:true}
let drop:RigidDrop|undefined
function falling(start:Matrix4,age:number){
  if(!drop?.matches(start))drop=new RigidDrop(start,{center:V(.1,0,.03),dimensions:V(.205,.2,.06),
    hull:[V(0,-.1,0),V(.205,-.1,0),V(0,.1,0),V(.205,.1,0),V(.1,-.1,.059),V(.1,.1,.059)],
    // Let go with a small push to his left, away from the strut.
    velocity:V(0,0,1).transformDirection(start).multiplyScalar(.18),angular:V(0,1,0).transformDirection(start).multiplyScalar(-.6)})
  return drop.at(age)
}
function coverFrame(s:State,ladder:Matrix4){
  const a=s.astronaut,t=plaqueTime(a)
  if(!uncovered(a))return plaqueCoverAt(ladder)
  const open=smooth(...plaque.open,t),off=smooth(plaque.open[1],plaque.drop,t)
  const held=plaqueCoverAt(ladder,openAngle*open)
  held.elements[13]+=pinLift*off
  if(t<plaque.drop&&unveiling(a))return held
  const letGo=plaqueCoverAt(ladder,openAngle)
  letGo.elements[13]+=pinLift
  return loose({key:'plaqueCover',spec:coverSpec,age:Math.max(0,t-plaque.drop),frame:u=>falling(letGo,u)})
}
/** Draw the cover, and pose the commander's hands while he unveils it. */
export function plaqueScene(s:State,f:Frame,actor?:Actor){
  const a=s.astronaut,ladder=leg(s)
  const cover=coverFrame(s,ladder)
  f.draw('plaqueCover',cover)
  if(!actor||!unveiling(a))return
  const t=plaqueTime(a),{pose}=actor
  const up=onPad(t)
  // The left glove on the ladder's left rail, at chest height.
  const rail=hold(t,plaque.up[1]-.3,plaque.reach[0]+.4,plaque.read[1],plaque.down[0]+.2)
  if(rail>0){
    const w=-access.railHalfWidth,y=1.46,z=access.railBaseZ-(y-access.railBase)*access.railSlope
    const grip=pos(ladder,w,y,z),axis=V(0,1,-access.railSlope).normalize().transformDirection(ladder)
    pose.left=grip;pose.leftAxis=axis;pose.reachLeft=rail;pose.radiusLeft=.022
    pose.shaftLeft={a:grip.clone().addScaledVector(axis,-.13),b:grip.clone().addScaledVector(axis,.13),r:.022}
  }
  // The right glove on the latch edge, round with it, then away.
  const edge=hold(t,plaque.reach[0],plaque.reach[1],plaque.drop+.099,plaque.drop+.736)
  if(edge>0){
    const opened=plaqueCoverAt(ladder,openAngle*smooth(...plaque.open,t))
    opened.elements[13]+=pinLift*smooth(plaque.open[1],plaque.drop,t)
    grasp(actor,true,opened,[.2,0,.016],V(0,1,0),edge,.006)
    pose.signedRight=true
    pose.palmRight=V(0,0,-1).transformDirection(opened)
    pose.gripRight=.25+.6*smooth(plaque.reach[1]-.3,plaque.reach[1],t)*(1-smooth(plaque.drop-.135,plaque.drop+.041,t))
  }
  // Leaning in to it, then reading it: the plaque is below his eyes.
  pose.reach=(pose.reach??0)+.18*up*hold(t,plaque.reach[0],plaque.reach[1],plaque.drop,plaque.drop+.8)
  pose.neckPitch=(pose.neckPitch??0)+.3*up*hold(t,plaque.reach[0],plaque.read[0],plaque.read[1],plaque.down[0])
  pose.look=(pose.look??0)+.06*Math.sin(.7*(t-plaque.read[0]))*hold(t,plaque.read[0],plaque.read[0]+1,plaque.read[1],plaque.read[1]+.5)
}

// The free edge is the handle. The folded faces share the same hinge.
const rim=V(.2,0,.016)
const plate=[
  block(.053,.096,.003,M(.05,0,.021).multiply(Y(-.375))),
  block(.053,.096,.003,M(.15,0,.021).multiply(Y(.375)))
]
class PlaqueWork{
  readonly hinge:Guide
  pin:number
  drop?:RigidDrop
  at=0
  velocity=V()
  angle=V()
  constructor(t:number){
    this.hinge=new Guide(openAngle*smooth(...plaque.open,t))
    this.pin=pinLift*smooth(plaque.open[1],plaque.drop,t)
  }
  handle(s:State,t:number,dt:number,hands:Hands,space:HandSpace){
    const ladder=leg(s)
    const frame=(a:number)=>{
      const q=plaqueCoverAt(ladder,a)
      q.elements[13]+=this.pin
      return q
    }
    const old=frame(this.hinge.q)
    const grip=pickup(hands,0,rim,V(0,1),.008,.042)
    const m=this.hinge.drive(dt,{range:[0,openAngle],frame,hands:[grip],parts:plate},space)
    if(grip.hand&&this.hinge.active.length){
      if(this.hinge.q>openAngle-.047){
        const dy=pressurePoint(grip.hand).y-rim.clone().applyMatrix4(m).y
        const lift=clamp(dy,0,pinLift-this.pin)
        this.pin+=lift
        m.elements[13]+=lift
      }
      if(dt>0){
        this.velocity.subVectors(pos(m,.1,0,.03),pos(old,.1,0,.03)).divideScalar(dt)
        this.angle.copy(V(0,-1).transformDirection(m)).multiplyScalar(this.hinge.speed)
      }
    }else if(this.pin>=pinLift-.001){
      this.at=t
      this.drop=new RigidDrop(m,{center:V(.1,0,.03),dimensions:V(.205,.2,.06),
        hull:[V(0,-.1,0),V(.205,-.1,0),V(0,.1,0),V(.205,.1,0),V(.1,-.1,.059),V(.1,.1,.059)],
        velocity:this.velocity,angular:this.angle})
    }
    return m
  }
}
export function plaqueWork(bench:Bench,s:State,f:Frame,hands:Hands,space:HandSpace){
  const t=plaqueTime(s.astronaut)
  if(t<plaque.reach[0]-.2||s.phase!=='eva')return
  const cover=bench.keep('plaque',()=>t>=plaque.drop?undefined:new PlaqueWork(t))
  if(!cover)return
  const nominal=instance(f,'plaqueCover')
  if(!nominal)return
  const m=cover.drop?undefined:cover.handle(s,t,bench.dt,hands,space)
  const drop=cover.drop
  if(!drop)retain('plaqueCover')
  const actual=drop?release({key:'plaqueCover',spec:coverSpec,initial:drop.initial,age:t-plaque.drop,
    frame:u=>drop.at(Math.max(0,u+plaque.drop-cover.at))}):m!
  displace(f,nominal,actual,['plaqueCover'])
  return cover
}
