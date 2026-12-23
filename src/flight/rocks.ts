import {Matrix4,Vector3} from 'three'
import shapes from '../data/lithics.json' with {type:'json'}
import {StaticSurface,type Collider} from './staticSurface.ts'
import {SITE_YAW,fromCompass,ground,terrainRevision} from './terrain.ts'
import {alsccRock,halfMetreRocks,letteredRocks,quarterMetreRocks} from '../data/siteMap.ts'
import {basaltSite,coreSites,fieldSite,flagSite} from './fieldwork.ts'
import {boardSite,windSite} from './mesa.ts'
import {reflectorSite,seismicSite} from './science.ts'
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
type Rock={x:number,z:number,width:number,height:number,angle:number,tilt:number,
  /** Across the width, m, where it is known. */ depth?:number,
  /** Lies on what is the top of its shape, which is rounder than the bottom. */ over?:boolean}
// Rocks the map draws by class only: their size is varied a little about
// it, and their height is a guess from the panoramas.
const halfMetre=.48,quarterMetre=.24
/** Wider than this, the map has them all and none is invented. */
const mapLimit=.3
const longAxis=-SITE_YAW // the two widest lie east to west (sections 3.2.1 and 3.6.5)
function fromMap():Rock[]{
  const rng=random(5961)
  const rock=(west:number,north:number,width:number,height:number):Rock=>
    ({...fromCompass(west,north),width,height,angle:width>2.4?longAxis:rng()*Math.PI,tilt:0})
  const vary=(size:number)=>size*(.9+.2*rng())
  return [
    ...letteredRocks.map(r=>{
      const [w,n,width,height]=r,stone=rock(w,n,width,height||width*(.55+.15*rng()))
      // The camera stood on it (closeupCamera.ts). In AS11-40-5952 it is broad, with a flat top.
      return r===alsccRock?{...stone,depth:width,over:true}:stone
    }),
    ...halfMetreRocks.map(([w,n])=>rock(w,n,vary(halfMetre),halfMetre*(.42+.2*rng()))),
    ...quarterMetreRocks.map(([w,n])=>rock(w,n,vary(quarterMetre),quarterMetre*(.35+.25*rng())))
  ]
}
// The crew chose clear ground to work on. Keep fragments out from under
// the instruments, the flag and the sampling tools.
const benches=()=>[
  {...flagSite,r:.8},{...windSite,r:.8},...coreSites.map(p=>({...p,r:.7})),{...basaltSite,r:.9},{...fieldSite,r:1.9},
  {x:3.7,z:7,r:1.9}, // the 22 bulk scoops (bulk.ts)
  {...boardSite,r:1},{...reflectorSite,r:1},{...seismicSite,r:1.4}
]
const working=(x:number,z:number,r:number)=>benches().some(b=>Math.hypot(x-b.x,z-b.z)<b.r+r)
// The rest, from fist size to the smallest the map has in full, is scattered.
// The map has 69 rocks in the quarter-metre class within 30 m and 14 in the
// half-metre one: numbers fall as about the 2.4th power of the size. The same power
// goes on down to the pebbles here. Past the map a few larger ones return.
const rockPower=2.4
type Scatter={count:number,from:number,to:number,least:number,most:number}
const scatters:Scatter[]=[
  {count:2200,from:4.8,to:40,least:.07,most:.22},
  {count:900,from:40,to:100,least:.11,most:.24},
  {count:420,from:9,to:130,least:.2,most:mapLimit},
  {count:420,from:130,to:330,least:.3,most:.8},
  {count:620,from:330,to:920,least:.5,most:1.4}
]
function scattered():Rock[]{
  const rng=random(61419)
  return scatters.flatMap(({count,from,to,least,most})=>Array.from({length:count},()=>{
    const a=rng()*TAU,r=Math.sqrt(from*from+(to*to-from*from)*rng())
    const width=least*Math.pow(1-rng()*(1-Math.pow(least/most,rockPower)),-1/rockPower)
    // One in six is a block about as high as it is wide.
    const height=width*(rng()<1/6?.7+.3*rng():.34+.3*rng())
    return {x:r*Math.cos(a),z:r*Math.sin(a),width,height,angle:rng()*TAU,tilt:1.1*(rng()-.5)}
  })).filter(q=>!working(q.x,q.z,q.width/2))
}
// The shapes are broader than tall. They lie flat with a little of their
// base in the soil. A rock nearly as high as it is wide is the same shape
// stood on edge, a third of it buried, instead of one drawn out upward.
const buried=.11,standing=.6,sunk=.5
const span=(values:number[])=>Math.max(...values)-Math.min(...values)
const lying=(vertices:Vector3[],up:number)=>{
  const flat=vertices.filter(v=>v.y*up>0)
  return {x:span(flat.map(v=>v.x)),y:Math.max(...vertices.map(v=>v.y*up))-buried,z:span(flat.map(v=>v.z)),base:buried}
}
const builds=templates.map(({vertices})=>{
  const low=sunk*Math.min(...vertices.map(v=>v.z)),edge=vertices.filter(v=>v.z>low)
  return {
    flat:lying(vertices,1),over:lying(vertices,-1),
    edge:{x:span(edge.map(v=>v.x)),y:Math.max(...vertices.map(v=>v.z))-low,z:span(edge.map(v=>v.y)),base:low}
  }
})
function settle(id:number,{x,z,width,height,angle,tilt,depth,over}:Rock,bed:number){
  const upright=height>standing*width,b=upright?builds[id%3].edge:over?builds[id%3].over:builds[id%3].flat
  const up=height/b.y,across=width/b.x,through=(depth??width*(.66+.2*Math.sin(5*id)))/b.z
  const m=new Matrix4().makeTranslation(x,bed-b.base*up,z).multiply(new Matrix4().makeRotationY(angle))
    .multiply(new Matrix4().makeRotationX(upright?-Math.PI/2:over?Math.PI+tilt:tilt))
  return m.scale(upright?new Vector3(across,through,up):new Vector3(across,up,through))
}
/** Stones of the West Crater field have ids from here up. */
export let firstBlock=Infinity

/** Single shared draw and contact list in the fixed terrain frame.
 * The lander's offset is applied to walkers, never to the terrain or
 * its surface fragments. */
export function rockField():readonly Stone[]{
  if(terrainRevision===revision)return stones
  revision=terrainRevision
  surface=new StaticSurface(ground)
  stones=[]
  const turn=new Matrix4(),scale=new Vector3()
  const put=(id:number,matrix:Matrix4,bed:number)=>
    stones.push(surface.add({id,kind:kinds[id%3],matrix,shade:.82+.24*Math.sin(3.7*id)},templates[id%3],bed))
  const field=[...fromMap().filter(q=>q.width>mapLimit||!working(q.x,q.z,0)),...scattered()]
  for(const [id,rock]of field.entries()){
    const bed=ground(rock.x,rock.z)
    put(id,settle(id,rock,bed),bed)
  }
  firstBlock=field.length
  for(const [k,{x,z,size,angle}]of blocks().entries()){
    const id=firstBlock+k,bed=ground(x,z),r=size*(.64+.22*Math.cos(.493*id))
    put(id,new Matrix4().makeTranslation(x,bed-r*buried,z).multiply(turn.makeRotationY(angle*2)).multiply(turn.makeRotationX(.33*Math.sin(3*id)))
      .scale(scale.set(1,blockHeight,1.25).multiplyScalar(r)),bed)
  }
  // The placement's ordinal is independent of render batching.
  return stones.sort((a,b)=>a.kind.localeCompare(b.kind))
}

// A stone is worth a draw once it would cover a pixel or so. Checked again
// whenever the viewer has moved a few metres. The camera can stand closer
// than the viewer does, so everything within its reach is kept.
const pixel=.0018,cell=6,reachOfCamera=16
let seen:{key:string,list:readonly Stone[]}|undefined
/** The stones to draw for a viewer over this point of the site frame. */
export function stonesFrom(x:number,z:number):readonly Stone[]{
  const all=rockField(),key=revision+':'+Math.round(x/cell)+':'+Math.round(z/cell)
  if(seen?.key!==key)seen={key,list:all.filter(s=>s.radius>pixel*(Math.hypot(s.x-x,s.z-z)-reachOfCamera))}
  return seen.list
}

export function lunarSurface(){
  if(terrainRevision!==revision)rockField()
  return surface
}

/** What the terrain mesh needs to bank soil against the rocks near a point:
 * x, z, height over the soil, then the radius where each meets it at even
 * angles from +x. Rocks narrower than least are left without. */
export function rockOutlines(x:number,z:number,reach:number,least:number,angles:number){
  const out:number[]=[],v=new Vector3()
  for(const s of rockField()){
    if(s.radius*2<least||Math.hypot(s.x-x,s.z-z)>reach)continue
    const {vertices,index}=templates[kinds.indexOf(s.kind)]
    const p=vertices.map(q=>{v.copy(q).applyMatrix4(s.matrix);return [v.x-s.x,v.y-s.bed,v.z-s.z]})
    const radii=new Array<number>(angles).fill(0)
    for(let t=0;t<index.length;t+=3){
      const cut:number[][]=[]
      for(let e=0;e<3;e++){
        const a=p[index[t+e]],b=p[index[t+(e+1)%3]]
        if(a[1]>0!==b[1]>0){const k=a[1]/(a[1]-b[1]);cut.push([a[0]+k*(b[0]-a[0]),a[2]+k*(b[2]-a[2])])}
      }
      if(cut.length<2)continue
      const [[ax,az],[bx,bz]]=cut
      for(let j=0;j<angles;j++){
        const c=Math.cos(j*TAU/angles),k=Math.sin(j*TAU/angles)
        // Where the ray from the middle crosses this piece of the outline.
        const d=c*(bz-az)-k*(bx-ax),r=(ax*bz-az*bx)/d,u=Math.abs(bx-ax)>Math.abs(bz-az)?(r*c-ax)/(bx-ax):(r*k-az)/(bz-az)
        if(d&&r>0&&u>=-1e-6&&u<=1+1e-6)radii[j]=Math.max(radii[j],r)
      }
    }
    if(radii.every(r=>r>0))out.push(s.x,s.z,s.top-s.bed,...radii)
  }
  return new Float32Array(out)
}
/** Ground the crew chose clear: x, z and radius. */
export const clearGround=()=>new Float32Array(benches().flatMap(b=>[b.x,b.z,b.r]))
