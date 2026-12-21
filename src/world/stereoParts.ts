import {smooth} from '../flight/math.ts'
import type {Matrix4} from 'three'
import {child,type Frame} from '../gpu/geometry.ts'

// Companion frames for the moving pieces in models/alscc.mjs.
export function seated(camera:Matrix4){
  return {
    cover:child(camera,0,.231,0),
    cutter:child(camera,-.038,.256,-.024),
    catchArm:child(camera,-.033,.305,.019),
    cassette:child(camera,.011,.263,.009)
  }
}
export function drawStereo(f:Frame,camera:Matrix4,parts=seated(camera),packed=false){
  f.draw('closeupCamera',camera)
  f.draw('goldCover',parts.cover)
  f.draw('goldKnife',parts.cutter)
  f.draw('goldCatch',parts.catchArm)
  if(!packed)f.draw('goldCassette',parts.cassette)
}

// The utility pocket is sewn onto the front of the left leg. The lid
// folds back at the upper seam. The strapped contingency pocket on the
// commander's suit has its own cloth and bindings (thighPocket.ts).
export function utility(upper:Matrix4,lift:number){
  const pocket=child(upper,.026,-.116,.119,0,.133)
  const flap=child(pocket,0,.007,0,-1.55*smooth(.29,1,lift))
  const apron=child(flap,0,0,.079,-Math.PI*.5*smooth(0,.31,lift))
  return {pocket,flap,apron}
}

// Once seated, draw the cassette from the same final leg transform
// as the pouch. Idle weight shifts and ladder poses come after the
// equipment pass, and must move both together.
export function drawUtility(f:Frame,upper:Matrix4,pose:{utility?:number,stereoFilm?:boolean}){
  const {pocket,flap,apron}=utility(upper,pose.utility??0)
  f.draw('utilityPocket',pocket)
  f.draw('utilityFlap',flap)
  f.draw('utilityTab',apron)
  if(pose.stereoFilm)f.draw('goldCassette',child(pocket,.002,-.178,.037))
}
