import {download, type Frame} from './geometry.ts'
import {clamp,wrap} from '../flight/math.ts'

// The fifth layer holds four repeating patches of satellite cloud, one per
// channel, which globe.wgsl threshold by the coverage of the global cloud map.
// Until they arrive an even grey leaves the global map unmodulated.
const cloudLayer=4,cloudLevels=8
// The sixth is Eagle's crumpled blanket map (scripts/foil.mjs). It rides here
// because a fragment stage may sample only 16 textures and all are taken.
const foilLayer=5
// Then the crew's skin (scripts/heads_maps.py): pores, colour and lines.
const skinLayers=['skin-detail','skin-colour','skin-lines']
const cloudShader=`
@group(0) @binding(0) var image:texture_2d<f32>;
@group(0) @binding(1) var smooth_:sampler;
struct Pixel{@builtin(position) pos:vec4f,@location(0) uv:vec2f}
@vertex fn corner(@builtin(vertex_index) i:u32)->Pixel{
  let p=vec2f(select(-1.,3.,i==1u),select(-1.,3.,i==2u));
  return Pixel(vec4f(p,0.,1.),p*vec2f(.5,-.5)+.5);
}
@fragment fn unpack(p:Pixel)->@location(0) vec4f{
  let half=vec2i(textureDimensions(image)/2u);
  let at=vec2i(p.pos.xy);
  return vec4f(textureLoad(image,at,0).r,textureLoad(image,at+vec2i(half.x,0),0).r,
    textureLoad(image,at+vec2i(0,half.y),0).r,textureLoad(image,at+half,0).r);
}
@fragment fn shrink(p:Pixel)->@location(0) vec4f{return textureSampleLevel(image,smooth_,p.uv,0.);}`

// Four cache slots, each a 30-degree region of NASA's July map. Replace a
// slot only after decode, so no previous region is sampled at a new location.
// The 4K overview remains resident even if a high-detail file is unavailable.
export class EarthDetail{
  readonly size=matchMedia('(pointer: coarse)').matches?903:1806
  readonly texture:GPUTexture
  readonly view:GPUTextureView
  /** Settles when the cloud patches are in place, or have failed to load. */
  readonly patches:Promise<void>
  private resident=[-1,-1,-1,-1]
  private request=[-1,-1,-1,-1]
  private wanted=[-1,-1,-1,-1]
  private weight=[0,0,0,0]
  private retryAt=new Map<number,number>()
  private last=0
  constructor(readonly device:GPUDevice){
    this.texture=device.createTexture({label:'Low Earth orbit',size:[this.size,this.size,foilLayer+1+skinLayers.length],mipLevelCount:cloudLevels,format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    this.view=this.texture.createView({dimension:'2d-array'})
    const encoder=device.createCommandEncoder()
    for(let level=0;level<cloudLevels;level++)this.cloudPass(encoder,level).end()
    device.queue.submit([encoder.finish()])
    this.patches=this.clouds().catch(e=>console.warn('Cloud detail unavailable',e))
    void this.still('foil',foilLayer).catch(e=>console.warn('Blanket folds unavailable',e))
    skinLayers.forEach((name,i)=>void this.still(name,foilLayer+1+i).catch(e=>console.warn('Skin unavailable',e)))
  }
  // The browser resizes each level, which averages the normals as a mip must.
  private async still(name:string,layer:number){
    const blob=await (await download('models/'+name+'.webp')).blob()
    for(let level=0;level<cloudLevels;level++){
      const n=Math.max(1,this.size>>level)
      const image=await createImageBitmap(blob,{resizeWidth:n,resizeHeight:n,resizeQuality:'high',premultiplyAlpha:'none',colorSpaceConversion:'none'})
      this.device.queue.copyExternalImageToTexture({source:image},{texture:this.texture,mipLevel:level,origin:[0,0,layer]},[n,n])
      image.close()
    }
  }
  private cloudView(level:number){
    return this.texture.createView({dimension:'2d',baseArrayLayer:cloudLayer,arrayLayerCount:1,baseMipLevel:level,mipLevelCount:1})
  }
  private cloudPass(encoder:GPUCommandEncoder,level:number){
    return encoder.beginRenderPass({colorAttachments:[{view:this.cloudView(level),loadOp:'clear',storeOp:'store',clearValue:[.5,.5,.5,.5]}]})
  }
  private async clouds(){
    const d=this.device,n=2*this.size
    const image=await createImageBitmap(await (await download('world/cloud-tiles.webp')).blob(),
      {resizeWidth:n,resizeHeight:n,premultiplyAlpha:'none',colorSpaceConversion:'none'})
    const atlas=d.createTexture({size:[n,n],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    d.queue.copyExternalImageToTexture({source:image},{texture:atlas},[n,n])
    image.close()
    const module=d.createShaderModule({label:'Cloud patches',code:cloudShader})
    const pipe=(entryPoint:string)=>d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'corner'},fragment:{module,entryPoint,targets:[{format:'rgba8unorm'}]}})
    const [unpack,shrink]=await Promise.all([pipe('unpack'),pipe('shrink')])
    const sampler=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
    const encoder=d.createCommandEncoder()
    for(let level=0;level<cloudLevels;level++){
      const pass=this.cloudPass(encoder,level),pipeline=level?shrink:unpack
      const entries:GPUBindGroupEntry[]=[{binding:0,resource:level?this.cloudView(level-1):atlas.createView()}]
      if(level)entries.push({binding:1,resource:sampler})
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries}))
      pass.draw(3)
      pass.end()
    }
    d.queue.submit([encoder.finish()])
    atlas.destroy()
  }
  private async fetch(id:number,k:number){
    this.request[k]=id
    try{
      const blob=await (await download('world/detail/'+id+'.webp')).blob()
      if(this.wanted[k]!==id)return
      const image=await createImageBitmap(blob,{resizeWidth:this.size,resizeHeight:this.size,premultiplyAlpha:'none',colorSpaceConversion:'none'})
      try{
        if(this.wanted[k]!==id)return
        this.device.queue.copyExternalImageToTexture({source:image},{texture:this.texture,origin:[0,0,k]},[this.size,this.size])
        this.resident[k]=id
        this.weight[k]=0
      }finally{image.close()}
    }catch{
      this.retryAt.set(id,performance.now()+30000)
    }finally{this.request[k]=-1}
  }
  update(f:Frame){
    const elapsed=clamp(f.clock-this.last,0,.08)
    this.last=f.clock
    // Begin fetching before the local-to-global blend starts. Delaying
    // this to 20 km pops detail under the thinning cloud volume.
    const climb=f.mode===0&&f.altitude>3500
    if(!climb&&f.mode!==1&&f.mode!==4||f.altitude>3e6||f.menu)return
    const x0=Math.floor(5.5+f.longitude/30),y0=clamp(Math.floor(2.5-f.latitude/30),1,3)
    for(let i=0;i<4;i++){
      const x=wrap(x0+i%2,12),y=y0+(i>>1),k=x%2+2*(y%2),id=12*y+x
      this.wanted[k]=id
      if(this.resident[k]!==id&&this.request[k]===-1&&(this.retryAt.get(id)??0)<performance.now()){
        void this.fetch(id,k)
      }
      this.weight[k]=Math.min(1,this.weight[k]+elapsed*3)
      f.params[112+k]=this.resident[k]
      f.params[116+k]=this.weight[k]
    }
  }
}
