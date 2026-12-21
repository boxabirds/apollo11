import common from './common.wgsl?raw'
import film from './film.wgsl?raw'
import globe from './globe.wgsl?raw'
import shared from './bank.wgsl?raw'
import draw from './recoveryClouds.wgsl?raw'
import {recoveryFrame,recoveryWidth} from '../flight/recoveryAir.ts'

const levels=7
const strips=16        // One a frame, so that loading never stalls a picture
const format:GPUTextureFormat='rgba8unorm'
type Sources={sampler:GPUSampler,repeat:GPUSampler,clouds:GPUTextureView,patches:GPUTextureView,noise:GPUTextureView}

/** The map of cloud over the recovery area, 512 km wide at 250 m a pixel. */
export class RecoveryClouds{
  readonly texture:GPUTexture
  private readonly sketch:GPUTexture
  private readonly place:GPUBuffer
  private pipes?:GPURenderPipeline[]
  private groups:GPUBindGroup[][]=[]
  private next=0
  ready=false
  constructor(readonly d:GPUDevice,readonly size:number){
    const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC
    this.texture=d.createTexture({label:'Recovery clouds',size:[size,size],mipLevelCount:levels,format,usage})
    this.sketch=d.createTexture({label:'Recovery cloud relief',size:[size,size],format,usage})
    this.place=d.createBuffer({size:48,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM})
    const {centre,along,across}=recoveryFrame
    d.queue.writeBuffer(this.place,0,new Float32Array([...centre,recoveryWidth,...along,0,...across,0]))
  }
  async compile(s:Sources){
    const d=this.d,module=d.createShaderModule({label:'Recovery clouds',code:common+film+globe+shared+draw})
    const info=await module.getCompilationInfo()
    for(const m of info.messages)if(m.type==='error')throw Error('Recovery clouds '+m.lineNum+' '+m.message)
    const pipes=await Promise.all(['relief','surroundings','smaller'].map(entryPoint=>d.createRenderPipelineAsync({label:entryPoint,layout:'auto',
      vertex:{module,entryPoint:'fullscreen'},fragment:{module,entryPoint,targets:[{format}]}})))
    const edge=d.createSampler({minFilter:'linear',magFilter:'linear'})
    const bind=(pipe:GPURenderPipeline,index:number,list:[number,GPUBindingResource][])=>
      d.createBindGroup({layout:pipe.getBindGroupLayout(index),entries:list.map(([binding,resource])=>({binding,resource}))})
    const at:GPUBindingResource={buffer:this.place},empty=(p:GPURenderPipeline,k:number)=>bind(p,k,[])
    const from=this.sketch.createView()
    this.groups=[
      // The relief reads only the size of its source, so any map of that size serves.
      [empty(pipes[0],0),bind(pipes[0],1,[[0,s.sampler],[3,s.clouds],[10,s.noise],[11,s.repeat],[16,s.patches]]),bind(pipes[0],2,[[0,at],[1,this.level(0)]])],
      [empty(pipes[1],0),empty(pipes[1],1),bind(pipes[1],2,[[0,at],[1,from],[2,edge]])],
      ...Array.from({length:levels-1},(_,i)=>[empty(pipes[2],0),empty(pipes[2],1),bind(pipes[2],2,[[1,this.level(i)],[2,edge]])])]
    this.pipes=pipes
  }
  private level(baseMipLevel:number){return this.texture.createView({baseMipLevel,mipLevelCount:1})}
  /** Draw the next strip. Returns true once, on the frame that completes the map. */
  advance(enc:GPUCommandEncoder){
    if(this.ready&&this.groups.length){this.sketch.destroy();this.place.destroy();this.groups=[]}
    if(!this.pipes||this.ready)return false
    const n=this.next++,shading=n>=strips,height=this.size/strips,from=(n%strips)*height
    const pass=(target:GPUTextureView,pipe:number,set:number,strip=false)=>{
      const p=enc.beginRenderPass({colorAttachments:[{view:target,loadOp:strip&&from?'load':'clear',storeOp:'store'}]})
      p.setPipeline(this.pipes![pipe])
      this.groups[set].forEach((g,i)=>p.setBindGroup(i,g))
      if(strip)p.setScissorRect(0,from,this.size,height)
      p.draw(3)
      p.end()
    }
    pass(shading?this.level(0):this.sketch.createView(),shading?1:0,shading?1:0,true)
    if(n<2*strips-1)return false
    for(let i=1;i<levels;i++)pass(this.level(i),2,i+1)
    return this.ready=true
  }
}
