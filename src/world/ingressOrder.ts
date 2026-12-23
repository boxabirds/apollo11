import {M,child} from '../gpu/geometry.ts'
import type {Matrix4} from 'three'
import {clamp,smoother} from '../flight/math.ts'
import type {Phase} from '../flight/state.ts'

// Boarding as logged by Launch Control and the White Room loop (Flight Journal):
// Armstrong at 6:54, Collins at 7:00 and Aldrin at 7:07 a.m. EDT, for a launch
// at 9:32. Haise was told to leave at T−2:10:42, just before the hatch closed.
const minute=60
export const aboard=[-158*minute,-145*minute,-152*minute] // by seat role: CDR, LMP, CMP
export const backupLeaves=-(130*minute+42)
// The clock stands still while the player checks the cabin. The other two
// then climb in one after the other, while the camera is on the commander
// (boardingMove.ts). Collins has moved across to his couch when Aldrin comes
// over the sill. These seconds are invented.
const arrival=[0,4.1,2.1],climb=2.6
/** Seconds from the commander's entry until the last man is in his couch. */
export const allSeated=arrival[1]+climb
export const helping=(phase:Phase,time:number)=>phase==='arm'||phase==='hatch'&&time<backupLeaves

/** 0 while a man is still outside, 1 once he lies in his couch. */
export function seated(role:0|1|2,phase:Phase,time:number,waited:number){
  if(role===0||phase!=='hatch'||time>=aboard[role]+climb)return 1
  const u=Math.max(waited-arrival[role],time-aboard[role])/climb
  return u>1-1e-9?1:clamp(u)
}
// Feet first over the sill, along the gap above the couches, then across and down.
const sill=1.55,above=.22
export function climbIn(couch:Matrix4,x:number,u:number){
  if(u>=1)return couch
  const along=smoother(0,.72,u),over=smoother(.3,.78,u),down=smoother(.66,1,u)
  return couch.clone().multiply(child(M(),-x*(1-over),above*(1-down),sill*(1-along)))
}
