import type {Matrix4,Vector3} from 'three'
import {type Frame,M,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {DEG,mix,smooth,smoother,TAU} from '../flight/math.ts'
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

type Swimmer={at:Vector3,heading:number,tilt:number,stroke:number}
const jumpSeconds=1.15,doorway=V(-1.75,.7,1.4)
// Places round the hull, as bearings in the frame of the water, and the radius of the hull at the waterline.
const reach=2.75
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
      return [{at,heading:from.heading,tilt:-80*DEG,stroke:0}]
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
    return [{at,heading:Math.atan2(ahead.x,ahead.z),tilt:mix(-4*DEG,-52*DEG,settled),stroke:clock*(settled>.5?1.3:4.6)+i}]
  })
}
/** x, z and strength of the foam round each man in the water, for water.wgsl. */
function splashing(men:Swimmer[]){
  const out=new Float32Array(12)
  men.forEach((s,i)=>out.set([s.at.x,s.at.z,s.tilt<-70*DEG?0:mix(1,.55,smooth(-4*DEG,-52*DEG,s.tilt))],i*4))
  return out
}
const shoulder=V(.2,-.02,.12)
function drawSwimmer(f:Frame,s:Swimmer){
  const m=M(s.at.x,s.at.y,s.at.z).multiply(Y(s.heading)).multiply(X(s.tilt))
  f.draw('frogman',m)
  for(const k of [-1,1]){
    // A crawl while swimming. Beside the hull the same turn becomes a small reach.
    const a=s.stroke+(k>0?0:Math.PI)
    const lift=s.tilt<-20*DEG?-1.15+.22*Math.sin(a):.2+.9*Math.sin(a)
    f.draw('frogmanArm',m.clone().multiply(M(k*shoulder.x,shoulder.y,shoulder.z)).multiply(Y(k*(.25+.2*Math.cos(a)))).multiply(X(-lift*.7)))
  }
}

const collarHeight=.31,pieces=12,flat=.22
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
    const men=swimmers(t,team,wave,b.elapsed)
    for(const man of men)drawSwimmer(f,man)
    if(f.water){f.water.men=splashing(men);const {wrapped,air}=collar(t);f.water.collar=wrapped*air}
    drawAnchor(f,cm,t,wave)
    drawCollar(f,cm,t)
  }
}
