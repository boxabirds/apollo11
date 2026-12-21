import {M} from '../src/gpu/geometry.ts'
import {SightMesh} from './sight-line.ts'
import {skin} from '../scripts/contact-mesh.mjs'
import {PressureCover} from '../src/cloth/cover.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import type {Skeleton} from '../src/world/body.ts'

// Check the arm opposite the active contact. The hand actually gripping
// a handle is expected to cover the handle centre for part of each shot.
export class FreeArm{
  cloth=new PressureCover()
  ids:number[]
  sleeve:SightMesh
  glove=SightMesh.read('glove')
  world=M()
  upper=M()
  constructor(readonly side:number){
    const {indices,limb}=this.cloth.pattern
    this.ids=limb.find(l=>l.side===side)!.arm.flat()
    const rank=new Map(this.ids.map((id,j)=>[id,j])),triangles:number[]=[]
    for(let i=0;i<indices.length;i+=3){
      const a=rank.get(indices[i]),b=rank.get(indices[i+1]),c=rank.get(indices[i+2])
      if(a!==undefined&&b!==undefined&&c!==undefined)triangles.push(a,b,c)
    }
    this.sleeve=new SightMesh('sleeve',this.ids.length,triangles)
  }
  update(rig:Skeleton,dt:number){
    const limb=rig.limbs.find(a=>a.k===this.side)!
    this.upper=rig.chest
    this.cloth.update(rig,true,dt,MOON_G)
    this.sleeve.points.forEach((v,i)=>v.fromArray(this.cloth.p,3*this.ids[i]))
    this.sleeve.refit()
    let i=0
    skin(limb,this.world,p=>this.glove.points[i++].copy(p))
    this.glove.refit()
  }
}
