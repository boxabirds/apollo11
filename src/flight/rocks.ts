import {Matrix4,Vector3} from 'three'
import shapes from '../data/lithics.json' with {type:'json'}
import {StaticSurface,type Collider} from './staticSurface.ts'
import {ground,rocks,terrainRevision} from './terrain.ts'

type Kind=keyof typeof shapes
const kinds:Kind[]=['basalt','breccia','scoria']
const templates=kinds.map(kind=>({
  // scripts/rock-shapes.mjs stores integer micrometres. Reproduce the
  // float32 positions in the WebGPU vertex buffer before transforming.
  vertices:shapes[kind].points.map(p=>new Vector3(...p.map(x=>Math.fround(x/1e6)))),
  index:shapes[kind].index
}))
export type Stone=Collider&{id:number,kind:Kind,shade:number}
let stones:Stone[]=[],revision=-1
let surface:StaticSurface

/** Single shared draw and contact list in the fixed terrain frame.
 * The three original seeded populations retain their global indices,
 * even across the excluded central patch. The lander's offset is
 * applied to walkers, never to the terrain or its surface fragments. */
export function rockField():readonly Stone[]{
  if(terrainRevision===revision)return stones
  revision=terrainRevision
  surface=new StaticSurface(ground)
  stones=[]
  const field=[...rocks(963,61,419),...rocks(816,175,129),...rocks(916,790,922)]
  const turn=new Matrix4(),scale=new Vector3()
  for(const [id,{x,z,size,angle}]of field.entries()){
    const d=Math.hypot(x,z)
    if(d<4.8)continue
    const kind=kinds[id%3]
    const r=size*(.64+.22*Math.cos(.493*id))
    const bed=ground(x,z)
    const matrix=new Matrix4().makeTranslation(x,bed-r*.11,z)
      .multiply(turn.makeRotationY(angle*2)).multiply(turn.makeRotationX(.33*Math.sin(3*id)))
      .scale(scale.set(1,.65+.59*Math.min(1,d/21),1.35).multiplyScalar(r))
    const shade=.82+.24*Math.sin(3.7*id)
    stones.push(surface.add({id,kind,matrix,shade},templates[id%3],bed))
  }
  // The placement's ordinal is independent of render batching.
  return stones.sort((a,b)=>a.kind.localeCompare(b.kind))
}

export function lunarSurface(){
  if(terrainRevision!==revision)rockField()
  return surface
}
