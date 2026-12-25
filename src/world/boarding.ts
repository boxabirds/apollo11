import {climbTime,jumpTime,exitCrawl,launchRung,upClock,pilotStep} from '../flight/ladder.ts'
import {bailFrame,catchX,barHeight} from './srcBail.ts'
import {bootContact} from '../flight/bootContact.ts'
import {deckSupport} from './armature.ts'
import {liftAt,secondLift,lockFilm,recoverFilm,magazineOff} from '../flight/closeout.ts'
import access from '../data/egress.json' with {type:'json'}
import {composeView,type Tracking} from './firstCamera.ts'
import {Matrix4,Quaternion,type Vector3} from 'three'
import {M,V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {job,boardSite,buddyReturn,ladderTime,padApproach,pilotPorch,pilotInside,crawlTime,secondExit,secondLanding,sealedAt} from '../flight/fieldwork.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {body as B,footWidth} from '../flight/locomotion.ts'
import {surfaceFrame,hatchFrames,padContact,type HatchPose} from './lander.ts'
import type {Pose} from './body.ts'
import type {Actor} from './fieldKit.ts'
import {hang,ribbon,type SlackSpec} from './slack.ts'
import {pulley,runsDown} from './tether.ts'

// ALSJ 109:41:28 and 111:27:23–111:39:13. The pilot eases the door
// partway shut after egress, leaving it unlatched. On return the pilot
// enters first and receives the sample load before the commander enters.
const open=1.847,ajar=.204,released=Math.PI/2
const orient=(s:State)=>surfaceFrame(s.descent.x,s.descent.floor,s.descent.z)
const point=(frame:Matrix4,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(frame)
const half=Math.PI/2
const endOfCrawl=exitCrawl
// The authored contact curves are in this parameter interval. Keep
// all the body, foot and grip keys synchronized at any crawl tempo.
const pathTime=7.64

export function ingressHatch(s:State):HatchPose{
  const a=s.astronaut
  if(a.done>=job.board)return {angle:0,latch:0}
  const t=a.work===job.board&&!a.staging?a.workAt:0
  const e=a.pilotAt<0?0:s.age-a.pilotAt
  const partial=smooth(endOfCrawl-.3,endOfCrawl+.39,e)*(1-smooth(pilotPorch+.52,pilotPorch+1.46,t))
  const swing=smooth(.24,.94,a.exitTime)*(1-smooth(secondLanding+.57,secondLanding+2.027,t))
  const lock=smooth(.014,.235,a.exitTime)*(1-smooth(secondLanding+2.084,sealedAt,t))
  return {angle:mix(open,ajar,partial)*swing,latch:released*lock}
}

// Shape-preserving, C1 curves in simulation time. Zero slope at a held
// position or direction reversal prevents overshooting the pressure seal.
function track(keys:number[][]){
  const last=keys.length-1
  const slopes=keys.map((p,i)=>p.map((v,j)=>{
    if(!i||i===last)return 0
    const a=keys[i-1],b=keys[i+1]
    const u=(v-a[j])/(p[0]-a[0]),w=(b[j]-v)/(b[0]-p[0])
    return u*w>0?2*u*w/(u+w):0
  }))
  return (t:number)=>{
    let i=0
    while(i<last-1&&t>keys[i+1][0])i++
    const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=clamp((t-a[0])/h)
    return a.slice(1).map((v,j)=>mix(v,b[j+1],u*u*(3-2*u))+
      u*(1-u)*h*((1-u)*slopes[i][j+1]-u*slopes[i+1][j+1]))
  }
}

// Chest height, fore-aft station, thorax and pelvis pitch in the LM frame.
// The chest box projects 331.5 mm and the pack 433 mm. Their common datum
// must stay between 4.0675 and 4.1158 m while they cross the 812.8 mm hatch.
// Sit back on the porch rails before ducking so the antenna clears the rim.
const path=track([
  [0,4.0818,2.8444,.5,.048],
  [.59,4.036,2.892,.529,.11],
  [1.21,3.901,3.241,.984,.448],
  [1.69,4.012,3.486,1.368,.737],
  [2.12,4.091,3.313,1.535,.948],
  [2.49,4.089,3.119,half,1.09],
  [2.91,4.089,2.853,half,1.173],
  [3.42,4.089,2.584,half,1.336],
  [3.81,4.089,2.463,half,1.507],
  [4.39,4.089,2.117,half,half],
  [4.96,4.089,1.764,half,half],
  [5.36,4.122,1.59,1.328,1.234],
  [5.94,4.193,1.415,.871,.686],
  [6.42,4.303,1.141,.481,.357],
  [7.04,4.507,1.08,.239,.121],
  [pathTime,4.58,1.044,.121,.063]
])
// Ankle targets. The two knees cross in sequence. Boot pitch follows the
// roll off the toe while the thigh and shin lengths stay fixed.
const steps=track([
  [0,3.381,access.porchFoot,0],
  [2.65,3.381,access.porchFoot,0],
  [2.93,3.474,2.784,.456],
  [3.26,3.773,2.987,1.083],
  [3.54,3.99,3.162,1.362],
  [3.82,4.052,3.167,1.441],
  [4.19,4.068,2.938,1.489],
  [4.71,4.053,2.651,1.518],
  [5.19,4.057,2.368,1.392],
  [5.63,4.028,2.146,1.125],
  [6.06,3.959,1.927,.701],
  [6.6,3.849,1.478,.022],
  [7.169,3.938,1.239,.133],
  [pathTime,3.848,1.151,0]
])
// Pull alternately on the side rails, threshold and cabin floor.
const reach=track([
  [0,4.32,2.312,.49],
  [.69,4.32,2.312,.49],
  [1.24,4.022,2.312,.49],
  [1.693,3.872,2.393,.452],
  [2.119,3.843,2.384,.332],
  [2.318,3.894,2.321,.271],
  [2.462,3.877,2.179,.261],
  [2.95,3.861,1.986,.264],
  [3.17,3.861,1.986,.264],
  [3.631,3.884,1.708,.244],
  [4.052,3.876,1.532,.248],
  [4.473,3.846,1.184,.247],
  [5.044,3.838,.95,.251],
  [5.611,3.915,.767,.241],
  [6.111,4.224,.761,.257]
])
export const blendFrame=(a:Matrix4,b:Matrix4,w:number)=>{
  const q=new Quaternion().setFromRotationMatrix(a).slerp(new Quaternion().setFromRotationMatrix(b),w)
  return M().makeRotationFromQuaternion(q).setPosition(point(a).lerp(point(b),w))
}
function crawl(s:State,clock:number,pilot:boolean,inbound:boolean):Actor{
  const t=clock*pathTime/crawlTime
  const base=orient(s)
  const side=pilot?-1:1
  const [y,z,lean,hip]=path(t)
  const pivot=smooth(5.91,pathTime,t)
  const across=pilot?smooth(5.639,7.338,t):.733*smooth(3.891,5.416,t)+.267*smooth(6.783,7.547,t)
  const haul=inbound&&pilot?s.astronaut.workAt-liftAt(s.astronaut.workAt,s.astronaut.legacyTransfer):0
  // He bows down to the deck with the box, and moves back as it slides past him.
  const stoop=smooth(lowered[0]-stoopLead,lowered[1],haul)*(1-smooth(stowed+.1,stowed+1,haul))
  const follow=smooth(...slid,haul)*(1-smooth(stowed+.1,stowed+1,haul))
  const closing=inbound&&pilot?s.astronaut.workAt-secondLanding:0
  const pull=smooth(.37,1.52,haul)*(1-smooth(stowed,stowed+1.1,haul))
  // He leans out to the box as it comes over the sill, and goes back in front of it.
  const fetch=smooth(3.5,4.35,haul)*(1-smooth(4.45,4.95,haul))
  const seal=smooth(0,.78,closing)*(1-smooth(2.43,3.3,closing))
  const bend=seal*(.81*smooth(.009,.632,closing)+.19*smooth(1.057,1.555,closing))
  const low=pull+bend
  const yaw=Math.PI*(1-pivot)
  const deliver=smooth(1.437,2.061,closing)*seal
  const clear=pilot&&inbound?smooth(secondExit-2,secondExit+3,s.astronaut.workAt):0
  // Lead the left sleeve past the projecting inside edge of the door.
  const clearHinge=.019*smooth(2.69,3.394,t)*(1-smooth(4.33,4.846,t))
  // The first box goes on his own side. He steps out of its way, and back when it is stowed.
  const firstBox=haul>0&&s.astronaut.workAt-haul===pilotInside
  const aside=(early:number)=>firstBox?asideFor*smooth(stepOut-early,stepOut-early+stepTime,haul)*(1-smooth(stepBack-early,stepBack-early+stepTime,haul)):0
  const x=side*(.333*across-.247*pull-.132*deliver)+clearHinge+aside(stepLead/2)
  const pass=pilot?0:.081*smooth(6.29,6.984,t)*(1-smooth(7.136,pathTime,t))
  const station=z-(pilot?.228:.044)*smooth(6.59,7.607,t)+.027*pull+.214*deliver+pass+.24*fetch
  // Leave room above the right rail for the bag. Both feet and
  // the supporting left glove stay on their existing marks.
  const away=pilot||inbound?0:.142*smooth(1.18,.788,t)*smooth(.036,.56,t)
  const chest=child(base,x-away,y-.306*pull+stoopUp*stoop-.256*bend-.019*deliver,station-stoopBack*stoop-stoopAft*follow,lean+.386*pull+stoopLean*stoop+.014*bend+.04*deliver,yaw)
  const anchor=point(chest,0,B.lumbarY,B.lumbarZ)
  const pelvis=child(base,0,0,0,hip+.136*low,yaw).setPosition(anchor).multiply(M(0,-B.lumbarY,-B.lumbarZ))
  const tuck=smooth(1.748,2.703,t)*(1-.277*smooth(5.935,6.859,t))+.239*low
  const brace=smooth(2.364,3.387,t)*(1-smooth(4.552,5.246,t))
  const cycle=2*Math.PI*(t-2.63)/.919
  const knee=smooth(.286,.981,t)*(1-smooth(3.184,3.876,t))
  const frame=child(base,x,mix(3.253,3.72,smooth(2.68,4.17,t)),station-.0744*(1-smooth(0,.87,t)),0,yaw)
  const pose:Pose={step:0,move:0,eva:true,climb:1,look:.078*(1-tuck),neckPitch:.144*tuck+.245*low,
    crawl:{pelvis,chest,tuck,clear,brace,cycle,knee,cabin:base,door:hatchFrames(base,ingressHatch(s)).door,closing:seal},treads:[],freeFoot:[]}
  const turn=child(base,x,0,station,0,yaw)
  for(const k of [-1,1]){
    const offset=.141*k*(1-smooth(3.534,4.136,t))+k*.016*tuck
    const [height,distance,flex]=steps(t+offset)
    const floor=distance>2.266?3.253:3.728
    const ankle=point(base,-k*.149,Math.max(height,floor+.128*Math.cos(flex)+.216*Math.sin(flex)),distance)
    const sole=child(base,0,0,0,flex,Math.PI)
    const transfer=smooth(5.824+.31*k,7.33+.23*k,t)
    // One foot after the other: his left one leads on the way out, his right one on the way back.
    const out=haul<(stepOut+stepBack)/2,gone=aside(k>0===out?stepLead:0),moving=asideFor?4*gone*(asideFor-gone)/asideFor**2:0
    const foot=point(turn,k*.149+gone-aside(stepLead/2),3.849+stepLift*moving,.012-.044*k+.08*pull-.089*seal)
    ankle.lerp(foot,transfer)
    // Raise the toe over the deck while turning to the flight station.
    // Start turning the sole only after it clears the hatch sill.
    const raised=smooth(4.92,5.55,t)*(1-smooth(6.28,6.85,t))
    ankle.y+=.126*Math.sin(transfer*Math.PI)+.081*raised
    pose.freeFoot!.push(smooth(4.87,5.32,t)*(1-smooth(6.71,7.24,t)))
    const orientFoot=blendFrame(sole,turn,transfer)
    const joint=point(pelvis,k*B.hip,0,0)
    const axis=ankle.sub(joint),length=axis.length()
    const radius=clamp(length,.406,B.thigh+B.shin-.002)
    joint.addScaledVector(axis,radius/Math.max(1e-9,length))
    pose.treads!.push(orientFoot.setPosition(joint.addScaledVector(V(0,1,0).transformDirection(orientFoot),-.128)))
    const move=t+k*.153*smooth(.82,1.446,t)
    const [h,d,f]=reach(move)
    const hand=point(base,-k*(f-.003)+x,h+(k<0?.082:-.085)*(1-smooth(.64,1.356,t)),d)
    const axisHand=V(0,1,0).lerp(V(1,0,0),tuck).transformDirection(base)
    hand.addScaledVector(V(0,0,1).transformDirection(base),.044*smooth(.177,.737,t)*(1-smooth(2.438,2.816,t)))
    let latchGrip=1
    if(inbound&&pilot&&k<0&&t<1.36){
      const q=smooth(.046,.409,t)*(1-smooth(.524,1.248,t))
      latchGrip=1-smooth(.009,.131,t)+.164*smooth(.341,.409,t)*(1-smooth(.486,.544,t))+smooth(1.186,1.273,t)
      const latch=hatchFrames(base,ingressHatch(s)).lock
      hand.lerp(point(latch,.269,4.227,2.199),q)
      pose.crawl!.press=q
      pose.palmRight=V(0,0,-1).transformDirection(latch)
      hand.addScaledVector(V(0,0,1).transformDirection(base),mix(.097,.184,smooth(.409,.524,t))*Math.sin(Math.PI*q))
    }
    // Each forearm passes under the chest through the narrow opening.
    // Slide one hand forward, take weight and pull as its mate advances.
    if(brace>0)hand.lerp(deckSupport(k,cycle).contact.applyMatrix4(chest),brace)
    const release=smooth(5.677,6.571,t)
    const rest=k===1?clear*(1-smooth(.277,.883,closing)):0
    hand.lerp(point(chest,k*(.282-.026*rest),.145-.068*rest,.275+.068*rest),release)
    if(seal){
      const {door,lock}=hatchFrames(base,ingressHatch(s))
      if(k<0){
        const push=smooth(.024,.565,closing)*(1-smooth(.639,.984,closing))
        hand.lerp(point(door,.38,4.495,2.184),push)
        hand.addScaledVector(V(-.524,.247,.093).applyMatrix4(base).sub(point(base)),push*(1-push))
      }
      if(k>0)hand.lerp(point(lock,.258,4.223,1.96),deliver)
    }
    const shoulder=point(chest,k*B.shoulder,B.shoulderY,B.shoulderZ)
    const ray=hand.sub(shoulder),len=ray.length()
    hand.copy(shoulder.addScaledVector(ray,clamp(len,.213,.646)/Math.max(1e-9,len)))
    pose[k<0?'right':'left']=hand
    pose[k<0?'rightAxis':'leftAxis']=axisHand
    // Open against the threshold and deck. After crossing the floor
    // ease back into the relaxed pressure-glove shape.
    pose[k<0?'gripRight':'gripLeft']=latchGrip*(1-smooth(2.213,2.454,move))+.593*smooth(5.673,5.932,move)
  }
  return {frame,pose}
}


// The pilot is still inside while the commander backs out. Use the
// same stance he starts from at his own egress. The forward lean and
// return to the station during the bag pass are reconstructed.
// How far he stands aside and lifts a foot, m, and when he comes back, s. Estimates.
const makeWay={side:.24,lift:.04,back:4.2,time:.8,lead:.5} as const
export function atHatch(s:State){
  const p=crawl(s,crawlTime,true,false),base=orient(s)
  const r=p.pose.crawl!,t=s.astronaut.exitTime
  const bend=smooth(5.73,7.72,t)*(1-smooth(8.912,10.994,t))
  const reach=smooth(7.08,8.66,t)*(1-smooth(9.12,10.131,t))
  const chest=child(base,-.188,4.198,1.043+.174*reach,.971)
  const lumbar=point(chest,0,B.lumbarY,B.lumbarZ)
  const pelvis=child(base,0,0,0,.373).setPosition(lumbar).multiply(M(0,-B.lumbarY,-B.lumbarZ))
  const bowed=blendFrame(r.chest,chest,bend),along=bowed.clone().multiply(r.chest.clone().invert())
  // His hands go down with his chest, or he would bow onto them.
  p.pose.left!.applyMatrix4(along);p.pose.right!.applyMatrix4(along)
  r.chest=bowed
  r.pelvis=blendFrame(r.pelvis,pelvis,bend)
  p.pose.right!.lerp(point(base,-.319,3.918,1.782),bend)
  p.pose.neckPitch=.186*bend
  // Until the commander is past he stands a step away from him, and then comes back foot by foot.
  const over=(q:Matrix4|Vector3,gone:number,up=0)=>{
    const by=V(-makeWay.side*gone,makeWay.lift*up).transformDirection(base).multiplyScalar(Math.hypot(makeWay.side*gone,makeWay.lift*up))
    return q instanceof Matrix4?q.copy(M().setPosition(by).multiply(q)):q.add(by)
  }
  const gone=(late:number)=>1-smooth(makeWay.back+late,makeWay.back+late+makeWay.time,t)
  const body=gone(makeWay.lead/2)
  for(const q of [r.chest,r.pelvis,p.frame,p.pose.left!,p.pose.right!])over(q,body)
  p.pose.treads!.forEach((q,i)=>{const g=gone(i?0:makeWay.lead);over(q!,g,4*g*(1-g))})
  return p
}

type Ladder=(s:State,time:number,pilot?:boolean,climbing?:boolean)=>Actor

/** Egress retains the tested first footpad and first step instants. Legs
 * back through first while the door is open, then pick up the same rails
 * and descend the same nine treads as on the return climb. */
export function exitLadder(s:State,t:number,pilot:boolean,descend:Ladder){
  if(t<endOfCrawl){
    const start=pilot?0:.651
    const reverse=clamp((t-start)/(endOfCrawl-start))
    return crawl(s,crawlTime*(1-reverse),pilot,false)
  }
  if(pilot&&t>pilotStep)return approach(s,pilotStep-t,true,orient(s),undefined,true)
  return descend(s,t,pilot)
}

// The pilot sidesteps around the pad rim. The commander approaches
// straight on. Each swing starts at the actual planted sole, even on
// a local slope, and the mate is stationary until contact is secure.
function approach(s:State,t:number,pilot:boolean,base:Matrix4,planted?:Matrix4[],out=false):Actor{
  const d=s.descent,a=s.astronaut
  const site=pilot?buddyReturn:boardSite
  const {shoe}=padContact(base,undefined,d.impact)
  const jump=jumpTime(pilot)
  const takeoff=clamp(t/jump)
  const pre=clamp(1+t/padApproach)
  const yaw=Y(-half)
  const face=base.clone().multiply(Y(Math.PI))
  const departure=smooth(0,.249,pre)
  const rise=(launchRung(pilot)-1)*access.rise
  const feet=[-1,1].map((k,i)=>{
    const start=planted?.[i]??bootContact(s,{x:site.x,z:site.z+k*footWidth,yaw:-half+.075*k,clearance:0},i)
    const pad=shoe.clone().multiply(Y(Math.PI)).setPosition(point(shoe,-k*.173,.163,4.478))
    const rung=point(base,-k*access.foot,access.bottom+rise,access.bottomZ+access.toe-rise*access.railSlope)
    const local=(j:number)=>smooth(.195*j,.195*(j+1)-.004,pre)
    const onPad=pilot?local(i+2):smooth(.39*i,.39*(i+1)-.005,pre)
    const clear=(u:number,a:Matrix4,b:Matrix4,lift:number,sideways=false)=>{
      const bend=Math.sin(Math.PI*u)
      // Lift first when sidestepping. The inside foot passes directly
      // across the rim, in reverse on the way out of the spacecraft.
      const across=sideways?u-.215*bend:u
      const boot=blendFrame(a,b,across)
      const high=sideways?u+.108*bend:u
      boot.elements[13]=mix(a.elements[13],b.elements[13],high)+lift*Math.sin(Math.PI*high)
      return boot.multiply(X(.149*bend*(sideways?2*u-1:1)))
    }
    const px=d.x+4.794,pz=d.z+.544+k*footWidth
    const mid=M(px,ground(px,pz),pz).multiply(yaw)
    const first=pilot?clear(local(i),start,mid,.141):start
    const boot=clear(onPad,first,pad,.184,pilot&&i===0)
    if(takeoff>0){
      const p=point(boot).lerp(rung,takeoff)
      p.y+=.5*MOON_G*jump*jump*takeoff*(1-takeoff)
      return blendFrame(boot,face,takeoff).setPosition(p).multiply(X(.142*Math.sin(Math.PI*takeoff)))
    }
    return boot
  })
  const center=point(feet[0]).lerp(point(feet[1]),.5)
  const onPad=smooth(.418,.798,pre)
  const offset=.175*onPad-.091*takeoff+(pilot?.039:.135)*Math.sin(Math.PI*takeoff)
  center.addScaledVector(V(0,0,1).transformDirection(base),-offset)
  const edge=blendFrame(yaw,face,smooth(0,.81,pre)).setPosition(center)
  const x=d.x+(out?site.x:pilot?a.partnerX:a.x),z=d.z+(out?site.z:pilot?a.partnerZ:a.z)
  const stance=M(x,ground(x,z),z).multiply(Y(out?-half:pilot?a.partnerAngle:a.heading))
  const frame=departure<1?blendFrame(stance,edge,departure):edge
  // ALSJ 111:37:22–111:37:47. Deep flexion, then a simultaneous push
  // with both legs while the hands guide the suit up the main rails.
  // The vertical impulse gives the commander clearance to rung three.
  const thrust=pilot?.189:.164
  const preload=smooth(-.737,-thrust,t)*(1-clamp(1+t/thrust)**2)
  const absorb=smooth(jump-.203,jump-.057,t)
  const crouch=(out?0:pilot?.722:.944)*preload+.379*absorb
  const stride=!out&&departure<1?(pilot?a.partnerFeet:a.feet)??undefined:undefined
  const look=pilot?mix(.13*Math.sin(.61*s.age),.078,departure):.078*departure
  const phase=pilot?2.61*(1-departure):0
  const pose:Pose={eva:true,rail:true,move:0,step:pilot?a.partnerStep:a.step,treads:feet,crouch,
    climb:.733*onPad+.267*takeoff,look,stride,departure:out||stride?departure:1,phase}
  for(const k of [-1,1]){
    const grip=smooth(.525,.843,pre+k*.048)
    if(grip>0){
      const y=mix(1.199,1.752+rise,takeoff)+.097*Math.sin(Math.PI*takeoff)+(k<0?.125*smooth(.718,1,takeoff):0)
      const end=(h:number)=>point(base,-access.railHalfWidth*k,h,access.railBaseZ-(h-access.railBase)*access.railSlope)
      pose[k<0?'right':'left']=end(y)
      pose[k<0?'reachRight':'reachLeft']=grip
      pose[k<0?'rightAxis':'leftAxis']=V(0,1,-access.railSlope).transformDirection(base)
      pose[k<0?'radiusRight':'radiusLeft']=.022
      pose[k<0?'shaftRight':'shaftLeft']={a:end(access.railBase),b:end(access.porchY-access.railEndGap),r:.022}
    }
  }
  return {frame,pose}
}

export function boardActor(s:State,pilot:boolean,ladder:Ladder,planted?:Matrix4[]):Actor{
  const a=s.astronaut
  const t=a.workAt-(pilot?padApproach:secondExit)
  if(t>=climbTime)return crawl(s,t-climbTime,pilot,true)
  if(t>=jumpTime(pilot))return ladder(s,upClock(t,pilot),pilot,true)
  return approach(s,t,pilot,orient(s),planted)
}


// The first box carries the bulk collection. The second carries both
// drives, the selected rock, its bag and the solar wind experiment.
// The carrier rides the ascending leg of the LEC webbing. On top, the
// pilot brings it over the sill by the handle and slides it aft on deck.
// He lowers it beside him, then slides it aft on the deck by its bar, s after the lift began. Estimates.
const lowered=[5.75,6.6] as const,slid=[6.4,8.05] as const
/** From here on it stays where it is. */
export const stowed=slid[1]
// For that he bows, and moves back with the box: his chest goes up, back and then aft, m, and leans, radians.
const stoopUp=.1,stoopBack=.28,stoopAft=.3,stoopLean=1.1
const stoopLead=.5 // s
const besideHim=1.12 // m, how far forward he puts it down
// His steps out of the way of the first box, m and s.
const asideFor=.31,stepOut=5.1,stepBack=stowed+.3,stepTime=.75,stepLead=.35,stepLift=.045
export function transferBox(s:State,t:number,carry?:Matrix4,first=false){
  const frame=orient(s)
  const rack=child(frame,first?-.295:.427,3.725,first?.552:.605,0,Math.PI)
  if(!carry||t>=stowed)return rack
  const guide=child(frame,.057,3.926,2.345,0,Math.PI)
  const p=smooth(.798,4.136,t)
  // A short pause as the load changes hands provides the instant the
  // unsecured back comes off. The tension then picks up on the next pull.
  const draw=first?(t<2.37?.462*smooth(.798,2.37,t):.462+.538*smooth(2.37,4.136,t)):
    p-.018*Math.sin(p*Math.PI*8)*Math.sin(Math.PI*p)
  const load=blendFrame(carry,guide,draw)
  const swing=Math.sin(Math.PI*p)
  const roll=.063*Math.sin(9.183*t)*swing
  load.multiply(X(.211*swing)).multiply(Y(roll))
  const over=child(frame,.032,4.071,1.389,0,Math.PI)
  const inboard=blendFrame(load,over,smooth(4.059,5.063,t))
  const lower=child(frame,first?-.272:.417,3.981,1.227,0,Math.PI)
  const steady=blendFrame(inboard,lower,smooth(5.012,5.686,t))
  const deck=rack.clone().setPosition(point(frame,first?-.295:.427,3.725,besideHim))
  return blendFrame(blendFrame(steady,deck,smooth(...lowered,t)),rack,smooth(...slid,t))
}

// Straight webbing spans plus a short slack loop at the lower end. The
// two gloves pull in alternation. Rigid clips, webbing and lid all take
// their endpoints from the same box transform, including its small swing.
// What hangs between his hands, and what is spare on the side that goes back up, m. Estimates.
const loopSlack=.34,returnSlack=.05
const armLength=.645 // m, from the shoulder to the grip
const leastSlack=.04 // m; with less than this it is drawn taut
const slackWeb:SlackSpec={links:14,radius:.006,bend:.85,loss:1.2}
// s after the lift began: the glove that lets go of the bar opens the clip of the hook beside it on its way out,
// and the hooks slip off when the box pulls no more.
const toHook=[5.02,5.3] as const,fromHook=[5.02,5.72] as const,unhooked=5.51
const letGo=stowed+.5 // s after the lift began: his glove is off the box
const hookEye=[.007,.104,0] as const // where the webbing holds a hook of the conveyor
/** A hook on the bar of the box. */
const clippedTo=(box:Matrix4,k:number)=>child(bailFrame(box,k,1),k*catchX,barHeight+.012,0,-k*.201,Math.PI/2)
/** The pilot's gloves, on the strap and then on the box. Returns where the strap runs over them. */
function pilotHands(s:State,t:number,cabin:Matrix4,box:Matrix4,top:Vector3,pilot?:Actor){
  if(!pilot?.pose.crawl||t<0||t>letGo)return
  const {pose}=pilot,a=s.astronaut
  const chest=pose.crawl!.chest
  // The hand on the side of its place takes the bar first, while the other one still pulls the strap,
  // and it takes the box there.
  const carries=liftAt(a.workAt,a.legacyTransfer)===pilotInside?-1:1
  const palms:Vector3[]=[]
  for(const k of [-1,1]){
    const side=k<0?'right':'left'
    const haul=smooth(.059,1.097,t)*(1-(k===carries?smooth(stowed,letGo,t):smooth(...fromHook,t)))
    const receive=k===carries?smooth(4.02,4.55,t):smooth(4.42,4.95,t)
    const stroke=.5+.5*k*Math.cos((t-1.42)*7.936)
    const grip=point(cabin,-.064+k*.146,4.364+.104*stroke,1.436+.119*stroke)
    const joint=point(chest,k*B.shoulder,B.shoulderY,B.shoulderZ)
    // To the box as far as his arm goes, and he meets it there.
    const bar=point(box,-k*.081,.243,-.008).sub(joint).clampLength(0,armLength).add(joint)
    grip.lerp(bar,receive)
    if(k!==carries)grip.lerp(point(clippedTo(box,carries),...hookEye),smooth(...toHook,t))
    const delta=grip.sub(joint)
    const reach=clamp(delta.length(),.213,armLength)
    const target=joint.addScaledVector(delta.normalize(),reach)
    // Clear the top of the folded knee before the open hand withdraws
    // from the box. Keep both grips on the crossbar through handover.
    const away=4*haul*(1-haul)*receive
    pose[side]!.lerp(target,haul)
    pose[side]!.addScaledVector(V(0,1,0).transformDirection(cabin),.144*away)
      .addScaledVector(V(0,0,1).transformDirection(cabin),.197*away)
    const curl=k<0?'gripRight':'gripLeft'
    pose[curl]=mix(pose[curl]??.593,1,haul)
    // The palm turns to the bar as he closes his hand on it.
    const across=smooth(4.179,4.985,t)
    const handAxis=k<0?'rightAxis':'leftAxis'
    pose[handAxis]!.lerp(V(0,1,0).lerp(V(1,0,0),across).transformDirection(cabin),haul).normalize()
    palms.push(top.clone().lerp(pose[side]!,haul*(1-receive)))
  }
  return palms
}
// The empty hooks run down to the box by their own weight, from the pulley, s after the lift begins.
const runDown=[-3.5,.7] as const
// Off the box each hook swings on the webbing it has, until it hangs under the pulley. The swing dies this fast, 1/s, an estimate.
const swingLoss=1.5,stillAfter=9 // s
// The strap outside the hatch is the heavier end: over the pulley it draws them up to this far below, m, clear of
// the floor, in this time, s. Estimates.
const hangs=.35,drawnUp=2,turnsIn=1
const runOn=.2 // s, an estimate
const apart=.036 // m, each to its side of the pulley, where they lean on one another
const hookHeart=[0,.05,0] as const // its centre, which the webbing swings
const swingStep=1/60 // s
/** Where a weight on a line is, from where the line is held, this long after it was let go with this speed,
 * while the line gets shorter. */
function swung(from:Vector3,speed:Vector3,after:number){
  const loose=from.length(),p=from.clone(),v=speed.clone(),was=V()
  // The strap runs on over the pulley as fast as the box took it, and slows down.
  const running=speed.dot(from)/loose*runOn
  const drawn=(t:number)=>mix(loose+running*(1-Math.exp(-t/runOn)),Math.min(loose,hangs),smooth(0,drawnUp,t))
  if(after>stillAfter)return V(0,-drawn(after),0)
  for(let t=0;t<after;t+=swingStep){
    const h=Math.min(swingStep,after-t)
    v.multiplyScalar(1-swingLoss*h).y-=MOON_G*h
    was.copy(p)
    p.addScaledVector(v,h).setLength(drawn(t+h))
    v.copy(p).sub(was).divideScalar(h)
  }
  return p
}
export function conveyor(f:Frame,s:State,box:Matrix4,commander?:Actor,pilot?:Actor){
  const a=s.astronaut
  if(a.work!==job.board||a.staging)return
  const t=a.workAt-liftAt(a.workAt,a.legacyTransfer)
  const cabin=orient(s)
  const top=point(cabin,...pulley)
  // Apollo 11 Final Lunar Surface Procedures pp. 54 and 70. The
  // lower end marked L fastens to the left front bracket, the upper
  // end marked R to the right rear. The two gated clips remain on
  // the conveyor when the crew are not carrying a box.
  const present=smooth(-1.312,.536,t)
  const retract=smooth(unhooked,6.772,t)
  const lift=liftAt(a.workAt,a.legacyTransfer),firstLift=lift===pilotInside
  /** A hook on its webbing, this long after he took it off the box. */
  const swinging=(k:number,after:number,first:boolean)=>{
    const on=(t:number)=>clippedTo(transferBox(s,t,box,first),k),from=on(unhooked)
    const pivot=point(cabin,pulley[0]-apart*k,pulley[1],pulley[2]),start=point(from,...hookHeart)
    const speed=start.clone().sub(point(on(unhooked-swingStep),...hookHeart)).divideScalar(swingStep)
    const way=swung(start.sub(pivot),speed,after)
    // It turns from the way it sat on the bar to the way it hangs.
    const turn=new Quaternion().setFromUnitVectors(V(0,1,0),way.clone().normalize().negate())
    const rest=M().makeRotationFromQuaternion(turn).multiply(child(cabin,0,0,0,0,Math.PI/2))
    const hook=blendFrame(from.setPosition(0,0,0),rest.setPosition(0,0,0),smooth(0,turnsIn,after))
    return hook.setPosition(pivot.add(way).sub(point(hook,...hookHeart)))
  }
  const attach=(k:number)=>{
    // Between the lifts they hang where the first one left them.
    const hook=t>unhooked?swinging(k,t-unhooked,firstLift):
      blendFrame(firstLift?child(cabin,.104-.072*k,4.402,1.812-.036*k,0,Math.PI/2):swinging(k,lift-pilotInside+t-unhooked,true),clippedTo(box,k),runsDown(...runDown,t))
    f.draw('lecHook',hook)
    return point(hook,...hookEye)
  }
  const anchor=attach(-1),lowEnd=attach(1)
  function span(u:Vector3,v:Vector3,width=.008){
    const offset=v.clone().sub(u),length=offset.length()
    if(length<.0001)return
    const turn=new Quaternion().setFromUnitVectors(V(0,1,0),offset.normalize())
    const center=u.clone().lerp(v,.5)
    f.draw('cable',M().makeRotationFromQuaternion(turn).setPosition(center).scale(V(width,length,width)))
  }
  // Between the boxes both hooks hang in the hatch on the ends of the strap.
  if(t< -1.312||t>6.772){span(top,anchor);span(top,lowEnd);pilotHands(s,t,cabin,box,top,pilot);return}
  /** A run with no load on it hangs, with this much more webbing than the way it goes, m. */
  function slack(key:string,u:Vector3,v:Vector3,more:number){
    if(more<leastSlack){span(u,v);return}
    const reach=u.distanceTo(v)
    const across=V(1,0,0).transformDirection(cabin)
    ribbon(f,'cable',hang('conveyor '+key,u,v,reach+more,slackWeb),across,V(.008,1,.008),true)
  }
  const toward=point(cabin,.171,4.438,2.183)
  const lower=lowEnd.clone()
  const weight=smooth(1.197,1.671,t)*(1-smooth(3.937,4.46,t))
  if(commander&&weight>0){
    const {pose,frame}=commander
    pose.crouch=.141*weight
    for(const k of [-1,1]){
      const side=k<0?'right':'left'
      const stroke=.5+.5*k*Math.cos((t-1.527)*7.937)
      const grip=point(frame,.099*k,1.168+.183*stroke,.457+.046*stroke)
      pose[side]=grip
      pose[k<0?'rightAxis':'leftAxis']=V(0,.714,.693).transformDirection(frame)
      pose[k<0?'reachRight':'reachLeft']=weight
    }
  }
  // The lower operator feeds the return side away from the load. Hold
  // the webbing stationary at each palm as the opposite glove advances.
  const low=commander?point(commander.frame,.072,1.171,.477):anchor
  const payOut=smooth(.761,1.632,t)*(1-smooth(3.79,5.194,t))
  lower.lerp(low,payOut)
  const handle=commander?.pose
  const left=lower.clone().lerp(handle?.left??lower,weight)
  const right=lower.clone().lerp(handle?.right??lower,weight)
  span(top,anchor)
  span(lowEnd,right)
  slack('loop',right,left,loopSlack*weight)
  const guide=toward.lerp(top,1-present*(1-retract))
  slack('return',left,guide,returnSlack*weight)
  const palms=pilotHands(s,t,cabin,box,top,pilot)
  if(!palms){span(guide,top);return}
  span(guide,palms[1])
  span(palms[1],palms[0])
  span(palms[0],top)
}


// The camera looks this far ahead of the falling magazine, m, so that it
// slows down before the ground stops the fall, and takes this long to get there, s.
const fallLead=.3,leadIn=1

// Keep the ground camera outside the porch. It starts alongside the
// climbing astronaut and turns down the hatch normal as the boots cross
// the pressure seal. The line and box carry the shot back to the surface.
export function boardingCamera(f:Frame,s:State,view:Tracking,aspect:number,actor:Actor,pilot:Actor|undefined,box:Matrix4,magazine?:Matrix4){
  const a=s.astronaut
  const watch=a.work===job.station&&!a.staging&&a.pilotAt>=0&&!!pilot
  if(!watch&&(a.work!==job.board||a.staging)&&(a.ladder>=1||a.exitTime>=endOfCrawl+2.24))return
  const frame=orient(s)
  const scale=Math.max(1,.866/Math.max(.35,aspect))**.32
  const opening=point(frame,0,4.139,2.118)
  const porch=point(frame,0,4.132,2.684)
  const offset=(x:number,y:number,z:number)=>V(x,y,z).applyMatrix4(frame).sub(point(frame)).multiplyScalar(scale)
  if(watch&&pilot){
    const t=s.age-a.pilotAt
    const follow=smooth(3.18,4.21,a.workAt)*(1-smooth(ladderTime-2.116,ladderTime,t))
    if(follow>0){
      const onto=smooth(endOfCrawl-.537,endOfCrawl+1.729,t)
      const boots=smooth(pilotStep-11.13,pilotStep-8.22,t)
      const center=point(pilot.frame,0,.916-.281*boots,0)
      const aim=opening.lerp(porch,smooth(1,endOfCrawl,t)).lerp(center,onto)
      const eye=offset(-1.735,.611,2.753).lerp(offset(-3.038,.388,1.81),onto)
      composeView(view,aim,eye,47,follow)
      // The return pan crosses the commander's helmet as the pilot
      // reaches the footpad. Stay above it until clear of the workbench.
      if(t>ladderTime-2.116)view.eye.y+=.941*smooth(0,.234,follow)*(1-smooth(.28,.89,follow))
      f.shadowAt.lerp(aim,follow)
      f.shadowWidth=mix(f.shadowWidth,10,follow)
    }
    return
  }
  if(a.ladder<1){
    // Follow the side of the open hatch the bag emerges from. See
    // the neck above the rail, then pull back as the commander lets go.
    const t=a.exitTime
    const out=smooth(1.92,7.917,t)
    const lift=smooth(8.62,9.572,t),fall=smooth(9.806,11.998,t)
    const aim=point(frame,.143*out+.221*lift,4.139-.197*out+.323*lift-.788*fall,2.118+.267*out+.386*lift)
    const eye=offset(-.296+2.393*out,.268-.039*out,2.417-1.509*out)
    composeView(view,aim,eye,46,1-smooth(9.89,endOfCrawl+2.24,t))
    return
  }
  const t=a.workAt
  const haul=t-liftAt(t,a.legacyTransfer)
  const early=t<pilotInside
  const first=t-pilotInside,second=a.legacyTransfer&&early?first:t-secondLift
  const switchToCommander=smooth(5.116,7.897,second)
  const start=t<secondExit?0:secondExit
  const up=t-start
  const accent=up-(start===0?pilotPorch:climbTime)
  const k=start===0?-1:1
  const entrance=smooth(-2.41,.414,accent)
  const tight=smooth(2.313,5.922,pathTime*accent/crawlTime)
  const climber=start===0&&pilot?pilot:actor
  const focus=point(climber.frame,0,.914,0).lerp(porch,entrance).lerp(opening,tight)
  const eye=offset(k*2.946,.571,2.279)
    .lerp(offset(k*1.536,.312,2.391),entrance)
    .lerp(offset(k*.103,.033,1.763),tight)
  const working=smooth(0,1.366,t)
  composeView(view,focus,eye,mix(44,36,tight),working)
  let action=0
  if(first> -1.96&&t<secondExit){
    const walk=point(actor.frame,0,1.05,0)
    const mid=!magazine?0:smooth(recoverFilm+2.669,lockFilm-1.38,t)*(1-smooth(lockFilm+3.92,secondLift-3.191,t))
    const travel=offset(-2.279,.655,3.071).lerp(offset(1.577,.605,2.239),mid)
    const showWalk=smooth(-1.96,.676,first)
    composeView(view,walk,travel,44,showWalk)
    const onLine=smooth(-1.96,.676,haul)*(1-smooth(5.195,7.21,haul))
    const inHand=smooth(2.586,5.082,haul)
    const cargo=point(box,0,.129,0).lerp(opening,.897*inHand)
    const follow=offset(-2.319,.692,2.356).lerp(offset(-.192,.018,1.748),inHand)
    composeView(view,cargo,follow,mix(41,35,inHand),onLine)
    if(magazine){
      // Stay with the falling magazine through the bounce. Keep it
      // in frame as the commander returns and braces on the ladder.
      const falling=t-magazineOff
      const drop=smooth(-.772,.094,falling)*(1-smooth(3.307,4.713,t-recoverFilm))
      const pick=smooth(-1.461,.1,t-recoverFilm)*(1-smooth(3.127,4.433,t-recoverFilm))
      const lock=smooth(-1.443,-.154,t-lockFilm)*(1-smooth(.868,2.459,t-lockFilm))
      const seen=point(magazine),down=smooth(0,leadIn,falling)*(1-smooth(-1.461,.1,t-recoverFilm))
      const height=Math.max(0,seen.y-ground(seen.x,seen.z))
      seen.y-=down*(height+fallLead-Math.hypot(height,fallLead))
      const focus=seen.lerp(point(actor.frame,0,.825,.287),.146*pick)
      const approach=smooth(.7,3.164,falling)*(1-smooth(-.728,.649,t-recoverFilm))
      // Look across the fingers, low and clear of the ladder upright.
      // A view along the forearm hides the magazine under the glove.
      const spill=offset(-.196,.429,1.042).lerp(offset(.594,.244,.372),pick)
      spill.multiplyScalar(1+1.527*approach)
      composeView(view,focus,spill,38+5*approach,drop)
      // Over his arms from in front of the bench: nearer, his sleeve filled the picture.
      composeView(view,focus,offset(-1.35,.9,.78),34,lock)
      action=Math.max(drop,pick,lock)
    }
    const home=point(actor.frame,0,.914,0)
    composeView(view,home,offset(2.946,.571,2.279),44,switchToCommander)
  }
  const close=tight*(start===0?1-smooth(-1.973,.094,first):1)
  const inspect=smooth(2.476,5.033,haul)*(1-smooth(5.204,7.622,haul))
  const detail=Math.max(close,inspect,action)
  f.shadowAt.lerp(view.at,working)
  f.shadowWidth=mix(f.shadowWidth,mix(14.2,6.574,detail),working)
  f.shadowDepth=mix(f.shadowDepth,26.48,working)
  f.exposure=mix(f.exposure,3.321-.988*action,detail)
}

