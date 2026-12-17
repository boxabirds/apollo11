import {clamp} from './math.ts'
import type {Input} from './state.ts'

/** How the player walks on the Moon. With a mouse, the mouse steers and
 * A and D step sideways. With the keyboard alone A and D turn and Q and E
 * step sideways. Phones use the stick, which works the same in either. */
export type WalkDevice='keyboard'|'mouse'

// In the suit frame +Z points through the chest and +X is the wearer's
// left. The movement controller uses -Z forward and +X to the right.
// Camera bearing never enters this transform.
/** `turn`: the mouse's turn, -1 to 1, positive to the left. */
export function suitControls(held:ReadonlySet<string>,stick:{x:number,z:number},jump:boolean,device:WalkDevice='keyboard',turn=0):Input{
  const key=(name:string)=>Number(held.has(name))
  const shift=held.has('shift')
  const mouse=device==='mouse'
  const steering=key('a')-key('d')
  // Shift with W is the lope, and A and D still turn. Without W it sidesteps.
  // With the mouse steering, A and D are always the sidestep.
  const aside=mouse||shift&&!key('w')
  const steps=key('e')-key('q')-(aside?steering:0)
  const forward=key('w')-key('s')-stick.z
  const turning=(aside?0:steering)+(mouse?turn:0)
  return {x:clamp(steps,-1,1),y:0,z:-clamp(forward,-1,1),yaw:0,
    turn:clamp(turning-stick.x,-1,1),
    run:forward>0&&(shift&&!!key('w')||stick.z<-.94),
    jump:jump||held.has('j')}
}

/** Which way the player walks, from the last input that tells: a drag of
 * the picture with a mouse means the mouse, and Q or E, the keyboard's own
 * sidesteps, mean the keyboard. Every other input leaves it as it was. */
export function walkDevice(current:WalkDevice,input:{drag?:boolean,key?:string}):WalkDevice{
  if(input.drag)return 'mouse'
  if(input.key==='q'||input.key==='e')return 'keyboard'
  return current
}
