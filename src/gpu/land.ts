import {treadPose} from './tracks.ts'
import {pebbleLimit,type Bed} from '../world/pebbles.ts'
import {clearGround,rockOutlines} from '../flight/rocks.ts'
import {bankReach,bankedRock,outline} from '../world/cobbles.ts'
import {workerFailure} from './survey.ts'
import {Mesh,Frame} from './geometry.ts'
import {Textures} from './textures.ts'
import type { Landscape } from '../world/regolith.ts'

type Result={main:Bed,sections:Mesh['sections'],cap?:Landscape,coarse:Landscape,grain?:Uint8Array<ArrayBuffer>}
export class Land{
  private worker?:Worker
  private heightData?:ArrayBuffer
  x=0;z=0
  private stones?:{mesh:Mesh,rings:Uint32Array,high:number}
  private socket?:number[]
  pending=false
  micro=false
  mobile=matchMedia('(pointer: coarse)').matches
  constructor(readonly device:GPUDevice,readonly frame:Frame,readonly tex:Textures){}
  build(dtm?:ArrayBuffer,x=0,z=0,micro=false){
    this.pending=true
    return new Promise<void>((resolve,reject)=>{
      // Install handlers on the same turn the worker starts. A failed
      // module load before the height data arrives must not hang boot.
      if(dtm)this.heightData=dtm
      else if(!this.worker)dtm=this.heightData
      this.worker??=new Worker(new URL('../world/terrain.worker.ts',import.meta.url),{type:'module'})
      const pads=this.frame.scour?.pads
      this.worker.onmessage=({data}:MessageEvent<Result>)=>{
        const {main,coarse,grain,cap}=data
        if(cap)this.frame.replaceMesh('lunarRelief',new Mesh(this.device,cap.vertices,cap.indices))
        const mesh=new Mesh(this.device,main.vertices,main.indices)
        mesh.sections=data.sections
        mesh.coarse=new Mesh(this.device,coarse.vertices,coarse.indices)
        this.stones={mesh,rings:main.rings,high:main.high}
        this.frame.replaceMesh('terrain',mesh)
        if(grain)this.tex.data('regolith',grain,1024,1024)
        this.x=x;this.z=z;this.micro=micro;this.socket=pads?.[0]
        this.pending=false
        resolve()
      }
      this.worker.onerror=e=>{this.worker?.terminate();this.worker=undefined;this.pending=false;reject(workerFailure(e))}
      this.worker.postMessage({dtm,mobile:this.mobile,x,z,micro,pads,
        rocks:rockOutlines(x,z,bankReach,bankedRock,outline),benches:clearGround()})
    })
  }
  visible(f:Frame){
    if(!this.stones)return
    const {mesh,rings,high}=this.stones
    const eye=f.cam.eye
    // Fragments settle completely by 10.6 m (settleChip in surface.wgsl).
    const far=10.8
    const radius=f.fieldLight&&eye.y<high+far?far+Math.hypot(eye.x-this.x,eye.z-this.z):0
    mesh.length=pebbleLimit(rings,radius)
    // The rings are about the patch, and the walk goes well off its centre.
    // Leave out every wedge that has sunk from where the eye is.
    if(radius)for(const part of mesh.sections??[])if(part.chips){
      const dx=Math.max(0,Math.abs(part.x-eye.x)-part.dx),dz=Math.max(0,Math.abs(part.z-eye.z)-part.dz)
      part.sunk=dx*dx+dz*dz>far*far
    }
  }
  follow(x:number,z:number){
    const tracks=this.frame.tracks
    const pad=this.frame.scour?.pads?.[0]
    const landed=pad&&(!this.socket||Math.hypot(this.socket[0]-pad[0],this.socket[1]-pad[1])>.08)
    if(tracks?.detail){
      const {x:px,z:pz,cut}=tracks.detail
      const mark=tracks.marks[0]
      if(Math.hypot(x-px,z-pz)<13.5){
        if(landed||!this.micro||Math.hypot(px-this.x,pz-this.z)>.01){
          if(!this.pending)void this.build(undefined,px,pz,true).catch(console.warn)
        }else if(mark&&this.frame.params[127]!==2){
          if(cut)this.frame.params.set([px,pz,cut.yaw,cut.progress-4],124)
          else this.frame.params.set(treadPose(mark,tracks.x,tracks.z),124)
        }
        return
      }
    }
    if(this.pending||!landed&&Math.hypot(x-this.x,z-this.z)<16)return
    void this.build(undefined,Math.round(x),Math.round(z)).catch(console.warn)
  }
}
