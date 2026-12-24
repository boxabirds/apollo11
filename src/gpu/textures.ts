import {loading} from './loading.ts'
import {workerFailure,SurveyUnavailable} from './survey.ts'
import {download,baseUrl} from './geometry.ts'
import {installHorizon} from '../world/lunarHorizon.ts'
export class Textures {
  sampler:GPUSampler
  lightSampler:GPUSampler
  mip:GPURenderPipeline
  grey:GPURenderPipeline
  height:GPURenderPipeline
  views=new Map<string,GPUTextureView>()
  textures=new Map<string,GPUTexture>()
  constructor(public device:GPUDevice){
    const d=device
    this.sampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'clamp-to-edge'})
    this.lightSampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})
    const m=d.createShaderModule({label:'Texture mip chain',code:`
      @group(0) @binding(0) var img:texture_2d<f32>;
      @group(0) @binding(1) var smp:sampler;
      struct Pixel { @builtin(position) pos:vec4f, @location(0) uv:vec2f }
      @vertex fn vs(@builtin(vertex_index) i:u32)->Pixel {
        let p=vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
        return Pixel(p,p.xy*vec2f(.5,-.5)+.5);
      }
      @fragment fn fs(p:Pixel)->@location(0) vec4f{
        return textureSample(img,smp,p.uv);
      }`})
    this.mip=d.createRenderPipeline({layout:'auto',vertex:{module:m,entryPoint:'vs'},fragment:{module:m,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}})
    this.height=d.createRenderPipeline({layout:'auto',vertex:{module:m,entryPoint:'vs'},fragment:{module:m,entryPoint:'fs',targets:[{format:'r16float'}]}})
    this.grey=d.createRenderPipeline({layout:'auto',vertex:{module:m,entryPoint:'vs'},fragment:{module:m,entryPoint:'fs',targets:[{format:'r8unorm'}]}})
  }
  async load(key:string,path:string,mips=true,width=0,crop?:readonly [number,number,number]):Promise<Blob>{
    const blob=await (await download(path)).blob()
    const options:ImageBitmapOptions={...(width?{resizeWidth:width,resizeQuality:'high'}:{}),premultiplyAlpha:'none',colorSpaceConversion:'none'}
    const image=crop?await createImageBitmap(blob,crop[0],crop[1],crop[2],crop[2],options):await createImageBitmap(blob,options)
    const w=image.width,h=image.height,d=this.device
    const levels=mips?Math.floor(Math.log2(Math.min(w,h)))+1:1
    const tex=d.createTexture({label:key,size:[w,h],format:'rgba8unorm',mipLevelCount:levels,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    d.queue.copyExternalImageToTexture({source:image},{texture:tex},[w,h])
    image.close()
    this.finish(key,tex,w,h,levels)
    return blob
  }
  data(key:string,bytes:Uint8Array<ArrayBuffer>,w:number,h:number){
    const levels=Math.floor(Math.log2(Math.min(w,h)))+1
    const tex=this.device.createTexture({label:key,size:[w,h],format:'rgba8unorm',mipLevelCount:levels,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    this.device.queue.writeTexture({texture:tex},bytes,{bytesPerRow:4*w},[w,h])
    this.finish(key,tex,w,h,levels)
  }
  async grayscale(key:string,path:string){
    const image=await createImageBitmap(await (await download(path)).blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
    const w=image.width,h=image.height,d=this.device
    const levels=Math.floor(Math.log2(Math.min(w,h)))+1
    const usage=GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT
    const tex=d.createTexture({label:key,size:[w,h],format:'r8unorm',mipLevelCount:levels,usage})
    // A decoded photo is RGBA. Retain one channel for scalar fields so the
    // 8K cloud map has the memory cost of a 4K ordinary texture.
    const staging=d.createTexture({size:[w,h],format:'rgba8unorm',usage:usage|GPUTextureUsage.COPY_SRC})
    d.queue.copyExternalImageToTexture({source:image},{texture:staging},[w,h])
    image.close()
    this.finish(key,tex,w,h,levels,staging)
    staging.destroy()
  }
  lunar(small:boolean){
    const d=this.device
    const worker=new Worker(new URL('../world/lunar.worker.ts',import.meta.url),{type:'module'})
    // Chrome can abandon a module request without reporting an error
    // when a new service worker takes control. Retry only if the map
    // worker has not yet sent any data.
    const updates=navigator.serviceWorker
    const watch=new AbortController()
    return new Promise<void>((resolve,reject)=>{
      if(updates?.controller)updates.addEventListener('controllerchange',
        ()=>reject(new SurveyUnavailable()),{signal:watch.signal})
      worker.onerror=e=>reject(workerFailure(e))
      worker.onmessage=({data})=>{
        if(data.received){loading.add(data.received);return}
        watch.abort()
        if(data.error){reject(data.unavailable?new SurveyUnavailable(data.error):Error(data.error));return}
        const {name,w,h,buffer}=data
        // Half floats are directly filterable in WebGPU. Rebase the approach
        // to the landing site to retain decimetre detail in the near field.
        if(name==='relief')installHorizon(buffer,w,h)
        const levels=name==='relief'?8:4
        const tex=d.createTexture({label:name,size:[w,h],format:name==='wac'?'r8unorm':'r16float',mipLevelCount:levels,
          usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
        d.queue.writeTexture({texture:tex},buffer,{bytesPerRow:w*buffer.BYTES_PER_ELEMENT},[w,h])
        this.finish(name,tex,w,h,levels)
        if(name==='wac')resolve()
      }
      worker.postMessage({small,root:new URL(baseUrl+'world/',document.baseURI).href})
    }).finally(()=>{watch.abort();worker.terminate()})
  }
  private finish(key:string,tex:GPUTexture,w:number,h:number,levels:number,staging?:GPUTexture){
    const d=this.device
    const encoder=d.createCommandEncoder()
    let view=(staging??tex).createView({mipLevelCount:1})
    const pipe=tex.format==='r8unorm'?this.grey:tex.format==='r16float'?this.height:this.mip
    for(let i=staging?0:1;i<levels;i++){
      const group=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:view},{binding:1,resource:this.lightSampler}]})
      view=tex.createView({baseMipLevel:i,mipLevelCount:1})
      const pass=encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]})
      pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end()
    }
    d.queue.submit([encoder.finish()])
    this.textures.get(key)?.destroy()
    this.textures.set(key,tex)
    this.views.set(key,tex.createView())
  }
  pattern(){
    const d=this.device,dim=256
    const tex=d.createTexture({size:[dim,dim],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
    const data=new Uint8Array(dim*dim*4)
    let v=128123
    for(let j=0;j<data.length;j++){v=(Math.imul(1664525,v)+1013904223)>>>0;data[j]=v>>>24}
    for(let j=0;j<dim;j++)for(let i=0;i<dim;i++)data[(j*dim+i)*4+1]=data[((j+17)%dim*dim+(i+37)%dim)*4]
    d.queue.writeTexture({texture:tex},data,{bytesPerRow:4*dim},[dim,dim])
    this.textures.set('noise',tex)
    this.views.set('noise',tex.createView())
  }
  blank(){
    const tex=this.device.createTexture({size:[1,1],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING})
    this.textures.set('blank',tex);this.views.set('blank',tex.createView())
    this.pattern()
  }
  get(name:string){return this.views.get(name)??this.views.get('blank')!}
}
