import common from './common.wgsl?raw'
import frame from './weatherField.wgsl?raw'
import {cloudBanks,extinction,windProfile} from '../flight/localWeather.ts'
import noise from './condense.wgsl?raw'
import bake from './cloudLight.wgsl?raw'
import integrate from './weather.wgsl?raw'
import twilight from './twilight.wgsl?raw'
import bank from './bank.wgsl?raw'
import marine from './marineBank.wgsl?raw'
import {recoveryPlace,recoveryWidth} from '../flight/recoveryAir.ts'
import type {RecoveryClouds} from './recoveryClouds.ts'
import type {Frame} from './geometry.ts'
import {sameAreas,type Area} from './ports.ts'
import {DEG} from '../flight/math.ts'

const values=(label:string,data:number[])=>'const '+label+'=array<f32,4>('+data.map(x=>x.toFixed(9)).join(',')+');\n'
const field=values('baseHeight',cloudBanks.map(c=>c.base))+values('thickness',cloudBanks.map(c=>c.thickness))+
  values('domain',cloudBanks.map(c=>c.domain))+values('extinction',cloudBanks.map(c=>extinction(c.grams,c.microns)))+
  'const windLevels=array<vec2f,20>('+cloudBanks.flatMap((_,i)=>windProfile(i)).map(([x,y])=>
    'vec2f('+x.toFixed(5)+','+y.toFixed(5)+')').join(',')+');\n'+frame

const format:GPUTextureFormat='rgba16float'
const group=(d:GPUDevice,layout:GPUBindGroupLayout,resources:Record<number,GPUBindingResource>)=>
  d.createBindGroup({layout,entries:Object.entries(resources).map(([id,resource])=>({binding:+id,resource}))})

function weatherTarget(d:GPUDevice,compact:boolean){
  const size=compact?[416,256,4]:[704,432,4]
  const map=d.createTexture({label:'Cloud radiance, depth, shadows and environment',size,format,
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
  const view=map.createView({dimension:'2d-array'})
  const layers:GPUTextureView[]=[]
  for(let i=0;i<4;i++)layers.push(map.createView({dimension:'2d',baseArrayLayer:i,arrayLayerCount:1}))
  return {map,view,layers,size}
}

// Four 3D condensate fields are illuminated once in local north/east
// coordinates. Wind moves those volumes through the camera's ray bundle.
// The integrated colour, depth bins, sunlight and reflected hemisphere
// share one texture slot even on the minimum WebGPU device.
export class Weather{
  readonly field:GPUTexture
  private readonly full:ReturnType<typeof weatherTarget>
  private small?:ReturnType<typeof weatherTarget>
  private target:ReturnType<typeof weatherTarget>
  private grid!:GPUBuffer
  get compact(){return this.target!==this.full}
  get view(){return this.target.view}
  get map(){return this.target.map}
  get size(){return this.target.size}
  get layers(){return this.target.layers}
  private readonly basis:GPUTexture
  private readonly sampler:GPUSampler
  private camera!:GPURenderPipeline
  private reflected!:GPURenderPipeline
  private input!:GPUBindGroup
  private inputs!:Record<number,GPUBindingResource>
  private slots!:GPUBindGroupLayout
  private readonly place=new Float32Array(8)
  private readonly placeBuffer:GPUBuffer
  private lastTime=-1e9
  private lastPosition=[1e9,1e9,1e9]
  private lastType=-1
  private priorView?:Float32Array
  private priorAreas?:Area[]
  private readonly step:number
  private readonly length:number
  private readonly height:number
  constructor(readonly d:GPUDevice,readonly mobile:boolean){
    this.target=this.full=weatherTarget(d,mobile)
    this.step=mobile?68:96
    this.length=mobile?192:256
    this.height=mobile?96:128
    this.field=this.volume('Cloud water and optical depth',this.length,this.height)
    this.placeBuffer=d.createBuffer({size:32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM})
    this.basis=this.volume('Periodic cloud eddies',this.step,this.step)
    this.sampler=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'})
  }
  private volume(label:string,n:number,height:number){
    return this.d.createTexture({label,size:[n,n,height],dimension:'3d',format:'rgba8unorm',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  }
  async compile(globals:GPUBindGroupLayout){
    const d=this.d
    const build=async(label:string,code:string)=>{
      const module=d.createShaderModule({label,code})
      const info=await module.getCompilationInfo()
      for(const m of info.messages){
        if(m.type==='error')throw Error(label+' '+m.lineNum+' '+m.message+'\n'+code.split('\n')[m.lineNum-1])
        console.warn(m.message)
      }
      return module
    }
    const [form,water,scene]=await Promise.all([
      build('Cloud eddies',noise),build('Cloud water',field+bake),build('Atmospheric scattering',common+twilight+field+bank+integrate+marine)])
    const volume=this.slots=d.createBindGroupLayout({entries:[
      ...[21,22].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,texture:{viewDimension:'3d' as const}})),
      {binding:23,visibility:GPUShaderStage.FRAGMENT,sampler:{}},{binding:24,visibility:GPUShaderStage.FRAGMENT,buffer:{}},
      {binding:25,visibility:GPUShaderStage.FRAGMENT,texture:{}},{binding:26,visibility:GPUShaderStage.FRAGMENT,buffer:{}}]})
    const layout=d.createPipelineLayout({bindGroupLayouts:[globals,volume]})
    const render=(entryPoint:string,count:number)=>d.createRenderPipelineAsync({label:entryPoint,layout,
      vertex:{module:scene,entryPoint:'fullscreen'},fragment:{module:scene,entryPoint,targets:Array.from({length:count},()=>({format}))}})
    const compute=(module:GPUShaderModule,entryPoint:string)=>d.createComputePipelineAsync({label:entryPoint,layout:'auto',compute:{module,entryPoint}})
    const [generate,condense,light,camera,reflected]=await Promise.all([compute(form,'form'),compute(water,'condense'),
      compute(water,'lightCloud'),render('weatherCamera',3),render('weatherReflection',1)])
    this.camera=camera
    this.reflected=reflected
    const temp=this.volume('Condensate',this.length,this.height)
    const basis=this.basis.createView(),density=temp.createView(),fieldView=this.field.createView()
    const e=d.createCommandEncoder({label:'Initial cloud field'})
    const step=(pipe:GPUComputePipeline,images:Record<number,GPUBindingResource>,cols:number,height:number)=>{
      const pass=e.beginComputePass()
      pass.setPipeline(pipe)
      pass.setBindGroup(0,group(d,pipe.getBindGroupLayout(0),images))
      pass.dispatchWorkgroups(cols,cols,height)
      pass.end()
    }
    step(generate,{0:basis},this.step/4,this.step/4)
    step(condense,{0:density,1:this.sampler,2:basis},this.length/8,this.height/4)
    step(light,{0:fieldView,1:this.sampler,3:density},this.length/8,this.height/4)
    d.queue.submit([e.finish()])
    temp.destroy()
    const buffer=this.grid=d.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM})
    d.queue.writeBuffer(buffer,0,new Float32Array([this.size[0],this.size[1],this.mobile?.78:1,0]))
    const clear=d.createTexture({size:[1,1],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
    this.inputs={21:basis,22:fieldView,23:this.sampler,24:{buffer},25:clear.createView(),26:{buffer:this.placeBuffer}}
    this.input=group(d,volume,this.inputs)
  }
  // Only the projected weather changes. Reuse the same lit 3D field.
  select(compact:boolean){
    const target=compact&&!this.mobile?(this.small??=weatherTarget(this.d,true)):this.full
    if(target===this.target)return false
    this.target=target
    this.d.queue.writeBuffer(this.grid,0,new Float32Array(this.size.slice(0,2)))
    this.priorView=undefined
    this.lastType=-1
    return true
  }
  /** Build the Pacific clouds on the finished map of the recovery area. */
  recover(map:RecoveryClouds){
    this.inputs[25]=map.texture.createView()
    this.input=group(this.d,this.slots,this.inputs)
    this.priorView=undefined
    this.lastType=-1
  }
  /** `areas`: the parts of the picture that look out of a cabin. Everything, if not given. */
  run(enc:GPUCommandEncoder,f:Frame,camera:GPUBindGroup,areas?:Area[]){
    if(f.air<=.0001||f.mode===6){this.priorView=undefined;return}
    const u=f.params,old=this.priorView
    // A stationary camera during a pause can reuse the physical solution.
    let same=!!old&&sameAreas(this.priorAreas,areas)
    this.priorAreas=areas
    if(old)for(const i of [32,33,34,36,37,38,40,41,42,43,44,45,46,47,48,49,50,51,60,61,64,65,66,67,100,102,107,120,121,122]){
      if(u[i]!==old[i]){same=false;break}
    }
    if(same)return
    if(old)old.set(u)
    else this.priorView=u.slice()
    const pacific=f.mode===4
    if(pacific&&f.basis){
      const p=recoveryPlace(f.latitude*DEG,f.longitude*DEG,f.weatherTime,f.basis,this.place)
      // The flight's own position stops at the water. From there the capsule drifts.
      if(u[120]>0){p[0]+=p[4]*u[121]+p[6]*u[122];p[1]+=p[5]*u[121]+p[7]*u[122]}
      p[2]=recoveryWidth
      this.d.queue.writeBuffer(this.placeBuffer,0,this.place)
    }
    const render=(pipe:GPURenderPipeline,views:GPUTextureView[],parts?:Area[])=>{
      const pass=enc.beginRenderPass({label:pipe.label,colorAttachments:views.map(view=>({view,loadOp:'clear',storeOp:'store'}))})
      pass.setPipeline(pipe)
      pass.setBindGroup(0,camera)
      pass.setBindGroup(1,this.input)
      if(parts){
        const [w,h]=this.size
        // The middle of the map also dims the sunbeam in the cabin (cabinSun).
        for(const [l,t,r,b] of [...parts,[.5-1/w,.5-1/h,.5+1/w,.5+1/h]]){
          const x=Math.floor(l*w),y=Math.floor(t*h)
          pass.setScissorRect(x,y,Math.min(w,Math.ceil(r*w))-x,Math.min(h,Math.ceil(b*h))-y)
          pass.draw(3)
        }
      }else pass.draw(3)
      pass.end()
    }
    render(this.camera,this.layers.slice(0,3),areas)
    const time=f.weatherTime
    const eye=f.cam.eye
    const x=eye.x+(pacific?this.place[0]:u[120]),z=eye.z+(pacific?this.place[1]:0),y=f.altitude+eye.y
    if(f.mode!==this.lastType||Math.abs(time-this.lastTime)>1.9||
      Math.hypot(x-this.lastPosition[0],z-this.lastPosition[2],y-this.lastPosition[1])>36){
      render(this.reflected,[this.layers[3]])
      this.lastType=f.mode
      this.lastTime=time
      this.lastPosition=[x,y,z]
    }
  }
}
