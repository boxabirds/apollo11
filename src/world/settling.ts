import type {Matrix4} from 'three'
import type {Frame} from '../gpu/geometry.ts'
import {M,V,X,Y} from '../gpu/geometry.ts'
import {DEG,TAU} from '../flight/math.ts'
import {RING} from '../flight/saturn.ts'
import {settlingThrust} from '../flight/launchPropulsion.ts'
import settling from '../data/settling.json'
import {discardPose,discarded} from './discard.ts'
import {jet,solid} from './plumes.ts'

/** Short settling burns on the aft interstage and the S-IVB skirt. Append
 * them before stageVfx so the S-IC cluster can occupy the final volume. */
export function settlingMotors(f:Frame,base:Matrix4,t:number){
  const {at,pivot,visible}=discarded.skirt
  if(t>=at+visible)return
  const dt=t-at
  const body=dt>0?discardPose(base,'skirt',dt):base
  const skirt=settling.skirt
  for(let i=0;i<skirt.count;i++){
    const housing=body.clone().multiply(Y(skirt.clock*DEG+i*TAU/skirt.count))
    if(dt>0){
      // Relative axial speed follows the still-burning J-2. Radial push
      // and a small free tumble are estimates, evaluated from release.
      const z=3.44
      housing.multiply(M(0,pivot,z+2.8*dt)).multiply(X(.26*dt)).multiply(M(0,-pivot,-z))
    }
    f.draw('ullageCase',housing)
  }
  const force=settlingThrust(t)
  if(!force)return
  const large=t<RING
  const s=large?settling.interstage:skirt
  const fraction=force/(large?336000:32000)
  for(let i=0;i<s.count;i++){
    const mount=base.clone().multiply(Y(s.clock*DEG+i*TAU/s.count))
    const exit=V(0,s.exitY,s.exitR).applyMatrix4(mount)
    const axis=V(0,-1,0).transformDirection(mount.multiply(X(-s.cant*DEG)))
    jet(f,exit,axis,s.radius,large?14:6,solid,fraction,i+5.072,1)
  }
}
