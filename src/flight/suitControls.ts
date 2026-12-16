import {clamp} from './math.ts'
import type {Input} from './state.ts'

// In the suit frame +Z points through the chest and +X is the wearer's
// left. The movement controller uses -Z forward and +X to the right.
// Camera bearing never enters this transform.
export function suitControls(held:ReadonlySet<string>,stick:{x:number,z:number},jump:boolean):Input{
  const key=(name:string)=>Number(held.has(name))
  const shift=held.has('shift')
  const steering=key('a')-key('d')
  // Shift with W is the lope, and A and D still turn. Without W it sidesteps.
  const aside=shift&&!key('w')
  const steps=key('e')-key('q')-(aside?steering:0)
  const forward=key('w')-key('s')-stick.z
  const turn=aside?0:steering
  return {x:clamp(steps,-1,1),y:0,z:-clamp(forward,-1,1),yaw:0,
    turn:clamp(turn-stick.x,-1,1),
    run:forward>0&&(shift&&!!key('w')||stick.z<-.94),
    jump:jump||held.has('j')}
}
