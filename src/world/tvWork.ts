import {type Matrix4} from 'three'
import {M,V,child} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {visorHand} from './visor.ts'
import {tvTime,tv,offBay,onHead,liftStand,turning,padsDown} from '../flight/tvDeploy.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'
import {drum,tubeBetween} from './contactGeometry.ts'
import {cameraHeight,caseEnd,frontGrip,plugGrip,legLength,legOpen,legFrame,lastRig,mastHeights,mastRadius,foldedFeet,tvParts} from './tvDeploy.ts'
import {assemble,boxMass,rodMass} from './handLoad.ts'
import {GripJoint,palmPoint} from './gripJoint.ts'
import {type Hands,glove,pickup,type Bench} from './handling.ts'
import type {Workpiece} from './workpiece.ts'
import type {HandSpace} from './handSpace.ts'
import {ServiceLine} from './tvCable.ts'
import {hardware} from './loose.ts'
import type {Folding} from './sectionChain.ts'
import {pos,origin} from './fieldKit.ts'

const tvBody={name:'television',mass:boxMass(3.29,.165,.086,.32),parts:tvParts}
const vertical=V(0,1),optical=V(0,0,1)
const upper=child(M(),0,cameraHeight,0)
const mastMass=rodMass(1.08,.95,V(0,.511),.092)
const complete=assemble(mastMass,{...tvBody.mass,com:V(0,cameraHeight)})
const standParts=[
  tubeBetween(V(0,.171),V(0,.966),.012),
  drum(.045,.0075,M(0,.9925)),
  drum(.031,.02,M(0,.22))
]

/** Each leg turns freely on its pin once his glove has let go of its foot, and a small spring helps it over
 * the top. Then its weight takes it down to the stop. Mass, spring and friction are estimates. */
const leg:Folding={offset:0,stop:legOpen/Math.PI,wear:{dry:.0008,drag:.004,catches:.05,spring:.02},
  sections:[{length:legLength,radius:.008,mass:.12}]}
// A foot is free when the middle of the palm is this far above it, m. The glove opens from one side.
const clearOfFoot=[.035,.045,.055]
/** Farther than this from the mast it holds nothing, m. */
const nearMast=.12
/** The legs come down one after the other. The distal foot
 * meets the grade before the hinge stop on the uphill side. */
class Tripod{
  readonly cord=new ServiceLine()
  readonly speeds=[0,0,0]
  /** The legs his glove has let go. */
  private readonly freed=[false,false,false]
  readonly pin=new GripJoint(1)
  angle:number[]
  stroke=0
  constructor(u:number,legs:number[]){
    this.angle=legs.map(q=>legOpen*q)
    if(u>tv.pins[0]+.518)this.stroke=.05
  }
  release(hands:Hands,mount:Matrix4,dt:number){
    const hand=glove(hands,1)
    const axis=V(1)
    const point=V(0,.02,-caseEnd-.02-this.stroke)
    if(!this.pin.drive(hand,mount,{point,axis,radius:.008,half:.016},dt))return
    const z=palmPoint(hand!).applyMatrix4(mount.clone().invert()).z
    this.stroke=clamp(-caseEnd-.02-z,this.stroke,.05)
  }
  /** What his lower glove no longer holds shut comes down. */
  open(tripod:Matrix4,hands:Hands,dt:number){
    const hand=glove(hands,0),at=hand&&palmPoint(hand).applyMatrix4(tripod.clone().invert())
    const holds=(j:number)=>!!at&&Math.hypot(at.x,at.z)<nearMast&&at.y<foldedFeet+clearOfFoot[j]
    const world=hardware()
    for(let j=0;j<3;j++){
      if(this.angle[j]>=legOpen)continue
      if(!this.freed[j]&&!(this.freed[j]=this.angle[j]>0||!holds(j)))continue
      if(world){
        const pin=legFrame(tripod,j,0),open=[this.angle[j]/Math.PI]
        const fall=world.dangle('tripod leg '+j,leg,pin,()=>({open,earlier:{top:pin,open,dt:0}}))
        this.angle[j]=!fall||fall.caught?legOpen:Math.PI*fall.open[0]
        continue
      }
      // The same fall without the solver.
      const n=Math.ceil(dt*120),h=dt/n
      for(let i=0;i<n;i++){
        const torque=1.5*MOON_G*Math.sin(this.angle[j])/legLength
        this.speeds[j]+=h*(3.1+torque-.764*this.speeds[j])
        this.angle[j]+=h*this.speeds[j]
        if(this.angle[j]>=legOpen){this.angle[j]=legOpen;this.speeds[j]=0;break}
      }
    }
  }
}
const kits=new WeakMap<Workpiece,Tripod>()

/** Carry the bare mast, latch the camera to its head, then lift the
 * assembly. The rig here also supplies the actual eye of the TV feed. */
export function televisionWork(bench:Bench,s:State,hands:Hands,space:HandSpace){
  const rig=lastRig(s),u=tvTime(s.astronaut)
  if(!rig||s.phase!=='eva'||u<=0)return
  const mast=rig.tripod,camera=rig.camera
  const old=bench.items.get('tripod'),kit=old&&kits.get(old)||new Tripod(u,rig.legs)
  if(u>=tv.pins[0]-.4&&u<tv.pins[1])kit.release(hands,rig.mesa,bench.dt)
  if(old&&old.stand?.key!=='bay')kit.open(old.frame,hands,bench.dt)
  for(let i=0;i<3;i++){
    const limit=legOpen*rig.legs[i]
    if(u>=tv.legs[1]&&kit.angle[i]>limit){
      kit.angle[i]=limit
      kit.speeds[i]=0
    }
  }
  rig.legs=kit.angle.map(a=>a/legOpen)
  const legs=rig.legs.flatMap((q,j)=>{
    const basis=legFrame(M(),j,q)
    return [tubeBetween(origin(basis),pos(basis,0,legLength-.01,0),.008),
      drum(.016,.006,child(basis,0,legLength-.006,0))]
  })
  const assembled=bench.items.get('television')?.stand?.key==='head'||!old&&u>=onHead
  const parts=[...standParts,...legs]
  if(assembled)for(const p of tvParts)parts.push({shape:p.shape,at:upper.clone().multiply(p.at)})
  const before=u<=tv.out[0]+.2
  const resting=u>=tv.place[1]-.4&&u<=liftStand
  const aiming=turning(u)>0
  const stable=u>=padsDown&&!aiming
  const support=before||resting||stable?
    {key:before?'bay':resting?'beside':'soil',at:mast,range:.049,angle:.123}:undefined
  const holding=u<tv.place[1]||u>=tv.pickUp[0]-.35
  // The right hand lets go before it moves off to lower his visor. The left one carries.
  const alone=visorHand(u)>0
  const grips=holding?mastHeights(u).map((y,id)=>({...pickup(hands,id,V(0,y),vertical,mastRadius(u)[id],0),feed:true})).filter(g=>!alone||g.id===1):[]
  const post=bench.run({name:'tripod',mass:assembled?complete:mastMass,parts},
    {aim:mast,hands:grips,minimum:2,support,
      // Open, its fingers are still round the mast for a moment.
      ignore:name=>alone&&name.startsWith('commander right')},space)
  kits.set(post,kit)
  rig.tripod=post.frame
  space.add({name:'tripod',base:rig.tripod,parts})
  const head=rig.tripod.clone().multiply(upper)
  const aboard=u<=offBay||kit.stroke<.031
  const mount=aboard?{key:'bay',at:rig.mesa}:u>=onHead?{key:'head',at:head,range:.032,angle:.157}:undefined
  const pair=u>=tv.pins[1]-.5&&u<onHead+.62?[
    pickup(hands,0,V(0,-.004,frontGrip),optical,.034,.012),
    pickup(hands,1,V(0,-.01,plugGrip),optical,.015,.01)
  ]:[]
  const device=bench.run(tvBody,{aim:camera,minimum:2,support:mount,hands:pair,
    // The mounting face itself seats on the top disk.
    ignore:name=>name==='tripod 1'},space)
  rig.camera=device.frame
  if(device.stand?.key!=='head')space.add({name:'television',base:rig.camera,parts:tvParts})
  kit.cord.step(s,rig,u,bench.dt,hands,space)
  return {post,device,kit,mast,camera}
}
