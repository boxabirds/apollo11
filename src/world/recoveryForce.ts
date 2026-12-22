import {drawHead,type HeadName} from './heads.ts'
import type {Matrix4,Vector3} from 'three'
import {type Frame,M,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {clamp,DEG,mix,smooth,smoother,TAU} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {GET} from '../flight/transfer.ts'
import {lee,pacific} from '../flight/sea.ts'
import {collar,event,helicopters,recoveryTime,station,strokes} from '../flight/recoveryForce.ts'
import {line} from './recovery.ts'

// SH-3D: 62 ft main rotor and 10 ft 4 in tail rotor, five blades each.
const mainRadius=9.45,tailRadius=1.57
const mainChord=.463/mainRadius,tailChord=.185/tailRadius // blade width over radius
const mainTurn=203/60*TAU,tailTurn=1243/60*TAU // rad/s
const smear=.3 // rad, the turn of the main rotor during an exposure
const hub=V(0,4.2,0),tailHub=V(-11.12,3.9,-.42)
const kindRotor=9,kindLamp=7,kindMist=1
// Below this the rotor wash reaches the sea. It fades out by the second height.
const washLow=9,washHigh=42
const upwind=Math.atan2(-lee.z,-lee.x)
const inTheSea=(s:State)=>s.phase==='splash'||s.phase==='complete'

/** Seconds of the recovery for a capsule on its parachutes or in the water. */
export const forceTime=(s:State)=>inTheSea(s)?recoveryTime(s.sea):s.time-GET.splash

type Sighting={number:number,at:Vector3,heading:number,speed:number,height:number,pose:Matrix4}
/** Helicopters near the capsule, in the frame of the recovery view. */
export function sightings(s:State,altitude:number,clock:number):Sighting[]{
  const t=forceTime(s)
  return helicopters.flatMap((h,i)=>{
    const p=station(h,t)
    if(!p)return []
    // A hover is never quite still. Amplitudes in metres are estimates.
    const sway=V(Math.sin(clock*.53+i*2.1),.5*Math.sin(clock*.71+i),Math.cos(clock*.47+i*1.7)).multiplyScalar(.45)
    const at=V(p.x,p.height-altitude,p.z).add(sway)
    // They hover into the wind and turn onto their course when they move.
    const moving=smooth(5,16,p.speed)
    const turn=Math.atan2(Math.sin(p.towards-upwind),Math.cos(p.towards-upwind))
    const heading=upwind+turn*moving
    const pitch=3.5*DEG-.2*DEG*p.speed*smooth(0,30,p.speed)+.6*DEG*Math.sin(clock*.6+i)
    const bank=-2*DEG+.8*DEG*Math.sin(clock*.83+i*1.3)
    const pose=M(at.x,at.y,at.z).multiply(Y(-heading)).multiply(Z(pitch)).multiply(X(bank))
    return [{number:h.number,at,heading,speed:p.speed,height:p.height,pose}]
  })
}

const strokeAt:[number,number,boolean][]=[[0,1,true],[-1,.5,false],[1,.5,false],[0,0,true],[-1,-.5,false],[1,-.5,false],[0,-1,true]]
function sideNumber(f:Frame,h:Sighting){
  const tall=.43,wide=.2,thick=.13
  for(const k of [-1,1])for(const {digit,stroke} of strokes(h.number)){
    const [x,y,level]=strokeAt[stroke]
    const base=child(h.pose,-3.3,1.45,k*(k>0?1.135:1.07),0,k>0?0:Math.PI)
    const m=base.multiply(M((digit-.5)*.62+x*wide,y*tall,0))
    f.draw('sideStroke',m.scale(level?V(wide*2+thick,thick,1):V(thick,tall+thick,1)),1,0,false)
  }
}
function rotor(f:Frame,centre:Vector3,u:Vector3,v:Vector3,radius:number,turn:number,chord:number,blur:number){
  f.effect(centre,u.multiplyScalar(radius),v.multiplyScalar(radius),[.035,.037,.042],kindRotor,.92,blur,turn%TAU,chord)
}
function draw(f:Frame,h:Sighting,clock:number){
  f.draw('seaKing',h.pose,1,0,false)
  sideNumber(f,h)
  const ax=(x:number,y:number,z:number)=>V(x,y,z).transformDirection(h.pose)
  rotor(f,hub.clone().applyMatrix4(h.pose),ax(1,0,0),ax(0,0,-1),mainRadius,clock*mainTurn+h.number,mainChord,smear)
  rotor(f,tailHub.clone().applyMatrix4(h.pose),ax(1,0,0),ax(0,1,0),tailRadius,clock*tailTurn,tailChord,smear*tailTurn/mainTurn)
  const lamp=V(4.15,.2,0).applyMatrix4(h.pose)
  f.effect(lamp,f.cam.right.clone().multiplyScalar(.9),f.cam.up.clone().multiplyScalar(.9),[3.2,.9,.25],kindLamp,.8,0)
}

/** Strength of the rotor wash on the sea from a height in metres. */
export const washAt=(height:number)=>1-smoother(washLow,washHigh,height)
/** x, z, radius and strength of each patch of beaten sea, for water.wgsl. */
export function washes(list:Sighting[]){
  const out=new Float32Array(16)
  list.forEach((h,i)=>out.set([h.at.x,h.at.z,mainRadius,washAt(h.height)],i*4))
  return out
}
// The outflow lifts a low sheet of spray off the water under a low hover.
const puffs=44,puffLife=1.5
function mist(f:Frame,h:Sighting,level:number,clock:number){
  const strength=washAt(h.height)
  if(strength<.35)return
  for(let i=0;i<puffs;i++){
    const age=((clock+i*puffLife*.618)/puffLife)%1
    const a=i*2.39996+Math.floor((clock+i*puffLife*.618)/puffLife)*2.4
    const r=mainRadius*mix(.7+.35*((i*.7549)%1),1.45+.5*((i*.5698)%1),age)
    const at=V(h.at.x+Math.cos(a)*r,level+.25+age*(.5+.9*((i*.3247)%1)),h.at.z+Math.sin(a)*r)
    const wide=f.cam.right.clone().multiplyScalar(mix(.7,2.6,age)),tall=f.cam.up.clone().multiplyScalar(mix(.3,1.05,age))
    f.effect(at,wide,tall,[.62,.68,.77],kindMist,.15*strength*Math.sin(Math.PI*age),i+.37)
  }
}

type Swimmer={at:Vector3,heading:number,tilt:number,stroke:number,roll:number,settled:number}
const jumpSeconds=1.15,doorway=V(-1.75,.7,1.4)
// Places round the hull, as bearings in the frame of the water, and the radius of the hull at the waterline.
const reach=2.9
const bodyHalf=.6 // metres
const toDoor=(h:Sighting)=>doorway.clone().applyMatrix4(h.pose)
/** Where each swimmer is, t seconds into the recovery. */
export function swimmers(t:number,from:Sighting|undefined,wave:(x:number,z:number)=>number,clock:number):Swimmer[]{
  const jobs=[
    {jump:event.firstSwimmer,arrive:event.seaAnchor-5,bearing:-.35},
    {jump:event.secondSwimmer,arrive:event.thirdSwimmer+18,bearing:-1.9},
    {jump:event.thirdSwimmer,arrive:event.thirdSwimmer+24,bearing:-1.25}
  ]
  const {wrapped}=collar(t)
  return jobs.flatMap((job,i)=>{
    if(t<job.jump||!from)return []
    const entry=V(-1-i*1.5,0,-24.5)
    const fall=(t-job.jump)/jumpSeconds
    if(fall<1){
      const at=toDoor(from).lerp(entry.setY(wave(entry.x,entry.z)),fall)
      at.y=mix(toDoor(from).y,wave(entry.x,entry.z),fall*fall)
      return [{at,heading:from.heading,tilt:-80*DEG,stroke:0,roll:0,settled:0}]
    }
    // Two men walk the collar round the hull in opposite directions.
    const side=i===1?-1:1
    const bearing=job.bearing+(i?side*wrapped*2.6:0)
    const goal=V(Math.cos(bearing)*reach,0,Math.sin(bearing)*reach)
    const swim=smooth(job.jump+jumpSeconds,job.arrive,t)
    const at=entry.clone().lerp(goal,swim)
    // Never swim through the capsule.
    const radius=Math.hypot(at.x,at.z)
    if(radius<reach)at.multiplyScalar(reach/Math.max(.1,radius))
    at.y=wave(at.x,at.z)
    const ahead=swim<.97?goal.clone().sub(entry):goal.clone().negate()
    const settled=smooth(.9,1,swim)
    at.y+=.12*settled
    // The body rides the slope of the swell. Beside the hull the legs hang and drift.
    const heading=Math.atan2(ahead.x,ahead.z),sx=Math.sin(heading)*bodyHalf,cz=Math.cos(heading)*bodyHalf
    const rise=Math.atan((wave(at.x+sx,at.z+cz)-wave(at.x-sx,at.z-cz))/(2*bodyHalf))
    const lean=Math.atan((wave(at.x+cz,at.z-sx)-wave(at.x-cz,at.z+sx))/(2*bodyHalf))
    const drift=settled*DEG
    return [{at,heading:heading+drift*(9*Math.sin(i*2.3)+4*Math.sin(clock*.61+i*1.9)),
      tilt:mix(-4*DEG,(-50-7*Math.sin(i*1.7+1))*DEG,settled)-rise+drift*5*Math.sin(clock*.83+i*2.1),
      roll:lean+drift*(6*Math.sin(clock*.47+i)+7*Math.sin(i*2.9+.6)),
      stroke:clock*(settled>.5?1.3:4.6)+i,settled}]
  })
}
/** x, z and strength of the foam round each man in the water, for water.wgsl. */
function splashing(men:Swimmer[]){
  const out=new Float32Array(12)
  men.forEach((s,i)=>out.set([s.at.x,s.at.z,s.tilt===-80*DEG?0:mix(1,.55,s.settled)],i*4))
  return out
}
const collarHeight=.31,pieces=8,flat=.22
const shoulder=V(.19,-.01,.17)
const upperArm=.3,foreArm=.335 // metres, to the elbow and to the fingers' bend
const collarRing=2.24,collarTube=.27 // metres, as in seaKing.mjs
const gripAngle=68*DEG // round the tube, up from its outer side
const palm=.03 // metres from the middle of the hand to the rubber
const gripSpread=.17 // metres each side of the man
// The collar is strapped to the hull, not fixed: it lies level on the water while the
// hull pitches inside it. How far the straps give is an estimate.
const freeboard=.1 // metres, the middle of the tube above the water
const slackHeave=.35,slackTilt=.62 // metres, the second at the ring
const bearings=8
/** The hull's frame, sheared so that the ring lies on the water round it. A shear keeps
 * the ring's width, so it neither cuts into the hull nor leaves it. */
export function afloat(cm:Matrix4,wave:(x:number,z:number)=>number){
  let heave=0,along=0,across=0
  for(let i=0;i<bearings;i++){
    const a=i*TAU/bearings,x=Math.sin(a),z=Math.cos(a)
    const p=V(x*collarRing,collarHeight,z*collarRing).applyMatrix4(cm)
    const gap=wave(p.x,p.z)+freeboard-p.y
    heave+=gap/bearings;across+=2*x*gap/bearings;along+=2*z*gap/bearings
  }
  heave=Math.max(-slackHeave,Math.min(slackHeave,heave))
  const give=Math.min(1,slackTilt/Math.max(1e-6,Math.hypot(across,along)))/collarRing
  return cm.clone().multiply(M().makeBasis(V(1,across*give,0),V(0,1,0),V(0,along*give,1)).setPosition(0,heave,0))
}
/** A limb along +Z from one point to another, with its +Y near up. */
function limb(from:Vector3,to:Vector3,up:Vector3){
  const z=to.clone().sub(from).normalize(),x=up.clone().cross(z).normalize(),y=z.clone().cross(x)
  return M().makeBasis(x,y,z).setPosition(from)
}
/** Where a man's hand closes over the collar, if the collar is already there. */
export function grip(s:Swimmer,k:number,cm:Matrix4,t:number){
  const {wrapped,air}=collar(t),n=Math.round(wrapped*pieces)
  if(!n)return undefined
  const local=s.at.clone().applyMatrix4(cm.clone().invert())
  const a=Math.atan2(local.x,local.z)-k*gripSpread/collarRing
  const step=TAU/pieces,piece=Math.floor(a/step+pieces)%pieces
  const order=piece<pieces/2?2*piece:2*(pieces-piece)-1
  if(order>=n)return undefined
  const squash=mix(.955,1,air),r=collarRing*squash+(collarTube+palm)*Math.cos(gripAngle)
  return V(Math.sin(a)*r,collarHeight+(collarTube*mix(flat,1,air)+palm)*Math.sin(gripAngle),Math.cos(a)*r).applyMatrix4(cm)
}
/** Shoulder, elbow and hand of one arm that reaches for a point. The elbow falls outwards. */
function bend(from:Vector3,to:Vector3,pole:Vector3){
  const way=to.clone().sub(from),long=Math.min((upperArm+foreArm)*.985,Math.max(.12,way.length()))
  way.normalize()
  const out=pole.clone().addScaledVector(way,-pole.dot(way)).normalize()
  const along=(upperArm**2+long**2-foreArm**2)/(2*long)
  const elbow=from.clone().addScaledVector(way,along).addScaledVector(out,Math.sqrt(Math.max(0,upperArm**2-along**2)))
  return {elbow,hand:from.clone().addScaledVector(way,long)}
}
const body=(s:Swimmer)=>M(s.at.x,s.at.y,s.at.z).multiply(Y(s.heading)).multiply(X(s.tilt)).multiply(Z(s.roll))
/** Both arms: a crawl while swimming, a slow sweep to keep afloat, and hands on the collar. */
export function arms(s:Swimmer,cm:Matrix4,t:number){
  const m=body(s)
  return [-1,1].map(k=>{
    const a=s.stroke+(k>0?0:Math.PI)
    const crawl=V(k*(.24+.1*Math.cos(a)),.34*Math.sin(a)-.06,.22+.5*Math.cos(a))
    const scull=V(k*(.36+.12*Math.cos(a)),-.36+.05*Math.sin(a),-.02+.08*Math.sin(a))
    const free=crawl.lerp(scull,s.settled).applyMatrix4(m)
    const held=grip(s,k,cm,t)
    const from=V(k*shoulder.x,shoulder.y,shoulder.z).applyMatrix4(m)
    // Elbows hang down and to the side, and clear of the tube when it is held.
    const pole=V(k*.45,0,0).transformDirection(m).multiplyScalar(.45).add(V(0,held?-.45:-1,0))
    if(held)pole.add(V(s.at.x,0,s.at.z).normalize().multiplyScalar(.9))
    return {from,held:!!held,goal:held?free.lerp(held,s.settled):free,pole}
  }).map(({from,held,goal,pole})=>({from,held,goal,...bend(from,goal,pole)}))
}
const neck=V(0,.03,.27)
/** Radians the head is bent back from the line of the body: enough to see ahead. */
const headBack=(tilt:number)=>clamp(-tilt+8*DEG,34*DEG,72*DEG)
const swimmerHeads:HeadName[]=['helper','technician','leader']
function drawSwimmer(f:Frame,s:Swimmer,name:HeadName,cm:Matrix4,t:number){
  const m=body(s)
  f.draw('frogman',m)
  const head=m.clone().multiply(M(neck.x,neck.y,neck.z)).multiply(X(headBack(s.tilt)))
  drawHead(f,name,head,false)
  f.draw('frogmanHood',head)
  const up=V(0,1,0).transformDirection(m)
  for(const {from,elbow,hand,held} of arms(s,cm,t)){
    f.draw('frogmanArm',limb(from,elbow,up))
    f.draw('frogmanHand',limb(elbow,hand,held?V(0,1,0):up))
  }
}

function drawCollar(f:Frame,cm:Matrix4,t:number){
  const {wrapped,air}=collar(t)
  const n=Math.round(wrapped*pieces)
  for(let i=0;i<n;i++){
    // It starts on the side of the swimmers and closes on the far side.
    const step=(i%2?-1:1)*Math.ceil(i/2)
    const m=child(cm,0,collarHeight,0,0,(step+.5)*TAU/pieces)
    f.draw('collarPiece',m.scale(V(mix(.955,1,air),mix(flat,1,air),mix(.955,1,air))))
  }
}
// The sea anchor streams upwind, because the wind blows the capsule away from it.
function drawAnchor(f:Frame,cm:Matrix4,t:number,wave:(x:number,z:number)=>number){
  if(t<event.seaAnchor)return
  const paid=smooth(event.seaAnchor,event.seaAnchor+7,t)
  const start=V(0,.45,1.95).applyMatrix4(cm)
  const out=V(-lee.x,0,-lee.z)
  let last=start
  for(let i=1;i<=6;i++){
    const u=i/6,next=start.clone().addScaledVector(out,9*u*paid)
    next.y=mix(start.y,wave(next.x,next.z)-1.1*u,Math.min(1,u*2.2))
    line(f,last,next,.014,.9)
    last=next
  }
}

export class RecoveryForce{
  /** Distances from the camera to the rotors, in metres, for the sound. */
  readonly heard:number[]=[]
  draw(f:Frame,s:State,cm:Matrix4){
    this.heard.length=0
    const altitude=f.altitude
    // Nothing of the recovery force is in reach of the eye above this.
    if(altitude>3200||!inTheSea(s)&&s.phase!=='mains')return
    const t=forceTime(s),b=s.sea,sea=inTheSea(s)
    const list=sightings(s,altitude,f.clock)
    const seconds=sea?b.seconds:s.time-GET.splash
    const x=f.water?.x??b.x,z=f.water?.z??b.z
    const wave=(dx:number,dz:number)=>pacific().surface(x+dx,z+dz,seconds).h-altitude
    for(const h of list){
      draw(f,h,f.clock)
      mist(f,h,-altitude,f.clock)
      this.heard.push(h.at.distanceTo(f.cam.eye))
    }
    if(f.water)f.water.wash=washes(list)
    if(!sea||t<event.firstSwimmer)return
    const team=list.find(h=>h.number===64)
    const men=swimmers(t,team,wave,b.elapsed),ring=afloat(cm,wave)
    men.forEach((man,i)=>drawSwimmer(f,man,swimmerHeads[i],ring,t))
    if(f.water){f.water.men=splashing(men);const {wrapped,air}=collar(t);f.water.collar=wrapped*air}
    drawAnchor(f,cm,t,wave)
    drawCollar(f,ring,t)
  }
}
