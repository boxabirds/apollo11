import {pistol,shutter,lanyard} from '../data/alscc.ts'
import {smooth} from '../flight/math.ts'
import type {Matrix4} from 'three'
import {hoseStandOff} from './suitContact.ts'
import {V,X,Y,Z,M,child,type Frame,type Mesh} from '../gpu/geometry.ts'

// Companion frames for the moving pieces in models/alscc.mjs.
export function seated(camera:Matrix4){
  return {
    cover:child(camera,0,.231,0),
    cutter:child(camera,-0.043,0.27,-0.029),
    catchArm:child(camera,-.033,.305,.019),
    cassette:child(camera,.011,.263,.009)
  }
}
export const pullFrame=(lid:Matrix4,i:number,q=0)=>{
  const k=2*i-1
  return child(lid,0,lanyard.height-.231,0).multiply(Y(-Math.PI/2))
    .multiply(M(k*lanyard.offset)).multiply(Z(k*(.44+q)))
}
export function drawStereo(f:Frame,camera:Matrix4,parts=seated(camera),packed=false){
  f.draw('closeupCamera',camera)
  f.draw('stereoTrigger',child(camera,shutter.x,pistol.y-shutter.depth,pistol.z))
  f.draw('goldCover',parts.cover)
  const rim=child(camera,0,.231,0)
  for(let i=0;i<2;i++)f.draw('coverPull',pullFrame(rim,i))
  f.draw('goldKnife',parts.cutter)
  f.draw('goldCatch',parts.catchArm)
  if(!packed)f.draw('goldCassette',parts.cassette)
}

// Buzz Aldrin's flown suit. The vertical flap folds over the INSIDE
// edge of the sewn pocket. Pencil sleeves and the separate penlight
// sleeve face forward. Dimensions and the give in the gusset estimated.
// https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html
export type Utility=ReturnType<typeof utility>
export function utility(upper:Matrix4,lift:number,chest?:Matrix4){
  const ease=smooth(0,.69,lift)
  const pocket=child(upper,.042,-.123,.147,.145,.19)
    .multiply(M(.082,-.155)).multiply(Y(1.12*ease)).multiply(Z(-0.14*ease)).multiply(M(-.082,.155))
  if(chest){
    const toBay=M().makeBasis(V(0,0,1),V(-1),V(0,1)).multiply(pocket.clone().invert()).multiply(chest)
    const shift=hoseStandOff(toBay,.015,-.008,.115,.109)
    if(shift>0)pocket.multiply(M(0,-shift))
  }
  // The opening's +Y points out of the pocket, +X up the thigh.
  const mouth=child(pocket,-.089,-.108,0).multiply(Z(Math.PI/2))
  const flap=child(mouth,0,.005,0,-1.76*smooth(.24,1,lift))
  const apron=child(flap,0,0,.093,-1.4*smooth(0,.34,lift))
  return {pocket,mouth,flap,apron}
}
export const tab={point:V(0,-.066,.018),axis:V(1),radius:.006,half:0,span:.022}
export const hemGrip={point:V(0,0,.09),axis:V(1),radius:.006,half:0.068,span:.086}
export const restingFilm=M(-.073,-.111,.043)

// Once seated, draw the cassette from the same final leg transform
// as the pouch. Idle weight shifts and ladder poses come after the
// equipment pass, and must move both together.
export function drawUtility(f:Frame,upper:Matrix4,pose:{utility?:number,stereoFilm?:boolean,utilityFrame?:Utility,utilityCloth?:import('../cloth/utilityFlap.ts').FabricFlap},mesh?:Mesh){
  const {pocket,mouth,flap,apron}=pose.utilityFrame??utility(upper,pose.utility??0)
  f.draw('utilityPocket',pocket)
  if(mesh&&pose.utilityCloth)f.cloth(mesh,mouth,pose.utilityCloth,1,0,true,'utilityFlap')
  else{
    f.draw('utilityFlap',flap)
    f.draw('utilityTab',apron)
  }
  if(pose.stereoFilm)f.draw('goldCassette',mouth.clone().multiply(restingFilm))
}
