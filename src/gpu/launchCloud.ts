import {Matrix4} from 'three'
import {V,type Frame} from './geometry.ts'
import {launchCloud,maxParcels,padGround,padTop,trenchMouth,trenchFeed,bakeInterval} from '../world/launchCloud.ts'
import bake from './launchCloudBake.wgsl?raw'
import image from './launchCloud.wgsl?raw'

const hdr:GPUTextureFormat='rgba16float'
// Extinction of the dense core per metre. A 25 m path hides what is behind.
const extinction=.16
// Flame radius that hides the cloud behind it, and the reach of its light.
const flameCore=7,flameReach=150
// Height of the nozzles above the deck over which the cloud loses the flame's
// light: golden in KSC-69PC-442 at 20 m, brown in S69-39526 near 170 m.
const flameFade=[30,330]
// Fire at the trench mouths: metres below the pad surface, strength beside
// the main column's 1, and metres to half of that light.
const mouthDepth=8,mouthFire=.8,mouthReach=50
// Output pixels above which the coarse pass drops from a half to a third.
const coarseAbove=2e6
type Size={grid:[number,number,number],steps:number,detail:number}
const sizes:Size[]=[
  {grid:[72,36,72],steps:52,detail:0},
  {grid:[112,52,112],steps:56,detail:1}
]
type Coarse={width:number,height:number,factor:number,views:GPUTextureView[],textures:GPUTexture[],group:GPUBindGroup}

// Exhaust and steam around Pad 39A. See src/world/launchCloud.ts for the
// parcels and docs/audit/launch.md for what is fitted and what is not.
export class LaunchCloud{
  private gather!:GPUComputePipeline
  private illuminate!:GPUComputePipeline
  private march!:GPURenderPipeline
  private output!:GPURenderPipeline
  private readonly sampler:GPUSampler
  private readonly bakeData:GPUBuffer
  private readonly parcels:GPUBuffer
  private readonly view:GPUBuffer
  private readonly state=new Float32Array(52)
  private readonly baked=new Float32Array(24)
  private volumes?:{size:Size,textures:GPUTexture[],gather:GPUBindGroup,illuminate:GPUBindGroup,image:GPUBindGroup}
  private coarse?:Coarse
  private lastTime=NaN
  private lastFlame=''
  private dirty=false
  active=false
  private scissor:[number,number,number,number]=[0,0,1,1]
  constructor(private readonly d:GPUDevice,private readonly mobile:boolean){
    this.sampler=d.createSampler({minFilter:'linear',magFilter:'linear'})
    const uniform=(size:number)=>d.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    this.bakeData=uniform(this.baked.byteLength)
    this.parcels=uniform(maxParcels*32)
    this.view=uniform(this.state.byteLength)
  }
  async compile(common:string,groups:GPUBindGroupLayout[],multisampled:boolean){
    const d=this.d
    const build=async(label:string,code:string)=>{
      const module=d.createShaderModule({label,code})
      const info=await module.getCompilationInfo()
      for(const m of info.messages){
        const text=label+' '+m.lineNum+':'+m.linePos+' '+m.message+'\n'+code.split('\n')[m.lineNum-1]
        if(m.type==='error')throw Error(text)
        console.warn(text)
      }
      return module
    }
    const frag=GPUShaderStage.FRAGMENT
    const volume=d.createBindGroupLayout({entries:[
      {binding:0,visibility:frag,buffer:{}},
      {binding:1,visibility:frag,texture:{viewDimension:'3d'}},
      {binding:2,visibility:frag,texture:{viewDimension:'3d'}},
      {binding:3,visibility:frag,sampler:{}}]})
    const pair=d.createBindGroupLayout({entries:[4,5].map(binding=>({binding,visibility:frag,texture:{}}))})
    const [solve,scene]=await Promise.all([build('Launch cloud grid',bake),
      build('Launch cloud',common+(multisampled?image:image.replace('texture_depth_multisampled_2d','texture_depth_2d')))])
    const compute=(entryPoint:string)=>d.createComputePipelineAsync({label:'Launch cloud '+entryPoint,layout:'auto',compute:{module:solve,entryPoint}})
    const blend:GPUBlendComponent={srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    ;[this.gather,this.illuminate,this.march,this.output]=await Promise.all([compute('gather'),compute('illuminate'),
      d.createRenderPipelineAsync({label:'Launch cloud march',layout:d.createPipelineLayout({bindGroupLayouts:[...groups,volume]}),
        vertex:{module:scene,entryPoint:'fullscreen'},fragment:{module:scene,entryPoint:'cloudMarch',targets:[{format:hdr},{format:hdr}]}}),
      d.createRenderPipelineAsync({label:'Launch cloud output',layout:d.createPipelineLayout({bindGroupLayouts:[...groups,pair]}),
        vertex:{module:scene,entryPoint:'fullscreen'},
        fragment:{module:scene,entryPoint:'cloudOutput',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}})])
  }
  private allocate(size:Size){
    if(this.volumes?.size===size)return this.volumes
    this.volumes?.textures.forEach(t=>t.destroy())
    const d=this.d
    const textures=['Launch cloud density','Launch cloud light'].map(label=>d.createTexture({label,size:size.grid,dimension:'3d',format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING}))
    const [density,light]=textures.map(t=>t.createView())
    const group=(layout:GPUBindGroupLayout,entries:Record<number,GPUBindingResource>)=>d.createBindGroup({layout,
      entries:Object.entries(entries).map(([binding,resource])=>({binding:+binding,resource}))})
    this.lastTime=NaN
    return this.volumes={size,textures,
      gather:group(this.gather.getBindGroupLayout(0),{0:{buffer:this.bakeData},1:{buffer:this.parcels},2:density}),
      illuminate:group(this.illuminate.getBindGroupLayout(0),{0:{buffer:this.bakeData},3:density,4:this.sampler,5:light}),
      image:group(this.march.getBindGroupLayout(3),{0:{buffer:this.view},1:density,2:light,3:this.sampler})}
  }
  /** Describe this frame's cloud. Returns false when there is none in view. */
  update(f:Frame,width:number,height:number,quality:number){
    this.active=false
    const site=f.cloud
    if(!site||!this.march)return false
    const cloud=launchCloud(site.time)
    if(!cloud.count)return false
    const size=sizes[this.mobile||quality<.7?0:1]
    this.allocate(size)
    const toSite=site.matrix.clone().invert()
    // The S-IC column lights the cloud while it burns in the lower air.
    const u=f.params
    const top=V(),bottom=V()
    let power=0
    if(u[143]>0&&u[156]>0){
      const k=(f.jetCount-1)*16
      top.set(u[140],u[141],u[142]).applyMatrix4(toSite)
      bottom.set(f.jets[k+4],f.jets[k+5],f.jets[k+6]).transformDirection(toSite).multiplyScalar(Math.min(u[158],flameReach)).add(top)
      const level=(u[147]+u[148]+u[149]+u[150]+u[151])/5
      power=level*u[156]*u[156]*(1-Math.min(1,Math.max(0,(top.y-flameFade[0])/(flameFade[1]-flameFade[0]))))
    }
    const sun=f.sun.clone().transformDirection(toSite)
    const flame=power>0?[top.x,top.y,top.z,bottom.x,bottom.y,bottom.z].map(v=>v.toFixed(1)).join():''
    const b=this.baked
    if(!(Math.abs(site.time-this.lastTime)<=bakeInterval(site.time))||flame!==this.lastFlame){
      const lo=cloud.min
      b.set([lo[0],lo[1],lo[2],cloud.count,cloud.max[0]-lo[0],cloud.max[1]-lo[1],cloud.max[2]-lo[2],extinction,sun.x,sun.y,sun.z,0,
        top.x,top.y,top.z,power>0?1:0,bottom.x,bottom.y,bottom.z,padGround,
        cloud.drift[0],cloud.drift[1],cloud.drift[2],cloud.churn])
      this.d.queue.writeBuffer(this.bakeData,0,b)
      this.d.queue.writeBuffer(this.parcels,0,cloud.parcels,0,cloud.count*8)
      this.lastTime=site.time;this.lastFlame=flame
      this.dirty=true
    }
    // Screen bounds of the solved box. A corner behind the eye takes the whole view.
    const vp=new Matrix4().multiplyMatrices(f.cam.vp,site.matrix)
    let x0=1,x1=-1,y0=1,y1=-1,whole=false
    for(let i=0;i<8;i++){
      const p=V(b[0]+(i&1?b[4]:0),b[1]+(i&2?b[5]:0),b[2]+(i&4?b[6]:0))
      const e=vp.elements,w=e[3]*p.x+e[7]*p.y+e[11]*p.z+e[15]
      if(w<=.5){whole=true;break}
      p.applyMatrix4(vp)
      x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)
    }
    if(whole){x0=y0=-1;x1=y1=1}
    x0=Math.max(-1,x0);x1=Math.min(1,x1);y0=Math.max(-1,y0);y1=Math.min(1,y1)
    if(x1<=x0||y1<=y0)return false
    this.scissor=[(x0+1)/2,(1-y1)/2,(x1+1)/2,(1-y0)/2]
    // A third of the output size on large targets and on phones, else half.
    const factor=this.mobile||width*height>coarseAbove?3:2
    const s=this.state
    s.set(toSite.elements,0)
    s.set([b[0],b[1],b[2],site.time,b[4],b[5],b[6],extinction,
      top.x,top.y,top.z,power,bottom.x,bottom.y,bottom.z,flameCore,
      cloud.drift[0],cloud.drift[1],cloud.drift[2],cloud.churn,sun.x,sun.y,sun.z,factor,
      padGround,Math.round(size.steps*(quality<.7?.8:1)),cloud.strength,size.detail,
      trenchMouth,padTop-mouthDepth,mouthFire*trenchFeed(site.time),mouthReach],16)
    this.d.queue.writeBuffer(this.view,0,s)
    return this.active=true
  }
  /** Solve the site grid when mission time has moved. */
  solve(enc:GPUCommandEncoder){
    if(!this.active||!this.dirty||!this.volumes)return
    this.dirty=false
    const v=this.volumes,[x,y,z]=v.size.grid
    for(const [pipe,bind] of [[this.gather,v.gather],[this.illuminate,v.illuminate]] as const){
      const pass=enc.beginComputePass({label:pipe.label})
      pass.setPipeline(pipe)
      pass.setBindGroup(0,bind)
      pass.dispatchWorkgroups(Math.ceil(x/4),Math.ceil(y/4),Math.ceil(z/4))
      pass.end()
    }
  }
  private target(width:number,height:number,factor:number){
    const w=Math.ceil(width/factor),h=Math.ceil(height/factor)
    const c=this.coarse
    if(c&&c.width===w&&c.height===h)return c
    c?.textures.forEach(t=>t.destroy())
    const textures=['Launch cloud radiance','Launch cloud span'].map(label=>this.d.createTexture({label,size:[w,h],format:hdr,
      usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}))
    const views=textures.map(t=>t.createView())
    return this.coarse={width:w,height:h,factor,textures,views,group:this.d.createBindGroup({layout:this.output.getBindGroupLayout(3),
      entries:views.map((resource,i)=>({binding:4+i,resource}))})}
  }
  draw(enc:GPUCommandEncoder,target:GPUTextureView,width:number,height:number,commands:GPUBindGroup,noise:GPUBindGroup,depth:GPUBindGroup){
    if(!this.active||!this.volumes)return
    const factor=this.state[39]
    const c=this.target(width,height,factor)
    const [u0,v0,u1,v1]=this.scissor
    const rect=(w:number,h:number):[number,number,number,number]=>{
      const x=Math.max(0,Math.floor(u0*w)-1),y=Math.max(0,Math.floor(v0*h)-1)
      return [x,y,Math.max(1,Math.min(w,Math.ceil(u1*w)+1)-x),Math.max(1,Math.min(h,Math.ceil(v1*h)+1)-y)]
    }
    const march=enc.beginRenderPass({label:'Launch cloud',colorAttachments:c.views.map(view=>({view,loadOp:'clear' as const,storeOp:'store' as const}))})
    march.setPipeline(this.march)
    march.setBindGroup(0,commands);march.setBindGroup(1,noise);march.setBindGroup(2,depth);march.setBindGroup(3,this.volumes.image)
    march.setScissorRect(...rect(c.width,c.height))
    march.draw(3)
    march.end()
    const out=enc.beginRenderPass({label:'Launch cloud output',colorAttachments:[{view:target,loadOp:'load',storeOp:'store'}]})
    out.setPipeline(this.output)
    out.setBindGroup(0,commands);out.setBindGroup(1,noise);out.setBindGroup(2,depth);out.setBindGroup(3,c.group)
    out.setScissorRect(...rect(width,height))
    out.draw(3)
    out.end()
  }
}
