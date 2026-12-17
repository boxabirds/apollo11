import {Matrix4} from 'three'
import {V,download,type Frame} from './geometry.ts'
import {launchCloud,smokeHeader,padGround,padTop,trenchMouth,trenchNorth,trenchFeed,flameFlicker,bakeInterval,cloudEnd,type SmokeHeader} from '../world/launchCloud.ts'
import bake from './launchCloudBake.wgsl?raw'
import image from './launchCloud.wgsl?raw'

const hdr:GPUTextureFormat='rgba16float'
// Extinction of the densest smoke per metre. A 9 m path hides what is behind.
const extinction=.5
// Flame radius that hides the cloud behind it, and the reach of its light.
const flameCore=7,flameReach=150
// The fires as lights on the smoke, on the scale where full sunlight is about 1.5:
// the engine column, and each end of the trench, metres below the pad surface.
const columnPower=26,blazePower=260,blazeDepth=8,mouthOut=22
const lowSun=.15           // sine of the Sun's height below which shadows are bounded as if it stood there
const coarseAbove=2e6      // output pixels above which the coarse pass drops from a half to a third
const idleFrames=900       // renders without a cloud before its volumes are given back
// Light is smoother than smoke: its grid has half as many cells along each side.
const lightShare=.5
type Size={grid:[number,number,number],steps:number,detail:number}
// Cells north, east and up. The solved frames are 128 x 64 x 48.
const sizes:Size[]=[
  {grid:[96,48,36],steps:52,detail:0},
  {grid:[160,80,56],steps:42,detail:1}
]
type Coarse={width:number,height:number,factor:number,views:GPUTextureView[],textures:GPUTexture[],group:GPUBindGroup}
type Solved={header:SmokeHeader,textures:GPUTexture[],smoke:GPUTextureView[],flow:GPUTextureView[]}

// Exhaust and steam around Pad 39A. See src/world/launchCloud.ts for the
// solved frames and docs/audit/launch.md for what is fitted and what is not.
export class LaunchCloud{
  private blend!:GPUComputePipeline
  private illuminate!:GPUComputePipeline
  private march!:GPURenderPipeline
  private output!:GPURenderPipeline
  private readonly sampler:GPUSampler
  private readonly bakeData:GPUBuffer
  private readonly view:GPUBuffer
  private readonly state=new Float32Array(48)
  private readonly baked=new Float32Array(44)
  private volumes?:{size:Size,textures:GPUTexture[],views:GPUTextureView[],illuminate:GPUBindGroup,image:GPUBindGroup}
  private pairs=new Map<number,GPUBindGroup>()
  private coarse?:Coarse
  /** Layout of the coarse image, for passes that must be hidden by the cloud. */
  readonly veilLayout:GPUBindGroupLayout
  private readonly clearAir:GPUBindGroup
  private solved?:Solved
  private loading?:Promise<void>
  private idle=0
  private pair=0
  private lastTime=NaN
  private lastFlame=''
  private dirty=false
  active=false
  /** Share of daylight and of firelight drawn in the smoke, to look at each alone. */
  readonly show=[1,1]
  /** Set when the solved frames could not be read. The launch goes on without its cloud. */
  failure=''
  private scissor:[number,number,number,number]=[0,0,1,1]
  constructor(private readonly d:GPUDevice,private readonly mobile:boolean){
    this.sampler=d.createSampler({minFilter:'linear',magFilter:'linear'})
    const uniform=(size:number)=>d.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    this.bakeData=uniform(this.baked.byteLength)
    this.view=uniform(this.state.byteLength)
    this.veilLayout=d.createBindGroupLayout({entries:[4,5].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,texture:{}}))})
    const empty=d.createTexture({label:'No launch cloud',size:[1,1],format:hdr,usage:GPUTextureUsage.TEXTURE_BINDING}).createView()
    this.clearAir=d.createBindGroup({layout:this.veilLayout,entries:[4,5].map(binding=>({binding,resource:empty}))})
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
      {binding:3,visibility:frag,sampler:{}},
      {binding:6,visibility:frag,texture:{viewDimension:'3d'}}]})
    const [solve,scene]=await Promise.all([build('Launch cloud grid',bake),
      build('Launch cloud',common+(multisampled?image:image.replace('texture_depth_multisampled_2d','texture_depth_2d')))])
    const compute=(entryPoint:string)=>d.createComputePipelineAsync({label:'Launch cloud '+entryPoint,layout:'auto',compute:{module:solve,entryPoint}})
    const blend:GPUBlendComponent={srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    ;[this.blend,this.illuminate,this.march,this.output]=await Promise.all([compute('blend'),compute('illuminate'),
      d.createRenderPipelineAsync({label:'Launch cloud march',layout:d.createPipelineLayout({bindGroupLayouts:[...groups,volume]}),
        vertex:{module:scene,entryPoint:'fullscreen'},fragment:{module:scene,entryPoint:'cloudMarch',targets:[{format:hdr},{format:hdr}]}}),
      d.createRenderPipelineAsync({label:'Launch cloud output',layout:d.createPipelineLayout({bindGroupLayouts:[...groups,this.veilLayout]}),
        vertex:{module:scene,entryPoint:'fullscreen'},
        fragment:{module:scene,entryPoint:'cloudOutput',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}})])
    // The title screen shows the launch, and a flight may start seconds before ignition: read the frames now.
    this.loading??=this.load().catch(e=>this.fail(e))
  }
  /** Read the solved frames into volumes: smoke and fire in one, velocity and share of steam in another. */
  private async load(){
    const d=this.d
    const file=await (await download('world/launch-smoke.bin')).arrayBuffer()
    const {header,images}=smokeHeader(file)
    const [nx,ny,nz]=header.dims,[fx,fy,fz]=header.flow
    const width=Math.max(header.columns[0]*nx,header.columns[1]*fx),height=2*header.rows[0]*nz+4*header.rows[1]*fz
    const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d',{willReadFrequently:true})
    if(!ctx)throw Error('No canvas to decode the launch smoke')
    // Phones keep every other cell: an eighth of the memory.
    const k=this.mobile?2:1
    const sx=nx/k,sy=ny/k,sz=nz/k,vx=fx/k,vy=fy/k,vz=fz/k
    const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
    const solved:Solved={header,textures:[],smoke:[],flow:[]}
    const smoke=new Uint8Array(sx*sy*sz*2),flow=new Uint8Array(vx*vy*vz*4)
    for(const [n,f] of header.frames.entries()){
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(file,images+f.at,f.bytes)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      const px=ctx.getImageData(0,0,width,height).data
      // Sheet c of a part that starts at row y0: slices of w by h cells, lowest first.
      const unpack=(to:Uint8Array,channels:number,channel:number,y0:number,w:number,h:number,slices:number,columns:number)=>{
        const ow=w/k,oh=h/k
        for(let s=0;s<slices/k;s++)for(let j=0;j<oh;j++)for(let i=0;i<ow;i++){
          let sum=0
          for(let c=0;c<k*k*k;c++){
            const slice=s*k+(c>>2&1)*(k-1),row=j*k+(c>>1&1)*(k-1),col=i*k+(c&1)*(k-1)
            sum+=px[4*((y0+Math.floor(slice/columns)*h+row)*width+slice%columns*w+col)]
          }
          to[((s*oh+j)*ow+i)*channels+channel]=sum/(k*k*k)
        }
      }
      const tall=header.rows[0]*nz,low=header.rows[1]*fz
      unpack(smoke,2,0,0,nx,nz,ny,header.columns[0])
      unpack(smoke,2,1,tall,nx,nz,ny,header.columns[0])
      for(let c=0;c<4;c++)unpack(flow,4,c,2*tall+c*low,fx,fz,fy,header.columns[1])
      const a=d.createTexture({label:'Launch smoke '+n,size:[sx,sz,sy],dimension:'3d',format:'rg8unorm',usage})
      const b=d.createTexture({label:'Launch flow '+n,size:[vx,vz,vy],dimension:'3d',format:'rgba8unorm',usage})
      d.queue.writeTexture({texture:a},smoke,{bytesPerRow:2*sx,rowsPerImage:sz},[sx,sz,sy])
      d.queue.writeTexture({texture:b},flow,{bytesPerRow:4*vx,rowsPerImage:vz},[vx,vz,vy])
      solved.textures.push(a,b);solved.smoke.push(a.createView());solved.flow.push(b.createView())
    }
    this.solved=solved
    this.lastTime=NaN
  }
  private fail(e:unknown){
    this.failure=e instanceof Error?e.message:String(e)
    console.warn('Launch smoke: '+this.failure)
  }
  private release(){
    this.solved?.textures.forEach(t=>t.destroy())
    this.volumes?.textures.forEach(t=>t.destroy())
    this.solved=undefined;this.volumes=undefined;this.loading=undefined
    this.pairs.clear()
    this.idle=0
  }
  private allocate(size:Size){
    if(this.volumes?.size===size)return this.volumes
    this.volumes?.textures.forEach(t=>t.destroy())
    const d=this.d
    const textures=['Launch cloud density','Launch cloud heat','Launch cloud light'].map((label,i)=>d.createTexture({label,size:i<2?size.grid:size.grid.map(n=>n*lightShare),dimension:'3d',format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING}))
    const views=textures.map(t=>t.createView())
    const [density,heat,light]=views
    const group=(layout:GPUBindGroupLayout,entries:Record<number,GPUBindingResource>)=>d.createBindGroup({layout,
      entries:Object.entries(entries).map(([binding,resource])=>({binding:+binding,resource}))})
    this.lastTime=NaN
    this.pairs.clear()
    return this.volumes={size,textures,views,
      illuminate:group(this.illuminate.getBindGroupLayout(0),{0:{buffer:this.bakeData},5:this.sampler,8:density,10:light}),
      image:group(this.march.getBindGroupLayout(3),{0:{buffer:this.view},1:density,2:light,3:this.sampler,6:heat})}
  }
  private frames(a:number,b:number){
    const key=a*4096+b,s=this.solved!,v=this.volumes!
    let group=this.pairs.get(key)
    if(!group){
      // Scrubbing visits many pairs. They are small, but there is no need to keep them all.
      if(this.pairs.size>64)this.pairs.clear()
      group=this.d.createBindGroup({layout:this.blend.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.bakeData}},{binding:1,resource:s.smoke[a]},{binding:2,resource:s.smoke[b]},
        {binding:3,resource:s.flow[a]},{binding:4,resource:s.flow[b]},{binding:5,resource:this.sampler},
        {binding:6,resource:v.views[0]},{binding:7,resource:v.views[1]}]})
      this.pairs.set(key,group)
    }
    return group
  }
  /** Describe this frame's cloud. Returns false when there is none in view. */
  update(f:Frame,width:number,height:number,quality:number){
    this.active=false
    const site=f.cloud
    if(!site||!this.march||site.time>=cloudEnd){
      // The volumes are for the launch alone: give them back once it is behind.
      if(this.solved&&++this.idle>idleFrames)this.release()
      return false
    }
    this.idle=0
    if(!this.solved){
      this.loading??=this.load().catch(e=>this.fail(e))
      return false
    }
    const frames=this.solved.header.frames
    const cloud=launchCloud(frames,site.time)
    if(!cloud.strength)return false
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
      power=columnPower*level*u[156]*u[156]*flameFlicker(site.time)
    }
    const sun=f.sun.clone().transformDirection(toSite)
    const flame=power>0?[top.x,top.y,top.z,bottom.x,bottom.y,bottom.z].map(v=>v.toFixed(1)).join():''
    const b=this.baked,lo=cloud.lo,box=cloud.size
    if(!(Math.abs(site.time-this.lastTime)<=bakeInterval(site.time))||flame!==this.lastFlame){
      const A=frames[cloud.a],B=frames[cloud.b],late=cloud.a===cloud.b
      b.set([lo[0],lo[1],lo[2],cloud.mix,box[0],box[1],box[2],extinction,sun.x,sun.y,sun.z,cloud.thin,
        top.x,top.y,top.z,power,bottom.x,bottom.y,bottom.z,padGround,
        ...(late?lo:A.lo),cloud.since,...(late?box:A.size),late?0:A.speed,
        ...(late?lo:B.lo),cloud.until,...(late?box:B.size),late?0:B.speed,
        -trenchMouth,trenchNorth,padTop-blazeDepth,site.time,blazePower*trenchFeed(site.time)*flameFlicker(site.time+.37),0,0,0])
      this.d.queue.writeBuffer(this.bakeData,0,b)
      this.pair=cloud.a*4096+cloud.b
      this.frames(cloud.a,cloud.b)
      this.lastTime=site.time;this.lastFlame=flame
      this.dirty=true
    }
    // Screen bounds of the box and of its shadow on the ground. Most of
    // the view holds no cloud, and marching it costs as much as the cloud.
    const vp=new Matrix4().multiplyMatrices(f.cam.vp,site.matrix),e=vp.elements
    let x0=1,x1=-1,y0=1,y1=-1,whole=false
    const toShadow=sun.y>lowSun?1/sun.y:1/lowSun
    const corner=(x:number,y:number,z:number)=>{
      const w=e[3]*x+e[7]*y+e[11]*z+e[15]
      // A corner beside or behind the eye takes the whole view.
      if(w<=1){whole=true;return}
      const cx=(e[0]*x+e[4]*y+e[8]*z+e[12])/w,cy=(e[1]*x+e[5]*y+e[9]*z+e[13])/w
      x0=Math.min(x0,cx);x1=Math.max(x1,cx);y0=Math.min(y0,cy);y1=Math.max(y1,cy)
    }
    for(let i=0;i<8&&!whole;i++){
      const x=lo[0]+(i&1)*box[0],y=lo[1]+(i>>1&1)*box[1],z=lo[2]+(i>>2)*box[2]
      corner(x,y,z)
      if(i>>1&1){const fall=box[1]*toShadow;corner(x-sun.x*fall,lo[1],z-sun.z*fall)}
    }
    if(whole){x0=y0=-1;x1=y1=1}
    x0=Math.max(-1,x0);x1=Math.min(1,x1);y0=Math.max(-1,y0);y1=Math.min(1,y1)
    if(x1<=x0||y1<=y0)return false
    this.scissor=[(x0+1)/2,(1-y1)/2,(x1+1)/2,(1-y0)/2]
    // A third of the output size on large targets and on phones, else half.
    const factor=this.mobile||width*height>coarseAbove?3:2
    const s=this.state
    s.set(toSite.elements,0)
    s.set([lo[0],lo[1],lo[2],site.time,box[0],box[1],box[2],extinction,
      top.x,top.y,top.z,power,bottom.x,bottom.y,bottom.z,flameCore,
      sun.x,sun.y,sun.z,factor,
      padGround,Math.round(size.steps*(quality<.7?.8:1)),cloud.strength,size.detail,
      -trenchMouth-mouthOut,trenchNorth+mouthOut,padTop-blazeDepth,0,this.show[0],this.show[1],0,0],16)
    this.d.queue.writeBuffer(this.view,0,s)
    return this.active=true
  }
  /** Bring the site grid to this mission time when it has moved. */
  solve(enc:GPUCommandEncoder){
    if(!this.active||!this.dirty||!this.volumes)return
    this.dirty=false
    const v=this.volumes
    const pair=this.pairs.get(this.pair)
    if(!pair)return
    for(const [pipe,bind,share] of [[this.blend,pair,1],[this.illuminate,v.illuminate,lightShare]] as const){
      const [x,y,z]=v.size.grid.map(n=>n*share)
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
    return this.coarse={width:w,height:h,factor,textures,views,group:this.d.createBindGroup({layout:this.veilLayout,
      entries:views.map((resource,i)=>({binding:4+i,resource}))})}
  }
  /** This frame's coarse image, or clear air: what hides a sprite drawn after the cloud. */
  veil(){return this.active&&this.coarse?this.coarse.group:this.clearAir}
  private rect(w:number,h:number):[number,number,number,number]{
    const [u0,v0,u1,v1]=this.scissor
    const x=Math.max(0,Math.floor(u0*w)-1),y=Math.max(0,Math.floor(v0*h)-1)
    return [x,y,Math.max(1,Math.min(w,Math.ceil(u1*w)+1)-x),Math.max(1,Math.min(h,Math.ceil(v1*h)+1)-y)]
  }
  /** Integrate the cloud at reduced size, before the pass that composes it. */
  integrate(enc:GPUCommandEncoder,width:number,height:number,commands:GPUBindGroup,noise:GPUBindGroup,depth:GPUBindGroup){
    if(!this.active||!this.volumes)return
    const factor=this.state[35]
    const c=this.target(width,height,factor)
    const march=enc.beginRenderPass({label:'Launch cloud',colorAttachments:c.views.map(view=>({view,loadOp:'clear' as const,storeOp:'store' as const}))})
    march.setPipeline(this.march)
    march.setBindGroup(0,commands);march.setBindGroup(1,noise);march.setBindGroup(2,depth);march.setBindGroup(3,this.volumes.image)
    march.setScissorRect(...this.rect(c.width,c.height))
    march.draw(3)
    march.end()
  }
  /** Compose it into a pass already open on the scene. A pass of its own
   * would load and store the whole target once more. */
  compose(out:GPURenderPassEncoder,width:number,height:number,commands:GPUBindGroup,noise:GPUBindGroup,depth:GPUBindGroup){
    const c=this.coarse
    if(!this.active||!this.volumes||!c)return
    out.setPipeline(this.output)
    out.setBindGroup(0,commands);out.setBindGroup(1,noise);out.setBindGroup(2,depth);out.setBindGroup(3,c.group)
    out.setScissorRect(...this.rect(width,height))
    out.draw(3)
    out.setScissorRect(0,0,width,height)
  }
}
