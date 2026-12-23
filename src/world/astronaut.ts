import {drawOvershoe,tuckAnkles} from './overshoe.ts'
import {drawUtility} from './stereoParts.ts'
import {legDust,coating} from './soil.ts'
import type {Soil} from '../flight/regolith.ts'
import type {Matrix4} from 'three'
import {M,Frame,Mesh,child,V} from '../gpu/geometry.ts'
import {clamp,mix} from '../flight/math.ts'
import {drawHand} from './glove.ts'
import {PressureCover} from '../cloth/cover.ts'
import {PocketBinding} from '../cloth/pocketBinding.ts'
import {plainCover} from '../cloth/suitPattern.ts'
import {SuitPatches,drawTeamBadge,emblem} from './suitPatches.ts'
import {easeOf,solvePose,type Pose,type Skeleton} from './body.ts'
import {pressSleeves} from './cameraContact.ts'
import {cameraFrame,drawCamera} from './dataCamera.ts'
export type {Pose} from './body.ts'
import {drawCapped,drawHead,type HeadName} from './heads.ts'
import {drawOpenHelmet} from './visor.ts'
import {glass,neckBase,nodOf,ringAt} from './neckRing.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {Garment,type Part} from '../cloth/garment.ts'
import {grid} from '../cloth/grid.ts'

import {type Pack,oxygenFraction} from '../flight/lifeSupport.ts'
import {controller,needleAngle} from '../data/rcu.ts'

export function drawController(f:Frame,chest:Matrix4,pilot:boolean,pack?:Pack,exterior=false){
  const {dial,needle}=controller
  const pointer=child(chest,dial.x,needle,dial.z,0,-needleAngle(pack?oxygenFraction(pack):1))
  f.draw('rcu',chest,1,pilot?1:0,true,0,exterior)
  f.draw('rcuNeedle',pointer,1,0,true,0,exterior)
}

export function drawPack(f:Frame,chest:Matrix4,pilot:boolean,pack?:Pack,exterior=false){
  f.draw('lifeSupport',chest,1,0,true,0,exterior)
  drawController(f,chest,pilot,pack,exterior)
}

// The body as the lamps of a room see it: capsules round the bones, with clothing (m).
const girth={chest:.17,head:.125,upperArm:.066,forearm:.052,hand:.042,thigh:.088,shin:.066}
function shadeRoom(f:Frame,{chest,helmet,limbs}:Skeleton){
  const at=(m:Matrix4,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(m)
  f.limb(at(chest,0,.12),at(chest,0,.45),girth.chest)
  f.limb(at(helmet,0,.12,.02),at(helmet,0,.21,.02),girth.head)
  for(const {arm,leg,wrist,glove,ankle} of limbs){
    const elbow=at(arm.lower),hand=at(wrist),knee=at(leg.lower)
    f.limb(at(arm.upper),elbow,girth.upperArm)
    f.limb(elbow,hand,girth.forearm)
    f.limb(hand,at(glove,0,-.13),girth.hand)
    f.limb(at(leg.upper),knee,girth.thigh)
    f.limb(knee,ankle,girth.shin)
  }
}

// The pressure suit's neck ring is wider than the jacket collar (m, and a ratio).
const suitCollar=-.14,suitNeck=1.3
type Piece={shape:Garment,mesh:Mesh}
const ownEye=.3 // m from the middle of his head: nearer than this, the camera sees with his eyes
export class CrewMember{
  pieces=new Map<string,Piece>()
  shell?:{fabric:PressureCover,mesh:Mesh}
  flap?:Mesh
  binding?:{fabric:PocketBinding,mesh:Mesh}
  lastTime=-100
  motion=0
  skeleton?:Skeleton
  patches?:SuitPatches
  /** Where the ring of his suit is, with the chest's origin moved to the base of the neck. */
  readonly neckRing=M()
  constructor(readonly device:GPUDevice,readonly name=emblem.commander,readonly head:HeadName='commander'){}
  panel(type:Part,side:number){
    const key=type+side
    let fabric=this.pieces.get(key)
    if(!fabric){
      const shape=new Garment(type,side,true)
      const mesh=grid(this.device,shape,17,(i,j)=>{
        if(j===0||j===shape.h-1)return 0xd6d1c3
        if((i===0||i===shape.w)&&type!=='coat')return 0xced0cd
        return j>shape.h-5&&type==='leg'?0xd6d2cc:0xf2f1eb
      })
      fabric={shape,mesh};this.pieces.set(key,fabric)
    }
    return fabric
  }
  /** Solve both crew members before their shared equipment takes a load. */
  prepare(f:Frame,base:Matrix4,pose:Pose,clock=f.clock,paused=false){
    const elapsed=clock-this.lastTime,dt=clamp(elapsed,0,.06)
    if(paused&&elapsed===0&&this.skeleton)return {elapsed,dt,skeleton:this.skeleton}
    this.lastTime=clock
    this.motion=elapsed>.3?pose.move:mix(this.motion,pose.move,1-Math.exp(-19*dt))
    const prior=pose.eva&&elapsed>=0&&elapsed<.28?this.skeleton:undefined
    const was=easeOf(prior)
    const skeleton=this.skeleton=solvePose(base,{...pose,move:this.motion,ease:was&&{was,dt}},clock,prior,dt)
    return {elapsed,dt,skeleton}
  }
  render(f:Frame,base:Matrix4,pose:Pose,pilot=false,soil?:Soil|null,pack?:Pack,prepared=this.prepare(f,base,pose)){
    const {elapsed,dt,skeleton}=prepared
    const {chest,helmet,limbs}=skeleton
    if(f.rooms.length)shadeRoom(f,skeleton)
    const light=pose.clothing==='coveralls'
    const sealed=!pose.clothing||pose.clothing==='sealed'
    const flown=!pose.eva&&!pose.controls // the suit without its lunar control unit
    const gravity=pose.controls?.specificForce??(pose.seated?0:pose.eva?MOON_G:9.807)
    // In the wearer's own view it still casts its shadow, like the pack.
    const cameras=pose.nearCameras?.slice()??[]
    if(pose.camera&&pose.eva){
      // A camera out in the glove during a handover is visible to its
      // owner too. The body on its chest bracket is below the neck ring.
      const body=cameraFrame(pose.camera,chest,limbs)
      cameras.push(body)
      drawCamera(f,body,pose.camera.magazine,!!pose.direct&&pose.camera.mount>.98)
    }
    if(pose.direct&&pose.eva){
      f.visor=helmet;f.visorUp=pose.visor??0
      // Keep the pilot's silhouette in the shadow map and in the other
      // visor, even when the main camera is inside this helmet.
      f.draw('helmet',helmet,1,0,true,0,true)
      // The EVA cover ends at the neck ring. Close its 137 mm radius
      // aperture under the chin when the wearer looks down at his feet.
      f.draw('collarCap',child(chest,0,.616-.552*.46,.004).scale(V(1.02,.46,1.08)))
      drawPack(f,chest,pilot,pack,true)
      f.draw('torso',chest,1,0,true,0,true)
    }else if(pose.direct&&pose.controls){
      f.draw('torso',chest)
      f.draw('pressureHelmet',child(chest,0,.624,0))
    }else if(!pose.direct||pose.seated){
      f.draw(light?'jacket':flown?this.name===emblem.collins?'pilotTorso':'padTorso':'torso',chest)
      const ring=ringAt(chest,nodOf(chest,helmet),Number(!sealed),this.neckRing)
      if(flown&&!light)f.draw('padRing',ring)
      if(light&&!pose.team)f.draw('jacketTag',chest)
      const origin=V(0,.162,.021).applyMatrix4(helmet)
      const range=origin.distanceTo(f.cam.eye)
      if(pose.direct&&range>ownEye){
        // The camera is still on its way into his head, which windowFlight.ts draws: he looks like the others.
      }else if(pose.direct){
        // The eye is inside the head. Keep the clothed shoulders and
        // pressure collar in the downward view, clear of the sight line.
        // The wearer cannot see down his own neck, so close the collar.
        f.draw('collarCap',light?chest:child(ring,0,suitCollar-neckBase,0).scale(V(suitNeck,suitNeck,suitNeck)))
      }else if(pose.eva){
        const reflect=range<13?f.probe(origin):0
        if(pose.visor)drawOpenHelmet(f,this.head,helmet,pose.visor,reflect,pose.gaze)
        else f.draw('helmet',helmet,1,reflect)
        drawPack(f,chest,pilot,pack)
      }else if(pose.team){
        drawHead(f,this.head,helmet,true,pose.gaze)
        f.draw(pose.team==='leader'?'leadCap':'padCap',helmet)
        drawTeamBadge(f,chest)
      }else if(light){
        drawHead(f,this.head,helmet,true,pose.gaze)
        f.draw(pose.clipMic?'headsetClip':'headset',helmet)
      }else{
        const coat=sealed&&range<3.8&&f.cam.forward.dot(origin.clone().sub(f.cam.eye))>.16
        const reflection=coat?f.probe(V(...glass.middle).applyMatrix4(ring)):0
        if(sealed)f.draw('pressureHelmet',ring)
        drawCapped(f,this.head,helmet,pose.gaze??skeleton.sight)
        if(sealed)f.draw('bubble',ring,1,reflection,false)
      }
      if(light){
        const coat=this.panel('coat',0)
        coat.shape.update(0,dt,gravity,Math.atan2(-chest.elements[9],chest.elements[5]))
        f.cloth(coat.mesh,chest,coat.shape)
      }
    }
    if(!light){
      if(!this.shell){
        const fabric=new PressureCover()
        this.shell={fabric,mesh:fabric.mesh(this.device)}
      }
      const {fabric,mesh}=this.shell
      fabric.update(skeleton,pose.eva,elapsed,gravity,pose.crawl??pose.aperture,pose.controls?base:undefined)
      if(cameras.length)pressSleeves(fabric,chest,cameras)
      if(pose.eva)tuckAnkles(fabric,skeleton)
      const pocket=pose.pocketFrame??pose.utilityFrame?.pocket
      if(pocket){
        if(!this.binding){
          const panel=new PocketBinding(!!pose.utilityFrame)
          this.binding={fabric:panel,mesh:grid(this.device,panel,17,(i,j)=>j===0||j===panel.h-1?0xdad7c8:0xeeece4)}
        }
        const gusset=this.binding
        gusset.fabric.update(fabric.p,chest,pocket,elapsed,gravity)
        f.cloth(gusset.mesh,pocket,gusset.fabric)
      }
      if(flown)(this.patches??=new SuitPatches()).draw(f,chest,fabric,this.name)
      const start=f.count
      // Collins's cover had none of what the backpack needed (NASA TN D-8093, pp. 13 and 17).
      f.cloth(mesh,chest,fabric,1,this.name===emblem.collins?plainCover:Number(!!pose.pocketFrame))
      if(f.count>start){
        const at=start*24
        if(soil&&pose.eva){
          f.instances[at+18]=legDust(soil,2*Number(pilot)+1)
          f.instances[at+19]=legDust(soil,2*Number(pilot))
        }
      }
    }
    for(const hand of limbs){
      const first=f.count
      const {k,arm,glove,leg,sole,holding}=hand
      f.draw(light?'flightSleeve':'arm',arm.upper,1,pose.eva?101.5:101,true,arm.flex)
      if(light){
        const sleeve=this.panel('arm',k)
        sleeve.shape.update(arm.flex,dt,gravity,Math.atan2(arm.upper.elements[6],arm.upper.elements[5]))
        f.cloth(sleeve.mesh,arm.upper,sleeve.shape,1,k===1&&!pose.team?1:0)
      }
      if(pose.eva)drawHand(f,hand,pilot)
      else if(pose.controls){
        f.draw('lmCuff',hand.wrist)
        f.draw(k>0?'lmThrottleGlove':'lmStickGlove',glove.clone().scale(V(-k,1,1)),1,0,true,k>0?-103:0)
      }else{
        // A fist round a carried bar opens by way of the usual grip.
        const shut='shut' in hand?hand.shut:undefined
        const id=(shut??0)>.7?(sealed?'ivaFist':'handFist'):
          (shut===undefined?holding:shut>.3)?(sealed?'ivaGrip':'handGrip'):sealed?'ivaGlove':'hand'
        f.draw(id,glove.clone().scale(V(-k,1,1)),1,pose.variant??0,true,k>0?-103:0)
      }
      if(pose.direct&&!pose.seated&&!pose.eva)continue
      // During EVA the one-piece cover runs all the way into the boot.
      // A second rigid shin under it can cut through the folded instep
      // in the hatch. Keep the skeleton for posing, and draw just the
      // sewn trouser leg in both the camera and shadow passes.
      if(!pose.eva||light)f.draw(light?'flightLeg':'leg',leg.upper,1,102,true,leg.flex)
      if(pose.eva&&pilot&&k>0){
        const cloth=pose.utilityCloth
        if(cloth)this.flap??=grid(this.device,cloth,17,(i,j)=>
          !i||i===cloth.w-1||j===cloth.h-2?0xc8c1b4:j===cloth.h-1?0xded8cb:0xf2efe5)
        drawUtility(f,leg.upper,pose,cloth&&this.flap)
      }
      if(light){
        const cover=this.panel('leg',k)
        cover.shape.update(leg.flex,dt,gravity,Math.atan2(leg.upper.elements[6],leg.upper.elements[5]))
        f.cloth(cover.mesh,leg.upper,cover.shape,1,0,true,'leg')
      }
      if(pose.eva)drawOvershoe(f,hand)
      else f.draw(pose.team?'padShoe':light?'bootie':'cabinBoot',sole)
      if(soil&&pose.eva)coating(f,first,2*Number(pilot)+Number(k>0),soil)
    }
  }
}
