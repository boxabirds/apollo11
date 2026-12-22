import {Matrix4} from 'three'
import {V,download,type Frame} from './geometry.ts'
import {launchCloud,smokeHeader,trenchFeed,flameFlicker,bakeInterval,cloudEnd,type SmokeHeader} from '../world/launchCloud.ts'
import {fillCloud,ownerLook,uniformFloats,whiteLuminance,type CloudInputs} from '../world/cloudHost.ts'
import {planckTable} from '../world/cloudLight.ts'
import {measuredSun} from '../flight/daylight.ts'
import {CloudGovernor,cloudTiers,type CloudLevel} from './cloudGovernor.ts'
import head from './cloudLook/head.wgsl?raw'
import core from './cloudLook/core.wgsl?raw'
import flame from './cloudLook/flame.wgsl?raw'
import sun from './cloudLook/sun.wgsl?raw'
import camera from './cloudLook/camera.wgsl?raw'
import march from './cloudLook/march.wgsl?raw'
import detail from './cloudLook/detail.wgsl?raw'
import hostPasses from './launchCloudHost.wgsl?raw'
import output from './launchCloud.wgsl?raw'

// The launch cloud is the cloud lab's, which the owner approved on 17
// December 2026: its shading and density code is shared word for word
// (src/gpu/cloudLook/, tests/cloud-shared.test.ts) and its values are the
// owner's (src/data/owner-lighting-v1.json). This file is the game's host:
// it fills the lab's input block from the game's camera, Sun, sky and fires,
// stops the rays at the game's scene, and composes the result.
// The lab's shader without its stand-in scene, path tracer and image passes:
export const cloudShader=[head,core,flame,sun,camera,march].join('')+'\n'+detail+'\n'+hostPasses
const hdr:GPUTextureFormat='rgba16float'
const flameReach=150       // metres of the column the game draws at most
const lowSun=.15           // sine of the Sun's height below which shadows are bounded as if it stood there
const idleFrames=900       // renders without a cloud before its volumes are given back
const lowQuality=.7        // the player's quality below which the cloud starts at the low tier
const flickerLag=.37       // s: the trench fires flicker out of step with the column
const groundShadow=.6      // share of daylight that is the direct beam
const skyLag=1e-3          // unit-vector change of the Sun before the sky is integrated again at the lower levels (about 16 s of the launch)
// The game's white: a surface at the pad is albedo times this (surface.wgsl sunColor, skyIrradiance).
const sunColour=[1.53,1.455,1.372],skyColour=[.799,.959,1.29],hemisphere=1.32
const luma=(c:ArrayLike<number>)=>.2126*c[0]+.7152*c[1]+.0722*c[2]
const workgroup={volume:4,image:8}   // cells and pixels along each side of a workgroup (cloudLook/*.wgsl)
const noiseSize=256,noiseShift=[37,17]
const size=4*4             // offset of U.size in the input block
type Volumes={key:string,grid:number[],textures:GPUTexture[],bakeSize:number[],lightSize:number[],
  bake:GPUBindGroup,illuminate:GPUBindGroup}
type Image={key:string,width:number,height:number,buffers:GPUBuffer[],textures:GPUTexture[],
  fast:GPUBindGroup,veil:GPUBindGroup,veilGroup:GPUBindGroup,out:GPUBindGroup,shaded:GPUBindGroup,depth?:GPUTexture,scene?:GPUBindGroup,sceneHost?:GPUBindGroup}
type Solved={header:SmokeHeader,textures:GPUTexture[],smoke:GPUTextureView[],flow:GPUTextureView[]}

export class LaunchCloud{
  private pipes!:{blend:GPUComputePipeline,bake:GPUComputePipeline,illuminate:GPUComputePipeline,fast:GPUComputePipeline,scene:GPUComputePipeline,veil:GPUComputePipeline}
  private output!:GPURenderPipeline
  private readonly lin:GPUSampler
  private readonly repeat:GPUSampler
  private readonly uniform:GPUBuffer
  private readonly hostUniform:GPUBuffer
  private readonly planck:GPUBuffer
  private readonly noise:GPUTextureView
  private readonly noCoarse:GPUTextureView
  /** The lab's input block as last filled (head.wgsl U). */
  readonly u=new Float32Array(uniformFloats)
  private readonly host=new Float32Array(32)   // Host in launchCloudHost.wgsl, Shade in launchCloud.wgsl
  private volumes?:Volumes
  private image?:Image
  private pairs=new Map<number,GPUBindGroup>()
  /** Layout of the coarse image, for passes that must be hidden by the cloud. */
  readonly veilLayout:GPUBindGroupLayout
  private readonly outLayout:GPUBindGroupLayout   // the same, with what the shadow needs
  private readonly clearAir:GPUBindGroup
  private solved?:Solved
  private loading?:Promise<void>
  private idle=0
  private pair=0
  private lastTime=NaN
  private lastLights=''
  private sinceSolve=0
  private lastFrame=0
  private dirty=false
  /** Lowers the cloud's resolution and steps while frames run over their time. */
  readonly governor:CloudGovernor
  private measuring=false
  active=false
  /** Share of daylight and of firelight drawn in the smoke, to look at each alone. */
  readonly show=[1,1]
  /** For checks: inputs that replace the game's own (scripts/check-cloud-parity.mjs); exact keeps the lab's unit. */
  inputs?:Partial<CloudInputs>&{exact?:boolean}
  /** For checks: the distance to the scene under each cloud pixel, in place of the game's. */
  scene?:Float32Array
  /** For checks: the lowest quality the governor may use (a level of cloudGovernor.ts), on top of the player's tier. */
  lowest=0
  /** For checks: draw the cloud's passes this many times, a GPU that many times slower for the cloud (as lab/cloud.ts simulateSlow). */
  slow=1
  /** Set when the solved frames could not be read. The launch goes on without its cloud. */
  failure=''
  private scissor:[number,number,number,number]=[0,0,1,1]
  constructor(private readonly d:GPUDevice,private readonly mobile:boolean,private readonly multisampled:boolean){
    // The lab's samplers (lab/cloud.ts lin, repeat).
    this.lin=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'clamp-to-edge',addressModeV:'clamp-to-edge',addressModeW:'clamp-to-edge'})
    this.repeat=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
    this.uniform=d.createBuffer({label:'Launch cloud',size:this.u.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    this.hostUniform=d.createBuffer({label:'Launch cloud host',size:this.host.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const table=planckTable()
    this.planck=d.createBuffer({label:'Planck radiance',size:table.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
    d.queue.writeBuffer(this.planck,0,table)
    this.noise=this.noisePattern()
    // The lab's empty-space grid is off at the owner's settings; its binding wants a texture all the same.
    this.noCoarse=d.createTexture({label:'No empty-space grid',size:[1,1,1],dimension:'3d',format:hdr,usage:GPUTextureUsage.TEXTURE_BINDING}).createView()
    this.veilLayout=d.createBindGroupLayout({entries:[4,5].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,texture:{}}))})
    this.outLayout=d.createBindGroupLayout({entries:[
      ...[4,5].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,texture:{}})),
      {binding:6,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}},
      {binding:7,visibility:GPUShaderStage.FRAGMENT,texture:{viewDimension:'3d'}}]})
    const empty=d.createTexture({label:'No launch cloud',size:[1,1],format:hdr,usage:GPUTextureUsage.TEXTURE_BINDING}).createView()
    this.clearAir=d.createBindGroup({layout:this.veilLayout,entries:[4,5].map(binding=>({binding,resource:empty}))})
    this.governor=new CloudGovernor(mobile?cloudTiers.phone:cloudTiers.high)
  }
  /** The game's 256² noise pattern (src/gpu/textures.ts pattern()), as the lab rebuilds it (lab/cloud.ts). */
  private noisePattern(){
    const data=new Uint8Array(noiseSize*noiseSize*4)
    let v=128123
    for(let j=0;j<data.length;j++){v=(Math.imul(1664525,v)+1013904223)>>>0;data[j]=v>>>24}
    for(let j=0;j<noiseSize;j++)for(let i=0;i<noiseSize;i++)data[(j*noiseSize+i)*4+1]=data[((j+noiseShift[1])%noiseSize*noiseSize+(i+noiseShift[0])%noiseSize)*4]
    const tex=this.d.createTexture({label:'Launch cloud noise',size:[noiseSize,noiseSize],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
    this.d.queue.writeTexture({texture:tex},data,{bytesPerRow:4*noiseSize},[noiseSize,noiseSize])
    return tex.createView()
  }
  async compile(common:string,groups:GPUBindGroupLayout[]){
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
    const depth=(code:string)=>this.multisampled?code:code.replace('texture_depth_multisampled_2d','texture_depth_2d')
    const [cloud,out]=await Promise.all([build('Launch cloud',depth(cloudShader)),build('Launch cloud output',common+depth(output))])
    const compute=(entryPoint:string)=>d.createComputePipelineAsync({label:'Launch cloud '+entryPoint,layout:'auto',compute:{module:cloud,entryPoint}})
    const blend:GPUBlendComponent={srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    const [b,bake,illuminate,fast,scene,veil,o]=await Promise.all([compute('blend'),compute('bakeDetail'),compute('illuminate'),compute('fastPass'),
      compute('sceneDistance'),compute('veil'),
      d.createRenderPipelineAsync({label:'Launch cloud output',layout:d.createPipelineLayout({bindGroupLayouts:[...groups,this.outLayout]}),
        vertex:{module:out,entryPoint:'fullscreen'},
        fragment:{module:out,entryPoint:'cloudOutput',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}})])
    this.pipes={blend:b,bake,illuminate,fast,scene,veil}
    this.output=o
    // The title screen shows the launch, and a flight may start seconds before ignition: read the frames now.
    this.loading??=this.load().catch(e=>this.fail(e))
  }
  /** Read the solved frames into volumes, as lab/cloud.ts loadSmoke does (phones keep every other cell). */
  private async load(){
    const d=this.d
    const file=await (await download('world/launch-smoke.bin')).arrayBuffer()
    const {header,images}=smokeHeader(file)
    const [nx,ny,nz]=header.dims,[fx,fy,fz]=header.flow
    const width=Math.max(header.columns[0]*nx,header.columns[1]*fx),height=2*header.rows[0]*nz+4*header.rows[1]*fz
    const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d',{willReadFrequently:true})
    if(!ctx)throw Error('No canvas to decode the launch smoke')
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
    this.image?.buffers.forEach(b=>b.destroy());this.image?.textures.forEach(t=>t.destroy())
    this.solved=undefined;this.volumes=undefined;this.image=undefined;this.loading=undefined
    this.pairs.clear()
    this.idle=0
  }
  private group(pipe:GPUComputePipeline,index:number,entries:Record<number,GPUBindingResource>){
    return this.d.createBindGroup({layout:pipe.getBindGroupLayout(index),entries:Object.entries(entries).map(([binding,resource])=>({binding:+binding,resource}))})
  }
  /** The lab's volumes: the grid and the flow now at the stored size of a frame,
   * the baked density at one or two times that, the light at that or half. */
  private allocate(level:CloudLevel){
    const [nx,ny,nz]=this.solved!.header.dims.map(n=>n/(this.mobile?2:1))
    const grid=[nx,nz,ny],bakeSize=grid.map(n=>n*level.bake),lightSize=grid.map(n=>n*level.light)
    const key=[bakeSize,lightSize].join()
    if(this.volumes?.key===key)return this.volumes
    this.volumes?.textures.forEach(t=>t.destroy())
    const volume=(label:string,size:number[])=>this.d.createTexture({label,size,dimension:'3d',format:hdr,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING})
    const textures=[volume('Launch cloud field',grid),volume('Launch cloud flow',grid),volume('Launch cloud density',bakeSize),
      ...[0,1,2].map(i=>volume('Launch cloud light '+i,lightSize))]
    const [field,flow,baked,...lights]=textures.map(t=>t.createView())
    const p=this.pipes
    this.lastTime=NaN
    this.pairs.clear()
    this.image?.buffers.forEach(b=>b.destroy());this.image?.textures.forEach(t=>t.destroy())
    this.image=undefined
    return this.volumes={key,grid,textures,bakeSize,lightSize,
      bake:this.group(p.bake,0,{0:{buffer:this.uniform},1:this.lin,7:field,26:this.noise,27:this.repeat,29:flow,30:baked}),
      illuminate:this.group(p.illuminate,0,{0:{buffer:this.uniform},1:this.lin,7:field,8:lights[0],9:lights[1],10:lights[2]})}
  }
  /** Scene-distance and cloud images at the cloud's size, and the game's coarse images made from them. */
  private images(w:number,h:number,depth:GPUTexture){
    const v=this.volumes!
    const key=[v.key,w,h].join()
    let m=this.image
    if(!m||m.key!==key){
      m?.buffers.forEach(b=>b.destroy());m?.textures.forEach(t=>t.destroy())
      const buffer=(label:string)=>this.d.createBuffer({label,size:w*h*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST})
      const buffers=[buffer('Launch cloud scene distance'),buffer('Launch cloud image')]
      const textures=['Launch cloud radiance','Launch cloud span'].map(label=>this.d.createTexture({label,size:[w,h],format:hdr,
        usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}))
      const [geo,fast]=buffers,views=textures.map(t=>t.createView())
      const [,flow,baked,...lights]=v.textures.map(t=>t.createView())
      const p=this.pipes
      m=this.image={key,width:w,height:h,buffers,textures,
        fast:this.group(p.fast,0,{0:{buffer:this.uniform},1:this.lin,11:lights[0],12:lights[1],13:lights[2],14:{buffer:this.planck},16:{buffer:fast},
          19:{buffer:geo},25:this.noCoarse,26:this.noise,27:this.repeat,29:flow,31:baked}),
        veil:this.group(p.veil,0,{0:{buffer:this.uniform},19:{buffer:geo},20:{buffer:fast}}),
        veilGroup:this.group(p.veil,1,{0:{buffer:this.hostUniform},2:views[0],3:views[1]}),
        out:this.d.createBindGroup({layout:this.veilLayout,entries:views.map((resource,i)=>({binding:4+i,resource}))}),
        shaded:this.d.createBindGroup({layout:this.outLayout,entries:[...views.map((resource,i)=>({binding:4+i,resource})),
          {binding:6,resource:{buffer:this.hostUniform}},{binding:7,resource:lights[0]}]})}
    }
    if(m.depth!==depth){
      m.depth=depth
      m.scene=this.group(this.pipes.scene,0,{0:{buffer:this.uniform},15:{buffer:m.buffers[0]}})
      m.sceneHost=this.group(this.pipes.scene,1,{0:{buffer:this.hostUniform},1:depth.createView({aspect:'depth-only'})})
    }
    return m
  }
  private frames(a:number,b:number){
    const key=a*4096+b,s=this.solved!,v=this.volumes!
    let group=this.pairs.get(key)
    if(!group){
      // Scrubbing visits many pairs. They are small, but there is no need to keep them all.
      if(this.pairs.size>64)this.pairs.clear()
      group=this.group(this.pipes.blend,0,{0:{buffer:this.uniform},1:this.lin,2:s.smoke[a],3:s.smoke[b],4:s.flow[a],5:s.flow[b],
        6:v.textures[0].createView(),28:v.textures[1].createView()})
      this.pairs.set(key,group)
    }
    return group
  }
  /** Describe this frame's cloud. Returns false when there is none in view. */
  update(f:Frame,width:number,height:number,quality:number){
    // The interval since the last frame, which the governor follows while the cloud is in view in both.
    const now=performance.now(),interval=now-this.lastFrame,shown=this.active
    this.lastFrame=now
    this.active=false
    const site=f.cloud
    if(!site||!this.pipes||site.time>=cloudEnd){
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
    // Phones and the low settings start lower; the governor goes on from there.
    this.governor.limit(Math.max(this.lowest,this.mobile?cloudTiers.phone:quality<lowQuality?cloudTiers.low:cloudTiers.high))
    const level=this.governor.settings
    this.allocate(level)
    const toSite=site.matrix.clone().invert()
    const u=f.params
    // The S-IC column: from the engine exits along the jet to where the game ends the flame.
    const top=V(),bottom=V()
    let thrust=0
    if(u[143]>0&&u[156]>0){
      const k=(f.jetCount-1)*16
      top.set(u[140],u[141],u[142]).applyMatrix4(toSite)
      bottom.set(f.jets[k+4],f.jets[k+5],f.jets[k+6]).transformDirection(toSite).multiplyScalar(Math.min(u[158],flameReach)).add(top)
      thrust=(u[147]+u[148]+u[149]+u[150]+u[151])/5*u[156]*flameFlicker(site.time)
    }
    const sunDir=f.sun.clone().transformDirection(toSite)
    const cam=f.cam
    const w=Math.ceil(width/level.scale),h=Math.ceil(height/level.scale)
    // AS-506 table A-2 at this mission time, as src/flight/daylight.ts takes it, and the game's beam.
    const measured=measuredSun(site.time)
    // After the last solved frame the cloud thins, and it fades at the end: the game's own clock.
    const fade=cloud.strength*cloud.thin
    const look=fade<1?{...ownerLook,steamExt:ownerLook.steamExt*fade,sootExt:ownerLook.sootExt*fade}:ownerLook
    const inputs:CloudInputs={
      eye:V().copy(cam.eye).applyMatrix4(toSite).toArray(),
      right:cam.right.clone().transformDirection(toSite).toArray(),up:cam.up.clone().transformDirection(toSite).toArray(),
      forward:cam.forward.clone().transformDirection(toSite).toArray(),
      tanHalf:Math.tan(cam.fov*Math.PI/360),aspect:width/height,size:[width,height,w,h],frame:0,
      frames,time:site.time,sun:sunDir.toArray(),beam:[u[128],u[129],u[130]],normal:measured.normal,diffuse:measured.diffuse,
      top:top.toArray(),bottom:bottom.toArray(),thrust,feed:trenchFeed(site.time)*flameFlicker(site.time+flickerLag),
      show:[this.show[0],this.show[0],this.show[1],this.show[1]],
      look:{...look,maxSteps:Math.min(look.maxSteps,level.steps)},
      // Where the volumes are solved every few frames, the sky's integral may lag as well.
      skyTolerance:level.every>1?skyLag:0,
      ...this.inputs}
    const filled=fillCloud(this.u,inputs)
    this.d.queue.writeBuffer(this.uniform,0,this.u)
    // The lab's radiance in the game's unit: the lab shows a white surface
    // under its Sun and sky as 1, the game shows it as its own white.
    const gain=u[133],diffuseShare=u[132],up=Math.max(0,sunDir.y)
    const white=luma(sunColour.map((c,i)=>c*u[128+i]))*gain*up+luma(skyColour)*hemisphere*diffuseShare*gain
    this.host.set([this.inputs?.exact?1:white/whiteLuminance(inputs),cam.near,groundShadow,0])
    // The site's axes in the game's: the rows of the matrix from the game to the site.
    const s=toSite.elements
    this.host.set(inputs.eye,4)
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)this.host[8+4*i+j]=s[4*j+i]
    this.host.set(cloud.lo,20);this.host.set(cloud.size,24);this.host.set(inputs.sun,28)
    this.d.queue.writeBuffer(this.hostUniform,0,this.host)
    // Bring the volumes up to date when the time or the lights have moved; at
    // the lower levels every few frames only (cloudGovernor.ts every).
    const lights=Array.from(this.u.subarray(36*4,(36+2*filled.lights)*4),x=>x.toFixed(1)).join()+inputs.sun.map(x=>x.toFixed(3)).join()
    const due=++this.sinceSolve>=level.every||Number.isNaN(this.lastTime)
    if(due&&(!(Math.abs(site.time-this.lastTime)<=bakeInterval(site.time))||lights!==this.lastLights)){
      this.sinceSolve=0
      this.pair=filled.a*4096+filled.b
      this.frames(filled.a,filled.b)
      this.lastTime=site.time;this.lastLights=lights
      this.dirty=true
    }
    // Screen bounds of the box and of its shadow on the ground. Most of
    // the view holds no cloud, and marching it costs as much as the cloud.
    const lo=cloud.lo,box=cloud.size
    const vp=new Matrix4().multiplyMatrices(f.cam.vp,site.matrix),e=vp.elements
    let x0=1,x1=-1,y0=1,y1=-1,whole=false
    const toShadow=sunDir.y>lowSun?1/sunDir.y:1/lowSun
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
      if(i>>1&1){const fall=box[1]*toShadow;corner(x-sunDir.x*fall,lo[1],z-sunDir.z*fall)}
    }
    if(whole){x0=y0=-1;x1=y1=1}
    x0=Math.max(-1,x0);x1=Math.min(1,x1);y0=Math.max(-1,y0);y1=Math.min(1,y1)
    if(x1<=x0||y1<=y0)return false
    this.scissor=[(x0+1)/2,(1-y1)/2,(x1+1)/2,(1-y0)/2]
    if(shown)this.governor.frame(interval)
    return this.active=true
  }
  /** The lab's volume passes when the time or the lights have moved. */
  solve(enc:GPUCommandEncoder){
    if(!this.active||!this.dirty||!this.volumes)return
    this.dirty=false
    const v=this.volumes,pair=this.pairs.get(this.pair)
    if(!pair)return
    const p=this.pipes
    const pass=enc.beginComputePass({label:'Launch cloud volumes'})
    for(const [pipe,bind,size] of [[p.blend,pair,v.grid],[p.bake,v.bake,v.bakeSize],[p.illuminate,v.illuminate,v.lightSize]] as const){
      pass.setPipeline(pipe);pass.setBindGroup(0,bind)
      for(let k=0;k<this.slow;k++)pass.dispatchWorkgroups(...size.map(n=>Math.ceil(n/workgroup.volume)) as [number,number,number])
    }
    pass.end()
  }
  /** After the frame's submit: time its GPU work by wall clock, the governor's fallback. */
  measure(queue:GPUQueue){
    if(!this.active||this.measuring)return
    this.measuring=true
    const t0=performance.now()
    queue.onSubmittedWorkDone().then(()=>{this.measuring=false;this.governor.report(performance.now()-t0)},()=>{this.measuring=false})
  }
  /** This frame's coarse image, or clear air: what hides a sprite drawn after the cloud. */
  veil(){return this.active&&this.image?this.image.out:this.clearAir}
  private rect(w:number,h:number):[number,number,number,number]{
    const [u0,v0,u1,v1]=this.scissor
    const x=Math.max(0,Math.floor(u0*w)-1),y=Math.max(0,Math.floor(v0*h)-1)
    return [x,y,Math.max(1,Math.min(w,Math.ceil(u1*w)+1)-x),Math.max(1,Math.min(h,Math.ceil(v1*h)+1)-y)]
  }
  /** The lab's cloud image at reduced size, stopped at the game's scene,
   * then made into the game's coarse images. After the scene pass. */
  integrate(enc:GPUCommandEncoder,width:number,height:number,depth:GPUTexture){
    if(!this.active||!this.volumes)return
    // The cloud image's size as the input block holds it (size.zw).
    const m=this.images(this.u[size+2],this.u[size+3],depth)
    const x=Math.ceil(m.width/workgroup.image),y=Math.ceil(m.height/workgroup.image)
    const p=this.pipes
    if(this.scene)this.d.queue.writeBuffer(m.buffers[0],0,this.scene)
    const pass=enc.beginComputePass({label:'Launch cloud'})
    if(!this.scene){pass.setPipeline(p.scene);pass.setBindGroup(0,m.scene!);pass.setBindGroup(1,m.sceneHost!);pass.dispatchWorkgroups(x,y)}
    pass.setPipeline(p.fast);pass.setBindGroup(0,m.fast)
    for(let k=0;k<this.slow;k++)pass.dispatchWorkgroups(x,y)
    pass.setPipeline(p.veil);pass.setBindGroup(0,m.veil);pass.setBindGroup(1,m.veilGroup);pass.dispatchWorkgroups(x,y)
    pass.end()
  }
  /** Compose it into a pass already open on the scene. A pass of its own
   * would load and store the whole target once more. */
  compose(out:GPURenderPassEncoder,width:number,height:number,commands:GPUBindGroup,noise:GPUBindGroup,depth:GPUBindGroup){
    const m=this.image
    if(!this.active||!this.volumes||!m)return
    out.setPipeline(this.output)
    out.setBindGroup(0,commands);out.setBindGroup(1,noise);out.setBindGroup(2,depth);out.setBindGroup(3,m.shaded)
    out.setScissorRect(...this.rect(width,height))
    out.draw(3)
    out.setScissorRect(0,0,width,height)
  }
  /** For checks: the cloud image as the lab's fastPass left it (light in kcd/m², transmission), and its size. */
  async read(){
    const m=this.image
    if(!m)return undefined
    const size=m.width*m.height*16
    const out=this.d.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    const enc=this.d.createCommandEncoder()
    enc.copyBufferToBuffer(m.buffers[1],0,out,0,size)
    this.d.queue.submit([enc.finish()])
    await out.mapAsync(GPUMapMode.READ)
    const data=new Float32Array(out.getMappedRange().slice(0))
    out.destroy()
    return {width:m.width,height:m.height,data}
  }
}
