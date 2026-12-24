import {moonShadows} from './moonShadows.ts'
import {graphics} from './adapter.ts'
import {Visibility,solidBounds} from './visibility.ts'
import {ScourPass} from './scour.ts'
import scourShader from './scour.wgsl?raw'
import {ErosionPass} from './erosion.ts'
import sheet from './erosion.wgsl?raw'
import {trackingExposure} from './exposure.ts'
import {LightMeter} from './lightMeter.ts'
import {padModels,rest} from './assemblies.ts'
import {DeviceTooSmall,isPhone} from './loading.ts'
import {Weather} from './weather.ts'
import {RecoveryClouds} from './recoveryClouds.ts'
import {LaunchCloud} from './launchCloud.ts'
import {Water} from './water.ts'
import twilight from './twilight.wgsl?raw'
import lunar from './lunar.wgsl?raw'
import {EarthDetail} from "./earth.ts"
import {missionMarkings} from '../data/markings.ts'
import {Tracks} from './tracks.ts'
import {earthPhotos,type EarthPhoto} from '../data/earthPhotos.ts'
import {transferPacket,transferTag} from '../world/marble.ts'
import film from './film.wgsl?raw'
import cape from './cape.wgsl?raw'
import {buildCape} from '../world/capeGround.ts'
import capeGround from './capeGround.wgsl?raw'
import marble from './marble.wgsl?raw'
import {portAreas} from './ports.ts'
import {RoomLight} from './roomLight.ts'
import {rooms} from './rooms.ts'
import {RoomCube,ROOM_LAYER} from './roomCube.ts'
import {startSurvey} from './survey.ts'
import {Land} from './land.ts'
import { Frame,Camera,V, type Packet, Mesh, VERTEX_FORMAT, objectBytes, surfaceBytes, effectBytes, exhaustBytes, soilBytes, download, readModel, readLight } from './geometry.ts'
import {installSamples} from '../sampling/trace.ts'
import {loadFlagVideo} from '../cloth/flag.ts'
import { setTerrain } from '../flight/terrain.ts'
import { Textures } from './textures.ts'
import common from './common.wgsl?raw'
import cabin from './cabin.wgsl?raw'
import light from './light.wgsl?raw'
import glove from './glove.wgsl?raw'
import canopy from './canopy.wgsl?raw'
import recoveryGear from './recoveryGear.wgsl?raw'
import materials from './materials.wgsl?raw'
import surface from './surface.wgsl?raw'
import eagle from './eagle.wgsl?raw'
import rock from './rock.wgsl?raw'
import headTable from './heads.wgsl?raw'
import skin from './skin.wgsl?raw'
import sky from './sky.wgsl?raw'
import identifySky from './identifySky.wgsl?raw'
import globe from "./globe.wgsl?raw"
import exhaust from './exhaust.wgsl?raw'
import regolith from './regolith.wgsl?raw'
import effects from './effects.wgsl?raw'
import post from './post.wgsl?raw'
import {writeVisor,opticWords} from './visorOptics.ts'
import {tvFrame,tvLines,tvAspect} from '../flight/television.ts'
import {starBuffer} from './stars.ts'

// Rocket, tower and walkway as seen from the White Room. No lamp of the room reaches them, so they
// keep the smaller launch shader. The crew and the hatch do need its light.
const OUT_OF_DOORS=new Set(['first','f1','interstage','second','j2','third','ullageCase','petal','openTower','service','pad','deck','base','bay','entryBay','crane','umbilical','access','accessBay','serviceBox','padYard','assembly','capePlants','capeRoads','capeLand'])
type LunarPipelines=Record<'mare'|'field'|'gear'|'room'|'roomGear',GPURenderPipeline> // the last two inside Eagle
function lunarSurface(p:LunarPipelines,f:Frame,call:Packet){
  if(f.names[call.start]==='terrain')return p.mare
  // What is drawn before a room is entered stands outside it.
  const inside=f.rooms.length&&call.start>=f.rooms[0].from
  return inside?call.mesh.gear?p.roomGear:p.room:call.mesh.gear?p.gear:p.field
}
const hdr:GPUTextureFormat='rgba16float'
const zformat:GPUTextureFormat='depth24plus'
const CONTACT_REACH=1 // share of the reach that contact shading has in each scene; 0 switches it off, passes and all
const retinaHeight=1300 // pixels: from here a contact map a third as high is as fine as half of an ordinary screen
const contactFormat:GPUTextureFormat='rg16float' // contact shading and the depth it belongs to
function texture(d:GPUDevice,w:number,h:number,format:GPUTextureFormat,label:string){
  return d.createTexture({size:[w,h],format,label,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
}
function group(d:GPUDevice,layout:GPUBindGroupLayout,resources:GPUBindingResource[]){
  return d.createBindGroup({layout,entries:resources.map((resource,binding)=>({binding,resource}))})
}
function uniform(d:GPUDevice,size:number){
  return d.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
}
type Filter={texture:GPUTexture,group:GPUBindGroup,buffer:GPUBuffer}
class Target {
  msaa?:GPUTexture
  contact:Filter[]=[]
  depth:GPUTexture
  depthGroup!:GPUBindGroup
  hdr:GPUTexture
  optics:GPUBuffer
  passes:Filter[]=[]
  present!:GPUBindGroup
  shock?:{texture:GPUTexture,view:GPUTextureView,group:GPUBindGroup}
  atmosphere?:{texture:GPUTexture,view:GPUTextureView,group:GPUBindGroup}
  final:GPUBuffer
  constructor(d:GPUDevice,layout:GPUBindGroupLayout,s:GPUSampler,blank:GPUTextureView,samples:number,readonly width:number,readonly height:number){
    const attachment=(format:GPUTextureFormat)=>d.createTexture({size:[width,height],format,sampleCount:samples,usage:GPUTextureUsage.RENDER_ATTACHMENT|(format===zformat?GPUTextureUsage.TEXTURE_BINDING:0)})
    this.depth=attachment(zformat)
    if(samples>1)this.msaa=attachment(hdr)
    this.hdr=texture(d,width,height,hdr,'Flight scene')
    this.optics=uniform(d,4*opticWords)
    let view=this.hdr.createView()
    const step=height<retinaHeight?2:3
    for(let i=0,source=view;i<2;i++){
      const tex=texture(d,Math.ceil(width/step),Math.ceil(height/step),contactFormat,'Contact shading'),buffer=uniform(d,16)
      d.queue.writeBuffer(buffer,0,new Float32Array([step,0,0,0]))
      this.contact.push({texture:tex,buffer,group:group(d,layout,[source,blank,s,{buffer},{buffer:this.optics},blank])})
      source=tex.createView()
    }
    const w=Math.ceil(width/4),h=Math.ceil(height/4)
    for(const [x,y] of [[0,0],[1,0],[0,1]]) {
      const buffer=uniform(d,16)
      d.queue.writeBuffer(buffer,0,new Float32Array([w,h,x,y]))
      const tex=texture(d,w,h,hdr,'Bloom')
      this.passes.push({texture:tex,buffer,group:group(d,layout,[view,blank,s,{buffer},{buffer:this.optics},blank])})
      view=tex.createView()
    }
    this.final=uniform(d,16)
    this.present=group(d,layout,[this.hdr.createView(),this.passes.at(-1)!.texture.createView(),s,{buffer:this.final},{buffer:this.optics},this.contact[1].texture.createView()])
  }
  destroy(){
    for(const f of [...this.passes,...this.contact]){f.texture.destroy();f.buffer.destroy()}
    this.msaa?.destroy();this.depth.destroy()
    this.atmosphere?.texture.destroy()
    this.shock?.texture.destroy()
    this.hdr.destroy()
    this.optics.destroy()
    this.final.destroy()
  }
}

async function moduleFor(device:GPUDevice,label:string,code:string){
  const m=device.createShaderModule({label,code})
  const info=await m.getCompilationInfo()
  for(const msg of info.messages){
    const message=label+' '+msg.lineNum+':'+msg.linePos+' '+msg.message+'\n'+code.split('\n')[msg.lineNum-1]
    if(msg.type==='error')throw Error(message)
    console.warn(message)
  }
  return m
}
const interrupted='Graphics device was interrupted. Reload to resume your flight.'
export class Renderer {
  readonly visibility=new Visibility()
  water!:Water
  readonly frame=new Frame(new Map())
  readonly context:GPUCanvasContext
  readonly format:GPUTextureFormat
  readonly tex:Textures
  readonly globals:GPUBuffer
  private readonly exteriorGlobals:GPUBuffer
  private readonly exteriorCommands:GPUBindGroup
  readonly items:GPUBuffer
  readonly fabric:GPUBuffer
  readonly fx:GPUBuffer
  readonly grains:GPUBuffer
  erosion!:ErosionPass
  mare!:GPURenderPipeline
  field!:GPURenderPipeline
  gear!:GPURenderPipeline
  spray!:GPURenderPipeline
  dustLight!:GPUBindGroup
  readonly volumes:GPUBuffer
  plumes!:GPURenderPipeline
  shockField!:GPURenderPipeline
  shockResolve!:GPURenderPipeline
  weather:Weather
  private recoveryClouds:RecoveryClouds
  readonly cloud:LaunchCloud
  turbulence!:GPUBindGroup
  readonly frameLayout:GPUBindGroupLayout
  readonly commands:GPUBindGroup
  readonly scene:GPUPipelineLayout
  readonly renderLayout:GPUBindGroupLayout
  readonly postLayout:GPUBindGroupLayout
  readonly shadow:GPUTexture
  private siteShadow?:GPUTexture
  private siteDust?:GPUBindGroup
  private tiers:{data:GPUBuffer,bind:GPUBindGroup}[]=[]
  readonly sampler:GPUSampler
  readonly repeat:GPUSampler
  surfaceMoon!:GPUBindGroup
  lmInterior!:GPUBindGroup
  probeMoon!:GPUBindGroup
  surfaces!:GPUBindGroup
  private apollo17!:GPUBindGroup
  private apollo11!:GPUBindGroup
  private photoStart=new Map<number,number>()
  // Only the gallery samples an individual negative.
  loadPortrait(id:EarthPhoto){
    const started=this.photoStart.get(id)
    if(started!==undefined&&(this.tex.views.has('portrait'+id)||performance.now()<started))return
    this.photoStart.set(id,Infinity)
    const p=earthPhotos[id]
    const width=this.samples===1&&id!==11?p.crop[2]/2:0
    void this.tex.load('portrait'+id,p.src,true,width,p.crop).then(()=>{
      this.refresh()
      this.photoStart.set(id,performance.now())
    }).catch(e=>{
      this.photoStart.set(id,performance.now()+30000)
      console.warn('Earth photograph unavailable',e)
    })
  }
  skyImages(f:Frame){
    if(f.mode===9)return f.params[136]===11?this.apollo11:this.apollo17
    if((f.mode===1||f.mode===2||f.mode===7)&&f.params[transferPacket]===transferTag&&f.params[transferPacket+1]===11)return this.apollo11
    return undefined
  }
  // Lunar terrain needs both its own texture slots. Near the Moon, bind
  // the Earth map for the sky only. Columbia reflects the Moon there.
  private sceneImages(f:Frame){
    if(f.mode===4&&f.params[127]===4)return this.splashdown
    if(f.params[127]===2)return this.lmInterior
    if(f.mode===2||f.mode===3)return this.surfaceMoon
    return this.skyImages(f)??this.surfaces
  }
  private prepareSky(f:Frame){
    if(f.mode===9){
      const id=f.params[136] as EarthPhoto
      this.loadPortrait(id)
      const elapsed=performance.now()-this.photoStart.get(id)!
      f.params[137]=Math.max(0,Math.min(1,elapsed/400))
      return
    }
  }
  private splashdown!:GPUBindGroup
  shaders!:{fg:GPUShaderModule,fx:GPUShaderModule,bg:GPUShaderModule,noise:GPUBindGroupLayout}
  probeImages!:GPUBindGroup
  probeShader!:GPURenderPipeline
  heads!:GPURenderPipeline
  probeHeads!:GPURenderPipeline
  private visorLunar!:LunarPipelines
  probeSky!:GPURenderPipeline
  readonly probeCube:GPUTexture
  readonly probeDepth:GPUTexture
  readonly blankProbe:GPUTexture
  readonly probeViews:{data:GPUBuffer,bind:GPUBindGroup,view:GPUTextureView}[]=[]
  readonly probeSize=matchMedia('(pointer: coarse)').matches?128:288
  probeFace=0
  probeCount=0
  private probeMask=0
  bubble!:GPURenderPipeline
  geometry!:GPURenderPipeline
  cabin!:GPURenderPipeline
  whiteRoom!:GPURenderPipeline
  eagle!:GPURenderPipeline
  roomGear!:GPURenderPipeline
  vehicle!:GPURenderPipeline
  launch!:GPURenderPipeline
  cast!:GPURenderPipeline
  background!:GPURenderPipeline
  survey!:GPURenderPipeline
  combine!:GPURenderPipeline
  pending!:Promise<void>
  particles!:GPURenderPipeline
  lateParticles!:GPURenderPipeline
  down!:GPURenderPipeline
  occlude!:GPURenderPipeline
  smoothing!:GPURenderPipeline
  blur!:GPURenderPipeline
  toScreen!:GPURenderPipeline
  target?:Target
  width=0;height=0
  readonly samples=matchMedia("(pointer: coarse)").matches?1:4
  quality=1
  internalScale=1
  exposure=1
  // The last slow-scan frame drawn, and the target it was drawn into.
  private shownFrame=-1
  private shownTarget?:Target
  flag=''
  requested=''
  ready=false
  fault?:(e:unknown)=>void
  private stopped=false
  tracks:Tracks
  readonly meter:LightMeter
  readonly room:RoomLight
  readonly roomCube:RoomCube
  probeEagle!:GPUBindGroup
  skyStars:GPUBuffer
  scour:ScourPass
  detail:EarthDetail
  land:Land
  private constructor(readonly canvas:HTMLCanvasElement,readonly device:GPUDevice,readonly adapter:GPUAdapter){
    const d=device
    this.context=canvas.getContext('webgpu')!
    this.format=navigator.gpu.getPreferredCanvasFormat()
    this.context.configure({device,format:this.format,alphaMode:'opaque'})
    d.addEventListener('uncapturederror',(e)=>{
      console.error(e.error.message)
      this.fault?.(e.error instanceof GPUOutOfMemoryError?new DeviceTooSmall():e.error.message)
    })
    void d.lost.then(x=>{if(x.reason!=='destroyed'&&this.ready)this.fault?.(interrupted)})
    this.tex=new Textures(d)
    this.tex.blank()
    this.weather=new Weather(d,this.samples===1)
    this.recoveryClouds=new RecoveryClouds(d,this.samples===1?1024:2048)
    this.cloud=new LaunchCloud(d,this.samples===1,this.samples>1)
    this.tracks=new Tracks(d)
    this.meter=new LightMeter(d)
    this.room=new RoomLight(d)
    this.detail=new EarthDetail(d)
    this.scour=new ScourPass(d)
    this.land=new Land(d,this.frame,this.tex)
    const buffer=(size:number)=>d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
    this.globals=uniform(d,this.frame.params.byteLength)
    this.exteriorGlobals=uniform(d,this.frame.params.byteLength)
    this.items=buffer(objectBytes)
    this.fx=buffer(effectBytes)
    this.grains=d.createBuffer({size:soilBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.VERTEX})
    this.volumes=d.createBuffer({size:exhaustBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.VERTEX})
    this.fabric=buffer(surfaceBytes)
    const frag=GPUShaderStage.FRAGMENT,vert=GPUShaderStage.VERTEX
    const frameLayout=this.frameLayout=d.createBindGroupLayout({entries:[
      {binding:0,visibility:vert|frag,buffer:{type:'uniform'}},
      ...[1,2,3].map(binding=>({binding,visibility:binding===2?vert:vert|frag,buffer:{type:'read-only-storage' as const}}))
    ]})
    this.commands=group(d,frameLayout,[{buffer:this.globals},{buffer:this.items},{buffer:this.fx},{buffer:this.fabric}])
    this.exteriorCommands=group(d,frameLayout,[{buffer:this.exteriorGlobals},{buffer:this.items},{buffer:this.fx},{buffer:this.fabric}])
    this.renderLayout=d.createBindGroupLayout({entries:[
      {binding:0,visibility:frag|vert,sampler:{}},
      ...[5,20].map(binding=>({binding,visibility:frag|vert,texture:{}})),
      {binding:1,visibility:frag,texture:{viewDimension:'2d-array'}},
      ...[2,3,4,6,7,10,17,18,19].map(binding=>({binding,visibility:frag,texture:{}})),
      {binding:8,visibility:frag,texture:{sampleType:'depth'}},
      {binding:9,visibility:frag,sampler:{type:'comparison'}},
      {binding:11,visibility:frag,sampler:{}},
      {binding:22,visibility:frag,sampler:{type:'non-filtering'}},
      {binding:12,visibility:frag,texture:{viewDimension:'cube-array'}},
      {binding:13,visibility:frag,texture:{}},
      {binding:16,visibility:frag,texture:{viewDimension:"2d-array"}},
      ...[14,15,21].map(binding=>({binding,visibility:frag,buffer:{type:'read-only-storage' as const}})),
      {binding:23,visibility:vert|frag,buffer:{type:'read-only-storage'}}
    ]})
    // The bright stars and planets (stars.ts), empty until they load.
    this.skyStars=d.createBuffer({size:16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
    this.postLayout=d.createBindGroupLayout({entries:[
      {binding:0,visibility:frag,texture:{}},
      {binding:1,visibility:frag,texture:{}},
      {binding:2,visibility:frag,sampler:{}},
      {binding:3,visibility:frag,buffer:{}},
      {binding:4,visibility:frag,buffer:{}},
      {binding:5,visibility:frag,texture:{}}
    ]})
    this.scene=d.createPipelineLayout({bindGroupLayouts:[frameLayout,this.renderLayout]})
    this.sampler=d.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})
    this.repeat=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
    const dim=matchMedia('(pointer: coarse)').matches?1024:2048
    this.shadow=texture(d,dim,dim,zformat,'Sun shadow')
    for(let i=0;i<2;i++){
      const data=uniform(d,this.frame.params.byteLength)
      this.tiers.push({data,bind:group(d,frameLayout,[{buffer:data},{buffer:this.items},{buffer:this.fx},{buffer:this.fabric}])})
    }
    const n=this.probeSize
    this.probeDepth=texture(d,n,n,zformat,'Probe occlusion')
    const probe=(w:number,layers:number,mipLevelCount=1)=>d.createTexture({size:[w,w,layers],mipLevelCount,format:hdr,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
    this.probeCube=probe(n,ROOM_LAYER+6,6)
    this.roomCube=new RoomCube(d,this.probeCube)
    this.blankProbe=probe(1,6)
    for(let i=0;i<ROOM_LAYER+6;i++){
      const data=uniform(d,this.frame.params.byteLength)
      this.probeViews.push({data,bind:group(d,frameLayout,[{buffer:data},{buffer:this.items},{buffer:this.fx},{buffer:this.fabric}]),
        view:this.probeCube.createView({dimension:'2d',baseArrayLayer:i,arrayLayerCount:1,mipLevelCount:1})})
    }
  }
  static async open(canvas:HTMLCanvasElement,code='us'){
    const adapter=await graphics()
    const device=await adapter.requestDevice()
    const r=new Renderer(canvas,device,adapter)
    await r.whileRunning(Promise.all([r.compile(),r.models(padModels),r.weather.compile(r.frameLayout),r.tex.load('paint','models/inscriptions.png'),r.country(code)]))
    r.refresh()
    r.pending=r.whileRunning(r.loadSpace(code))
    return r
  }
  // A phone short of memory stops the graphics chip while the game loads.
  // Say so at once, and fetch no more models for a game that cannot start.
  private async whileRunning<T>(work:Promise<T>){
    const lost=this.device.lost.then(()=>{throw isPhone()?new DeviceTooSmall('Graphics stopped'):Error(interrupted)})
    try{return await Promise.race([work,lost])}
    catch(e){this.stopped=true;throw e}
  }
  private async loadSpace(code:string){
    await Promise.all([this.roomCube.compile(),this.scour.compile(scourShader),...rooms.map((r,i)=>readLight(r.id+'.grid').then(data=>this.room.grid(i,data))),Water.compile(this.device,this.samples,this.frameLayout).then(r=>{this.water=r}),this.models(rest),this.tex.load('panel','models/console.png',true,this.samples===1?3200:0),
      this.tex.load('lmPanel','models/lander-console.png',true,this.samples===1?2048:0),
      // Scrub near the pad stands where the same photograph is dark. Phones go without.
      this.tex.load('pad','world/pad.webp',true,this.samples===1?1536:0).then(photo=>buildCape(this.device,this.frame.meshes,this.samples===1?undefined:photo)),
      this.tex.load('coast','world/coast.webp',true,this.samples===1?1024:0),
      this.tex.load('earth','world/earth.webp'),
      this.tex.load('apolloEarth','world/apollo11-earth.webp',true,this.samples===1?2048:0),
      this.tex.grayscale('moon',this.samples===1?'world/moon.webp':'world/moon8.webp'),
      startSurvey('lunar maps',()=>this.tex.lunar(this.samples===1)),
      this.tex.grayscale('clouds',this.samples===1?'world/clouds.webp':'world/clouds8.webp'),
      download('models/nylon.gv').then(res=>new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
        .then(loadFlagVideo).catch(()=>{ /* Use the fixed-step membrane when the clip is unavailable. */ }),
      download('world/stars.bin').then(res=>res.arrayBuffer()).then(data=>{
        const words=starBuffer(new Int16Array(data))
        this.skyStars=this.device.createBuffer({size:words.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
        this.device.queue.writeBuffer(this.skyStars,0,words)
      }).catch(e=>console.warn('Star catalogue unavailable',e)),
      download('world/samples.bin').then(res=>new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(installSamples),
      download('world/tranquility.bin').then(res=>res.arrayBuffer()).then(data=>{setTerrain(data);this.erosion.centre(0,0);return startSurvey('lunar terrain',()=>this.land.build(data))})])
    this.room.finish()
    this.frame.places=this.room.places
    this.refresh()
    void this.detail.patches.then(()=>this.recoveryClouds.compile({sampler:this.tex.sampler,repeat:this.repeat,
      clouds:this.tex.get('clouds'),patches:this.detail.view,noise:this.tex.get('noise')})).catch(e=>console.warn('Recovery clouds unavailable',e))
    // Warm the original so opening the photo from the flight never
    // starts on the default weather map while the scan decodes.
    this.loadPortrait(11)
    this.ready=true
  }
  private flagLoads=new Map<string,Promise<void>>()
  async country(code:string){
    this.requested=code
    if(this.flag===code)return
    const id='flag-'+code
    try{
      if(!this.flagLoads.has(id))this.flagLoads.set(id,this.tex.load(id,'flags/'+code+'.png').then(()=>{}))
      await this.flagLoads.get(id)
      if(code!==this.requested){
        if(code!==this.flag)this.releaseFlag(code)
        return
      }
      const old=this.flag
      this.flag=code
      this.frame.insignia=missionMarkings(code)
      this.refresh()
      if(old&&old!==code)this.releaseFlag(old)
    }finally{this.flagLoads.delete(id)}
  }
  private releaseFlag(code:string){
    const id='flag-'+code
    this.tex.textures.get(id)?.destroy()
    this.tex.views.delete(id)
    this.tex.textures.delete(id)
  }
  private async models(ids:string[]){
    // Bound simultaneous decompression, especially when a mobile browser
    // is filling the offline store at the same time as the first launch.
    let next=0
    await Promise.all(Array.from({length:Math.min(12,ids.length)},async()=>{
      while(next<ids.length&&!this.stopped){
        const id=ids[next++]
        const [came,light]=await Promise.all([readModel(id),RoomLight.takes(id)?readLight(id+'.light'):undefined])
        const raw=RoomLight.takes(id)?this.room.fit(id,came,light):came
        const mesh=new Mesh(this.device,raw.vertices,raw.indices)
        mesh.bounds=solidBounds(raw.vertices)
        // Skinning bends the fingers about the wrist and the overshoe
        // about the ankle. A rotation can leave the rest box but cannot
        // increase the total length of the links from the pivot.
        if(id==='boot')mesh.swept={x:0,y:.128,z:0,dx:.29,dy:.29,dz:.29}
        if(id==='glove'||id==='gripGlove')mesh.swept={x:0,y:0,z:0,dx:.29,dy:.29,dz:.29}
        this.frame.meshes.set(id,mesh)
      }
    }))
  }
  launchWeather(compact:boolean){
    this.cloud.governor.watchMisses=compact
    if(!this.weather.select(compact))return
    this.refresh()
    this.bindTurbulence(this.plumes.getBindGroupLayout(1))
  }
  private refresh(){
    const t=this.tex
    this.water?.attach(this.shadow.createView(),this.sampler,t.get('noise'),this.repeat,this.weather.view,t.sampler)
    const inputs:GPUBindingResource[]=[t.sampler,this.weather.view,...['earth','clouds','moon','relief','paint','flag-'+this.flag].map(s=>t.get(s)),this.shadow.createView(),this.sampler,t.get('noise'),this.repeat]
    const materials=[t.get('regolith'),{buffer:this.tracks.index},{buffer:this.tracks.records},this.detail.view,t.get('panel'),t.get('pad'),t.get('coast'),t.get('selenography'),{buffer:this.skyStars},this.device.createSampler(),{buffer:this.room.buffer}]
    this.surfaces=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),...materials])
    // The pad and coast slots hold a globe and the selected original
    // exposure. The latter loads only when the player opens the gallery.
    const photos=materials.slice()
    photos[5]=t.get('apolloEarth')
    photos[6]=t.get('portrait11')
    this.apollo11=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),...photos])
    photos[6]=t.get('portrait17')
    this.apollo17=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),...photos])
    // Slots used by regolith on the Moon hold the water film at recovery.
    if(this.water)this.splashdown=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),this.water.wet.createView(),...materials.slice(1)])
    this.probeImages=group(this.device,this.renderLayout,[...inputs,this.blankProbe.createView({dimension:'cube-array'}),...materials])
    // Earth launch imagery and lunar WAC reflectance never share a pass.
    // Swap their binding so mobile GPUs stay within the 16-texture limit.
    if(this.siteShadow)inputs[8]=this.siteShadow.createView()
    materials[5]=t.get('wac')
    materials[6]=this.scour.view
    this.surfaceMoon=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),...materials])
    this.probeMoon=group(this.device,this.renderLayout,[...inputs,this.blankProbe.createView({dimension:'cube-array'}),...materials])
    materials[4]=t.get('lmPanel')
    this.probeEagle=group(this.device,this.renderLayout,[...inputs,this.blankProbe.createView({dimension:'cube-array'}),...materials])
    this.lmInterior=group(this.device,this.renderLayout,[...inputs,this.probeCube.createView({dimension:'cube-array'}),...materials])
  }
  private bindTurbulence(noise:GPUBindGroupLayout){
    this.turbulence=this.device.createBindGroup({layout:noise,entries:[
      {binding:0,resource:this.tex.sampler},{binding:1,resource:this.weather.view},
      {binding:10,resource:this.tex.get('noise')},{binding:11,resource:this.repeat}
    ]})
  }
  private async compile(){
    const d=this.device
    const fuel=this.samples>1?exhaust:exhaust.replace('texture_depth_multisampled_2d','texture_depth_2d')
    const opaque=d.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'depth',multisampled:this.samples>1}}]})
    const noise=d.createBindGroupLayout({entries:[
      {binding:0,visibility:GPUShaderStage.FRAGMENT,sampler:{}},
      {binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{viewDimension:'2d-array'}},
      {binding:10,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:11,visibility:GPUShaderStage.FRAGMENT,sampler:{}}
    ]})
    this.bindTurbulence(noise)
    const gasGroups=[this.frameLayout,noise,opaque]
    const plumeLayout=d.createPipelineLayout({bindGroupLayouts:gasGroups})
    const field=d.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{}}]})
    const resolveLayout=d.createPipelineLayout({bindGroupLayouts:[...gasGroups,field]})
    const sun=d.createBindGroupLayout({entries:[
      {binding:8,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'depth'}},
      {binding:9,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'comparison'}}
    ]})
    this.dustLight=d.createBindGroup({layout:sun,entries:[
      {binding:8,resource:this.shadow.createView()},{binding:9,resource:this.sampler}
    ]})
    const granular=this.samples>1?regolith:regolith.replace('texture_depth_multisampled_2d','texture_depth_2d')
    const ejecta=this.samples>1?sheet:sheet.replace('texture_depth_multisampled_2d','texture_depth_2d')
    const cloud=this.cloud.compile(common,gasGroups)
    const sceneCode=common+twilight+lunar+film+(this.samples>1?cape:cape.replace('const compact=false','const compact=true'))
    const [dust,spray,fg,bg,fx,pp,gas]=await Promise.all([moduleFor(d,'Lunar erosion',common+ejecta),moduleFor(d,'Airborne soil',common+granular),moduleFor(d,'Surfaces',sceneCode+light+cabin+glove+canopy+recoveryGear+materials+headTable+skin+surface+capeGround+eagle+rock),moduleFor(d,'Sky',sceneCode+globe+marble+sky+identifySky),moduleFor(d,'Particles',common+(this.samples>1?effects:effects.replace('texture_depth_multisampled_2d','texture_depth_2d'))),moduleFor(d,'Post',post),moduleFor(d,'Exhaust',common+fuel)])
    this.shaders={fg,fx,bg,noise}
    const depthStencil:GPUDepthStencilState={format:zformat,depthWriteEnabled:true,depthCompare:'greater'}
    const multisample={count:this.samples}
    const scene=this.scene,targets=[{format:hdr}]
    const blend:GPUBlendComponent={srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    const layout=d.createPipelineLayout({bindGroupLayouts:[this.postLayout]})
    const filter=(name:string,format:GPUTextureFormat)=>d.createRenderPipelineAsync({label:name,layout,vertex:{module:pp,entryPoint:'vs'},fragment:{module:pp,entryPoint:name,targets:[{format}]}})
    const depthLayout=d.createPipelineLayout({bindGroupLayouts:[this.frameLayout]})
    const soil=d.createBindGroupLayout({entries:[
      {binding:0,visibility:GPUShaderStage.FRAGMENT,sampler:{}},
      {binding:8,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'depth'}},
      {binding:9,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'comparison'}},
      {binding:10,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:11,visibility:GPUShaderStage.FRAGMENT,sampler:{}},
      {binding:21,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:22,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:23,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}}
    ]})
    const volume=(label:string,entryPoint:string,layout=plumeLayout,composite=true)=>
      d.createRenderPipelineAsync({label,layout,primitive:{cullMode:'front'},
        vertex:{module:gas,entryPoint:'hull',buffers:[{arrayStride:64,stepMode:'instance',
          attributes:[0,1,2,3].map(shaderLocation=>({shaderLocation,offset:shaderLocation*16,format:'float32x4' as const}))}]},
        fragment:{module:gas,entryPoint,targets:[{format:hdr,blend:composite?
          {color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}:undefined}]}})
    // The same surfaces appear in both eyes and reflections. Probe faces
    // have no MSAA even when the main view does.
    const moonPipelines=async(multisample:GPUMultisampleState,targets:GPUColorTargetState[],plainFinish=0)=>{
      const [mare,field,room,gear,roomGear]=await Promise.all([
        d.createRenderPipelineAsync({label:'Lunar ground',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'mare',targets},depthStencil}),
        d.createRenderPipelineAsync({label:'Lunar hardware',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'shade',constants:{openAir:1,localMoon:1,plainFinish},targets},depthStencil}),
        d.createRenderPipelineAsync({label:'Eagle cabin',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{localMoon:1,cabinOnly:1,plainFinish},targets},depthStencil}),
        d.createRenderPipelineAsync({label:'Crew equipment',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'shade',constants:{openAir:1,localMoon:1,crewGear:1,plainFinish},targets},depthStencil}),
        d.createRenderPipelineAsync({label:'Crew equipment indoors',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{localMoon:1,cabinOnly:1,crewGear:1,plainFinish},targets},depthStencil}),
      ])
      return {mare,field,gear,room,roomGear}
    }
    const moon=moonPipelines(multisample,targets)
    // Heads carry no other material, so everything else is stripped from theirs.
    const headPipeline=(multisample:GPUMultisampleState)=>d.createRenderPipelineAsync({label:'Heads',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{crewGear:1,faces:1},targets},depthStencil})
    const heads=headPipeline(multisample)
    let erosion:GPURenderPipeline
    ;[erosion,this.spray,{mare:this.mare,field:this.field,gear:this.gear,room:this.eagle,roomGear:this.roomGear},this.visorLunar,this.heads,this.probeHeads,this.launch,this.whiteRoom,this.geometry,this.vehicle,this.cabin,this.cast,this.background,this.survey,this.combine,this.particles,this.down,this.occlude,this.smoothing,this.blur,this.toScreen,this.probeShader,this.probeSky,this.bubble,this.lateParticles,this.plumes,this.shockField,this.shockResolve]=await Promise.all([
      d.createRenderPipelineAsync({label:'Descent ejecta',layout:d.createPipelineLayout({bindGroupLayouts:[this.frameLayout,soil,opaque]}),
        vertex:{module:dust,entryPoint:'fullscreen'},
        fragment:{module:dust,entryPoint:'sheet',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}}),
      d.createRenderPipelineAsync({label:'Lunar soil scattering',primitive:{cullMode:'front'},
        layout:d.createPipelineLayout({bindGroupLayouts:[this.frameLayout,sun,opaque]}),
        vertex:{module:spray,entryPoint:'parcel',buffers:[{arrayStride:32,stepMode:'instance',
          attributes:[0,1].map(shaderLocation=>({shaderLocation,offset:shaderLocation*16,format:'float32x4' as const}))}]},
        fragment:{module:spray,entryPoint:'scatter',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}}),
      moon,moonPipelines({count:1},targets,1),
      heads,this.samples===1?heads:headPipeline({count:1}),
      d.createRenderPipelineAsync({label:'Launch',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'shade',constants:{openAir:1,launchSite:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'White Room',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{launchSite:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'Objects',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'shade',constants:{openAir:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'Vehicle',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},fragment:{module:fg,entryPoint:'shade',constants:{openAir:1,noCanopy:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'Cabin',layout:scene,multisample,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{cabinOnly:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'Shadow',layout:depthLayout,vertex:{module:fg,entryPoint:'depth',buffers:[VERTEX_FORMAT]},depthStencil:{...depthStencil,depthCompare:'less',depthBias:2,depthBiasSlopeScale:1.08}}),
      d.createRenderPipelineAsync({label:'Atmosphere',layout:scene,multisample,vertex:{module:bg,entryPoint:'fullscreen'},fragment:{module:bg,entryPoint:'sky',targets},depthStencil:{...depthStencil,depthWriteEnabled:false,depthCompare:'greater-equal'}}),
      d.createRenderPipelineAsync({label:'Local and orbital atmosphere',layout:scene,vertex:{module:bg,entryPoint:'fullscreen'},fragment:{module:bg,entryPoint:'sky',constants:{survey:1},targets}}),
      d.createRenderPipelineAsync({label:'Distant light',layout,multisample,vertex:{module:pp,entryPoint:'grid'},fragment:{module:pp,entryPoint:'atmosphere',targets},depthStencil:{...depthStencil,depthWriteEnabled:false,depthCompare:'greater-equal'}}),
      d.createRenderPipelineAsync({label:'Vapour and dust',layout:scene,multisample,vertex:{module:fx,entryPoint:'sprite'},fragment:{module:fx,entryPoint:'fx',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]},depthStencil:{...depthStencil,depthWriteEnabled:false}}),
      filter('down',hdr),filter('occlude',contactFormat),filter('smoothing',contactFormat),filter('blur',hdr),filter('present',this.format),
      d.createRenderPipelineAsync({label:'Probe surfaces',layout:scene,vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT]},fragment:{module:fg,entryPoint:'shade',constants:{plainFinish:1},targets},depthStencil}),
      d.createRenderPipelineAsync({label:'Probe sky',layout:scene,vertex:{module:bg,entryPoint:'fullscreen'},fragment:{module:bg,entryPoint:'sky',targets},depthStencil:{...depthStencil,depthWriteEnabled:false,depthCompare:'greater-equal'}}),
      d.createRenderPipelineAsync({label:'Polycarbonate',layout:scene,multisample,
        vertex:{module:fg,entryPoint:'surface',buffers:[VERTEX_FORMAT],constants:{openAir:1}},
        fragment:{module:fg,entryPoint:'dome',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]},
        depthStencil:{...depthStencil,depthWriteEnabled:false}}),
      d.createRenderPipelineAsync({label:'Vapour over volumes',layout:d.createPipelineLayout({bindGroupLayouts:[...gasGroups,this.cloud.veilLayout]}),
        vertex:{module:fx,entryPoint:'sprite'},fragment:{module:fx,entryPoint:'fxAfter',targets:[{format:hdr,blend:{color:blend,alpha:{srcFactor:'zero',dstFactor:'one'}}}]}}),
      volume('Exhaust volumes','plume'),
      volume('Free plasma','plasmaField',plumeLayout,false),
      volume('Shield and wake','plasmaResolve',resolveLayout)
    ])
    this.erosion=new ErosionPass(d,erosion,this.tex,this.shadow,this.sampler,this.repeat)
    await cloud
  }
  resize(width:number,height:number,scale:number){
    const max=this.device.limits.maxTextureDimension2D
    this.width=Math.min(max,Math.max(1,Math.round(width)))
    this.height=Math.min(max,Math.max(1,Math.round(height)))
    if(this.canvas.width!==this.width||this.canvas.height!==this.height){
      this.canvas.width=this.width
      this.canvas.height=this.height
    }
    this.internalScale=scale
    const w=Math.max(2,Math.round(this.width*scale)),h=Math.max(2,Math.round(this.height*scale))
    if(this.target?.width===w&&this.target?.height===h)return
    this.target?.destroy()
    this.target=new Target(this.device,this.postLayout,this.tex.lightSampler,this.tex.get('blank'),this.samples,w,h)
    this.target.depthGroup=group(this.device,this.plumes.getBindGroupLayout(2),[this.target.depth.createView()])
  }
  // Cubical reflections are captured in the local frame of the visor. All
  // directions are initialized together. Subsequent passes refresh a pair
  // per frame, sharing the shadow map and dynamic clothing with the main view.
  private capture(enc:GPUCommandEncoder){
    const f=this.frame
    const count=f.probes.length,n=this.probeSize
    const axes=[V(1),V(-1),V(0,1),V(0,-1),V(0,0,-1),V(0,0,1)]
    // Keep the original probe slots. Do not spend two more renders
    // per frame on the helmets outside a tool close-up.
    const previous=count===this.probeCount?this.probeMask:0
    this.probeCount=count
    this.probeMask=0
    if(!count)return
    this.visibility.set(f.cam.vp)
    for(let slot=0;slot<count;slot++){
      if(f.mode!==3||this.visibility.sphere(f.probes[slot],.32))this.probeMask|=1<<slot
    }
    for(let slot=0;slot<count;slot++){
      if(!(this.probeMask&1<<slot))continue
      const length=previous&1<<slot?1:6
      for(let j=0;j<length;j++){
        const i=(this.probeFace+j)%6
        const cam=new Camera()
        cam.eye.copy(f.probes[slot])
        cam.target.copy(cam.eye).add(axes[i])
        if(i===2||i===3)cam.vertical.set(0,0,i===2?1:-1)
        cam.fov=90
        cam.near=.282
        cam.build(1)
        const face=this.probeViews[i+6*slot]
        f.pack(n,n,.5,cam)
        this.device.queue.writeBuffer(face.data,0,f.params)
        const pass=enc.beginRenderPass({label:'Visor',colorAttachments:[{view:face.view,loadOp:'clear',storeOp:'store'}],
          depthStencilAttachment:{view:this.probeDepth.createView(),depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'discard'}})
        let active:GPURenderPipeline|undefined
        pass.setBindGroup(0,face.bind)
        pass.setBindGroup(1,f.mode===2||f.mode===3?this.probeMoon:this.probeImages)
        this.visibility.set(cam.vp)
        for(const call of f.draws){
          const pipe=call.mesh.head?this.probeHeads:f.mode===3?lunarSurface(this.visorLunar,f,call):this.probeShader
          if(pipe!==active){pass.setPipeline(pipe);active=pipe}
          const glove=f.names[call.start]==='glove'?f.meshes.get('gripGlove'):undefined
          this.visibility.draw(pass,f.instances,call,glove??call.mesh.coarse??call.mesh)
        }
        pass.setPipeline(this.probeSky)
        pass.draw(3)
        pass.end()
      }
    }
    this.probeFace=(this.probeFace+1)%6
  }
  private captureRoom(enc:GPUCommandEncoder){
    const f=this.frame,n=this.probeSize
    this.roomCube.run(enc,f,(layer,cam,wanted)=>{
      const face=this.probeViews[layer]
      f.pack(n,n,.5,cam)
      this.device.queue.writeBuffer(face.data,0,f.params)
      const pass=enc.beginRenderPass({label:'Room',colorAttachments:[{view:face.view,loadOp:'clear',storeOp:'store'}],
        depthStencilAttachment:{view:this.probeDepth.createView(),depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'discard'}})
      pass.setBindGroup(0,face.bind)
      pass.setBindGroup(1,f.mode===3?this.probeEagle:this.probeImages)
      this.visibility.set(cam.vp)
      for(const call of f.draws){
        if(!wanted(f.names[call.start]))continue
        pass.setPipeline(f.mode===3?lunarSurface(this.visorLunar,f,call):this.probeShader)
        this.visibility.draw(pass,f.instances,call)
      }
      pass.end()
    })
  }
  // Render the overlapping atmospheric columns separately from all
  // solid edges and nearby volumes. The scene, jets and instruments
  // keep their normal sample count and full target dimensions.
  private farField(enc:GPUCommandEncoder,t:Target,f:Frame,commands:GPUBindGroup){
    if(f.air>=.999||f.air<=.0001||t.width*t.height<2_000_000)return
    if(!t.atmosphere){
      const d=this.device,atm=texture(d,Math.ceil(t.width*.625),Math.ceil(t.height*.625),hdr,'Atmosphere')
      const view=atm.createView(),blank=this.tex.get('blank')
      const inputs=[view,blank,this.tex.lightSampler,{buffer:t.final},{buffer:t.optics},blank]
      t.atmosphere={texture:atm,view,group:group(d,this.postLayout,inputs)}
    }
    const pass=enc.beginRenderPass({label:'Atmospheric column',colorAttachments:[{view:t.atmosphere.view,loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(this.survey)
    pass.setBindGroup(0,commands)
    pass.setBindGroup(1,this.surfaces)
    pass.draw(3)
    pass.end()
    return t.atmosphere.group
  }
  // The last volume can be the shock layer or the combined F-1 plume.
  // Rays crossing the opaque capsule are integrated at output resolution.
  // Only the unoccluded gas in large render targets shares neighbouring rays.
  private shockPass(enc:GPUCommandEncoder,t:Target,commands:GPUBindGroup,world:Frame){
    const last=world.volumeCount-1
    if(t.width*t.height<=2e6||!world.sharedVolume(this.weather.compact))return
    if(!t.shock){
      const field=texture(this.device,Math.ceil(t.width/2),Math.ceil(t.height/2),hdr,'Free plasma')
      const view=field.createView()
      const layout=this.shockResolve.getBindGroupLayout(3)
      t.shock={texture:field,view,group:group(this.device,layout,[view])}
    }
    const pass=enc.beginRenderPass({label:'Free plasma',colorAttachments:[{view:t.shock.view,loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(this.shockField)
    pass.setBindGroup(0,commands)
    pass.setBindGroup(1,this.turbulence)
    pass.setBindGroup(2,t.depthGroup)
    pass.setVertexBuffer(0,this.volumes)
    pass.draw(14*12,1,0,last)
    pass.end()
    return t.shock.group
  }
  private siteLight(f:Frame){
    const d=this.device,dim=this.shadow.width
    if(f.fieldLight){
      f.sunTiles=moonShadows(f.shadowAt,f.sun,f.shadowDepth,dim)
      if(this.siteShadow)return
      // Same depth binding as the flight map, with two extra strips.
      this.siteShadow=texture(d,dim,2*dim,zformat,'Moonwalk sunlight')
      this.siteDust=d.createBindGroup({layout:this.spray.getBindGroupLayout(1),entries:[
        {binding:8,resource:this.siteShadow.createView()},{binding:9,resource:this.sampler}
      ]})
    }else{
      if(!this.siteShadow)return
      this.siteShadow.destroy()
      this.siteShadow=undefined
      this.siteDust=undefined
    }
    this.refresh()
  }
  render(reframe=false){
    const f=this.frame,d=this.device,q=d.queue,t=this.target!
    if(this.tracks.update(f.tracks))this.refresh()
    // The television picture changes ten times a second. In between,
    // present the last scan again without drawing the scene.
    const scan=f.television>=1?tvFrame(f.clock):-1
    const optic=new Float32Array(opticWords)
    optic.set([0,Math.tan(f.cam.fov*Math.PI/360),0,this.quality,f.macroFocus,f.cam.eye.distanceTo(f.cam.target),f.examine,0,
      f.television,Number(f.televisionInverted),tvLines,tvAspect])
    writeVisor(f,optic)
    if(!reframe&&scan>=0&&scan===this.shownFrame&&t===this.shownTarget){
      q.writeBuffer(t.optics,32,optic.subarray(8))
      const enc=d.createCommandEncoder()
      const pass=enc.beginRenderPass({colorAttachments:[{view:this.context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}]})
      pass.setPipeline(this.toScreen);pass.setBindGroup(0,t.present);pass.draw(3);pass.end()
      q.submit([enc.finish()])
      return
    }
    this.shownFrame=reframe?-1:scan;this.shownTarget=t
    // Strafe can move the eye after the world has submitted the scene.
    // Pack the exact same rays into the cloud prepass and the sky pass.
    const world=f.outside??f,commands=f.outside?this.exteriorCommands:this.commands
    if(f.outside)f.syncOutside()
    this.siteLight(world)
    this.land.visible(world)
    this.detail.update(world)
    this.scour.update(world)
    this.prepareSky(world)
    if(f.outside){
      world.pack(t.width,t.height,this.quality)
      q.writeBuffer(this.exteriorGlobals,0,world.params)
    }
    if(f.tracks)this.land.follow(f.cam.target.x,f.cam.target.z)
    f.pack(t.width,t.height,this.quality)
    q.writeBuffer(this.globals,0,f.params)
    if(f.texels)q.writeBuffer(this.fabric,0,f.fabrics,0,f.texels*3)
    this.room.write(q,f)
    if(f.count)q.writeBuffer(this.items,0,f.instances,0,f.count*24)
    if(world.grainCount)q.writeBuffer(this.grains,0,world.grains,0,world.grainCount*8)
    if(world.jetCount)q.writeBuffer(this.volumes,0,world.jets,0,world.jetCount*16)
    if(f.particles)q.writeBuffer(this.fx,0,f.effects,0,f.particles*20)
    const gain=this.meter.expose(f)*this.exposure*trackingExposure(f)
    q.writeBuffer(t.final,0,new Float32Array([this.width,this.height,this.samples===4?0:this.quality,gain]))
    const enc=d.createCommandEncoder()
    const smoke=this.cloud.update(world,t.width,t.height,this.quality)
    this.cloud.solve(enc)
    this.scour.draw(enc)
    if(this.recoveryClouds.advance(enc))this.weather.recover(this.recoveryClouds)
    this.weather.run(enc,world,commands,f.outside&&f.ports?portAreas(f.ports,f.cam):undefined)
    // m. Eagle's dim cabin has its corners in the baked light.
    const contact=CONTACT_REACH*(f.macroFocus>.65?.012:f.params[127]===2?0:f.mode===5||f.mode===6?.14:f.mode===3?.25:3.5)
    optic[2]=contact
    q.writeBuffer(t.optics,0,optic)
    if(world.mode===4&&world.altitude<42150)this.water?.initialise()
    if(world.water)this.water.run(enc,world)
    const shadow=enc.beginRenderPass({label:'Sunlight',colorAttachments:[],depthStencilAttachment:{view:(this.siteShadow??this.shadow).createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}})
    shadow.setPipeline(this.cast)
    const clip=this.visibility
    const tiles=world.sunTiles
    for(let i=0;i<(tiles?.length??1);i++){
      const tile=tiles?.[i]
      if(tile)shadow.setViewport(0,tile.y,this.shadow.width,tile.height,0,1)
      if(tile&&i){
        const tier=this.tiers[i-1]
        const data=world.params.slice()
        data.set(tile.vp.elements,16)
        q.writeBuffer(tier.data,0,data)
        shadow.setBindGroup(0,tier.bind)
      }else shadow.setBindGroup(0,commands)
      clip.set(tile?.vp??world.shadowMatrix,tile?.covered)
      for(const call of world.draws)if(call.shadow)clip.draw(shadow,world.instances,call)
    }
    shadow.end()
    this.capture(enc)
    this.captureRoom(enc)
    const colorAttachment=(tex:GPUTexture):GPURenderPassColorAttachment=>({view:tex.createView(),loadOp:'clear',storeOp:'store'})
    const tile=this.farField(enc,t,world,commands)
    const sceneColor=colorAttachment(t.msaa??t.hdr)
    if(t.msaa){sceneColor.resolveTarget=t.hdr.createView();sceneColor.storeOp='discard'}
    const scene=enc.beginRenderPass({label:'Flight',colorAttachments:[sceneColor],depthStencilAttachment:{view:t.depth.createView(),depthLoadOp:'clear',depthClearValue:0,depthStoreOp:world.jetCount||world.grainCount||world.erosion||smoke||f.late?'store':'discard'}})
    scene.setBindGroup(0,this.commands);scene.setBindGroup(1,this.sceneImages(f))
    const materials=f.mode===3?this.field:f.mode===5?this.whiteRoom:f.mode===0?this.launch:f.mode===6?this.cabin:f.mode===1||f.mode===2?this.vehicle:this.geometry
    const moon={mare:this.mare,field:this.field,gear:this.gear,room:this.eagle,roomGear:this.roomGear}
    let active=materials
    scene.setPipeline(active)
    clip.set(f.cam.vp)
    for(const call of f.draws){
      if(call.exterior)continue
      const pipe=call.mesh.head?this.heads:f.mode===3?lunarSurface(moon,f,call):f.mode===5&&OUT_OF_DOORS.has(f.names[call.start])?this.launch:materials
      if(pipe!==active){scene.setPipeline(pipe);active=pipe}
      clip.draw(scene,f.instances,call)
    }
    if(f.outside){
      const outside=world.mode===4?this.geometry:this.vehicle
      if(active!==outside)scene.setPipeline(active=outside)
      scene.setBindGroup(0,commands)
      scene.setBindGroup(1,this.sceneImages(world))
      clip.set(world.cam.vp)
      for(const call of world.draws){
        const pipe=call.mesh.head?this.heads:outside
        if(pipe!==active){scene.setPipeline(pipe);active=pipe}
        clip.draw(scene,world.instances,call)
      }
    }
    if(world.water){
      this.water.draw(scene)
      scene.setBindGroup(1,this.surfaces)
    }
    if(tile){
      scene.setPipeline(this.combine)
      scene.setBindGroup(0,tile)
      scene.draw(3)
      scene.setBindGroup(0,commands)
    }else{
      scene.setPipeline(this.background)
      const photos=this.skyImages(world)
      if(photos)scene.setBindGroup(1,photos)
      scene.draw(3)
    }
    if(f.domes.length){
      if(f.outside){scene.setBindGroup(0,this.commands);scene.setBindGroup(1,this.surfaces)}
      scene.setPipeline(this.bubble)
      if(f.outside)clip.set(f.cam.vp)
      for(const call of f.domes)clip.draw(scene,f.instances,call)
    }
    if(f.water){this.water.drawSpray(scene);scene.setBindGroup(1,this.surfaces)}
    const late=f.outside?0:f.late
    if(f.particles>late){scene.setPipeline(this.particles);scene.draw(6,f.particles-late)}
    scene.end()
    // Exhaust, launch cloud and the vapour in front of them share one pass:
    // each pass of its own loads and stores the whole target again.
    if(smoke)this.cloud.integrate(enc,t.width,t.height,t.depth)
    if(world.jetCount||smoke||late){
      const shock=world.jetCount?this.shockPass(enc,t,commands,world):null
      const pass=enc.beginRenderPass({label:'Volume integration',colorAttachments:[{view:t.hdr.createView(),loadOp:'load',storeOp:'store'}]})
      if(world.jetCount){
        pass.setPipeline(this.plumes)
        pass.setBindGroup(0,commands)
        pass.setBindGroup(1,this.turbulence)
        pass.setBindGroup(2,t.depthGroup)
        pass.setVertexBuffer(0,this.volumes)
        const engines=world.volumeCount-Number(!!shock)
        if(engines)pass.draw(14*12,engines)
        if(shock){
          pass.setPipeline(this.shockResolve)
          pass.setBindGroup(3,shock)
          pass.draw(14*12,1,0,engines)
        }
      }
      if(smoke)this.cloud.compose(pass,t.width,t.height,commands,this.turbulence,t.depthGroup)
      if(late){
        pass.setPipeline(this.lateParticles)
        pass.setBindGroup(0,this.commands);pass.setBindGroup(1,this.turbulence);pass.setBindGroup(2,t.depthGroup);pass.setBindGroup(3,this.cloud.veil())
        pass.draw(6,late,0,f.particles-late)
      }
      pass.end()
    }
    if(world.erosion)this.erosion.draw(enc,t.hdr,commands,t.depthGroup,world.erosion)
    if(world.grainCount){
      const pass=enc.beginRenderPass({label:'Regolith volume integral',colorAttachments:[{view:t.hdr.createView(),loadOp:'load',storeOp:'store'}]})
      pass.setPipeline(this.spray)
      pass.setBindGroup(0,commands)
      pass.setBindGroup(1,this.siteDust??this.dustLight)
      pass.setBindGroup(2,t.depthGroup)
      pass.setVertexBuffer(0,this.grains)
      pass.draw(36,world.grainCount)
      pass.end()
    }
    function filter(tex:GPUTexture,pipeline:GPURenderPipeline,bind:GPUBindGroup,label='Filter'){
      const pass=enc.beginRenderPass({label,colorAttachments:[colorAttachment(tex)]})
      pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.draw(3);pass.end()
    }
    if(optic[2])t.contact.forEach((c,i)=>filter(c.texture,i?this.smoothing:this.occlude,c.group,'Contact shading'))
    for(let i=0;i<t.passes.length;i++){
      const pass=t.passes[i]
      filter(pass.texture,i?this.blur:this.down,pass.group)
    }
    filter(this.context.getCurrentTexture(),this.toScreen,t.present,'Present')
    this.meter.count(enc,f,t.hdr)
    q.submit([enc.finish()])
    this.meter.read()
    // While the launch cloud is drawn, its quality follows the frame's GPU time.
    if(smoke)this.cloud.measure(q)
  }
}
