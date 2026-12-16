import {Matrix4,Vector3} from 'three'
import shapes from '../data/lithics.json' with {type:'json'}
import {StaticSurface,type Collider} from './staticSurface.ts'
import {fromCompass,ground,rocks,terrainRevision} from './terrain.ts'
import {random,TAU} from './math.ts'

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

// West Crater in the survey: a bowl 29 m deep whose rim crests about
// 85 m from a centre 540 m east and 105 m south of Eagle. Armstrong saw
// "a large number of big boulders and rocks for about one or two crater
// diameters around it" (102:55:16), "up to 2 to 3 meters in size" by the
// Surface Journal's note. The survey resolves the bowl and none of the
// blocks, so these are placed by rule: thickest on the rim, thinning as
// the square of the distance to four radii out, and from half a metre to
// some three metres across.
export const westCrater={...fromCompass(-540,-105),rim:85}
const blockCount=2200,blockSeed=71969,reach=4,inside=.75,onWall=.12
const smallest=.22,largest=1.3,blockHeight=1.9
function blocks(){
  const rng=random(blockSeed)
  return Array.from({length:blockCount},()=>{
    const u=rng(),a=rng()*TAU
    // Even in log r beyond the rim, so the count per square metre falls as r⁻².
    const r=westCrater.rim*(rng()<onWall?inside+(1-inside)*u:Math.pow(reach,u))
    const size=Math.min(largest,smallest*Math.pow(1-rng(),-.55))
    return {x:westCrater.x+r*Math.cos(a),z:westCrater.z+r*Math.sin(a),size,angle:rng()*Math.PI}
  })
}
/** Stones of the West Crater field have ids from here up. */
export const firstBlock=963+816+916

/** Single shared draw and contact list in the fixed terrain frame.
 * The three original seeded populations retain their global indices,
 * even across the excluded central patch. The lander's offset is
 * applied to walkers, never to the terrain or its surface fragments. */
export function rockField():readonly Stone[]{
  if(terrainRevision===revision)return stones
  revision=terrainRevision
  surface=new StaticSurface(ground)
  stones=[]
  const field=[...rocks(963,61,419),...rocks(816,175,129),...rocks(916,790,922),...blocks()]
  const turn=new Matrix4(),scale=new Vector3()
  for(const [id,{x,z,size,angle}]of field.entries()){
    const d=Math.hypot(x,z)
    if(d<4.8)continue
    const kind=kinds[id%3]
    const r=size*(.64+.22*Math.cos(.493*id))
    const bed=ground(x,z)
    const matrix=new Matrix4().makeTranslation(x,bed-r*.11,z)
      .multiply(turn.makeRotationY(angle*2)).multiply(turn.makeRotationX(.33*Math.sin(3*id)))
      .scale((id<firstBlock?scale.set(1,.65+.59*Math.min(1,d/21),1.35):scale.set(1,blockHeight,1.25)).multiplyScalar(r))
    const shade=.82+.24*Math.sin(3.7*id)
    stones.push(surface.add({id,kind,matrix,shade},templates[id%3],bed))
  }
  // The placement's ordinal is independent of render batching.
  return stones.sort((a,b)=>a.kind.localeCompare(b.kind))
}

// A block is worth a draw once it would cover a pixel or so. Checked
// again whenever the viewer has moved a few tens of metres.
const pixel=.0016,cell=30
let seen:{key:string,list:readonly Stone[]}|undefined
/** The stones to draw for a viewer over this point of the site frame. */
export function stonesFrom(x:number,z:number):readonly Stone[]{
  const all=rockField(),key=revision+':'+Math.round(x/cell)+':'+Math.round(z/cell)
  if(seen?.key!==key)seen={key,list:all.filter(s=>s.id<firstBlock||s.radius>pixel*Math.hypot(s.x-x,s.z-z))}
  return seen.list
}

export function lunarSurface(){
  if(terrainRevision!==revision)rockField()
  return surface
}
