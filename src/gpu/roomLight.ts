import {Matrix4} from 'three'
import type {Frame} from './geometry.ts'
import {rooms,placed,openGrid,gridSize,readSidecar,cutMesh,meshHash,WORDS,GRID_SIGNATURE,type Room,type Sidecar} from './rooms.ts'
import {clamp,smooth} from '../flight/math.ts'
import {mappedRange} from './loading.ts'

// The head of the storage buffer, in words (light.wgsl): room count, scene, limb count, first room,
// then two rooms of 44 words and the limbs.
const HEAD=4,ROOM=44,MOST_ROOMS=2,LIMB=8
export const MOST_LIMBS=96
const BODY=HEAD+ROOM*MOST_ROOMS,DATA=BODY+LIMB*MOST_LIMBS
export const bakedMark=-7 // more.y of an instance with light of its own, as in light.wgsl

export type LitRoom={room:number,matrix:Matrix4,flood:number,panel:number,open:number,from:number} // from: the first instance drawn inside
export type LitPlace={room:number,offset:number,matrix:Matrix4,here:Matrix4}

const panelTint:Record<string,number[]>={columbia:[.079,.112,.141],eagle:[.12,.21,.25],whiteRoom:[0,0,0]}
// What the eye still finds in a dark cabin, from the first cabin shader.
const dark:Record<string,number[]>={columbia:[.0065,.0085,.012],eagle:[.007,.0095,.0115],whiteRoom:[0,0,0]}
const sky=[.799,.959,1.29],skyGain=1.32 // as skyIrradiance in surface.wgsl
// Sunlit Earth, Moon or window frames seen from a cabin in space, against direct sunlight. Estimate.
const spaceSky=[.075,.073,.07]

/** Baked light of the rooms: the grids, the places that have their own, and what changes in a frame. */
export class RoomLight{
  buffer:GPUBuffer
  readonly places=new Map<string,LitPlace[]>()
  /** Files that could not be used, and why. */
  readonly refused:string[]=[]
  private grids:(Uint32Array|undefined)[]=rooms.map(()=>undefined)
  private starts:number[]=[]
  private parts:{name:string,side:Sidecar}[]=[]
  private head=new Uint32Array(DATA)
  private f=new Float32Array(this.head.buffer)
  private inverse=new Matrix4()
  constructor(private readonly d:GPUDevice){this.buffer=this.build()}
  static takes(name:string){return Object.values(placed).some(list=>list.includes(name))}
  /** The mesh to draw: cut for its shadows if the sidecar was made for it, as it came if not. */
  fit(name:string,mesh:{vertices:Uint8Array<ArrayBuffer>,indices:Uint32Array<ArrayBuffer>},data?:ArrayBuffer){
    const side=data&&readSidecar(data)
    if(!side||side.hash!==meshHash(mesh.vertices,mesh.indices)){
      this.refused.push(name+(side?' was baked for another mesh':' has no baked light'))
      return mesh
    }
    const cut=cutMesh(mesh.vertices,mesh.indices,side)
    if(cut.vertices.length!==side.count*24){this.refused.push(name+' does not cut as baked');return mesh}
    this.parts.push({name,side})
    return cut
  }
  grid(room:number,data?:ArrayBuffer){
    const u=data&&new Uint32Array(data),size=gridSize(rooms[room])
    if(!u||u[0]!==GRID_SIGNATURE||u[1]!==room||size.some((n,i)=>u[3+i]!==n)){this.refused.push(rooms[room].id+' has no grid');return}
    this.grids[room]=u.subarray(6)
  }
  /** Put all that has arrived into one buffer. The caller binds it again. */
  finish(){
    this.buffer.destroy()
    this.buffer=this.build()
    for(const r of this.refused)console.warn('Room light: '+r)
  }
  private build(){
    const grids=rooms.map((r,i)=>this.grids[i]??openGrid(r))
    let size=DATA
    this.starts=grids.map(g=>{const at=size;size+=g.length;return at})
    this.places.clear()
    const put:[number,Uint32Array][]=grids.map((g,i)=>[this.starts[i],g])
    for(const {name,side} of this.parts)this.places.set(name,side.places.map(p=>{
      const offset=size;size+=side.count*WORDS;put.push([offset,p.light])
      return {room:p.room,offset,matrix:new Matrix4().fromArray(p.matrix),here:new Matrix4()}
    }))
    const b=this.d.createBuffer({label:'Room light',size:4*size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,mappedAtCreation:true})
    const all=new Uint32Array(mappedRange(b,4*size))
    for(const [at,words] of put)all.set(words,at)
    b.unmap()
    return b
  }
  /** Lamp levels, daylight and the crew of this frame. */
  write(q:GPUQueue,f:Frame){
    const {head,f:v}=this,world=f.outside??f
    const count=Math.min(MOST_ROOMS,f.rooms.length),limbs=Math.min(MOST_LIMBS,f.limbCount)
    head[0]=count;head[1]=f.mode;head[2]=limbs;head[3]=Math.max(0,f.rooms.findIndex(r=>r.room===0))
    if(!count){q.writeBuffer(this.buffer,0,head,0,HEAD);return}
    for(let i=0;i<count;i++){
      const lit=f.rooms[i],room:Room=rooms[lit.room],at=HEAD+ROOM*i,e=this.inverse.copy(lit.matrix).invert().elements
      for(let r=0;r<3;r++)for(let c=0;c<4;c++)v[at+4*r+c]=e[r+4*c]
      v.set(room.min,at+12);v[at+15]=room.cell
      const size=gridSize(room)
      head[at+16]=size[0];head[at+17]=size[1];head[at+18]=size[2];head[at+19]=this.starts[lit.room]
      const day=world.air*world.params[132]*world.params[133]*skyGain,sun=(1-world.air)*world.light
      for(let k=0;k<3;k++){
        v[at+20+k]=lit.flood
        v[at+24+k]=lit.panel*panelTint[room.id][k]
        v[at+28+k]=room.panelAxis[k]
        v[at+32+k]=lit.open*(day*sky[k]+sun*spaceSky[k])
        v[at+36+k]=room.skyAxis[k]
        v[at+40+k]=dark[room.id][k]
      }
      v[at+23]=room.feather;v[at+27]=Number(f.reflecting===lit.room)
    }
    v.set(f.limbs.subarray(0,limbs*LIMB),BODY)
    q.writeBuffer(this.buffer,0,head,0,BODY+limbs*LIMB)
  }
}
/** Share of Columbia's windows that is uncovered: the boost cover leaves with the escape tower. */
export const uncovered=(t:number)=>.12+.88*clamp(smooth(197.91,198.19,t)) // the hatch window and one other were clear
