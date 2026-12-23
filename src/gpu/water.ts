import waves from './waves.wgsl?raw'
import water from './water.wgsl?raw'
import common from './common.wgsl?raw'
import twilight from './twilight.wgsl?raw'
import {gridIndices,dataBuffer,type Frame} from './geometry.ts'
import {pacific,patches,windSpeed} from '../flight/sea.ts'
import {Impact} from './impact.ts'
import type {Crossing} from '../flight/hull.ts'
import {TAU} from '../flight/math.ts'
import type {Matrix4} from 'three'

export type WaterFrame={
  seconds:number,contact:number,x:number,z:number,cm:Matrix4,
  trace:Crossing[]
  // x, z, rotor radius and strength for each helicopter over the sea.
  wash?:Float32Array
  // x, z and splashing of each swimmer, and how far the collar is inflated.
  men?:Float32Array
  collar?:number
}
function bindings(d:GPUDevice,p:GPUComputePipeline|GPURenderPipeline,index:number,inputs:Record<number,GPUBindingResource>){
  return d.createBindGroup({layout:p.getBindGroupLayout(index),entries:Object.entries(inputs).map(([i,resource])=>({binding:+i,resource}))})
}
type Kernel={p:GPUComputePipeline,b:GPUBindGroup}
type Steps={x:Kernel,y:Kernel,normal:Kernel,mips:Kernel[]}
type Resources={steps:Steps,mesh:GPUBuffer,draw:GPUBindGroup[],indexCount:number,
  frame:GPUBuffer,clock:GPUBuffer,impact:Impact,field:GPUTexture,slopes:GPUTexture}
const size=256
const layers=patches.length
const levels=8
const hdr='rgba16float'
const washAt=40 // first float of the rotor wash in the uniform
const menAt=washAt+16
const buf=(buffer:GPUBuffer)=>({buffer})
export class Water{
  private setup?:Resources
  private drawTime=-Infinity
  private stages=0
  private inputs:Float32Array<ArrayBuffer>=new Float32Array(menAt+12)
  private ran=false
  static async compile(device:GPUDevice,samples:number,frame:GPUBindGroupLayout){
    const d=device,frag=GPUShaderStage.FRAGMENT
    const compute=d.createShaderModule({label:'Directional waves',code:waves})
    const material=d.createShaderModule({label:'Pacific',code:common+twilight+water})
    for(const shader of [compute,material]){
      const info=await shader.getCompilationInfo()
      for(const message of info.messages){
        if(message.type==='error')throw Error(shader.label+' '+message.lineNum+':'+message.linePos+' '+message.message+'\n'+(shader===compute?waves:common+twilight+water).split('\n')[message.lineNum-1])
        console.warn(message.message)
      }
    }
    const light=d.createBindGroupLayout({entries:[
      {binding:0,visibility:frag,sampler:{}},
      {binding:1,visibility:frag,texture:{viewDimension:'2d-array'}},
      {binding:8,visibility:frag,texture:{sampleType:'depth'}},
      {binding:9,visibility:frag,sampler:{type:'comparison'}},
      {binding:10,visibility:frag,texture:{}},
      {binding:11,visibility:frag,sampler:{}}
    ]})
    const sea=d.createBindGroupLayout({entries:[
      {binding:0,visibility:frag|GPUShaderStage.VERTEX,texture:{viewDimension:'2d-array'}},
      {binding:1,visibility:frag|GPUShaderStage.VERTEX,texture:{viewDimension:'2d-array'}},
      {binding:2,visibility:frag|GPUShaderStage.VERTEX,sampler:{}},
      {binding:3,visibility:frag|GPUShaderStage.VERTEX,buffer:{type:'uniform'}},
      {binding:4,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}},
      {binding:5,visibility:frag|GPUShaderStage.VERTEX,texture:{}}
    ]})
    const layout=d.createPipelineLayout({bindGroupLayouts:[frame,light,sea]})
    const render=d.createRenderPipelineAsync({label:'Wind waves',layout,multisample:{count:samples},
      vertex:{module:material,entryPoint:'polar'},fragment:{module:material,entryPoint:'ocean',targets:[{format:hdr}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'greater'}})
    const spray=d.createRenderPipelineAsync({label:'Impact sheets and spray',layout,multisample:{count:samples},
      vertex:{module:material,entryPoint:'eject'},fragment:{module:material,entryPoint:'spindrift',targets:[{format:hdr,
        blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}}}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'greater'}})
    const fft=await Promise.all(['rows','columns','slopes','level'].map(entryPoint=>d.createComputePipelineAsync({label:entryPoint,layout:'auto',compute:{module:compute,entryPoint}})))
    return new Water(d,await render,await spray,fft,samples===1,material,layout,await Impact.compile(d))
  }
  constructor(private d:GPUDevice,private pipeline:GPURenderPipeline,private spray:GPURenderPipeline,private passes:GPUComputePipeline[],private mobile:boolean,readonly material:GPUShaderModule,readonly layout:GPUPipelineLayout,private impactKernels:GPUComputePipeline[],readonly wet=Impact.coating(d)){}
  private lighting?:GPUBindGroup
  attach(depth:GPUTextureView,sampler:GPUSampler,noise:GPUTextureView,loop:GPUSampler,clouds:GPUTextureView,linear:GPUSampler){
    this.lighting=bindings(this.d,this.pipeline,1,{0:linear,1:clouds,8:depth,9:sampler,10:noise,11:loop})
  }
  initialise(){
    if(this.setup)return
    const d=this.d
    const U=GPUBufferUsage
    const frame=d.createBuffer({size:this.inputs.byteLength,usage:U.UNIFORM|U.COPY_DST})
    const clock=d.createBuffer({size:32,usage:U.UNIFORM|U.COPY_DST})
    const history=d.createBuffer({size:4*size*size*layers,usage:U.STORAGE})
    const temp=d.createBuffer({size:16*size*size*layers,usage:U.STORAGE})
    const sea=pacific()
    const impact=new Impact(d,this.impactKernels,this.wet)
    const h0=d.createBuffer({size:16*size*size*layers,usage:U.STORAGE|U.COPY_DST})
    d.queue.writeBuffer(h0,0,sea.waves)
    const w=dataBuffer(d,Float32Array.from({length:size},(_,i)=>(i%2?Math.sin:Math.cos)(TAU*(i>>1)/size)),U.STORAGE)
    const texture=(label:string,mipLevelCount:number)=>d.createTexture({label,size:[size,size,layers],format:hdr,mipLevelCount,
      usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    const field=texture('Orbital wave displacements',1),slopes=texture('Slope, whitecaps and variance',levels)
    const view=(t:GPUTexture,n:number)=>t.createView({dimension:'2d-array',baseMipLevel:n,mipLevelCount:1})
    const kernel=(i:number,buffers:Record<number,GPUBindingResource>):Kernel=>({p:this.passes[i],b:bindings(d,this.passes[i],0,buffers)})
    const x=kernel(0,{0:buf(clock),1:buf(h0),2:buf(temp),3:buf(w)})
    const y=kernel(1,{2:buf(temp),3:buf(w),4:view(field,0)})
    const normal=kernel(2,{0:buf(clock),5:view(field,0),6:buf(history),7:view(slopes,0)})
    const mips=Array.from({length:levels-1},(_,i)=>kernel(3,{5:view(slopes,i),7:view(slopes,i+1)}))
    const sampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
    const draw=impact.parcels.map(buffer=>bindings(d,this.pipeline,2,{0:view(field,0),1:slopes.createView({dimension:'2d-array'}),2:sampler,3:buf(frame),4:buf(buffer),5:impact.patch.createView()}))
    const cols=this.mobile?338:608,rings=this.mobile?161:269
    const indices=gridIndices(cols+1,rings+1)
    const mesh=dataBuffer(d,indices,U.INDEX)
    this.inputs.set([cols,rings,0,0],8)
    this.inputs.set(patches,12)
    this.setup={frame,clock,impact,field,slopes,steps:{x,y,normal,mips},draw,mesh,indexCount:indices.length}
  }
  run(enc:GPUCommandEncoder,f:Frame){
    this.ran=false
    const w=f.water
    if(!w)return
    this.initialise()
    const {frame,clock,steps}=this.setup!
    const eye=f.cam.eye,h=Math.max(.3,f.altitude+eye.y)
    const real=w.seconds,last=this.drawTime
    const delta=real-last
    const count=h<55?4:h<265?3:h<1260?2:1
    const {impact}=this.setup!
    impact.run(enc,w.contact>=0?w.trace:[])
    const depth=count
    if(this.stages!==depth||Math.abs(delta)>.0001){
      this.d.queue.writeBuffer(clock,0,new Float32Array([real,Math.min(.3,Math.abs(delta)),delta>=0&&delta<.48?Math.min(this.stages,depth):0,0]))
      const commands=enc.beginComputePass({label:'Pacific FFT'})
      const run=({p,b}:Kernel,x:number,y:number,z=1)=>{
        commands.setPipeline(p);commands.setBindGroup(0,b);commands.dispatchWorkgroups(x,y,z)
      }
      run(steps.x,size,depth);run(steps.y,size,depth)
      run(steps.normal,size/8,size/8,depth)
      steps.mips.forEach((step,i)=>{
        const cells=Math.ceil((size>>(i+1))/8)
        run(step,cells,cells,depth)
      })
      commands.end()
      this.stages=depth
      this.drawTime=real
    }
    this.inputs.set([real,w.contact,w.x,w.z,0,0,count,h])
    this.inputs.set(impact.offset,36)
    this.inputs.set(w.cm.clone().invert().elements,16)
    this.inputs.set([Math.hypot(f.cam.forward.x,f.cam.forward.z),Math.atan2(f.cam.forward.x,f.cam.forward.z),windSpeed,w.collar??0],32)
    if(w.wash)this.inputs.set(w.wash,washAt)
    else this.inputs.fill(0,washAt,menAt)
    if(w.men)this.inputs.set(w.men,menAt)
    else this.inputs.fill(0,menAt)
    this.d.queue.writeBuffer(frame,0,this.inputs)
    this.ran=true
  }
  drawSpray(scene:GPURenderPassEncoder,shader=this.spray){
    if(!this.ran||this.inputs[1]<=0)return
    const r=this.setup!
    scene.setPipeline(shader)
    scene.setBindGroup(1,this.lighting!)
    scene.setBindGroup(2,r.draw[r.impact.active])
    scene.drawIndirect(r.impact.parcels[r.impact.active],0)
  }
  draw(scene:GPURenderPassEncoder,shader=this.pipeline){
    if(!this.ran)return
    const r=this.setup!
    scene.setPipeline(shader)
    scene.setBindGroup(1,this.lighting!)
    scene.setBindGroup(2,r.draw[r.impact.active])
    scene.setIndexBuffer(r.mesh,'uint32')
    scene.drawIndexed(r.indexCount)
  }
}
