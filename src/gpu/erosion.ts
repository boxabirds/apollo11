import {DataUtils} from 'three'
import {erosionColumns,erosionRadius,radialColumn,type Source} from '../flight/erosion.ts'
import {ground} from '../flight/terrain.ts'
import type {Textures} from './textures.ts'

// A one-dimensional radial quadrature and a ground-height patch keep the
// path integral independent of both viewport resolution and frame rate.
const size=129,spacing=1.25
const half=DataUtils.toHalfFloat
export class ErosionPass {
  readonly bind:GPUBindGroup
  get layout(){return this.pipeline.getBindGroupLayout(1)}
  private profile:GPUTexture
  private bed:GPUTexture
  private data:GPUBuffer
  private columns=new Uint16Array(4*erosionColumns)
  private patch=new Uint16Array(size*size)
  private shift=new Uint16Array(size*size)
  private state=new Float32Array(16)
  private x=Infinity
  private z=Infinity
  constructor(private d:GPUDevice,private pipeline:GPURenderPipeline,tex:Textures,
    shadow:GPUTexture,compare:GPUSampler,repeat:GPUSampler){
    const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
    this.profile=d.createTexture({label:'Ejecta columns',size:[erosionColumns,1],format:'rgba16float',usage})
    this.bed=d.createTexture({label:'Erosion heights',size:[size,size],format:'r16float',usage})
    this.data=d.createBuffer({size:this.state.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    this.bind=d.createBindGroup({layout:pipeline.getBindGroupLayout(1),entries:[
      {binding:0,resource:tex.lightSampler},{binding:8,resource:shadow.createView()},{binding:9,resource:compare},
      {binding:10,resource:tex.get('noise')},{binding:11,resource:repeat},
      {binding:21,resource:this.bed.createView()},{binding:22,resource:this.profile.createView()},
      {binding:23,resource:{buffer:this.data}}
    ]})
  }
  centre(x:number,z:number){
    if(Math.max(Math.abs(x-this.x),Math.abs(z-this.z))<4)return
    // Snap by a whole number of cells, so translating the grid changes
    // neither the heights in the overlap nor their interpolation.
    const cx=Math.round(x/spacing)*spacing
    const cz=Math.round(z/spacing)*spacing
    const dx=(cx-this.x)/spacing,dz=(cz-this.z)/spacing
    const edge=(size-1)/2
    // A translating manual hover exposes only a few strips of terrain.
    // Preserve the exact half floats already sampled in the overlap.
    for(let j=0,k=0;j<size;j++){
      const v=j+dz
      for(let i=0;i<size;i++){
        const u=i+dx
        this.shift[k++]=u>=0&&u<size&&v>=0&&v<size?this.patch[v*size+u]:
          half(ground(cx+spacing*(i-edge),cz+spacing*(j-edge)))
      }
    }
    const old=this.patch
    this.patch=this.shift
    this.shift=old
    this.x=cx;this.z=cz
    this.d.queue.writeTexture({texture:this.bed},this.patch,{bytesPerRow:2*size},[size,size])
  }
  draw(enc:GPUCommandEncoder,hdr:GPUTexture,frame:GPUBindGroup,depth:GPUBindGroup,q:Source){
    this.centre(q.x,q.z)
    const a=this.columns
    for(let j=0;j<erosionColumns;j++){
      const p=radialColumn(q,(j+.5)*erosionRadius/erosionColumns)
      a[4*j]=half(p.tau)
      a[4*j+1]=half(p.y)
      a[4*j+2]=half(p.upper)
      a[4*j+3]=half(p.age)
    }
    const d=this.d
    this.state.set([q.x,q.y,q.z,q.radius,q.dx,q.dz,q.angleX,q.angleZ,
      this.x,this.z,1/(spacing*size),1/erosionRadius,q.seconds,q.off,q.height,q.mass])
    d.queue.writeTexture({texture:this.profile},a,{bytesPerRow:a.byteLength},[erosionColumns,1])
    d.queue.writeBuffer(this.data,0,this.state)
    const pass=enc.beginRenderPass({label:'Descent ejecta',colorAttachments:[{view:hdr.createView(),loadOp:'load',storeOp:'store'}]})
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0,frame)
    pass.setBindGroup(1,this.bind)
    pass.setBindGroup(2,depth)
    pass.draw(3)
    pass.end()
  }
}
