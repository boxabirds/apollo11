import {Quaternion,type Matrix4,type Vector3} from 'three'
import {Alignment,triggerAt} from './alignment.ts'
import {AimingHandle} from './aimingHandle.ts'
import {Retainers} from './retainers.ts'
import {SetDown,telescope,socketAt,lowAngle} from './setDown.ts'
import {Carrier} from './carrier.ts'
import {DustCover,web as webLength} from './reflector.ts'
import {setPart,type Hands,type Bench} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {toolGrip} from './toolGrip.ts'
import {withBody} from './carried.ts'
const swingShare=.76,carryHeight=.888
import {retroWeight,seismicWeight} from '../flight/bootSoil.ts'
import {deploymentElapsed,bayElapsed} from '../flight/scienceSurvey.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {bayCrew,scienceCrew} from '../flight/operations.ts'
import {job} from '../flight/fieldwork.ts'
import {seismicDeployment,aimError,laserElevation,reflectorSite,seismicSite,unloadSeconds,unloadTime,deployTurn,turned,reflectorTip,reflectorWalk,levelAt} from '../flight/science.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {ground,hasTerrain} from '../flight/terrain.ts'
import {V,M,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {surfaceFrame} from './lander.ts'
import {hardware,loose,type LooseSpec} from './loose.ts'
import {panel,rodPanel,ringPanel} from './gloveContact.ts'
import {scienceBay,seqDoors,bayMotion,palletMotion,sideDoor,sideHandle,doorTapes,drawnOut,fairlead} from './seq.ts'
import {between,grasp,origin,phase,place,pos,poseAt,type Actor} from './fieldKit.ts'
import type {Surface} from './cord.ts'
import {along,droop,hang,ribbon,type Freed,type SlackSpec} from './slack.ts'

const half=Math.PI/2
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const handle=()=>V(1,0,0)
const pinAxis=()=>V(0,1,0)
const aft=()=>V(0,0,1)
const basis=V(0,1,0)
const fore=(pse:boolean)=>pse?.3335:.33
const basePoint=(s:State)=>scienceBay(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z))
function atGround(v:Vector3){
  return M(v.x,ground(v.x,v.z),v.z)
}
function link(a:Vector3,b:Vector3){
  const direction=b.clone().sub(a).normalize()
  const q=new Quaternion().setFromUnitVectors(basis,direction)
  return M().makeRotationFromQuaternion(q).setPosition(a)
}
function span(f:Frame,id:string,a:Vector3,b:Vector3,r=1){
  const d=a.distanceTo(b)
  if(d>.0001)f.draw(id,link(a,b).scale(V(r,d,r)))
}
// Inch-wide tapes. How fast their swing dies is an estimate.
const doorTape:SlackSpec={links:28,radius:.004,bend:.9,loss:1.4}
/** One run of the door lanyard: it hangs from a cuff of the loop up to its fairlead, with this
 * much more tape out than the way it goes, m. */
function lanyard(f:Frame,end:Matrix4,guide:Vector3,k:number,more:number){
  const tip=pos(end,k*.084,0,0)
  const line=hang('door lanyard '+k,tip,guide,guide.distanceTo(tip)+more,doorTape)
  ribbon(f,k<0?'seqStripe':'seqTape',line,handle().transformDirection(end))
}

// Once both latches catch the astronaut releases the loop and keeps
// walking. Evaluate release in the original stance on every replay,
// including a resume in free fall. The soil stops both cuffs.
const letGo=24.775
const releaseStance=bayCrew(true,unloadTime(letGo))
const closingYaw=Math.PI-.56
// Two pulls: the wide door comes down, then the narrow one shuts. "Pulled the retract
// lanyards, and the doors came back down and fitted together very nicely" (1969 debrief).
const closeGrip=(frame:Matrix4,door:number,side:number)=>child(frame,.318,.887-.166*door-.05*side,.486,0,closingYaw,-.116)
function discard(bay:Matrix4,t:number){
  const p=origin(bay),{x,z,heading}=releaseStance
  const soil=poseAt(pos(bay,.943,0,4.214)).multiply(Y(heading+closingYaw))
  const bed=(x:number)=>{
    const q=pos(soil,x,0,0)
    return ground(q.x,q.z)
  }
  const left=bed(-.084),right=bed(.084)
  soil.elements[13]=(left+right)/2+.0114
  soil.multiply(Z(Math.atan2(right-left,.168))).multiply(X(half))
  if(t>=letGo+1.6)return {end:soil,drop:1}
  const start=atGround(V(p.x+x,0,p.z+z)).multiply(Y(heading))
  const release=closeGrip(start,0,0)
  const h=Math.max(0,release.elements[13]-soil.elements[13])
  const duration=Math.sqrt(2*h/MOON_G)
  const u=duration>0?clamp((t-letGo)/duration):1
  const end=between(release,soil,u)
  end.elements[13]=release.elements[13]-h*u*u
  return {end,drop:u}
}
// The pilot describes pulling the insulation free. Track its centre
// separately from the grab so the foil can leave the glove and settle.
function insulation(bay:Matrix4,t:number,u:number){
  const velocity=-.405,turn=.75*Math.PI-.849
  const delta=V(.39,0,.084).applyMatrix4(bay).sub(origin(bay))
  const grab=(p:number)=>child(bay,.744+.294*p,1.401-.026*p,3.245+.147*p,0,-.419*p,.063*p)
  const grip=grab(u)
  const centre=(handle:Matrix4)=>child(handle,.0095,.108,-.109)
  if(u>0&&u<1){
    // Match the velocity at release. The endpoint is reconstructed
    // just outside the bay. Its height comes from the actual ground.
    const q=origin(centre(grab(1)))
    const rest=restPose('insulation',q.x+delta.x,q.z+delta.z,turn)
    const flight=airTime(velocity,q.y-rest.elements[13])
    const push=delta.clone().multiplyScalar(1/flight)
    push.y=velocity
    grip.setPosition(origin(grip).addScaledVector(push,u*(t-2.78)))
  }
  let pivot=centre(grip)
  if(t>2.78)pivot=cast(pivot,t-2.78,delta.x,delta.z,velocity,'insulation',turn,0)
  return {grip,cover:child(pivot,.0965,0,-.028)}
}
// The white branch raises the folding leaves and the striped one
// closes them. Once the latch catches, leave both tails on the soil.
const tapeSlack={rest:.012,idle:.16,dropped:.1} as const // m, estimates
// He lets go of the loop, and it swings back by its own weight: a quarter of a swing on 1.2 m of tape
// takes 1.35 s on the Moon.
const letLoop=5.49,loopBack=6.95
// While a door turns, his glove goes as far as the tape does. How much of it is out when he begins to open the
// wide door and to shut it, m, and when he follows the tape, s of the bay.
const pulled={white:1.26,striped:1.296} as const
const opening=[3.7,3.947,5.432,5.8] as const,closing=[23.5,23.607,24.709,24.77] as const
function bayTapes(s:State,f:Frame,bay:Matrix4,time:number,pilot?:Actor){
  const {clock:t,cover:peel,unlock,side,door}=bayMotion(time)
  // After letting go, measure free flight in crew seconds. Slowing an
  // adjacent handling interval cannot change the acceleration of gravity.
  const releaseClock=(at:number)=>s.astronaut.survey?at+bayElapsed(time)-bayElapsed(unloadTime(at)):t
  const {grip:catching,cover}=insulation(bay,t>2.78?releaseClock(2.78):t,peel)
  seqDoors(f,bay,side,door,cover,unlock)
  const pull=smooth(3.304,3.667,t),release=smooth(letLoop,loopBack,t)
  const take=smooth(23.564,23.895,t)
  // The folded loop rests flat behind the insulation until the flap clears.
  // The astronaut faces the bay, so match the two frames before slerp.
  const freed=smooth(2.571,3.295,t)
  const outer=child(bay,.751,1.392,3.072+.049*freed,0,-.719*freed,-.385*freed)
  const tight=child(bay,.904,1.157,4.058)
  // The top fairlead takes up the slack. Once let go the lower loop
  // settles against the jamb, remaining reachable from the right side.
  const released=Math.max(0,t-loopBack)
  const swing=.096*Math.exp(-1.934*released)*Math.sin(4.643*released)*smooth(0,.083,released)
  const rest=child(bay,1.021,.986,3.266-swing,0,-.202,.063)
  const strip=child(cover,-.106,-.108,.137)
  let end=between(outer,tight,door)
  end=between(end,rest,release)
  if(pilot){
    const spin=smooth(3.733,5.332,t)
    const palm=child(pilot.frame,-.349,1.096-.095*door,.398+.161*smooth(3.69,4.32,t),0,
      Math.PI-.5-.112*spin,-.08-.023*spin)
    end=between(end,palm,pull*(1-release))
    const close=closeGrip(pilot.frame,door,side)
    end=between(end,close,take)
    const out=drawnOut(bay,side,door)
    for(const [k,length,when] of [[1,pulled.white+out.white,opening],[-1,pulled.striped+out.striped,closing]] as const){
      const w=hold(t,...when as readonly [number,number,number,number])
      if(!w)continue
      const way=pos(end,k*.084,0,0).sub(pos(bay,...fairlead(k)))
      end.setPosition(origin(end).addScaledVector(way.clone().normalize(),w*(length-way.length())))
    }
  }
  let drop=0
  if(t>=letGo)({end,drop}=discard(bay,releaseClock(letGo)))
  f.draw('seqDoorLoop',end)
  if(pilot){
    const opens=hold(t,.42,.99,1.45,1.86)
    if(opens){
      const door=sideDoor(bay,side)
      grasp(pilot,false,door,[...sideHandle],pinAxis(),opens,.018)
      pilot.pose.axisWeightLeft=30
    }
    if(t<6.31)pilot.pose.handArc=t<2.235?{x:-.03,y:.123,z:-.082}:{x:.027,y:.088,z:.079}
    if(t>2.63&&t<3.38)pilot.pose.gripRight=1-.916*hold(t,2.66,2.793,3.16,3.32)
    if(t>5.28&&t<6.31)pilot.pose.gripRight=1-.932*smooth(5.299,5.502,t)+.525*smooth(5.88,6.302,t)
    // Peel off the insulation, let go, then catch the separate
    // pull loop underneath. Always keep one hand on the active part.
    const lift=hold(t,1.596,2.191,2.795,3.078)
    const grip=hold(t,2.79,3.286,5.484,6.28)
    const close=hold(t,22.896,23.558,24.765,25.133)
    if(t>2.791&&t<3.288){
      // Open the glove on the stiffener, lift over the metal ties
      // and catch the flexible white tape without dragging it sideways.
      const u=smooth(2.793,3.286,t)
      const track=between(catching,end,u,.096)
      const drift=V(.09,0,.024).applyMatrix4(bay).sub(origin(bay))
      track.setPosition(origin(track).addScaledVector(drift,4*u*(1-u)))
      grasp(pilot,true,track,[0,0,0],handle(),1,.009)
    }else{
      grasp(pilot,true,strip,[0,0,0],handle(),lift,.009)
      grasp(pilot,true,end,[0,0,0],handle(),grip,.0104)
    }
    if(lift>.1||t>2.25&&t<3.63){
      if(lift>.1){
        pilot.pose.shaftRight={a:pos(strip,-.08,0,0),b:pos(strip,.08,0,0),r:.009}
        pilot.pose.axisWeightRight=43
      }
      const stops=pilot.pose.rightPanels=[rodPanel(child(strip,0,0,0,0,0,half),.009,.08),
        panel(child(cover,-.0965,0,.028),.0965,.1715,.0098)]
      for(const k of [-1,1]){
        const a=pos(strip,.077*k,0,-.091),b=pos(strip,.08*k,0,0)
        stops.push(rodPanel(link(a,b).setPosition(a.clone().lerp(b,.5)),.007,a.distanceTo(b)/2))
      }
    }
    for(const [right,w] of [[true,grip],[false,close]] as const)if(w>.1){
      const p=pilot.pose
      p[right?'axisWeightRight':'axisWeightLeft']=49
      p[right?'shaftRight':'shaftLeft']={a:pos(end,-.094,0,0),b:pos(end,.094,0,0),r:.0104}
      const panels=right?(p.rightPanels??=[]):(p.panels??=[])
      panels.push(rodPanel(child(end,0,0,0,0,0,half),.0104,.094))
    }
    if(t>22.8&&t<25.33){
      pilot.pose.handArc={x:.045,y:.082,z:.036}
      pilot.pose.gripLeft=.593-.51*smooth(22.909,23.157,t)+.917*smooth(23.34,23.59,t)-.94*smooth(24.67,24.79,t)+.533*smooth(24.988,25.32,t)
    }
    if(close){
      // Let the left hand travel with the body while stepping towards
      // the jamb. Stop the last few centimetres on the resting tape.
      const path=pos(pilot.frame,.389,.933,.341)
      path.lerp(origin(end),smooth(23.11,23.532,t))
      grasp(pilot,false,end.clone().setPosition(path),[0,0,0],handle(),close,.0104)
    }
    pilot.pose.reach=.348*lift+.46*hold(t,2.853,3.283,3.338,4.253)+.726*hold(t,22.71,23.382,23.81,24.917)
    pilot.pose.crouch=.554*hold(t,22.657,23.402,23.811,24.73)
    pilot.pose.neckPitch=.143*door+.124*lift+.222*close
  }
  for(const k of [-1,1]){
    const guide=pos(bay,...fairlead(k))
    // The tape that works is taut and the other one is slack: white to open, striped to shut.
    const more=tapeSlack.rest+(k<0?1:0)*tapeSlack.idle*pull*(1-release)+(k<0?0:1)*tapeSlack.idle*take*(1-drop)+tapeSlack.dropped*drop
    lanyard(f,end,guide,k,more)
  }
  for(const way of Object.values(doorTapes(bay,side,door)))for(let i=1;i<way.length;i++)span(f,'seqTape',way[i-1],way[i])
  return {end,strip}
}
const lug=[.139,.146,.327] as const
// Where the two lines are tied, on the bar of the traveller (models/seq.mjs), m.
const hookEye=[.086,-.05,0] as const,pinEye=[.125,-.05,0] as const
// Manual method, Apollo 11 technical debrief at 110:54–56. No
// powered hoist. Pull the package partway out, remove the hook, then
// pull the pip pin. On the second load the wire loop springs loose.
// The hook and both lines remain attached to the upper traveller.
// The two lines of a package. Lengths are what reaches the places his hand takes them to, m.
const hookTape={above:.32,below:.14} as const,pinTape=.25
const packageTape:SlackSpec={links:16,radius:.004,bend:.88,loss:2.2}
const hookFree=1.245,clipLost=2.283 // the instants he lets the ring go, and the clip fails
const turnTime=.3 // in which a loop he let go of turns to hang
const hookEyelet=.042,loopTop=.046 // m, models/seq.mjs
const packageFace=.043 // m before the head of the package: nothing hangs further in
/** Keeps a line in front of the package that it hangs before. */
function packageFront(head:Matrix4):Surface{
  const inverse=head.clone().invert()
  return {project(p){
    p.applyMatrix4(inverse)
    if(p.y<0)p.z=Math.max(p.z,packageFace)
    p.applyMatrix4(head)
  }}
}
/** Where a loop hangs on two tapes of these lengths. */
function lowest(a:Vector3,b:Vector3,above:number,below:number,front:Surface){
  const way=b.clone().sub(a),d=way.length()
  way.divideScalar(d)
  const u=(above*above-below*below+d*d)/(2*d),h=Math.sqrt(Math.max(0,above*above-u*u))
  const down=V(0,-1,0).addScaledVector(way,way.y).normalize()
  const p=a.clone().addScaledVector(way,u).addScaledVector(down,h)
  front.project(p,0)
  return p
}
/** The pose of a thing sewn to a line at a node: its top points up the line. */
function onLine(line:readonly Vector3[],node:number,head:Matrix4){
  const y=line[node-1].clone().sub(line[node]).normalize(),x=handle().transformDirection(head)
  const z=x.clone().cross(y).normalize()
  return M().makeBasis(y.clone().cross(z),y,z).setPosition(line[node])
}
/** The tape above and below a loop, up to its top and from its middle. */
function looped(f:Frame,line:readonly Vector3[],node:number,loop:Matrix4){
  const top=pos(loop,0,loopTop,0),across=handle().transformDirection(loop)
  let last=node-1
  while(last>0&&line[last].distanceTo(line[node])<loopTop)last--
  ribbon(f,'seqTape',[...line.slice(0,last+1),top],across)
  ribbon(f,'seqTape',line.slice(node),across)
}
// The line that turns the antenna mast up: what has paid out, and when his glove holds it.
const stationTape:SlackSpec={links:20,radius:.003,bend:.88,loss:1.8}
const loopOut=.42 // m
const loopTaken=24.3,loopFreed=25.7 // s of the job
const coverWeb:SlackSpec={links:6,radius:.003,bend:.85,loss:3}
function suspension(f:Frame,bay:Matrix4,pse:boolean,time:number,pilot?:Actor){
  const motion=palletMotion(time,pse)
  const {age:u,crack,unhook,tug,failed,manual,out,lift,retract}=motion
  const offset=pse?-.378:.378
  const mount=child(bay,offset+lug[0],1.34+lug[1]+.161,2.478+lug[2])
  const carriage=child(mount,0,.207+.257*lift,.087*crack*(1-retract))
  const guide=child(mount,0,.485,0)
  const head=child(carriage,0,-.207,0)
  f.draw('seqRail',guide)
  f.draw('seqTraveller',carriage)
  span(f,'scienceTube',pos(guide,0,0,.087*crack*(1-retract)),origin(carriage),1.116)
  const pin=child(head,pse?out:-out,0,0,0,pse?0:Math.PI)
  f.draw('seqPin',pin)
  const front=packageFront(head)
  // The hook sits on the package until he lifts it off by its ring and lets go.
  const free=u>=hookFree
  const seat=child(head,.018,-.111+.048*unhook,.046+.156*unhook)
  const hookTop=pos(seat,0,hookEyelet,0),eye=pos(carriage,...hookEye)
  const drawn=child(seat,.126,.042,.036)
  const ringRest=lowest(eye,hookTop,hookTape.above,hookTape.below,front)
  const ringHeld=origin(drawn).lerp(ringRest,1-smooth(.649,.8,u))
  const ringGrip={share:hookTape.above/(hookTape.above+hookTape.below),where:ringHeld}
  const hookLine=hang('hook line '+pse,eye,free?undefined:hookTop,hookTape.above+hookTape.below,{...packageTape,against:front},
    free?undefined:ringGrip,free?{since:u-hookFree,b:hookTop,hold:ringGrip}:undefined)
  const ringNode=Math.round(packageTape.links*hookTape.above/(hookTape.above+hookTape.below))
  const loosened=smooth(hookFree,hookFree+turnTime,u)
  const ring=between(seat.clone().setPosition(hookLine[ringNode]),onLine(hookLine,ringNode,head),loosened)
  const end=onLine(hookLine,packageTape.links,head)
  const hook=between(seat,end.clone().setPosition(pos(end,0,-hookEyelet,0)),loosened)
  if(free)hook.setPosition(hookLine[packageTape.links].clone().addScaledVector(V(0,1,0).transformDirection(hook),-hookEyelet))
  f.draw('seqHook',hook)
  f.draw('seqLoop',ring)
  looped(f,hookLine,ringNode,ring)
  // The line of the pin: from the other eye through his loop to a clip on the pin. On the
  // reflector the clip comes off, and hangs from the loop.
  const spring=child(pin,.049,0,.014)
  const lost=!pse&&u>=clipLost
  const letGoAt=pse?3.74:2.579
  const below=pse?.21:.24,length=pinTape+below
  const pinTop=pos(carriage,...pinEye)
  const pulled=child(head,.141,.043,.206)
  const taken=between(pulled,child(head,.169,.107,.111),smooth(2.546,3.307,u))
  const pullHeld=lowest(pinTop,origin(spring),pinTape,below,front).lerp(origin(taken),tug)
  const inHand=u<letGoAt
  const pullGrip={share:pinTape/length,where:pullHeld}
  const clipFell:Freed|undefined=lost?{since:u-clipLost,b:origin(spring),hold:pullGrip}:undefined
  const pullLine=hang('pin line '+pse,pinTop,lost?undefined:origin(spring),length,{...packageTape,against:front},
    inHand?pullGrip:undefined,inHand?clipFell:{since:u-letGoAt,b:lost?undefined:origin(spring),hold:pullGrip,before:clipFell})
  const pullNode=Math.round(packageTape.links*pinTape/length)
  const pull=between(head.clone().setPosition(pullLine[pullNode]),onLine(pullLine,pullNode,head),inHand?0:smooth(letGoAt,letGoAt+turnTime,u))
  const hanging=onLine(pullLine,packageTape.links,head)
  const clip=lost?between(spring.clone().setPosition(origin(hanging)),hanging,failed):spring
  f.draw('seqClip',clip)
  const thumb=child(pin,-.086,-.012,-.094)
  looped(f,pullLine,pullNode,pull)
  f.draw('seqLoop',pull)
  if(pilot){
    const early=hold(u,.042,.616,1.245,1.774)
    // The boom has no motor: "the boom slid back in with no problem" (1969 debrief). Once the
    // pin is out he takes it up and back himself, by the loop, or by the pin he has pushed.
    const onLink=pse?hold(u,1.195,1.941,3.74,4.16):hold(u,1.195,1.941,2.579,3.173)
    const press=pse?0:hold(u,2.756,3.422,5.64,6.06)
    grasp(pilot,true,ring,[0,0,0],handle(),early,.0104)
    grasp(pilot,true,pull,[0,0,0],handle(),onLink,.0104)
    grasp(pilot,true,thumb,[0,0,0],pinAxis(),press,.011)
    if(press)pilot.pose.gripRight=.563-.246*manual
    if(early||onLink||press)pilot.pose.neckPitch=.107
  }
  // Where he works the two loops. The camera looks here: the loops themselves drop when he lets go.
  const work={ring:origin(drawn),pull:origin(taken)}
  return {hook,clip,pin,pull,ring,thumb,carriage,motion,work}
}

function staged(bay:Matrix4,pse:boolean){
  const centre=pos(bay,pse?-.576:.576,0,4.291)
  return restPose(pse?'pse':'laser',centre.x,centre.z,-Math.PI*.75)
}
// Positive part with a 32 mm transition. Ease a loaded glove away
// from a predicted contact before the edge of a boot or a ridge.
function approachStop(d:number){
  return d<-.016?0:d>.016?d:(d+.016)**2/.064
}

function carry(pilot:Actor,pse:boolean,load:number,drop=0){
  const k=pse?1:-1,pose=pilot.pose
  pose.carrying=Math.max(pose.carrying??0,load)
  if(pse){
    pose.axisWeightLeft=72
    pose.signedLeft=true
  }else{
    pose.axisWeightRight=56
    pose.signedRight=true
  }
  // The stowed centre is approximately 415 mm below the top grip.
  // Tilt and lag around that grip. Each bar drives its own glove target.
  // AS11-40-5942: a case in each hand, arms out from the sides, elbows low.
  const grip=child(pilot.frame,k*.567,carryHeight-drop,.09,-half,-k*(half+.115))
  const mass=(pse?seismicWeight:retroWeight)/MOON_G
  // The swing is damped to .76. The hand itself goes all the way with the shoulder.
  const pack=withBody(pilot,toolGrip(pilot,grip,k,{mass,length:.84,offset:-.415},swingShare),k,1-swingShare)
    .multiply(M(0,-.146,-.415))
  // The inner face of the hanging baseplate is local Y = 0. Project
  // the swept boot extents onto that plane, including toe-out as the
  // pilot steps around the reflector with one hand still supporting PSE.
  const tread=pose.treads?.[+pse]
  if(tread){
    const q=pack.clone().invert().multiply(tread).elements
    const sole=q[13]+.108*Math.abs(q[1])+.227*Math.max(0,q[5])+Math.max(-.121*q[9],.216*q[9])
    const out=approachStop(sole+.023)
    if(out)pack.multiply(M(0,out,0))
  }
  // Protect the bottom edge while the case is in the air. The final
  // set-down blends this support height into the ground contact plane.
  const v=V()
  let gap=Infinity
  for(const [x,y,z,r] of edges[+pse]){
    v.set(x,y,z).applyMatrix4(pack)
    gap=Math.min(gap,v.y-ground(v.x,v.z)-r)
  }
  pack.elements[13]+=approachStop(.033-gap)
  return pack
}
function heldLoad(pilot:Actor,pallet:Matrix4,right:boolean,x:number,w:number){
  if(!w)return
  grasp(pilot,right,pallet,[x,.146,.415],handle(),w,.018)
  const shaft={a:pos(pallet,-.142,.146,.415),b:pos(pallet,.142,.146,.415),r:.018}
  pilot.pose[right?'shaftRight':'shaftLeft']=shaft
  pilot.pose.axisWeight=10
}
function unpack(pse:boolean,bay:Matrix4,time:number,pilot?:Actor){
  const k=pse?-1:1
  const {clock:t,u,age,shift,pivot,lower}=palletMotion(time,pse)
  const groundFrame=staged(bay,pse)
  const racked=child(bay,k*.378,1.34,2.478+shift)
  const up=groundFrame.clone()
  up.elements[13]+=.315
  let pallet=between(racked,up,pivot,.077)
  pallet=between(pallet,groundFrame,lower)
  if(pilot){
    if(age>-.751&&u<13.697){
      const left=smooth(-.747,-.042,age)*(1-smooth(13.143,13.666,u))
      // Approach above the handle so the glove cuff clears the front rim.
      // Approach the first pull ring from below and outside the rim.
      // A high arc forces the elbow up as the forearm folds back.
      // The opposite hand is planted on the bar by this time.
      const clearance=pse?(age<0?.053:0):.135
      pilot.pose.handArc=age<0||u>13.1?
        {x:!pse&&u>13.1?-.031:-.16,y:pse&&age<0?.247:.28,z:-.071+clearance*smooth(.57,.821,left)}:
        u<10.24&&pse?{x:.061,y:.192,z:-.071}:{x:-.084,y:.135,z:-.071}
      // Withdraw past the hanging loop to the side. Coming straight
      // up under the collar forces an abrupt switch at full elbow bend.
      if(pse&&age>=0&&age<1.195)pilot.pose.handArc={x:.171,y:.067,z:.058}
      if(pse&&age>3.7&&age<4.2)pilot.pose.handArc={x:.123,y:.079,z:.012}
      const poised=smooth(-.744,-.095,age)*(1-smooth(10.344,11.655,u))
      const lean=poised*(1-smooth(9.111,9.741,u))
      const tip=hold(u,10.37,10.965,11.98,12.78)
      const scoop=hold(u,9.49,9.975,10.742,11.156)
      // Bring the right hip under the wider reflector while the left
      // glove steadies its handle. Release to the outside of the rim.
      const cradle=pse?0:hold(u,9.438,10.006,10.561,11.474)
      pilot.pose.shift=-.071*lean-.036*tip+.051*scoop-.04*cradle
      pilot.pose.deckLean=.054*cradle
      pilot.pose.trunkYaw=pse?-.118*tip:-.081*hold(u,9.49,9.94,11.05,11.764)
      const down=hold(u,11.243,13.028,13.154,13.67)
      pilot.pose.reach=.452*hold(u,7.068,7.828,10.61,11.853)+.552*down+.14*poised
      pilot.pose.crouch=.734*down
      pilot.pose.neckPitch=.241+.068*down
      // The pilot kept his left hand on the carrying handle while
      // bringing the other glove around to support the pallet from below.
      // Leave space for that hand by sliding clear of the sill first.
      heldLoad(pilot,pallet,false,-.083,left)
      if(!pse&&u>9.3&&u<10.21){
        ;(pilot.pose.panels??=[]).push(rodPanel(child(pallet,0,.146,.415,0,0,half),.018,.096))
      }
      pilot.pose.signedLeft=true
      pilot.pose.axisWeight=6+18*lean+23*tip+37*scoop
      const support=hold(u,9.48,10.24,13.115,13.558)
      if(support){
        grasp(pilot,true,pallet,[.348,-.077,.36],V(-1,0,0),support,.01)
        pilot.pose.signedRight=true
        pilot.pose.palmRight=pinAxis().transformDirection(pallet)
        pilot.pose.gripRight=.226
      }
      pilot.pose.guards=[{a:pos(pallet,-.23,.115,.27),b:pos(pallet,.23,.115,.27),r:.055,solid:true}]
    }
    const lifting=smooth(26.68,28.037,t)
    if(t>=25.638){
      const bend=hold(t,25.638,26.577,26.67,28.155)
      // The left bar sits furthest from its shoulder. Shift the hips as
      // both knees bend, then level the shoulders as the loads come up.
      // Approach the near edge of the reflector with the fingers raised.
      pilot.pose.handArc={x:.035,y:.307,z:-.035}
      pilot.pose.shift=.06*bend
      pilot.pose.trunkRoll=-.067*bend
      pilot.pose.reach=.716*bend
      pilot.pose.crouch=.892*bend
      pilot.pose.neckPitch=.302*bend
      // Rotate around the gripped handle instead of swinging a load
      // about its centre, which would wrench the wrist sideways.
      const centred=(m:Matrix4)=>child(m,0,.146,.415)
      pallet=between(centred(pallet),centred(carry(pilot,pse,lifting)),lifting,.047)
        .multiply(M(0,-.146,-.415))
      heldLoad(pilot,pallet,!pse,0,smooth(25.817,26.616,t))
    }
  }
  return pallet
}
// The red index line of each Sun compass, turned onto the Sun and Earth.
const facing=(pse:boolean)=>(pse?Math.PI:half)+deployTurn
function groundPallet(s:State,pse:boolean,t:number,actual?:number){
  const q=place(s.descent,pse?seismicSite:reflectorSite)
  const r=fore(pse),turn=facing(pse)
  const tip=actual??(pse?smooth(18.68,20.774,t):smooth(reflectorTip.from,reflectorTip.to,t))
  const aligned=poseAt(q).multiply(Y(turn))
  const {yaw,slope}=pse?{yaw:0,slope:0}:aimError(s,t)
  // A positive error turns it clockwise seen from above, as D suggests.
  const base=aligned.multiply(Y(-yaw)).multiply(X(slope))
  if(pse){
    // Fit a local plane under the array and stay inside the ±5° level limit.
    // Sampled along the axes the deployment was built on, so that the turned
    // package keeps its tilt and the pilot's hands their grips.
    const dx=(ground(q.x+.802,q.z)-ground(q.x-.802,q.z))/1.604
    const dz=(ground(q.x,q.z+.512)-ground(q.x,q.z-.512))/1.024
    const scale=Math.min(1,.084/Math.max(.0001,Math.hypot(dx,dz)))
    // Local right is west and forward is south for an observer at the north edge.
    base.multiply(Z(-Math.atan(dx*scale))).multiply(X(Math.atan(dz*scale)))
  }
  // One short edge stays planted while the load comes down.
  const heel=pos(base,0,0,-r)
  const settle=smooth(.66,1,tip)
  const gap=ground(heel.x,heel.z)-heel.y
  base.elements[13]+=mix(gap,.005+.19*Math.abs(slope),settle)
  const pallet=child(base,0,0,-r,-half*(1-tip)).multiply(M(0,0,r))
  return seat(pallet,pse)
}
function delivery(s:State,pse:boolean,t:number,pilot?:Actor){
  const set=groundPallet(s,pse,t)
  const u=t-(pse?9.75:0)
  if(!pilot||u>=2.216)return set
  const lower=smooth(.365,1.669,u)
  const carryPose=carry(pilot,pse,1-lower,pse?.094*hold(t,.075,1.4,1.68,2.261):0)

  const bend=hold(u,.072,1.396,1.687,2.216)
  pilot.pose.handArc={x:-.006,y:.243,z:-.03}
  const pallet=between(child(carryPose,0,.146,.415),child(set,0,.146,.415),lower,.038)
    .multiply(M(0,-.146,-.415))
  if(bend>0){
    pilot.pose.crouch=.818*bend
    pilot.pose.reach=.519*bend
    pilot.pose.neckPitch=.295*bend
  }
  // Keep the hand over the east end while the knees take the last
  // part of the drop. Nothing here overrides the two-case stride.
  if(pse&&t>9.78){
    const tuck=hold(t,9.78,11.11,11.442,11.966)
    pilot.pose.axisWeightLeft=240
    pilot.pose.shift=.103*tuck
    pilot.pose.trunkYaw=.258*tuck
    pilot.pose.reach=.453*tuck
    pilot.pose.crouch=.404*tuck
    pilot.pose.trunkRoll=.007*tuck
  }
  heldLoad(pilot,pallet,!pse,0,1-smooth(1.674,2.215,u))
  return pallet
}
function rig(s:State,f:Frame,pse:boolean,bay:Matrix4,t:number,u:number,pilot?:Actor,actor?:Actor){
  const c=(pse?pilot:actor)?.control
  const down=c&&hardware()&&u>=15?
    c.bench.keep(pse?'tip seismic':'tip laser',()=>new SetDown(pse,u>=(pse?20.95:18.271),!pse&&u>21.94)):undefined
  const pallet=down?down.attach(facing(pse),q=>groundPallet(s,pse,u,q)).clone():
    t<unloadSeconds?unpack(pse,bay,t,pilot):delivery(s,pse,u,pilot)
  f.draw('seqCarrier',child(pallet,...lug))
  return {pallet,down}
}
// Bearing points include the steel base skids, end frame and lower
// edges of the folded arrays. The deployment footprints lie on unresolved
// sub-metre relief so solve their local ground plane from the same DTM
// as the boots. Each contact is [x, y, z, effective support radius].
function heel(pse:boolean){
  const x=pse?.304:.342, z=pse?-.333:-.3295
  const q=[[0,.023,z,0],[0,pse?.21:.085,z,0]]
  for(const k of [-1,1]){
    q.push([k*x,0,z,0],[k*x,pse?.211:.102,z,0],[k*.293,0,z,0],[k*.304,.035,z,.004])
    if(pse){
      for(const h of [.191,.355,.497])q.push([k*.268,h,-.312,0])
      for(const h of [.025,.077,.133,.174,.213])q.push([k*.303,h,-.333,.002])
    }else{
      q.push([k*.281,.28,-.312,.012],[k*.227,.336,-.312,.012])
    }
  }
  return q
}
function baseRails(pse:boolean){
  const x=pse?.304:.342,z=pse?.3305:.327
  const q=heel(pse)
  for(const k of [-1,1]){
    for(const h of [z,.225,.109,0,-.132,-.245])q.push([x*k,0,h,0])
    for(const t of [0,.13,.25])q.push([k*t,pse?-.0015:.007,z,0])
    if(pse)for(const h of [-1,1]){
      for(const i of [0,.09,.17,.25])q.push([h*i,-.0015,k*.196,0])
    }
  }
  return q
}
const edges=[heel(false),heel(true)]
const feet=[baseRails(false),baseRails(true)]
// Once a pallet is level, reuse its bearing solution until the player
// turns or trims it. The height field is fixed for the selected DTM.
const settled=new Map<boolean,{dtm:boolean,frame:Matrix4,dy:number}[]>()
function seat(pallet:Matrix4,pse:boolean){
  const recent=settled.get(pse)??[],dtm=hasTerrain()
  const cached=recent.find(q=>q.dtm===dtm&&q.frame.equals(pallet))
  if(cached){
    pallet.elements[13]+=cached.dy
    return pallet
  }
  let dy=0
  const v=V()
  for(const [x,y,z,r] of feet[+pse]){
    v.set(x,y,z).applyMatrix4(pallet)
    if(v.y-pallet.elements[13]>.39)continue
    dy=Math.max(dy,ground(v.x,v.z)-v.y+r+.0024)
  }
  if(recent.length===2)recent.shift()
  recent.push({dtm,frame:pallet.clone(),dy})
  settled.set(pse,recent)
  pallet.elements[13]+=dy
  return pallet
}
const parts={
  insulation:{rotation:X(-half),contacts:[[-.0965,-.1715,0,.0098],[.0965,-.1715,0,.0098],[-.0965,.1715,0,.0098],[.0965,.1715,0,.0098],[0,0,0,.0098]]},
  pse:{rotation:X(-half),contacts:[...heel(true),[-.277,.213,-.333,.0015],[.277,.213,-.333,.0015]]},
  laser:{rotation:X(-half),contacts:heel(false)},
  boom:{rotation:Z(half),contacts:[[0,-.179,.028,.033],[0,-.149,0,.018],[0,-.06,0,.018],[0,.095,0,.013],[0,.101,.187,.027],[0,.101,.239,.027],[0,.083,.239,.026],[0,.119,.239,.026],[0,.099,.251,.015]]},
  pin:{rotation:X(half),contacts:[[0,-.079,0,.0055],[.032,0,0,.0055],[-.032,0,0,.0055],[0,.032,0,.0055],[0,-.032,0,.0055]]},
  band:{rotation:M(),contacts:[[-.048,.027,-.269,.009],[.048,.027,-.269,.009],[-.048,.027,.269,.009],[.048,.027,.269,.009],[0,.027,0,.009]]},
  cover:{rotation:M(),contacts:[[-.241,0,-.239,.01],[-.241,0,.239,.01],[.241,0,-.239,.01],[.241,0,.239,.01],[0,0,0,.008]]}
}
// The pin and hockey stick land on their side. Fit a local terrain
// tangent then lift the contact samples clear of the highest irregularity.
const resting=new Map<string,{x:number,z:number,dtm:boolean,pose:Matrix4}>()
function restPose(kind:keyof typeof parts,x:number,z:number,turn:number){
  const key=kind+turn
  const latest=resting.get(key),dtm=hasTerrain()
  if(latest&&latest.x===x&&latest.z===z&&latest.dtm===dtm)return latest.pose
  const {rotation,contacts}=parts[kind]
  const flat=Y(turn).multiply(rotation)
  const samples=contacts.map(([a,b,c,h])=>{
    const p=pos(flat,a,b,c)
    return V(p.x,ground(x+p.x,z+p.z)-p.y+h,p.z)
  })
  // Least-squares contact plane, regularized for the near-collinear
  // support points on a narrow retaining band.
  const mean=samples.reduce((sum,p)=>sum.add(p),V()).multiplyScalar(1/samples.length)
  let xx=1e-5,zz=1e-5,xz=0,xy=0,zy=0
  for(const p of samples){
    const q=p.sub(mean)
    xx+=q.x*q.x;zz+=q.z*q.z;xz+=q.x*q.z
    xy+=q.x*q.y;zy+=q.z*q.y
  }
  const det=xx*zz-xz*xz
  const slope=V((zy*xz-xy*zz)/det,1,(xy*xz-zy*xx)/det).normalize()
  const q=new Quaternion().setFromUnitVectors(basis,slope)
  const pose=M().makeRotationFromQuaternion(q).multiply(flat)
  let y=-Infinity
  for(const [a,b,c,h] of contacts){
    const p=pos(pose,a,b,c)
    y=Math.max(y,ground(x+p.x,z+p.z)-p.y+h)
  }
  pose.setPosition(x,y,z)
  resting.set(key,{x,z,dtm,pose})
  return pose
}
function airTime(speed:number,drop:number){
  return (speed+Math.sqrt(speed*speed+2*MOON_G*Math.max(0,drop)))/MOON_G
}
// Parts thrown during a deployment fly in its turned frame.
function fling(released:Matrix4,t:number,dx:number,dz:number,raise:number,kind:keyof typeof parts,turn:number,spin=1){
  const v=turned(dx,dz)
  return cast(released,t,v.x,v.z,raise,kind,turn+deployTurn,spin)
}
// Once thrown, a boot can kick a part (loose.ts). Its solid is the hull
// of its contact spheres above. The masses are the game's guesses.
const partMass:Partial<Record<keyof typeof parts,number>>={insulation:.1,boom:.4,pin:.02,band:.05,cover:.4},spareMass=.1
const partSpecs=new Map<keyof typeof parts,LooseSpec>()
const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
function partSpec(kind:keyof typeof parts){
  let spec=partSpecs.get(kind)
  if(!spec){
    const hull=parts[kind].contacts.flatMap(([x,y,z,r])=>axes.flatMap(([a,b,c])=>[x+a*r,y+b*r,z+c*r]))
    spec={mass:partMass[kind]??spareMass,hull,friction:.6,restitution:.1,ccd:true}
    partSpecs.set(kind,spec)
  }
  return spec
}
function cast(released:Matrix4,t:number,dx:number,dz:number,raise:number,kind:keyof typeof parts,turn:number,spin=1){
  return loose({key:kind+':'+turn,spec:partSpec(kind),age:t,frame:u=>thrown(released,u,dx,dz,raise,kind,turn,spin)})
}
function thrown(released:Matrix4,t:number,dx:number,dz:number,raise:number,kind:keyof typeof parts,turn:number,spin=1){
  const start=origin(released),x=start.x+dx,z=start.z+dz
  const rest=restPose(kind,x,z,turn),end=origin(rest)
  const flight=airTime(raise,start.y-end.y)
  if(t>=flight)return rest
  const u=clamp(t/flight)
  const p=start.clone().lerp(end,u)
  p.y+=.5*MOON_G*flight*flight*u*(1-u)
  return between(released,rest,u).multiply(X(spin*2*Math.PI*u)).setPosition(p)
}
// A geometry-only preview can evaluate the assembly without an EVA
// skeleton. In flight, both strokes come from loads at the T handle.
function lever(f:Frame|undefined,pallet:Matrix4,pse:boolean,t:number,extension?:number,turn?:number){
  const start=pse?17.463:6.378,tip=pse?18.68:reflectorTip.from,laid=pse?20.774:reflectorTip.to
  const first=extension??smooth(start,start+.911,t)
  const full=smooth(tip-.45,laid-.04,t)
  const tilt=turn===undefined?smooth(tip-.49,tip+.238,t):0
  const twist=pse?half*(1-smooth(18.08,19.38,t)):1.12*(1-(turn??smooth(5.74,6.438,t)))
  const fall=pse||turn!==undefined?0:smooth(20.46,21.56,t)*(Math.atan2(.837,.641)-lowAngle)
  const grip=telescope(pallet,pse,facing(pse),first,turn===undefined?full:0,tilt,twist,fall)
  if(f)drawPost(f,pallet,pse,grip)
  return grip
}
function drawPost(f:Frame,pallet:Matrix4,pse:boolean,grip:Matrix4){
  const socket=socketAt(pallet,pse)
  const a=origin(socket),up=origin(grip).sub(a),length=up.length()
  up.normalize()
  f.draw('sciencePivot',socket)
  // The broad barrel stops below the narrower hand grip. Expose
  // only the length beyond the ferrule of each preceding section.
  const n=pse?3:4,runout=(length-.238)/n
  for(let i=0;i<n;i++){
    const p=a.clone().addScaledVector(up,i*runout)
    span(f,'scienceTube',p,p.clone().addScaledVector(up,runout),.943+.124*(n-i-1))
  }
  f.draw('scienceLever',grip)
}


// Released parts use fixed release frames. Returning to Eagle, restoring
// a checkpoint or rotating the camera must never move them afterwards.
function releasePoint(s:State,pse:boolean,t:number,x:number,y:number,z:number){
  const p=scienceCrew(pse,t)
  const station=poseAt(place(s.descent,p)).multiply(Y(p.heading))
  return child(station,x,y,z,.216,pse?.321:-.256,.386)
}
function flightSince(s:State,t:number,release:number){
  return s.astronaut.survey?deploymentElapsed(t)-deploymentElapsed(release):t-release
}
function releaseBoom(s:State,f:Frame,pallet:Matrix4,pse:boolean,t:number,actor?:Actor){
  const start=pse?16.643:4.557,u=t-start
  const c=actor?.control
  if(c&&hardware()){
    if(u<-.98){
      f.draw('scienceBoom',pse?child(pallet,.025,.406,.401,0,Math.PI):child(pallet,-.061,.312,.317,0,Math.PI))
      f.draw('sciencePin',pse?child(pallet,.247,.097,.397,1.54):child(pallet,.072,.087,.378,1.23))
      return
    }
    const carrier=c.bench.keep(pse?'seismic carrier':'laser carrier',()=>{
      if(u<(pse?1.83:.94))return new Carrier(pse,pallet)
      const at=groundPallet(s,pse,start)
      const seat=(kind:'boom'|'pin',x:number,y:number)=>{
        const p=pos(at,x,y,0)
        return restPose(kind,p.x,p.z,pse?-1.35:1.35)
      }
      return new Carrier(pse,pallet,[seat('boom',-1.64,1.37),seat('pin',1.57,.62)])
    })
    carrier.reach(c,actor,pallet,u)
    f.draw('scienceBoom',carrier.boom.tool.frame)
    f.draw('sciencePin',carrier.pin.tool.frame)
    return
  }
  const root=t<start?pallet:groundPallet(s,pse,start)
  const base=pse?child(root,.025,.406,.401,0,Math.PI):child(root,-.061,.312,.317,0,Math.PI)
  const finger=pse?child(pallet,.247,.097,.397,1.54):child(pallet,.072,.087,.378,1.23)
  const castAt=base.clone().multiply(Z(1.33)).multiply(X(.957)).setPosition(origin(releasePoint(s,pse,start+1.46,-.461,.97,.557)))
  const pulled=base.clone().multiply(Z(.833)).multiply(X(.319)).setPosition(origin(releasePoint(s,pse,start+.54,-.183,1.042,.591)))
  const grip=between(base,pulled,smooth(.119,.798,u),.054)
  const boom=u<1.46?between(grip,castAt,smooth(.799,1.46,u),.129):
    fling(castAt,flightSince(s,t,start+1.46),pse?2.194:-.34,pse?1.222:2.096,.555,'boom',pse?-.513:.513,pse?0:1)
  const pinOut=releasePoint(s,pse,start+.682,.409,1.022,.442)
  const pin=u<.682?between(finger,pinOut,smooth(.014,.682,u)):
    fling(pinOut,flightSince(s,t,start+.682),pse?-1.68:.913,pse?-.053:-2.054,.201,'pin',pse?-.735:.735,pse?0:1)
  f.draw('scienceBoom',boom)
  f.draw('sciencePin',pin)
  if(pse&&actor&&u>-3.41&&u<1.853){
    const load=rodPanel(child(boom,0,-.054,0),.013,.127)
    const handle=rodPanel(child(boom,0,-.076,0),.016,.073)
    const ring=ringPanel(child(pin,0,0,0,0,half),.032,.004)
    const shank=rodPanel(child(pin,0,-.049,0),.004,.029)
    ;(actor.pose.rightPanels??=[]).push(load,handle)
    ;(actor.pose.panels??=[]).push(ring,shank)
  }
  if(actor&&u>-.831&&u<1.923){
    actor.pose.axisWeight=19
    const retained=u<1.46?boom:castAt
    if(!pse||u>-.488)actor.pose.shaftRight={a:pos(retained,0,-.148,0),b:pos(retained,0,-.004,0),r:.016}
    if(!pse||u>-.391)actor.pose.signedRight=true
    const swapBoom=pse?smooth(-.831,-.08,u):smooth(-.83,-.093,u)
    const swapPin=smooth(-.461,-.025,u)
    grasp(actor,true,retained,[0,pse?-.076:-.034,0],V(0,pse?-1:1,0),swapBoom*(1-smooth(1.45,1.762,u)),.016)
    const point=u<.682?pin:pinOut
    grasp(actor,false,point,[0,pse?.063:0,pse?-.019:0],handle(),pse?swapPin*(1-smooth(.661,1.132,u)):hold(u,-.72,-.022,.661,1.132),pse?.004:.012)
    if(pse)for(const [right,w] of [[true,swapBoom],[false,swapPin]] as const)if(w>0&&w<1){
      const mid=4*w*(1-w),hand=right?actor.pose.right!:actor.pose.left!
      hand.addScaledVector(V(0,0,1).transformDirection(pallet),mid*(right?.182:.129))
      hand.addScaledVector(V(0,1,0).transformDirection(pallet),mid*(right?.068:.074))
      actor.pose[right?'gripRight':'gripLeft']=1-.909*mid
    }
    if(pse&&u<-.08&&actor.pose.rightAxis){
      actor.pose.rightAxis=V(-Math.cos(swapBoom*half),-Math.sin(swapBoom*half),0).transformDirection(pallet)
      actor.pose.signedRight=true
    }
    if(pse){
      // Straighten the glove before leaving the carry bar and before
      // letting the hockey stick go. Retain its centre while it clears.
      const clear=hold(u,-.966,-.816,-.66,-.308)
      const letGo=hold(u,1.222,1.444,1.627,1.825)
      if(u>1.291&&u<1.709&&actor.pose.right){
        const weight=hold(u,1.291,1.504,1.536,1.709)
        actor.pose.right.addScaledVector(V(1,0,0).transformDirection(castAt),.016*weight)
        actor.pose.right.addScaledVector(V(0,0,1).transformDirection(castAt),-.015*weight)
      }
      if(clear+letGo>.001)actor.pose.gripRight=(actor.pose.gripRight??1)*(1-.916*(clear+letGo))
      if(u>.406&&u<1.114)actor.pose.gripLeft=(actor.pose.gripLeft??1)*(1-.89*hold(u,.411,.655,.934,1.11))
    }
    if(pse&&u>-.327)actor.pose.shaftLeft={a:pos(point,-.026,.032,0),b:pos(point,.026,.032,0),r:.004}
  }
}
function deployLaser(s:State,f:Frame,pallet:Matrix4,t:number,actor?:Actor,down?:SetDown){
  const {slope}=aimError(s,t)
  const c=actor?.control
  const world=c&&hardware()
  const aim=world&&c&&t>=5.7?c.bench.keep('aiming',()=>new AimingHandle(t>=13.36)):undefined
  aim?.attach(pallet)
  const optics=aim?.panel()??child(pallet,0,.136,.213,laserElevation*smooth(12.018,12.933,t))
  const cap=child(optics,0,.061,-.216)
  const post=world&&c&&t>=5.56?c.bench.keep('alignment',()=>new Alignment(t>=7.55)):undefined
  if(post)post.attach((first,turn)=>lever(undefined,pallet,false,t,first,turn))
  const grip=down&&post?.extended?down.grip():post?post.frame():lever(f,pallet,false,t)
  if(post&&!down)drawPost(f,pallet,false,grip)
  // Keep the outboard trigger depressed through the second stroke
  // of the alignment handle. The tilt handle is independent.
  const press=down?down.trigger:post?post.trigger:hold(t,16.15,16.4,reflectorTip.to,reflectorTip.to+.35)
  const trigger=child(grip,.083,-.031+.008*press,0)
  f.draw('laserTrigger',trigger)
  const crank=aim?.crank()??child(optics,-.206,.051,.144+.2413*smooth(11.511,12.053,t)-.027*smooth(11.024,11.475,t),0,0,smooth(11.024,11.475,t)*Math.PI/4)
  if(!aim)span(f,'scienceTube',pos(optics,-.206,.051,.004),origin(crank),.66)
  const cast=9.634,loopRadius=.038
  let cover=cap,ring:Matrix4,casting:Matrix4|undefined,dust:DustCover|undefined
  if(world&&c){
    // The web lies flat in the bay. The loose end stands proud of the
    // face at the work site. At a late checkpoint initialise discarded
    // parts on the soil. An ongoing run always keeps its actual bodies.
    const raised=.25*smooth(2,3,t)
    ring=child(child(cap,-.088,.026,.21,-half*(1-raised)),0,.099,0)
    if(t>=6.6){
      dust=c.bench.keep('dust',()=>{
        if(t<9.91)return new DustCover(cap,ring)
        const at=pos(groundPallet(s,false,4),-1.51,1.11,.18)
        const rest=restPose('cover',at.x,at.z,-.847+deployTurn)
        return new DustCover(rest,child(child(rest,-.088,.026,.21,-half),0,.099,0),true)
      })
      dust.read(world)
      cover=dust.frame.clone()
    }
  }else{
    // A still or geometry-only preview has no crew rig or solver.
    const release=releasePoint(s,false,cast,-.4,.86,.64).multiply(X(-1.472))
    const lift=releasePoint(s,false,9.013,-.291,.928,.401)
    const tip=between(cap,lift,smooth(7.925,9.013,t),.061)
    cover=t<cast?between(tip,release,smooth(9.013,cast,t),.03):
      fling(release,flightSince(s,t,cast),.448,3.058,.731,'cover',-.847,0)
    const raise=smooth(6.693,7.673,t)*(1-smooth(9.823,10.847,t))
    const hinge=child(cover,-.088,.026,.21,-half*(1-raise))
    ring=child(hinge,0,.099,0,0,-.624*hold(t,6.95,7.711,8.131,8.641))
    casting=child(release,-.088,.125,.21)
  }
  f.draw('reflector',pallet)
  f.draw('laserPanel',optics)
  f.draw('laserBubble',child(pallet,-.305,.197,.073+clamp(slope*-.09,-.021,.021)))
  if(!dust){
    f.draw('laserCover',cover)
    f.draw('laserRing',ring)
    span(f,'seqTape',pos(cover,-.088,.026,.21),pos(ring,0,-loopRadius,0),.63)
  }
  f.draw('laserCrank',crank)
  // With the cover attached all 100 optical inserts are occluded.
  if(!world&&t>7.923){
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      f.draw('laserCube',child(optics,(i-4.5)*.0453,.042,-.216+(j-4.5)*.0453),1,0,false)
    }
  }
  if(down&&actor&&c){
    down.direct(c,actor,t,!!post?.extended&&!!aim?.ready&&!!dust?.lid.free)
    down.after=()=>{
      pallet.copy(down.pallet())
      aim?.attach(pallet)
      grip.copy(post?.extended?down.grip():post!.frame())
      setPart(f,'seqCarrier',child(pallet,...lug))
      setPart(f,'reflector',pallet)
      setPart(f,'laserBubble',child(pallet,-.305,.197,.073+clamp(slope*-.09,-.021,.021)))
      setPart(f,'laserTrigger',triggerAt(grip,down.trigger))
      drawPost(f,pallet,false,grip)
    }
  }else if(actor&&t>2.746&&t<20.461){
    const {pose}=actor
    // On the Sun side (east) the left glove steadies the package by its
    // handle while the right takes the cover off and sets the tilt. On the
    // Earth side (west) the right glove takes the handle, pulls it out and
    // lowers the pallet, and holds it for the alignment: the same work in
    // mirror image, so the sideways terms change sign.
    const {from:walk,to:arrive}=reflectorWalk,{from:tipping,to:down}=reflectorTip
    const east=hold(t,2.746,4.26,walk-.1,walk+.4)
    const west=hold(t,arrive-.4,arrive+.2,18.764,20.461)
    const low=hold(t,3.26,4.38,4.86,5.361)+hold(t,6.814,7.764,7.96,8.792)
    const steady=hold(t,5.591,6.378,walk-.2,walk+.35)
    const held=hold(t,arrive-.2,16.15,19.286,20.136)
    const lifting=hold(t,10.137,10.684,13.243,walk+.1)
    const pull=hold(t,16.15,tipping+.3,down-.1,down+.35)
    const brace=hold(t,down-.6,levelAt-.1,19.251,20.268)
    const step=hold(t,down-.6,levelAt-.1,19.32,20.416)
    pose.reach=.39*(east+west)+.411*low+.245*(steady+held)-.109*brace+.307*lifting+.344*hold(t,5.56,6.249,6.785,7.08)+.18*pull-.338*step
    pose.crouch=.347*(east+west)+.371*low+.061*brace+.143*step-.12*pull
    pose.neckPitch=.299*(east+west)+.079*low+.175*brace
    pose.look=.126*low-.083*steady+.083*held
    pose.trunkYaw=.078*step
    pose.shift=.074*step
    pose.axisWeight=10+160*step
    if(t<5.61||t>7.08&&t<10.12)pose.handArc={x:.011,y:.164,z:.024}
    if(!post&&steady){
      pose.shaftLeft={a:pos(grip,-.112,-.0084,0),b:pos(grip,.112,-.0084,0),r:.0264}
    }
    if(held){
      // Fit the digit tangents around both the T and its moving trigger.
      const bias=-.0084+.0043*press
      pose.shaftRight={a:pos(grip,-.112,bias,0),b:pos(grip,.112,bias,0),r:.018-bias}
    }
    if(!aim&&t>10.08&&t<13.518)pose.shaftRight={a:pos(crank,-.072,0,0),b:pos(crank,.072,0,0),r:.017}
    if(t>6&&t<6.494)pose.gripLeft=.09+.91*smooth(6.268,6.461,t)
    if(t>walk-.3&&t<walk+.4)pose.gripLeft=1-.929*smooth(walk-.3,walk-.1,t)+.522*smooth(walk+.1,walk+.4,t)
    if(t>arrive-.1&&t<16.3)pose.gripRight=.09+.91*smooth(15.95,16.15,t)
    if(t>19.024&&t<19.907)pose.gripRight=1-.929*smooth(19.024,19.286,t)+.522*smooth(19.602,19.907,t)
    if(!aim&&t>10.244&&t<10.916)pose.gripRight=.069+.931*smooth(10.64,10.88,t)
    if(!aim&&t>12.55&&t<13.6)pose.gripRight=1-.94*smooth(12.891,13.024,t)+.533*smooth(13.289,13.6,t)
    if((t>19.286&&t<20.136)||(t>10.154&&t<10.688)||(t>12.957&&t<13.562))
      pose.handArc={x:.103,y:.112,z:-.132}
    if(t>walk-.2&&t<walk+.35)pose.handArc={x:.103,y:.112,z:-.132}
    if(t>3.422&&t<5.106){
      const u=1-smooth(4.574,5.105,t)
      pose.handArc={x:.011-.033*u,y:.164+.062*u,z:.024-.141*u}
    }
    if(t>5.528&&t<6.378){
      // Guide the last finger off the pin before opening the hand
      // around the alignment handle. The two reaches overlap.
      const w=smooth(5.528,5.772,t)
      pose.handArc={x:.011+.092*w,y:.164-.052*w,z:.024-.156*w}
    }
    if(!world&&t>7.514&&t<7.938){
      pose.handArc={x:.028,y:.096,z:-.051}
      pose.gripRight=.589-.49*smooth(7.514,7.787,t)+.901*smooth(7.897,7.938,t)
    }
    if(!world&&t>9.2&&t<10.12){
      // After the toss the free glove drops straight back to the side.
      // Lifting it on a high backward arc swung the elbow up behind the
      // shoulder, 19 cm above it.
      pose.handArc=undefined
      pose.gripRight=1-.94*smooth(9.373,9.574,t)+.533*smooth(9.877,10.113,t)
    }
    const onHandle=!post&&t>5.23&&t<walk+.5?(pose.panels??=[]):t>arrive-.6&&t<20.42?(pose.rightPanels??=[]):undefined
    if(onHandle){
      const T=rodPanel(child(grip,0,0,0,0,0,half),.016,.112)
      const wrap=rodPanel(child(grip,0,0,0,0,0,half),.018,.089)
      const shank=rodPanel(child(grip,0,-.132,0),.013,.132)
      const collar=rodPanel(child(grip,0,-.022,0),.018,.021)
      const release=rodPanel(child(trigger,0,0,0,0,0,half),.0038,.021)
      onHandle.push(T,wrap,shank,collar,release)
    }
    if(!aim&&t>7.192&&t<13.526){
      const T=rodPanel(child(crank,0,0,0,0,0,half),.017,.072)
      const stem=rodPanel(child(crank,0,0,-.0455,half),.011,.0455)
      const slider=panel(child(crank,0,0,-.035),.0105,.0145,.0115)
      const edge=panel(child(optics,0,0,-.216),.24,.042,.24)
      ;(pose.rightPanels??=[]).push(T,stem,slider,edge)
      // Once thrown, the cover and its ring fly on without the glove: it
      // opens about the ring as it was at the release, not the tumbling one.
      if(!world&&t<cast){
        const pull=ringPanel(child(ring,0,0,0,half,0,half),loopRadius,.005,.051)
        pose.rightPanels.push(pull,panel(cover,.2415,.0095,.239))
      }
      const inHand=t<cast?ring:casting
      if(inHand&&!world&&t<10.019)pose.shaftRight={a:pos(inHand,-.051,loopRadius,0),b:pos(inHand,.051,loopRadius,0),r:.005}
    }
    if(post&&c)post.reach(c,actor,pallet,t,!!c.bench.get<Carrier>('laser carrier')?.boom.tool.free)
    else grasp(actor,false,grip,[.083,0,0],handle(),steady,.018)
    grasp(actor,true,grip,[.083,0,0],handle(),held,.018)
    if(dust&&c)dust.reach(c,actor,optics,t,!!post?.extended)
    else if(casting)grasp(actor,true,t<cast?ring:casting,[0,loopRadius,0],handle(),hold(t,7.521,7.934,9.54,10.092),.005)
    if(aim&&c)aim.direct(c,actor,t,!!dust?.lid.free)
    else grasp(actor,true,crank,[-.072,0,0],handle(),hold(t,10.154,10.688,12.957,13.562),.017)
  }
  releaseBoom(s,f,pallet,false,t,actor)
  return {panel:optics,grip,cover,crank,dust,ring,t,aim,post}
}
type Science=ReturnType<typeof instruments>
export function instrumentWork(bench:Bench,f:Frame,science:Science,hands:Hands,space:HandSpace){
  if(!science||!hardware())return
  const control={bench,space,hands}
  bench.get<SetDown>('tip laser')?.solve(control)
  bench.get<SetDown>('tip seismic')?.solve(control)
  bench.get<Retainers>('retainers')?.solve(control,f)
  bench.get<Carrier>('laser carrier')?.solve(control,f)
  bench.get<Carrier>('seismic carrier')?.solve(control,f)
  const {aim,dust,panel,cover,ring,t,crank,grip,post}=science
  if(post&&!science.down){
    post.solve(control)
    grip.copy(post.frame())
    setPart(f,'scienceLever',grip)
    if(t<15)setPart(f,'laserTrigger',triggerAt(grip,post.trigger))
  }
  if(aim){
    aim.solve(control,t)
    panel.copy(aim.panel())
    crank.copy(aim.crank())
    setPart(f,'laserPanel',panel)
    setPart(f,'laserCrank',crank)
    span(f,'scienceTube',pos(panel,-.206,.051,.004),origin(crank),.66)
  }
  if(!dust)return
  dust.solve(control,panel,ring,t)
  hardware()!.afterStep(world=>{
    dust.read(world)
    cover.copy(dust.frame)
    f.draw('laserCover',cover)
    f.draw('laserRing',dust.ring.frame)
    const web=hang('cover web',dust.seat,dust.end,webLength,coverWeb)
    ribbon(f,'seqTape',web,handle().transformDirection(dust.ring.frame),V(.63,1,.63))
    if(origin(cover).distanceToSquared(pos(panel,0,.061,-.216))>.000001){
      for(let i=0;i<10;i++)for(let j=0;j<10;j++){
        f.draw('laserCube',child(panel,(i-4.5)*.0453,.042,-.216+(j-4.5)*.0453),1,0,false)
      }
    }
  })
}
function restraint(s:State,f:Frame,pallet:Matrix4,k:number,t:number,pilot?:Actor){
  const u=t-(k<0?14.212:15.473)
  const originFrame=child(pallet,k*.248,.494,.015)
  const anchor=u<.706?pallet:groundPallet(s,true,t-u+.706)
  // Lifted clear and out to the side, but kept low and in front of the
  // glove's own shoulder: pulled out at shoulder height and close to
  // the body (k*.558,.566,.287) it raised the elbow 20 cm above it.
  const release=child(anchor,k*.4,.5,.15,
    .766,k*.073,-k*.135)
  const pull=smooth(.097,.706,u)
  const band=u<.706?between(originFrame,release,pull,.053):
    fling(release,flightSince(s,t,t-u+.706),k<0?.742:-1.518,k<0?.816:.106,.335,'band',1.252*k,0)
  // Clear the folded array before lifting and rolling the bracket.
  // The package stands on its end, so local +Z is vertical.
  if(u<.706){
    band.multiply(Z(-k*.123*Math.sin(pull*Math.PI)))
    band.setPosition(origin(band).addScaledVector(V(0,1,0).transformDirection(pallet),.064*4*pull*(1-pull)))
  }
  f.draw('seismoStrap',band)
  if(pilot){
    const side=k<0
    const height=.122,z=.337,r=.005
    // The left hand steadies the centre bar during the right-hand
    // release. Its approach already passes the opposite wire loop.
    if(u>(side?-.65:-2.118)&&u<1.06){
      const target=side?(pilot.pose.rightPanels??=[]):(pilot.pose.panels??=[])
      target.push(panel(child(band,0,.036,0),.0145,.017,.2875),panel(child(band,0,.024,.269),.048,.005,.0145),
        rodPanel(child(band,0,height,z,0,0,half),r,.096))
      for(const sign of [-1,1]){
        const stay=child(band,sign*.096,.088,.2635,Math.atan2(.147,.068))
        target.push(rodPanel(stay,.0036,Math.hypot(.147,.068)/2))
      }
      if(u>.63)pilot.pose[side?'gripRight':'gripLeft']=1-.927*smooth(.629,.759,u)
    }
    const swapRight=smooth(14.918,15.511,t),swapLeft=smooth(14.807,15.534,t)
    const bandGrip=side?smooth(-.613,.061,u)*(1-swapRight):swapLeft*(1-smooth(16.182,16.618,t))
    const support=side?smooth(-.632,.021,u)*(1-swapLeft):swapRight*(1-smooth(15.812,16.563,t))
    const grip=u<.706?band:release
    grasp(pilot,side,grip,[0,height,z],handle(),bandGrip,r)
    if(bandGrip>.474)pilot.pose[side?'shaftRight':'shaftLeft']={
      a:pos(grip,-.096,height,z),b:pos(grip,.096,height,z),r
    }
    const x=side?.053:-.03
    if(side||support>.473)heldLoad(pilot,pallet,!side,x,support)
    else grasp(pilot,!side,pallet,[x,.146,.415],handle(),support,.018)
    if(!side){
      const pose=pilot.pose
      const over=V(0,1,0).transformDirection(pallet),toward=V(0,0,1).transformDirection(pallet)
      for(const [right,u] of [[false,swapLeft],[true,swapRight]] as const)if(u>0&&u<1){
        const mid=4*u*(1-u),hand=right?pose.right!:pose.left!
        hand.addScaledVector(over,(right?-.041:-.151)*mid)
        hand.addScaledVector(toward,(right?.055:.235)*mid)
        pose[right?'gripRight':'gripLeft']=1-.907*mid
      }
    }
  }
}
const segments=[-1,1]
function seismicPanels(f:Frame,pallet:Matrix4,k:number,q:number,age:number,leaves?:Matrix4[]){
  // Two hinge axes allow the outer panels to stack on opposite sides of
  // the centre section. Give the linkage room to extend before they swing.
  const spanOut=smooth(0,.61,q)
  // Small damped recoil about the deployed stops. The release latches
  // hold both heavy wings against the pallet until the spring acts.
  const kick=age>0?.023*Math.exp(-4.3*age)*Math.sin(18.2*age):0
  // Keep both hinge axes upright until the end segments have swept
  // past their lowest position. Tilting first would put the inboard
  // wing tip a quarter metre under the soil during the unfolding arc.
  const settle=smooth(.775,.999,q)
  const angle=half/3*settle+kick
  const h=.347-.14*settle+.41*kick
  const x=mix(.258,.814,spanOut)
  const centre=child(pallet,k*x,h,0,0,0,k*angle).multiply(Y(k>0?0:Math.PI))
  leaves?.push(centre)
  f.draw('solarWing',centre)
  for(const side of segments){
    const hinge=child(centre,.012*side,0,.3155*side)
    const phi=(1-smooth(.264,.982,q))*Math.PI+kick*side*2.6
    const fold=hinge.multiply(Y(phi)).multiply(M(-.012*side,0,.3155*side))
    leaves?.push(fold)
    f.draw('solarWing',fold)
  }
  for(const end of segments){
    const start=pos(pallet,.224*k,.246,.184*end)
    const knee=pos(centre,-.103*spanOut,.098,.185*k*end)
    const low=pos(centre,-.018,-.096,.185*k*end)
    span(f,'seismoLink',start,knee)
    span(f,'seismoLink',knee,low)
    span(f,'seismoLink',start,low)
  }
}
function deploySeismic(s:State,f:Frame,pallet:Matrix4,t:number,pilot?:Actor,down?:SetDown){
  const grip=down?.grip()??lever(f,pallet,true,t)
  const c=pilot?.control
  let rails:Retainers|undefined
  if(c&&hardware()){
    if(t<13.23){
      for(const k of segments)f.draw('seismoStrap',child(pallet,k*.248,.494,.015))
    }else{
      rails=c.bench.keep('retainers',()=>new Retainers(pallet,t,k=>{
        const at=pos(groundPallet(s,true,14),k*1.47,.714,.12)
        return restPose('band',at.x,at.z,1.252*k+deployTurn)
      }))
      rails.leaves.length=0
    }
  }else{
    restraint(s,f,pallet,-1,t,pilot)
    restraint(s,f,pallet,1,t,pilot)
  }
  const antenna=M()
  const cable=()=>{
    const lock=pos(grip,.094,0,0)
    const up=hold(t,24.734,25.36,25.566,26.22)
    // Keep the short release loop captive at the far side of the
    // crossbar. It pays out as the handle reaches its working length.
    const side=V(1,0,0).transformDirection(grip)
    const payout=smooth(18.717,21.221,t)
    // Until he takes it, and once he lets go, what has paid out hangs from the handle.
    const sheave=pos(pallet,-.177,.333,.116)
    const lifted=pos(grip,.265,.122,.016),more=loopOut*payout
    const direct=sheave.distanceTo(lock),length=direct+more
    const share=clamp((direct+more/2)/length)
    const knot=along(droop(sheave,lock,length,stationTape),share).lerp(lifted,up*payout)
    const tapA=knot.clone().addScaledVector(side,-.051*payout)
    const tapB=knot.clone().addScaledVector(side,.051*payout)
    // The antenna line runs round the sensor to the foot of the
    // lever. Routing it straight to the hand crosses the gnomon.
    return {side,knot,tapA,tapB,lock,sheave,length,share,payout}
  }
  const draw=()=>{
    f.draw('seismic',pallet)
    // The convex BB cup described at 111:04:48 cannot give a reliable
    // level. Roll the bead around the outer lip as the pallet tips.
    const {mast:rise,right,left}=seismicDeployment(t)
    const rolling=smooth(20.328,22.964,t)
    const shake=hold(t,21.713,22.842,23.147,24.053)
    const az=-Math.PI+.98*half*rolling+.383*shake*Math.sin(9.31*t)
    f.draw('seismoBall',child(pallet,.0127*Math.sin(az),.5074,.031+.0127*Math.cos(az)))
    antenna.copy(child(pallet,.164,.284,.244)).multiply(Z(.425*rise)).multiply(X(-half*(1-rise)))
    f.draw('seismoAntenna',antenna)
    // AS11-40-5947 shows just one array down. The second wing finally
    // came free when the pilot worked the upper edge of the support.
    seismicPanels(f,pallet,-1,rails&&!rails.unlocked(-1)?0:right,t-27.137,rails?.leaves)
    seismicPanels(f,pallet,1,rails&&!rails.unlocked(1)?0:left,t-30.731,rails?.leaves)
    for(const k of segments)span(f,'scienceTube',pos(pallet,k*.221,.212,-.271),pos(pallet,k*.221,.477,-.271),.51)
    const latch=child(pallet,.221,.477,-.271,0,0,-1.259*smooth(28.4,28.766,t))
    f.draw('seismoCatch',latch)
    f.draw('seismoCatch',child(pallet,-.221,.477,-.271,0,Math.PI,-1.259*smooth(24.97,25.251,t)))
    const {knot,lock,sheave,length,share,payout}=cable()
    const hinge=pos(pallet,.164,.287,.242)
    const guide=pos(pallet,-.162,.243,.181)
    span(f,'seqTape',hinge,guide,.4)
    span(f,'seqTape',guide,sheave,.4)
    const held=t>loopTaken&&t<loopFreed
    if(!payout)span(f,'seqTape',sheave,lock,.4)
    else ribbon(f,'seqTape',hang('station line',sheave,lock,length,stationTape,held?{share,where:knot}:undefined,
      t>=loopFreed?{since:t-loopFreed,b:lock,hold:{share,where:knot}}:undefined),
      handle().transformDirection(grip),V(.4,1,.4))
  }
  if(down&&pilot&&c){
    const carrier=c.bench.get<Carrier>('seismic carrier')
    down.direct(c,pilot,t,!!carrier?.boom.tool.free&&!!rails?.unlocked(1)&&!!rails?.unlocked(-1))
    down.after=()=>{
      pallet.copy(down.pallet())
      grip.copy(down.grip())
      setPart(f,'seqCarrier',child(pallet,...lug),1)
      drawPost(f,pallet,true,grip)
      draw()
    }
  }else draw()
  if(pilot&&t>13.02&&t<31.91&&(!down||t>23.36)){
    const {side,knot,tapA,tapB}=cable()
    const latch=child(pallet,.221,.477,-.271,0,0,-1.259*smooth(28.4,28.766,t))
    const work=hold(t,13.024,13.883,25.317,26.322)
    const low=hold(t,13.162,14.326,16.663,17.274)
    const level=hold(t,19.322,20.496,24.731,25.18)
    const fix=hold(t,27.126,28.287,28.782,29.764)
    const {pose}=pilot
    pose.reach=.483*work+.496*low+.147*level+1.249*fix+.236*hold(t,17.939,18.346,18.564,18.974)
    pose.crouch=.386*work+.185*low+.733*fix
    pose.neckPitch=.245*work+.083*level+.327*fix
    pose.look=-.133*work+.326*fix
    if(t<17.2){
      // Go above the red wire before grasping the centre pad.
      const avoid=hold(t,13.024,13.536,13.882,14.214)
      pose.handArc={x:.003,y:.211+.034*avoid,z:.018-.068*avoid}
    }
    // One glove pulls the end of the T, the other steadies the stem.
    // Offset their grips vertically so both wrists can stay in line.
    const stem=hold(t,18.052,18.955,21.264,23.26)
    pose.trunkYaw=-.229*stem
    pose.shift=.066*stem
    pose.reach+=.08*stem
    pose.crouch+=.055*stem
    const brace=hold(t,19.35,20.782,24.647,25.349)
    pose.reach+=.225*brace
    pose.crouch+=.15*brace
    pose.axisWeight=7.3+8*hold(t,16.17,16.53,18.074,18.46)+9*hold(t,18.214,18.717,25.49,26.36)
    if(t<16.332)pose.axisWeight=48
    // Let the support glove sit slightly across the wide pad, then
    // square the wrist as the fingers open for the second bail.
    if(t<14.918)pose.axisWeightLeft=23+25*smooth(14.83,14.918,t)
    if(t>14.731&&t<15.232&&pose.right){
      const force=hold(t,14.731,14.963,14.991,15.232)
      pose.right.addScaledVector(V(0,1,0).transformDirection(pallet),-.042*force)
      pose.right.addScaledVector(V(0,0,1).transformDirection(pallet),.036*force)
    }
    if(t>15.669&&t<15.821)pose.gripRight=1-.916*smooth(15.669,15.826,t)
    // Enter the pull ring with open fingers, then close before the
    // retaining pin begins its stroke at 16.657 s.
    if(t>16.398&&t<16.65)pose.gripLeft=(pose.gripLeft??1)*(1-.91*hold(t,16.398,16.487,16.579,16.65))
    if(t>17.625&&t<18.482)pose.gripLeft=mix(pose.gripLeft??.593,.07+.93*smooth(18.281,18.475,t),smooth(17.625,17.842,t))
    if(t>18.224&&t<18.718)pose.gripRight=(pose.gripRight??1)*(1-hold(t,18.224,18.33,18.517,18.718))
    // Let the fingers uncurl before each bracket departs. The free
    // glove stays open until it seats on the next piece of hardware.
    for(const [right,releaseAt] of [[true,14.918],[false,16.179]] as const){
      const u=t-releaseAt
      if(u>-.25&&u<.46){
        const f=right?'gripRight':'gripLeft'
        pose[f]=(pose[f]??1)*(1-.922*hold(u,-.158,-.022,.119,.412))
      }
    }
    if(t>17.856&&t<26.33){
      const lever=rodPanel(child(grip,0,-.132,0),.013,.132)
      const collar=rodPanel(child(grip,0,-.022,0),.018,.021)
      const tube=rodPanel(child(grip,0,-.263,0),.018,.025)
      const T=rodPanel(child(grip,0,0,0,0,0,half),.016,.112)
      const wrap=rodPanel(child(grip,0,0,0,0,0,half),.018,.089)
      ;(pose.rightPanels??=[]).push(T,wrap,lever,collar,tube)
      ;(pose.panels??=[]).push(T,wrap,lever,collar,tube)
    }
    if(t>15.62&&t<17.88){
      const cross=rodPanel(child(grip,0,0,0,0,0,half),.018,.112)
      ;(pose.rightPanels??=[]).push(cross)
    }
    if(t<18.768){
      const guard=[panel(child(pallet,0,.118,0),.287,.095,.322),
        rodPanel(child(pallet,0,.146,.415,0,0,half),.018,.142)]
      for(const sign of segments)guard.push(rodPanel(child(pallet,.13*sign,.146,.371,half),.013,.044))
      ;(pose.rightPanels??=[]).push(...guard)
      ;(pose.panels??=[]).push(...guard)
    }
    if(t>=17.2&&t<18.695)pose.handArc={x:-.013,y:.235,z:.043}
    if(t>18.22&&t<21.24)pose.axisWeight=30
    // Extend the reaching hand before following the T around its
    // quarter turn. Let both knees recover as the sensor comes level.
    const turn=hold(t,18.216,18.778,21.73,23.4)
    const lowered=smooth(19.63,20.53,t)
    pose.shift+=(.122+.056*lowered)*turn
    pose.trunkRoll=.032*turn
    pose.reach+=(.112+.348*lowered)*turn
    pose.crouch-=(.177+.036*lowered)*turn
    pose.axisWeight+=37*hold(t,18.244,18.672,21.73,23.4)
    if(t>18.18&&t<25.314)pose.shaftRight={a:pos(grip,-.112,0,0),b:pos(grip,.112,0,0),r:.018}
    if(t>17.674&&t<22.249)pose.signedLeft=true
    if(t>17.752&&t<22.217)pose.shaftLeft={a:pos(grip,0,-.264,0),b:pos(grip,0,-.018,0),r:.013}
    if(t>21.031&&t<22.362){
      pose.handArc={x:.196,y:.067,z:-.085}
      pose.gripLeft=1-.954*smooth(21.043,21.286,t)+.547*smooth(21.86,22.216,t)
    }
    grasp(pilot,true,grip,[-.094,0,0],handle(),hold(t,18.168,18.682,24.92,25.314),.018)
    grasp(pilot,false,grip,[0,-.156,0],pinAxis(),hold(t,17.752,18.414,21.264,22.217),.013)
    if(t>23.28&&t<26.64)pose.shaftLeft={a:tapA,b:tapB,r:.005}
    grasp(pilot,false,poseAt(knot),[0,0,0],side,hold(t,23.603,24.646,25.492,26.31),.005)
    grasp(pilot,false,latch,[0,.018,0],aft(),hold(t,27.676,28.394,28.755,29.239))
  }
  if(rails&&pilot&&c)rails.reach(c,f,pilot,pallet,t)
  releaseBoom(s,f,pallet,true,t,pilot)
  return {grip,antenna}
}
export function instruments(s:State,f:Frame,actor?:Actor,pilot?:Actor){
  if(s.phase!=='landed'&&s.phase!=='eva'&&s.phase!=='return'&&s.phase!=='rise')return
  const bay=basePoint(s)
  const t=phase(s,job.fetch),u=phase(s,job.reflector)
  const load=t>0&&t<unloadSeconds
  const hand=load?pilot:undefined
  const {end:tape,strip}=bayTapes(s,f,bay,t,hand)
  // Omit sealed interiors from the GPU until the bay job begins.
  if(!t&&s.astronaut.work!==job.fetch)return
  const freight=suspension(f,bay,false,t,hand)
  const seism=suspension(f,bay,true,t,hand)
  const {pallet,down}=rig(s,f,false,bay,t,u,pilot,actor)
  const optical=deployLaser(s,f,pallet,u,actor,down)
  if(pilot&&actor?.control)pilot.control=actor.control
  return {bay,tape,strip,freight,seism,pallet,down,...optical}
}
export function seismicStation(s:State,f:Frame,pilot?:Actor){
  const t=phase(s,job.fetch)
  if(!t&&s.astronaut.work!==job.fetch)return
  if(s.phase!=='landed'&&s.phase!=='eva'&&s.phase!=='return'&&s.phase!=='rise')return
  const bay=basePoint(s),u=phase(s,job.reflector)
  const {pallet,down}=rig(s,f,true,bay,t,u,pilot)
  return deploySeismic(s,f,pallet,u,pilot,down)
}
