import {Matrix4,Vector3} from 'three'
import shapes from '../data/lithics.json' with {type:'json'}
import {ground,rocks,terrainRevision} from './terrain.ts'

type Kind=keyof typeof shapes
const kinds:Kind[]=['basalt','breccia','scoria']
const templates=kinds.map(kind=>({
  // scripts/rock-shapes.mjs stores integer micrometres. Reproduce the
  // float32 positions in the WebGPU vertex buffer before transforming.
  vertices:shapes[kind].points.map(p=>new Vector3(...p.map(x=>Math.fround(x/1e6)))),
  index:shapes[kind].index
}))
export type Stone={
  id:number,kind:Kind,matrix:Matrix4,shade:number
  x:number,z:number,bed:number,top:number,radius:number
}
const posed=new WeakMap<Stone,ReturnType<typeof geometry>>()
function geometry(stone:Stone){
  const {vertices,index}=templates[stone.id%3]
  return {vertices:vertices.map(v=>v.clone().applyMatrix4(stone.matrix)),index}
}
/** The *actual* loft facets, including the buried underside and sloping
 * shoulder. Compute world vertices only for rocks the crew approach. */
export function facets(stone:Stone){
  let shape=posed.get(stone)
  if(!shape){shape=geometry(stone);posed.set(stone,shape)}
  return shape
}

const cell=(v:number)=>Math.floor(v/1.6)
const key=(i:number,j:number)=>i*2048+j
// Include the whole swept support region and nearby shins in the
// current square so a stationary contact needs a single lookup.
const apron=.89
const empty:readonly Stone[]=[]
const bins=new Map<number,Stone[]>()
let stones:Stone[]=[],revision=-1
function insert(stone:Stone){
  const {x,z,radius}=stone,d=radius+apron
  for(let i=cell(x-d);i<=cell(x+d);i++)for(let j=cell(z-d);j<=cell(z+d);j++){
    const k=key(i,j),group=bins.get(k)
    if(group)group.push(stone)
    else bins.set(k,[stone])
  }
}

/** Single shared draw and contact list in the fixed terrain frame.
 * The three original seeded populations retain their global indices,
 * even across the excluded central patch. The lander's offset is
 * applied to walkers, never to the terrain or its surface fragments. */
export function rockField():readonly Stone[]{
  if(terrainRevision===revision)return stones
  revision=terrainRevision
  bins.clear()
  stones=[]
  const field=[...rocks(963,61,419),...rocks(816,175,129),...rocks(916,790,922)]
  const turn=new Matrix4(),scale=new Vector3(),p=new Vector3()
  for(const [id,{x,z,size,angle}]of field.entries()){
    const d=Math.hypot(x,z)
    if(d<4.8)continue
    const kind=kinds[id%3]
    const r=size*(.64+.22*Math.cos(.493*id))
    const bed=ground(x,z)
    const matrix=new Matrix4().makeTranslation(x,bed-r*.11,z)
      .multiply(turn.makeRotationY(angle*2)).multiply(turn.makeRotationX(.33*Math.sin(3*id)))
      .scale(scale.set(1,.65+.59*Math.min(1,d/21),1.35).multiplyScalar(r))
    let top=-Infinity,span=0
    for(const v of templates[id%3].vertices){
      p.copy(v).applyMatrix4(matrix)
      top=Math.max(top,p.y)
      span=Math.max(span,(p.x-x)**2+(p.z-z)**2)
    }
    const stone={id,kind,matrix,shade:.82+.24*Math.sin(3.7*id),x,z,bed,top,radius:Math.sqrt(span)}
    insert(stone)
    stones.push(stone)
  }
  return stones.sort((a,b)=>a.kind.localeCompare(b.kind))
}

/** Broad phase. All stones whose projected surface approaches within
 * 890 mm are present. This set can include neighbours farther away. */
export function nearby(x:number,z:number):readonly Stone[]{
  if(terrainRevision!==revision)rockField()
  return bins.get(key(cell(x),cell(z)))??empty
}

