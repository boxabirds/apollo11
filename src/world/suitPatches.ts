import type {Matrix4} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import type {PressureCover} from '../cloth/cover.ts'

// Tiles in the marking atlas (scripts/markings.mjs).
export const emblem={nasa:11,crew:61,commander:47,collins:62,aldrin:63}
// Positions on the chest, in metres, read from KSC-69PC-399 and NASA 69-H-1121
// against the neck ring. The NASA emblem is on the wearer's right, the crew
// patch on his left, and the name tape between them. +X is the wearer's left.
export const patches={nasa:[-.128,.462],name:[0,.468],crew:[.128,.462]} as const
const places=Object.values(patches)
const size=.108,tape=.125 // m. The mesh fills .88 of the disc's tile.
const step=.034,lifts=[.013,.02,.013] // m off the threads, so no fold covers the print

type Spot={at:number,right:number,left:number,up:number,down:number}
/** Patches sewn to the outer cloth. Each one rides on the same five threads. */
export class SuitPatches{
  private spots?:Spot[]
  private find(p:Float32Array){
    const near=(x:number,y:number)=>{
      let best=0,d=Infinity
      for(let i=0;i<p.length;i+=3){
        const e=(p[i]-x)**2+(p[i+1]-y)**2
        if(p[i+2]>.05&&e<d){d=e;best=i}
      }
      return best
    }
    return places.map(([x,y])=>({at:near(x,y),right:near(x-step,y),left:near(x+step,y),up:near(x,y+step),down:near(x,y-step)}))
  }
  frames({p}:PressureCover){
    this.spots??=this.find(p)
    const point=(i:number)=>V(p[i],p[i+1],p[i+2])
    return this.spots.map((s,i)=>{
      const [x,y]=places[i],at=point(s.at)
      const u=point(s.left).sub(point(s.right)).normalize(),v=point(s.up).sub(point(s.down))
      const n=u.clone().cross(v).normalize()
      v.copy(n).cross(u)
      // Slide from the nearest thread to the sewn position, along the cloth.
      at.addScaledVector(u,x-at.x).addScaledVector(v,y-at.y).addScaledVector(n,lifts[i])
      return M().makeBasis(n,v,u.negate()).setPosition(at)
    })
  }
  draw(f:Frame,chest:Matrix4,cover:PressureCover,name:number){
    const [nasa,tag,crew]=this.frames(cover)
    const put=(id:string,m:Matrix4,s:number,tile:number)=>f.draw(id,chest.clone().multiply(m).scale(V(s,s,s)),1,tile,false)
    put('suitPatch',nasa,size,emblem.nasa)
    put('suitPatch',crew,size,emblem.crew)
    put('suitTag',tag,tape,name)
  }
}
// The team's coveralls had the NASA emblem on the left breast (KSC-69PC-412).
// Its lower edge clears the pocket flap of models/flightWear.mjs, which ends at .431 m.
export const teamBadge=V(.098,.48,.15),teamSize=.085
export function drawTeamBadge(f:Frame,chest:Matrix4){
  const n=V(.2,.16,1).normalize(),u=V(0,1,0).cross(n).normalize(),v=n.clone().cross(u)
  f.draw('suitPatch',chest.clone().multiply(M().makeBasis(n,v,u.negate()).setPosition(teamBadge)).scale(V(teamSize,teamSize,teamSize)),1,emblem.nasa,false)
}
