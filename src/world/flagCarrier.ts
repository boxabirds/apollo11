import {Quaternion,type Matrix4} from 'three'
import {V,M,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {type State} from '../flight/state.ts'
import {carrier as c,staff} from '../data/flagKit.ts'
import {job} from '../flight/fieldwork.ts'
import {stripPose} from '../cloth/flagLiner.ts'
import {kitGate,secondPin,unpackDelay,peelStart,peelEnd} from '../flight/flagProgram.ts'
import {receiveStance,releaseStance} from '../flight/operations.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {between,grasp,phase,place,pos,poseAt,type Actor} from './fieldKit.ts'
import {toolGrip} from './toolGrip.ts'
import {panel,ringPanel} from './gloveContact.ts'
import {RigidDrop} from './rigidDrop.ts'
import {block} from './contactGeometry.ts'
import {boxMass} from './handLoad.ts'
import {attitude} from './gripJoint.ts'
import {staffCarry,staffSlide} from './holding.ts'
import {loose,type LooseSpec} from './loose.ts'

// The lower portion of the closed crossbar nestles alongside the mast.
// Hold both as one, through their common midpoint, until lifting the hinge.
export const bundleSide=(c.bar+staff.sleeve-staff.upper)*.5
export const carryY=.372,receiveY=.776
const topY=carryY,footY=.47
export const detach=4.163
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
export function holdStaff(actor:Actor,right:boolean,at:Matrix4,y:number,weight=1,radius:number=staff.radius,side=0){
  if(weight<=0)return
  const direction=right?-1:1
  grasp(actor,right,at,[side,y,0],V(0,direction,0),weight,radius)
  const pose=actor.pose
  const shaft={a:pos(at,side,y-.158,0),b:pos(at,side,y+.158,0),r:radius}
  if(right)pose.shaftRight=shaft
  else if(side)pose.shaftLeft={
    a:pos(at,0,y-.158,0),b:pos(at,0,y+.158,0),r:staff.upper,
    parallel:{a:pos(at,c.bar,y-.158,0),b:pos(at,c.bar,y+.158,0),r:staff.sleeve,weight:side/bundleSide}
  }
  else pose.shaftLeft=shaft
  // A precision grip is directed. Thumb above the fist, palm towards
  // the staff, with the thumb side reversed across the sagittal plane.
  if(right){pose.signedRight=true;pose.palmRight=V(1,0,.24).normalize().transformDirection(actor.frame)}
  else{pose.signedLeft=true;pose.palmLeft=V(-1,0,.24).normalize().transformDirection(actor.frame)}
}
export function staffGuard(actor:Actor,shaft:Matrix4,y:number,h:number,r:number){
  const guards=actor.pose.guards??=[]
  guards.push({a:pos(shaft,0,y,0),b:pos(shaft,0,h,0),r})
}
export function rackFrame(rail:Matrix4){return rail.clone().multiply(Y(-Math.PI*.5))}
export const pinFrame=(shell:Matrix4,travel:number,y:number=c.pinY)=>child(shell,c.pinX,y,.086+travel)
export function closedCarrier(f:Frame,rail:Matrix4){
  const bed=rackFrame(rail)
  f.draw('flagBracket',bed);f.draw('flagWrap',bed);f.draw('flagPin',pinFrame(bed,0));f.draw('flagPin',pinFrame(bed,0,c.secondY))
}
// The tip of each spring leaf rides on the cylinder. Solve for the least
// deflection that leaves clearance, including the rounded bearing bead.
export function springAngle(advance:number,radius:number){
  const [x,z]=c.leaf[c.leaf.length-1]
  function gap(yaw:number){
    const ca=Math.cos(yaw),sa=Math.sin(yaw)
    return Math.hypot(c.springBase+x*ca+z*sa,z*ca-x*sa-.032-advance)-(radius+.0022)
  }
  if(gap(0)>=0)return 0
  let low=0,high=.231
  for(let i=0;i<16;i++){
    const mid=.5*(low+high)
    if(gap(mid)<0)low=mid
    else high=mid
  }
  return high
}
export function shoes(f:Frame,bed:Matrix4,x:number,upper:boolean,d:number,start=-1){
  // The unextended horizontal tube fills almost the whole channel.
  // In stowage the outer clip bears on its sleeve, the inner on the mast.
  for(const sign of [-1,1])for(const y of c.springY){
    const sleeve=upper&&sign<0
    const deflect=springAngle(d,sleeve?staff.sleeve:staff.radius)
    const leaf=child(bed,x-(sleeve?c.bar:0)+sign*c.springBase,y,-.024,0,sign*deflect)
    leaf.scale(V(sign,1,1))
    if(start<0)f.draw('flagSpring',leaf)
    else if(start<f.count)f.instances.set(leaf.elements,24*start++)
  }
}
export function pinStop(wanted:number,pull:number,other=pull){
  return Math.min(pull,other)<c.clearPin?0:Math.max(0,wanted)
}
export function extraction(wanted:number,opening:number,radius:number){
  // Distance to the inner liner. A stationary or partially drawn
  // shroud clips the available stroke until its return lips are clear.
  return Math.max(0,Math.min(wanted,.058+opening-c.shaftZ-radius-.001))
}
export const dropOrigin=V(0,c.height/2,.039)
export const hull=[V(c.pinX,c.pinY,.25),V(c.pinX,c.secondY,.25),V(c.handleX,c.handleY,.165)]
for(const k of [-1,1])for(const z of [-.044,.079])for(let i=0;i<=8;i++)hull.push(V(k*.091,c.height*i/8,z))
let drop:RigidDrop|undefined
// Once let go, a boot can kick the empty case (loose.ts). Mass: a guess.
// The open shape he holds it by. A solid block would begin its fall inside his fingers, and be thrown out.
export const coverParts=[
  block(.091,c.height*.5,.009,M(0,c.height*.5,.068)),
  ...[-1,1].map(side=>block(.007,c.height*.5,.058,M(.084*side,c.height*.5,.017))),
  ...[c.pinY,c.secondY].map(y=>block(.006,.042,.04,M(c.pinX,y,.204))),
  block(.014,.072,.016,M(c.handleX,c.handleY,.154))
]
const coverMass=.5 // kg
export const coverSpec:LooseSpec={mass:coverMass,inertia:boxMass(coverMass,.181,c.height,.123,dropOrigin),parts:coverParts,friction:.6,restitution:.1}
/** `before`: where his hand had it a `moment` earlier. That is the speed it leaves with. */
function released(at:Matrix4,before:Matrix4,t:number){
  if(!drop?.matches(at)){
    const turn=attitude(at).multiply(attitude(before).invert())
    if(turn.w<0)turn.set(-turn.x,-turn.y,-turn.z,-turn.w)
    const at1=dropOrigin.clone().applyMatrix4(at),at0=dropOrigin.clone().applyMatrix4(before)
    drop=new RigidDrop(at,{
      center:dropOrigin,dimensions:V(.181,c.height,.123),hull,
      velocity:at1.sub(at0).divideScalar(moment),
      angular:V(turn.x,turn.y,turn.z).multiplyScalar(2/moment)
    })
  }
  return drop.at(t-detach)
}
const moment=1/120 // s
const clearOfGuide=2.95,swingFrom=2.73 // s after the second pin
const tossEase=1.4 // he is still speeding up when he lets go
// Middle of the case in his own axes, m, and how it is tipped, turned and leant, rad.
type Reach=readonly [number,number,number,number,number,number]
const drawnClear:Reach=[.197,1.114,.43,0,0,-.06]
// The exact discard was off camera. Out to his left nothing is in the way: ahead it strikes the leg
// of Eagle, and further back his own arm. It leaves on a slant, so that it lies down and does not
// land on its end. Chosen by trial with the live engine.
const tossed:Reach=[.83,.96,.07,-.83,-.13,-.78]
export function thermalCover(bed:Matrix4,base:Matrix4,t:number,pull:number){
  const travel=pinStop(c.guide*smooth(1.139,2.364,t),pull)
  const limited=child(bed,0,0,travel)
  if(travel<c.guide-.000001)return limited
  // Clear the guide with the case in the left glove, swing it aside and let go in the swing.
  const held=([x,y,z,tip,turn,lean]:Reach)=>child(base,x,y,z,tip,Math.PI+turn,lean)
    .multiply(M(-dropOrigin.x,-dropOrigin.y,-dropOrigin.z))
  const swing=(t:number)=>{
    const u=clamp((t-swingFrom)/(detach-swingFrom))
    return between(between(limited,held(drawnClear),smooth(2.363,clearOfGuide,t)),held(tossed),u**tossEase)
  }
  const free=swing(Math.min(t,detach))
  return t>detach?loose({key:'flagCase',spec:coverSpec,age:t-detach,frame:u=>released(free,swing(detach-moment),u+detach)}):free
}
function guideHands(t:number,actor:Actor,cover:Matrix4,pin:Matrix4,second:Matrix4){
  const now=t-Math.min(secondPin,Math.max(0,t-1.139))
  const transfer=smooth(1.364,2.037,t)
  const {pose}=actor
  const left=hold(now,-1.265,-.107,detach,4.737)
  const right=hold(now,-1.457,-.016,1.266,2.421)
  pose.reach=.058*left+.174*right
  pose.neckPitch=.274*right
  if(right){
    // Open the fingers while still in the plane of the ring. Carry
    // the empty glove clear before the forearm rises to the next pin.
    // Allow more clearance behind the lower ring during withdrawal.
    const grip=between(pin,second,transfer)
    const sweep=hold(t,1.063,1.548,1.786,2.359)
    const loose=4*right*(1-right)
    const enter=hold(t,-.535,-.244,-.227,-.060)
    const exit=hold(t,3.491,3.760,3.929,4.338)
    const slide=mix(.05,.036,transfer)*hold(t,1.09,1.274,2.133,2.355)
    const clearance=.0427*exit+.026*enter+slide+.096*sweep*sweep+.061*loose
    const rise=.084*loose+.0087*exit-.0268*hold(t,1.796,2.073,2.239,2.428)
    grasp(actor,true,grip,[.154*sweep+.047*loose,.008+rise,.104+clearance],V(0,-1,0),right,.009)
    const bend=hold(t,-.324,-.081,1.026,1.297)+hold(t,2.169,2.421,3.284,3.576)
    pose.gripRight=.159+.706*bend
    pose.shaftRight={a:pos(grip,0,-.041,.103),b:pos(grip,0,.041,.103),r:.0095}
    pose.axisWeight=31
    pose.signedRight=true;pose.palmRight=V(1,0,.26).transformDirection(actor.frame)
  }
  if(left){
    grasp(actor,false,cover,[c.handleX,c.handleY,.158],V(0,1,0),left,.012)
    pose.left!.addScaledVector(V(0,0,1).transformDirection(cover),.089*smooth(detach-.018,detach+.217,now))
    if(now<0)pose.left!.addScaledVector(V(1,0,0).transformDirection(actor.frame),.055*hold(now,-.72,-.292,-.23,-.047))
    if(now>detach-.076)pose.gripLeft=1-.872*smooth(detach-.068,detach+.029,now)
    if(now>=detach)pose.handArc={x:-.044,y:.199,z:.019}
    pose.shaftLeft={a:pos(cover,c.handleX,c.handleY-.06,.162),b:pos(cover,c.handleX,c.handleY+.06,.162),r:.0125}
    // His wrist goes round with the case.
    const back=V(0,0,-1).transformDirection(cover).transformDirection(actor.frame.clone().invert())
    pose.signedLeft=true;pose.palmLeft=V(-1,0,.29).applyAxisAngle(V(0,1),Math.atan2(back.x,back.z)).transformDirection(actor.frame)
  }
}
const fixed=(s:State,p:typeof receiveStance)=>poseAt(place(s.descent,p)).multiply(Y(p.heading))
// NASA SP-214 fig. 4-8 gives 1 lb 14.125 oz for the flag and staff.
// Estimate lower mass from the annular tube plus 4 g for the shoe.
// The latch, crossbar and rolled nylon travel on the upper section.
const tubeMass=2700*Math.PI*(staff.radius**2-staff.socket**2)*staff.lower
export const lowerLoad={mass:tubeMass+.004,offset:staff.lower*.5*tubeMass/(tubeMass+.004)-receiveY,length:staff.lower}
export const upperLoad={mass:30.125*.028349523125-lowerLoad.mass,offset:.65-carryY,length:staff.height}
function carryTop(actor:Actor,pilot:Actor|undefined,weight:number){
  const grip=child(actor.frame,.346,1.11,.445,-.074,-.582,-.069)
  const held=toolGrip(actor,grip,1,upperLoad,weight)
  if(pilot&&weight){
    // Both turn through the same narrow gap after the handoff. Draw
    // the load in before the folded crossbar sweeps the other forearm.
    const e=held.elements,p=pilot.frame.elements
    const x=e[12]-p[12],z=e[14]-p[14],d=Math.hypot(x,z)
    const reserve=.616-d,margin=.118
    if(reserve>-margin&&d>.001){
      const excess=reserve>margin?reserve:(reserve+margin)**2/(4*margin)
      const u=weight*.177*Math.tanh(excess/.177)/d
      e[12]+=u*x;e[14]+=u*z
    }
  }
  return held.multiply(M(-bundleSide,-carryY,0))
}
// The mast must clear the open channel before it can turn. Enforce
// the minimum stand-off of the swept segment at either side of the lip.
export function pastRail(frame:Matrix4,bed:Matrix4,radius:number){
  const axis=bed.clone().invert().multiply(frame)
  const end=pos(axis,0,staff.lower,0),start=pos(axis,0,0,0)
  const dx=end.x-start.x,width=.079+radius
  let lo=0,hi=1
  if(Math.abs(dx)>1e-8){
    const u=(-width-start.x)/dx,v=(width-start.x)/dx
    lo=Math.max(0,Math.min(u,v));hi=Math.min(1,Math.max(u,v))
    if(lo>hi)return frame
  }else if(Math.abs(start.x)>width)return frame
  const z=Math.min(mix(start.z,end.z,lo),mix(start.z,end.z,hi))
  const delta=.053+radius+.001-z
  if(delta<=0)return frame
  const n=V(0,0,1).transformDirection(bed)
  return frame.clone().setPosition(pos(frame,0,0,0).addScaledVector(n,delta))
}
// Swing a cylinder about the actual point in the palm. Split off
// twist about its own symmetry axis so a half-turn of the wrist does
// not swing the far end through the bracket.
function swingRod(a:Matrix4,b:Matrix4,u:number,y:number,lift:number){
  if(u<=0)return a
  if(u>=1)return b
  const ax=V(0,1,0).transformDirection(a),bx=V(0,1,0).transformDirection(b)
  const rotate=new Quaternion().setFromUnitVectors(ax,bx)
  const start=new Quaternion().setFromRotationMatrix(a)
  const twist=rotate.clone().multiply(start).invert().multiply(new Quaternion().setFromRotationMatrix(b))
  const basis=new Quaternion().slerp(rotate,u).multiply(start).multiply(new Quaternion().slerp(twist,u))
  const hand=pos(a,0,y,0).lerp(pos(b,0,y,0),u)
  hand.y+=4*lift*u*(1-u)
  return M().makeRotationFromQuaternion(basis).setPosition(hand).multiply(M(0,-y,0))
}
function carryFoot(s:State,actor:Actor,weight:number){
  const grip=staffCarry(s,actor,child(actor.frame,-.387,1.106,.408,.074,.12,.026))
  return toolGrip(actor,grip,-1,lowerLoad,weight).multiply(M(0,-receiveY,0))
}
export function unpackFlag(f:Frame,s:State,rail:Matrix4,lead?:Actor,pilot?:Actor){
  const a=s.astronaut,elapsed=phase(s,job.station)-kitGate
  const t=elapsed-unpackDelay
  const remove=elapsed-secondPin
  const bed=rackFrame(rail),start=fixed(s,releaseStance)
  const pull=c.pinTravel*smooth(.213,1.052,elapsed)
  const other=c.pinTravel*smooth(.213,1.052,remove)
  const wrapper=thermalCover(bed,start,remove,Math.min(pull,other))
  const pin=pinFrame(wrapper,pull),second=pinFrame(wrapper,other,c.secondY)
  const opening=pinStop(c.guide*smooth(1.139,2.364,remove),pull,other)
  f.draw('flagBracket',bed)
  const index=f.count
  f.draw('flagWrap',wrapper);f.draw('flagPin',pin);f.draw('flagPin',second)
  const topShift=extraction(.117*smooth(5.903,6.852,t),opening,.04)
  const footShift=extraction(.117*smooth(8.048,8.954,t),opening,staff.radius)
  shoes(f,bed,c.upperX,true,topShift);shoes(f,bed,c.lowerX,false,footShift)
  const drawn=f.count===index+11?index:-1
  let top=child(bed,c.upperX,c.topY,c.shaftZ+topShift,0,Math.PI)
  let foot=child(bed,c.lowerX,c.footY,c.shaftZ+footShift)
  if(elapsed>-4.1&&lead&&!a.flag){
    const frame=lead.frame
    if(t<9.61){
      // Keep the mobile fingers outside the solid back and lips of the carrier.
      const panels=[panel(child(bed,0,.166,-.0375),.08,.164,.0105),
        panel(child(bed,0,(.812+c.height)*.5,-.0375),.08,(c.height-.812)*.5,.0105),
        panel(child(wrapper,0,c.height*.5,.067),.091,c.height*.5,.011)]
      lead.pose.panels=[...panels,ringPanel(child(second,0,0,c.hub),c.loop,.0039,c.run)]
      lead.pose.rightPanels=[...panels,panel(child(bed,.071,.571,-.097),.010,.254,.0065)]
      if(remove<3.254){
        for(const ring of [pin,second])lead.pose.rightPanels.push(ringPanel(child(ring,0,0,c.hub),c.loop,.0039,c.run),
          panel(child(ring,0,0,.103),.005,.041,.0095),panel(child(ring,0,0,.015),.007,.007,.006))
      }
    }
    const plant=phase(s,job.flag),carrying=plant===0
    if(remove<=4.741){
      // A release changes the case trajectory, not the grasp at the
      // previous instant. Let the hand continue on its own at release.
      guideHands(elapsed,lead,remove<=detach?wrapper:thermalCover(bed,start,detach,pull),pin,second)
    }
    const tab=hold(elapsed,6.959,peelStart-.109,peelEnd,11.164)
    if(tab>0){
      const strip=bed.clone().multiply(stripPose(Math.min(elapsed,peelEnd)))
      grasp(lead,false,strip,[0,-.108,.084],V(1,0,0),tab,.009)
      // Keep the thumb pointing the same way as the loose wrist
      // turns into the loop. A free axis admits a half-turn here.
      lead.pose.signedLeft=true
      lead.pose.handArc={z:.036,x:.06}
      lead.pose.shaftLeft={a:pos(strip,-.028,-.108,.084),b:pos(strip,.028,-.108,.084),r:.009}
      lead.pose.reach=.312*tab*(1-smooth(peelStart,peelEnd,elapsed))
      lead.pose.look=.137*tab
    }
    // Wind the right shoulder forward at the two pins, draw it back as
    // the lower tube passes to the pilot. Keep the lens inside the arms.
    const release=hold(elapsed,-4.1,-2.74,3.16,4.42)
    const extract=hold(t,6.89,7.92,9.03,10.19)
    const stepBack=hold(elapsed,3.04,3.71,5.17,6.12)
    const transfer=hold(t,10.23,11.45,15.11,16.36)
    if(release+transfer+extract+stepBack){
      const p=lead.pose
      p.crouch=(p.crouch??0)+.218*release+.583*extract+.129*transfer
      p.trunkYaw=(p.trunkYaw??0)+.224*transfer+.314*release+.043*extract
      p.shift=(p.shift??0)+.039*transfer+.029*release+.125*extract
      p.poise={weight:Math.max(release,transfer,extract,stepBack),dz:-.08*transfer-.031*release+.079*extract-.136*stepBack,da:-.124*transfer+.028*release+.205*extract-.121*stepBack}
    }
    const load=carryTop(lead,pilot,smooth(11.31,12.41,t)*(1-smooth(.23,1.72,plant)))
    if(t>6.96&&t<10.47){
      const out=hold(t,6.96,7.78,9.28,10.47)
      const ahead=V(.058,0,.067).transformDirection(frame)
      load.setPosition(pos(load,0,0,0).addScaledVector(ahead,.092*out))
    }
    if(topShift>=.117)top=between(top,load,smooth(6.852,8.038,t),.053)
    if(footShift>=.117)foot=swingRod(foot,child(frame,-.342,.552,.357,.047,-.18,.006),smooth(8.954,9.667,t),footY,.028)
    if(t>=8.954&&t<10.24){
      const release=hold(t,8.954,9.143,9.62,10.24)
      foot.setPosition(pos(foot,0,0,0).addScaledVector(V(-.9,0,.4).transformDirection(frame),.036*release))
      foot=pastRail(foot,bed,staff.radius)
    }
    if(pilot){
      const receive=child(frame,-.172,.514,.606)
      foot=swingRod(foot,receive,smooth(11.466,12.682,t),footY,0)
      const low=carryFoot(s,pilot,smooth(14.37,15.98,t)*(1-smooth(.451,2.31,plant)))
      // Pass the lower section around the projecting camera, keeping
      // the pivot on the pilot's palm as his elbow comes forward.
      const swing=smooth(14.213,16.145,t)
      foot=swingRod(foot,low,swing,receiveY,.026)
      if(swing>0&&swing<1){
        const outward=V(0,0,1).transformDirection(frame)
        foot.setPosition(pos(foot,0,0,0).addScaledVector(outward,.226*4*swing*(1-swing)))
      }
      if(carrying){
        const hold=smooth(12.409,13.262,t)
        holdStaff(pilot,true,foot,receiveY+staffSlide(pilot),hold)
        if(hold)staffGuard(pilot,foot,0,staff.lower,staff.radius)
      }
    }
    if(carrying){
      const left=smooth(4.789,5.873,t),right=hold(t,7.123,8.028,13.35,14.175)
      const strain=hold(t,4.65,5.633,6.747,7.547)+hold(t,7.384,8.012,8.979,9.863)
      lead.pose.reach=(lead.pose.reach??0)+.315*strain
      if(t>4.75)lead.pose.neckPitch=.173*strain+.072*right
      if(left)lead.pose.axisWeightLeft=7.3+(44-14.3*smooth(6.51,6.95,t))*smooth(.5,.93,left)
      holdStaff(lead,false,top,topY,left,staff.upper+bundleSide,bundleSide)
      holdStaff(lead,true,foot,footY,right)
      if(t>=13.212&&right)lead.pose.gripRight=1-.904*smooth(13.212,13.53,t)*(1-smooth(13.778,14.128,t))
      staffGuard(lead,top,0,staff.height,.028)
      staffGuard(lead,foot,0,staff.lower,staff.radius)
    }
  }
  return {top,foot,pin,wrapper,pull,opening,topShift,footShift,bed,elapsed,second,other,drawn,rest:pilot?staffSlide(pilot):0}
}
