import type {Actor} from './fieldKit.ts'
import {child} from '../gpu/geometry.ts'

/** Both gloves solve to the two handles of one moving object. Contents,
 * lid and guide lines use the same rigid frame throughout the transfer. */
export function supportedBox({frame,pose}:Actor){
  const [x,y,z,rx,ry,rz]=pose.stride?.carriage?.q??[0,0,0,0,0,0]
  return child(frame,x,1.029+y-.128*(pose.crouch??0),.484+z,rx,ry,rz)
}
export function carryGrip({frame,pose}:Actor,k:number){
  const [x,y,z,rx,ry,rz]=pose.stride?.carriage?.q??[0,0,0,0,0,0]
  return child(frame,x*.67,y+rz*k*.217,z-ry*k*.32,rx*.85,ry*.74,rz*.658)
}
