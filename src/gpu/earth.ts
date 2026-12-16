import {download, type Frame} from './geometry.ts'
import {clamp,wrap} from '../flight/math.ts'

// Four cache slots, each a 30-degree region of NASA's July map. Replace a
// slot only after decode, so no previous region is sampled at a new location.
// The 4K overview remains resident even if a high-detail file is unavailable.
export class EarthDetail{
  readonly size=matchMedia('(pointer: coarse)').matches?903:1806
  readonly texture:GPUTexture
  readonly view:GPUTextureView
  private resident=[-1,-1,-1,-1]
  private request=[-1,-1,-1,-1]
  private wanted=[-1,-1,-1,-1]
  private weight=[0,0,0,0]
  private retryAt=new Map<number,number>()
  private last=0
  constructor(readonly device:GPUDevice){
    this.texture=device.createTexture({label:'Low Earth orbit',size:[this.size,this.size,4],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    this.view=this.texture.createView({dimension:'2d-array'})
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
