// Cloud lab: a lighting testbed for the Saturn V launch smoke, step M0 of
// docs/research/"Real-Time Fire-Lit Smoke for a Saturn V Launch on WebGPU_
// State of the Art and Recommended Architecture.md". It reads the solved
// frames the game uses (public/assets/world/launch-smoke.bin), holds them
// still at a chosen time and lights them by physics: albedo per medium,
// dual-lobe Henyey-Greenstein, Wrenninge octaves, a sun shadow volume,
// fire as virtual lights at Planck radiance, emission of the hot gas, and a
// path tracer as the reference. Nothing here is used by the game.
import {graphics} from '../src/gpu/adapter.ts'
import {launchCloud,smokeHeader,earlyClimb,thrustLevel,trenchFeed,padTop,trenchMouth,trenchNorth,type SmokeHeader} from '../src/world/launchCloud.ts'
import derived from './derived.json'
import {labShader} from './shader.ts'
import postShader from './post.wgsl?raw'
import detailShader from '../src/gpu/cloudLook/detail.wgsl?raw'
import {params,defaults,presets,encode,decode,byKey,postOnly,type Values,type Param} from '../src/world/cloudParams.ts'
import {planckTable,blackbody,tint,skyScale,luminance} from '../src/world/cloudLight.ts'

type V3=[number,number,number]
const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T
const canvas=$<HTMLCanvasElement>('canvas')
const errorBox=$('error')
// Every failure is shown on the page, not only in the console.
const fail=(e:unknown)=>{
  errorBox.style.display='flex'
  errorBox.textContent+=(errorBox.textContent?'\n\n':'')+String(e instanceof Error?e.message:e)
  console.error(e)
}

// ------------------------------------------------------------ constants
const scales=[1/3,1/2,1,1/4]   // by the scale choice: third, half, full, quarter
const maxFast=64                  // frames averaged while still, then the page rests until something changes
const maxRef=1<<14
// Canvas pixels at most: 2560 x 1664. Larger windows or pixel ratios draw fewer pixels and are scaled up.
const maxPixels=2560*1664
const interactiveLinger=250       // ms after a wheel turn that still counts as moving the view
const bloomLevels=7               // half-size images in the bloom chain at most
const mouthOut=22                 // metres beyond each trench end where its fire is centred (game: launchCloud.ts mouthOut)
const blazeDepth=8                // metres below the pad surface (game: launchCloud.ts blazeDepth)
const deflectorTop=-20            // where the column is cut while over the trench (estimate)
const panelWidth=330
const kilo=1e-3
const uniformFloats=(36+16)*4
const timePairs=['bake','scene','fast','reference','post','present'] as const

// ------------------------------------------------------------ cameras
type Cam={key:string,label:string,eye:V3,target:V3,fov:number,time?:number,follow?:boolean,
  ref?:(t:number)=>{src:string,label:string,aspect:number}|undefined}
// Frames of film 255-S-4655 (US National Archives) at T-3 to T+20 s, as the
// earlier helpers cut them for their comparisons.
const filmFrames=import.meta.glob('./refs/film-*.jpg',{eager:true,query:'?url',import:'default'}) as Record<string,string>
const filmTimes=[-3,0,2,4,6,8,10,12,20]
const filmUrl=(n:number)=>filmFrames['./refs/film-T'+(n<0?'m'+-n:n)+'.jpg']
const cameras:Cam[]=[
  {key:'film',label:'Film 255-S-4655 (1.5 km east, level with the pad)',eye:[0,-25,1500],target:[0,57,0],fov:7.7,
    // The framing the previous helpers fitted to the film (tools/film.mjs); its frames at T-3 to T+20.
    ref:t=>{const n=filmTimes.reduce((a,b)=>Math.abs(b-t)<Math.abs(a-t)?b:a);return Math.abs(n-t)<1.1?{src:filmUrl(n),label:'film 255-S-4655 at T'+(n<0?'':'+')+n+' s',aspect:4/3}:undefined}},
  {key:'default',label:'Game default launch view (follows time)',eye:[-40,7,97],target:[0,40,0],fov:59,follow:true},
  // Pose estimated from the vehicle's width (about 85 px of 1200) and the tower's offset behind it.
  {key:'442',label:'KSC-69PC-442 (estimated pose), T+4.7 s',eye:[-253,-30,212],target:[0,58,0],fov:25,time:4.7,
    ref:()=>({src:'../assets/learn/launch-ksc-69pc-442.jpg',label:'KSC-69PC-442',aspect:944/1200})},
  {key:'trench',label:'Close: north trench exit',eye:[178,-26,72],target:[100,-16,0],fov:55,time:2},
  // Pose estimated: due east, framed so the climbing stack spans three quarters of the height as in the photograph.
  {key:'39526',label:'Far: S69-39526 (estimated pose), T+13 s',eye:[-40,-25,4000],target:[0,123,0],fov:5,time:13,
    ref:()=>({src:'../assets/learn/launch-39526.jpg',label:'S69-39526',aspect:900/722})},
  {key:'wide',label:'Far: whole cloud, 2.6 km',eye:[-500,40,2600],target:[0,330,0],fov:30},
]
const camByKey=new Map(cameras.map(c=>[c.key,c]))
type View={preset:string,eye:V3,target:V3,fov:number,from?:string}
const views=derived.views as {t:number,eye:number[],forward:number[],fov:number}[]
// The game's own camera at a mission time, from tests/launchView.ts via lab/derive.ts.
function gameView(t:number):View{
  const i=Math.max(0,Math.min(views.length-2,Math.floor((t-views[0].t)/.2)))
  const a=views[i],b=views[i+1],s=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t)))
  const m=(x:number[],y:number[])=>x.map((v,k)=>v+(y[k]-v)*s) as V3
  const eye=m(a.eye,b.eye),f=m(a.forward,b.forward)
  return {preset:'default',eye,target:[eye[0]+f[0]*100,eye[1]+f[1]*100,eye[2]+f[2]*100],fov:a.fov+(b.fov-a.fov)*s}
}
const presetView=(key:string,t:number):View=>{
  const c=camByKey.get(key)??cameras[0]
  return c.follow?gameView(t):{preset:c.key,eye:[...c.eye],target:[...c.target],fov:c.fov}
}

// ------------------------------------------------------------ state
const slots:[Values,Values]=[{...defaults},{...defaults}]
let active=0
let view:View=presetView('film',defaults.time)
let refMode='off',refAmount=.5,playing=false,panelShown=true
const v=()=>slots[active]
function loadHash(){
  try{
    const h=decodeURIComponent(location.hash.slice(1))
    if(!h)return
    const s=JSON.parse(h)
    slots[0]=decode(s.a);slots[1]=decode(s.b??s.a);active=s.s===1?1:0
    if(s.c?.preset&&camByKey.has(s.c.preset)&&!s.c.eye)view=presetView(s.c.preset,v().time)
    else if(s.c?.eye)view={preset:s.c.preset??'free',eye:s.c.eye,target:s.c.target,fov:s.c.fov}
    if(s.r){refMode=s.r[0];refAmount=+s.r[1]}
  }catch(e){console.warn('Bad settings in the link',e)}
}
const viewState=()=>view.preset!=='free'&&camByKey.get(view.preset)?.follow?{preset:view.preset}:view
let hashTimer=0
function saveHash(){
  clearTimeout(hashTimer)
  hashTimer=window.setTimeout(()=>history.replaceState(null,'','#'+encodeURIComponent(JSON.stringify({a:encode(slots[0]),b:encode(slots[1]),s:active,c:viewState(),r:[refMode,refAmount]}))),250)
}

// ------------------------------------------------------------ GPU
const adapter=await graphics().catch(e=>{fail(e);throw e})
const timing=adapter.features.has('timestamp-query')
const d=await adapter.requestDevice({requiredFeatures:timing?['timestamp-query']:[],
  requiredLimits:{maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,maxBufferSize:adapter.limits.maxBufferSize}})
d.lost.then(i=>fail('GPU device lost: '+i.message))
d.addEventListener('uncapturederror',e=>fail((e as GPUUncapturedErrorEvent).error.message))
const ctx=canvas.getContext('webgpu')!
const format=navigator.gpu.getPreferredCanvasFormat()
ctx.configure({device:d,format,alphaMode:'opaque'})
const lin=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'clamp-to-edge',addressModeV:'clamp-to-edge',addressModeW:'clamp-to-edge'})
async function module(label:string,code:string){
  const m=d.createShaderModule({label,code})
  const info=await m.getCompilationInfo()
  const errors:string[]=[]
  for(const x of info.messages){
    const text=label+' '+x.type+' at '+x.lineNum+':'+x.linePos+': '+x.message+'\n  '+(code.split('\n')[x.lineNum-1]??'').trim()
    if(x.type==='error')errors.push(text);else console.warn(text)
  }
  if(errors.length)throw Error('Shader did not compile.\n'+errors.join('\n'))
  return m
}
const [main,post]=await Promise.all([module('Cloud lab',labShader+'\n'+detailShader),module('Cloud lab image',postShader)]).catch(e=>{fail(e);throw e})
d.pushErrorScope('validation')
const compute=(m:GPUShaderModule,entryPoint:string)=>d.createComputePipeline({label:entryPoint,layout:'auto',compute:{module:m,entryPoint}})
const pipe={blend:compute(main,'blend'),bake:compute(main,'bakeDetail'),coarseMax:compute(main,'coarseMax'),coarseDist:compute(main,'coarseDist'),illuminate:compute(main,'illuminate'),scene:compute(main,'scenePass'),fast:compute(main,'fastPass'),
  ref:compute(main,'refPass'),composite:compute(main,'composite'),down:compute(post,'down'),up:compute(post,'up')}
const present=d.createRenderPipeline({label:'present',layout:'auto',vertex:{module:post,entryPoint:'fullscreen'},
  fragment:{module:post,entryPoint:'present',targets:[{format}]},primitive:{topology:'triangle-list'}})
d.popErrorScope().then(e=>{if(e)fail('Pipeline: '+e.message)})
const group=(p:GPUComputePipeline|GPURenderPipeline,entries:Record<number,GPUBindingResource>)=>d.createBindGroup({layout:p.getBindGroupLayout(0),
  entries:Object.entries(entries).map(([binding,resource])=>({binding:+binding,resource}))})
const uniform=d.createBuffer({size:uniformFloats*4,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
const postUniform=d.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
const u=new Float32Array(uniformFloats),pu=new Float32Array(8)
const table=planckTable()
const planck=d.createBuffer({size:table.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
d.queue.writeBuffer(planck,0,table)

// ------------------------------------------------------------ data
// The solved frames, read as src/gpu/launchCloud.ts does, at full size.
type Solved={header:SmokeHeader,smoke:GPUTextureView[],flow:GPUTextureView[]}
async function loadSmoke():Promise<Solved>{
  const file=await (await fetch(new URL('../assets/world/launch-smoke.bin',location.href))).arrayBuffer()
  const {header,images}=smokeHeader(file)
  const [nx,ny,nz]=header.dims,[fx,fy,fz]=header.flow
  const width=Math.max(header.columns[0]*nx,header.columns[1]*fx),height=2*header.rows[0]*nz+4*header.rows[1]*fz
  const c2=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})!
  const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
  const out:Solved={header,smoke:[],flow:[]}
  const smoke=new Uint8Array(nx*ny*nz*2),flow=new Uint8Array(fx*fy*fz*4)
  for(const [n,f] of header.frames.entries()){
    const bitmap=await createImageBitmap(new Blob([new Uint8Array(file,images+f.at,f.bytes)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
    c2.drawImage(bitmap,0,0);bitmap.close()
    const px=c2.getImageData(0,0,width,height).data
    // Sheets of w by h cells, lowest slice first, `columns` to a row of the image.
    const unpack=(to:Uint8Array,channels:number,channel:number,y0:number,w:number,h:number,slices:number,columns:number)=>{
      for(let s=0;s<slices;s++){
        const top=y0+Math.floor(s/columns)*h,left=s%columns*w
        for(let j=0;j<h;j++)for(let i=0;i<w;i++)to[((s*h+j)*w+i)*channels+channel]=px[4*((top+j)*width+left+i)]
      }
    }
    const tall=header.rows[0]*nz,low=header.rows[1]*fz
    unpack(smoke,2,0,0,nx,nz,ny,header.columns[0])
    unpack(smoke,2,1,tall,nx,nz,ny,header.columns[0])
    for(let c=0;c<4;c++)unpack(flow,4,c,2*tall+c*low,fx,fz,fy,header.columns[1])
    const a=d.createTexture({label:'smoke '+n,size:[nx,nz,ny],dimension:'3d',format:'rg8unorm',usage})
    const b=d.createTexture({label:'flow '+n,size:[fx,fz,fy],dimension:'3d',format:'rgba8unorm',usage})
    d.queue.writeTexture({texture:a},smoke,{bytesPerRow:2*nx,rowsPerImage:nz},[nx,nz,ny])
    d.queue.writeTexture({texture:b},flow,{bytesPerRow:4*fx,rowsPerImage:fz},[fx,fz,fy])
    out.smoke.push(a.createView());out.flow.push(b.createView())
  }
  return out
}
const hud=$('hud')
hud.textContent='Reading the solved frames...'
const solved=await loadSmoke().catch(e=>{fail(e);throw e})
const frames=solved.header.frames
const [nx,ny,nz]=solved.header.dims
const volume=(label:string,size:V3)=>d.createTexture({label,size,dimension:'3d',format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
// Working grid at the full stored size of a frame: north, east, up.
const fieldTex=volume('field',[nx,nz,ny])
const flowTex=volume('flow now',[nx,nz,ny])
// The game's 256² noise pattern (src/gpu/textures.ts pattern()): green is
// red shifted by (37, 17), for its two-tap value noise.
function noisePattern(){
  const dim=256,data=new Uint8Array(dim*dim*4)
  let v=128123
  for(let j=0;j<data.length;j++){v=(Math.imul(1664525,v)+1013904223)>>>0;data[j]=v>>>24}
  for(let j=0;j<dim;j++)for(let i=0;i<dim;i++)data[(j*dim+i)*4+1]=data[((j+17)%dim*dim+(i+37)%dim)*4]
  const tex=d.createTexture({label:'noise',size:[dim,dim],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  d.queue.writeTexture({texture:tex},data,{bytesPerRow:4*dim},[dim,dim])
  return tex.createView()
}
const noiseView=noisePattern()
const repeat=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
// Blocks of 8³ cells for empty-space skipping: the largest extinction, then the distance to smoke.
const coarseBlock=8
const coarseSize:V3=[nx/coarseBlock,nz/coarseBlock,ny/coarseBlock]
const coarseTex=[0,1].map(i=>volume('coarse '+i,coarseSize))
let lights:{size:V3,tex:GPUTexture[],views:GPUTextureView[]}|undefined
function lightVolumes(full:boolean){
  const size:V3=full?[nx,nz,ny]:[nx/2,nz/2,ny/2]
  if(lights&&lights.size[0]===size[0])return lights
  lights?.tex.forEach(t=>t.destroy())
  const tex=[0,1,2].map(i=>volume('light '+i,size))
  return lights={size,tex,views:tex.map(t=>t.createView())}
}
const blendGroups=new Map<number,GPUBindGroup>()
function blendGroup(a:number,b:number){
  const key=a*4096+b
  let g=blendGroups.get(key)
  if(!g){
    if(blendGroups.size>64)blendGroups.clear()
    g=group(pipe.blend,{0:{buffer:uniform},1:lin,2:solved.smoke[a],3:solved.smoke[b],4:solved.flow[a],5:solved.flow[b],6:fieldTex.createView(),28:flowTex.createView()})
    blendGroups.set(key,g)
  }
  return g
}

// ------------------------------------------------------------ images
// Two sets of images: a small one drawn whole while the view or a setting
// moves, and a full one drawn in bands once it rests. Each set has a scene
// image (colour and distance) and a cloud image, each at its own size.
type ImageSet={key:string,gw:number,gh:number,fw:number,fh:number,geo:GPUBuffer,fast:GPUBuffer,ref?:GPUBuffer,
  scene:GPUBindGroup,march:GPUBindGroup,reference?:GPUBindGroup,composite:GPUBindGroup}
type Shared={key:string,w:number,h:number,hdr:GPUTexture,down:GPUTexture[],up:GPUTexture[],bloom:{down:GPUBindGroup[],up:GPUBindGroup[]},
  present:GPUBindGroup,levels:number,groups:Record<string,GPUBindGroup>,lv:ReturnType<typeof lightVolumes>,baked:GPUTexture}
let shared:Shared|undefined
const sets:{low?:ImageSet,high?:ImageSet}={}
let bakedTex:GPUTexture|undefined
// Density with the tricubic and erosion layers baked in, at one or two times the grid's size.
function bakedVolume(factor:number){
  const size:V3=[nx*factor,nz*factor,ny*factor]
  if(bakedTex&&bakedTex.width===size[0])return bakedTex
  bakedTex?.destroy()
  return bakedTex=volume('baked density',size)
}
function sharedFor(w:number,h:number,lv:ReturnType<typeof lightVolumes>,baked:GPUTexture):Shared{
  const key=[w,h,lv.size[0],baked.width].join()
  if(shared?.key===key)return shared
  if(shared){[shared.hdr,...shared.down,...shared.up].forEach(t=>t.destroy())}
  for(const k of ['low','high'] as const){const st=sets[k];if(st){st.geo.destroy();st.fast.destroy();st.ref?.destroy();sets[k]=undefined}}
  const tex=(label:string,a:number,b:number)=>d.createTexture({label,size:[a,b],format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const hdr=tex('hdr',w,h)
  const down:GPUTexture[]=[]
  let a=w,b=h
  for(let i=0;i<bloomLevels&&a>8&&b>8;i++){a=Math.ceil(a/2);b=Math.ceil(b/2);down.push(tex('down '+i,a,b))}
  const up=down.slice(0,-1).map((t,i)=>tex('up '+i,t.width,t.height))
  const L=lv.views,F=fieldTex.createView(),B=baked.createView()
  const groups={
    illuminate:group(pipe.illuminate,{0:{buffer:uniform},1:lin,7:F,8:L[0],9:L[1],10:L[2]}),
    coarseMax:group(pipe.coarseMax,{0:{buffer:uniform},31:B,22:coarseTex[0].createView()}),
    coarseDist:group(pipe.coarseDist,{0:{buffer:uniform},23:coarseTex[0].createView(),24:coarseTex[1].createView()}),
    bake:group(pipe.bake,{0:{buffer:uniform},1:lin,7:F,26:noiseView,27:repeat,29:flowTex.createView(),30:B}),
  }
  const bloom={down:down.map((t,i)=>group(pipe.down,{1:lin,2:(i?down[i-1]:hdr).createView(),3:t.createView()})),
    up:up.map((t,i)=>group(pipe.up,{1:lin,2:down[i].createView(),3:t.createView(),4:(i+1<up.length?up[i+1]:down[i+1]).createView()}))}
  return shared={key,w,h,hdr,down,up,bloom,levels:down.length,groups,lv,baked,
    present:group(present,{0:{buffer:postUniform},1:lin,5:hdr.createView(),6:(up[0]??down[0]).createView()})}
}
function setFor(which:'low'|'high',sh:Shared,gw:number,gh:number,fw:number,fh:number):ImageSet{
  const key=[sh.key,gw,gh,fw,fh].join()
  const old=sets[which]
  if(old?.key===key)return old
  if(old){old.geo.destroy();old.fast.destroy();old.ref?.destroy()}
  const buf=(n:number)=>d.createBuffer({size:n*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
  const geo=buf(gw*gh),fast=buf(fw*fh),ref=which==='high'?buf(fw*fh):undefined
  const L=sh.lv.views,B=sh.baked.createView()
  // The low set has no reference image of its own: it binds the cloud image in its place.
  const st:ImageSet={key,gw,gh,fw,fh,geo,fast,ref,
    scene:group(pipe.scene,{0:{buffer:uniform},1:lin,7:fieldTex.createView(),11:L[0],12:L[1],13:L[2],15:{buffer:geo}}),
    march:group(pipe.fast,{0:{buffer:uniform},1:lin,11:L[0],12:L[1],13:L[2],14:{buffer:planck},16:{buffer:fast},19:{buffer:geo},25:coarseTex[1].createView(),26:noiseView,27:repeat,29:flowTex.createView(),31:B}),
    reference:ref?group(pipe.ref,{0:{buffer:uniform},1:lin,14:{buffer:planck},17:{buffer:ref},26:noiseView,27:repeat,29:flowTex.createView(),31:B}):undefined,
    composite:group(pipe.composite,{0:{buffer:uniform},18:sh.hdr.createView(),19:{buffer:geo},20:{buffer:fast},21:{buffer:ref??fast}})}
  return sets[which]=st
}

// ------------------------------------------------------------ timing
const stats:Record<string,number>={}
const querySet=timing?d.createQuerySet({type:'timestamp',count:timePairs.length*2}):undefined
const resolve=timing?d.createBuffer({size:timePairs.length*16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}):undefined
const readback=timing?d.createBuffer({size:timePairs.length*16,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}):undefined
let reading=false
const stamp=(name:typeof timePairs[number],used:Set<number>):GPUComputePassTimestampWrites|undefined=>{
  if(!querySet||reading)return undefined
  const i=timePairs.indexOf(name);used.add(i)
  return {querySet,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1}
}
const smooth=(key:string,x:number)=>{stats[key]=stats[key]===undefined?x:stats[key]*.9+x*.1}
// Counts of passes run, and summed GPU times of the measured ones, since the last reset (lab.perfReset).
const perf={since:performance.now(),frames:0,runs:{} as Record<string,number>,ms:{} as Record<string,number>,timed:{} as Record<string,number>}
const ran=(name:string)=>{perf.runs[name]=(perf.runs[name]??0)+1}

// ------------------------------------------------------------ frame
let refCount=0,frameNumber=0,lastTime=performance.now(),interval=0
function cameraBasis(){
  const [ex,ey,ez]=view.eye,[tx,ty,tz]=view.target
  let f:V3=[tx-ex,ty-ey,tz-ez];const fl=Math.hypot(...f);f=f.map(x=>x/fl) as V3
  let r:V3=[f[1]*0-f[2]*1,f[2]*0-f[0]*0,f[0]*1-f[1]*0];const rl=Math.hypot(...r)||1;r=r.map(x=>x/rl) as V3
  const up:V3=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]]
  return {f,r,up}
}
const sun=derived.sun as V3
const beam=derived.beam,measured=derived.measured
const beamTint=beam.map(x=>x/luminance(beam))
const whiteLuminance=(measured.normal*defaults.sunEfficacy*sun[1]+measured.diffuse*defaults.skyEfficacy)*kilo/Math.PI
type Draw={cur:number[],disp:number[],band:number[],sweep:number,refs:number}
function fill(s:Values,w:number,h:number,draw:Draw){
  const t=s.time
  const cloud=launchCloud(frames,t)
  const A=frames[cloud.a],B=frames[cloud.b],late=cloud.a===cloud.b
  const {f,r,up}=cameraBasis()
  const mode=s.mode
  const split=mode===0?-1:mode===1?2:.5
  const climb=earlyClimb(t),thrust=thrustLevel(t)
  const top=climb,bottom=Math.max(top-s.flameLength,deflectorTop)
  const coreLen=Math.max(0,top-s.sheathLength-bottom)
  const coreRad=blackbody(s.coreT).slice(0,3).map(x=>x*s.flameEmissivity*thrust)
  const sheathRad=blackbody(s.sheathT).slice(0,3).map(x=>x*s.flameEmissivity*thrust)
  const list:number[][]=[]
  if(thrust>0&&coreLen>0)for(let k=0;k<s.columnLights;k++){
    const y=top-s.sheathLength-(k+.5)/s.columnLights*coreLen
    // A column of radius r and length L seen side on: radiance times 2 r L, shared among the lights.
    const power=2*s.flameRadius*coreLen/s.columnLights*s.fireScale
    list.push([0,y,0,s.flameRadius,...coreRad.map(x=>x*power),0])
  }
  const feed=trenchFeed(t)
  if(s.trenchLights&&feed>0&&s.trenchArea>0){
    const rad=blackbody(s.trenchT).slice(0,3).map(x=>x*s.trenchEmissivity*s.trenchArea*s.fireScale*feed)
    const radius=Math.sqrt(s.trenchArea/Math.PI)
    for(const x of [-trenchMouth-mouthOut,trenchNorth+mouthOut])list.push([x,padTop-blazeDepth,0,radius,...rad,0])
  }
  const sunE=beamTint.map(x=>x*measured.normal*s.sunEfficacy*kilo*s.sunScale)
  const diffuse=measured.diffuse*s.skyEfficacy*kilo*s.skyScale
  const skyS=skyScale(sun,diffuse,s.skyBlue)
  const groundRad=s.groundAlbedo*(luminance(sunE)*sun[1]+diffuse)/Math.PI
  const at=(i:number,...x:number[])=>u.set(x,i*4)
  at(0,...view.eye,Math.tan(view.fov*Math.PI/360))
  at(1,...r,w/h)
  at(2,...up,frameNumber)
  at(3,...f,split)
  at(4,w,h,draw.cur[2],draw.cur[3])
  at(5,...cloud.lo,cloud.mix)
  at(6,...cloud.size,t)
  at(7,...(late?cloud.lo:A.lo),cloud.since)
  at(8,...(late?cloud.size:A.size),late?0:A.speed)
  at(9,...(late?cloud.lo:B.lo),cloud.until)
  at(10,...(late?cloud.size:B.size),late?0:B.speed)
  at(11,...sun,s.advect)
  at(12,...sunE,s.skyBlue)
  // The majorant bounds extinction everywhere, the fine noise's gain included.
  at(13,skyS.zenith,sun[1],s.groundAlbedo,Math.max(s.steamExt,s.sootExt)*(1+s.fineStrength)*1.0001)
  at(14,...skyS.mean,0)
  at(15,groundRad,groundRad,groundRad,diffuse)
  at(16,s.steamAlbedo,s.sootAlbedo,s.steamExt,s.sootExt)
  at(17,s.shareFloor,s.densityPower,s.steamGain,s.sootHeat)
  at(18,s.gForward,s.gBack,s.phaseBlend,s.octaves)
  at(19,s.msA,s.msB,s.msC,s.powder)
  at(20,s.gasT,s.heatPower,s.emission,ambientKelvin)
  at(21,s.stepSize,s.stepGrowth,s.maxSteps,s.jitter)
  at(22,s.lightSteps,s.bounces,draw.refs,draw.sweep)
  at(23,s.showSun,s.showSky,s.showFire,s.showGlow)
  at(24,0,top,0,thrust>0?s.flameRadius:0)
  at(25,bottom,s.sheathLength,climb,list.length)
  at(26,...coreRad,thrust)
  at(27,...sheathRad,0)
  at(28,2**s.ev/whiteLuminance,0,0,0)
  at(29,s.fireTaps,s.litSide,s.litReach,s.litSlope)
  at(30,s.sharpen,s.msModel,s.skip,0)
  at(31,s.cubic,s.gameDetail,s.detailErosion,s.detailSharpen)
  at(32,s.profileFloor,s.fineStrength,s.fineScale,s.fineWarp)
  at(33,...draw.cur)
  at(34,...draw.disp)
  at(35,draw.band[0],draw.band[1],0,0)
  u.fill(0,36*4)
  list.forEach((l,k)=>u.set(l,(36+2*k)*4))
  // What the lighting volumes depend on, and what the accumulated image does.
  const bake=JSON.stringify([cloud.a,cloud.b,cloud.mix,s.advect,s.shareFloor,s.densityPower,s.steamGain,s.sootHeat,s.gasT,s.heatPower,
    s.steamExt,s.sootExt,s.lightSteps,s.lightRes,list.map(l=>l.slice(0,3))])
  // The baked density also depends on the time (its detail rides the flow) and the detail settings.
  const detail=JSON.stringify([bake,t,s.cubic,s.gameDetail,s.detailErosion,s.detailSharpen,s.profileFloor,s.bakeRes])
  return {bake:detail,a:cloud.a,b:cloud.b,lights:list.length}
}
const ambientKelvin=303     // air at the pad on a July morning, about 30 °C (estimate)

function viewSize(){
  // A view moved by hand keeps the reference of the preset it came from, to line it up.
  const cam=camByKey.get(view.preset==='free'?view.from??'':view.preset)
  const ref=refMode!=='off'?cam?.ref?.(v().time):undefined
  const availW=innerWidth-(panelShown?panelWidth:0),availH=innerHeight
  const box=$('view'),side=$<HTMLImageElement>('side'),img=$<HTMLImageElement>('ref')
  let w=availW,h=availH
  if(ref){
    const panes=refMode==='side'?2:1
    const aspect=ref.aspect
    if(availW/panes/availH>aspect){h=availH;w=h*aspect}else{w=availW/panes;h=w/aspect}
    const url=new URL(ref.src,location.href).href
    if(refMode==='side'){side.style.display='block';side.style.width=w+'px';side.style.height=h+'px';if(side.src!==url)side.src=url;img.style.display='none'}
    else{
      side.style.display='none';img.style.display='block';if(img.src!==url)img.src=url
      img.style.opacity=refMode==='blend'?String(refAmount):'1'
      img.style.clipPath=refMode==='wipe'?`inset(0 0 0 ${refAmount*100}%)`:'none'
    }
  }else{side.style.display='none';img.style.display='none'}
  $('stage').style.right=(panelShown?panelWidth:0)+'px'
  box.style.width=Math.floor(w)+'px';box.style.height=Math.floor(h)+'px'
  const area=w*h
  const dpr=v().quality===1?1:Math.min(devicePixelRatio||1,Math.sqrt(maxPixels/Math.max(1,area)))
  const pw=Math.max(16,Math.floor(w*dpr)),ph=Math.max(16,Math.floor(h*dpr))
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
  return ref
}

// Settings as drawn: the low quality toggle.
let sliderHeld=false,interactiveUntil=0
const interacting=()=>sliderHeld||!!drag||performance.now()<interactiveUntil
function effective(base:Values):Values{
  const s={...base}
  if(s.quality===1)Object.assign(s,{scale:0,cubic:0,lightRes:0,bakeRes:0,maxSteps:Math.min(s.maxSteps,256),stepSize:Math.max(s.stepSize,3),fineStrength:0})
  return s
}
// What the scene pass depends on: the view, the time and the light on the ground and structures.
const sceneKeys=['time','sunScale','skyScale','sunEfficacy','skyEfficacy','groundAlbedo','skyBlue','fireScale','columnLights','trenchLights','coreT','sheathT',
  'sheathLength','flameEmissivity','flameRadius','flameLength','trenchT','trenchArea','trenchEmissivity','showSun','showSky','showFire']

// ---- governor
// While anything moves the page draws a quarter-size image with at most 48
// steps, whole, without accumulation. It measures each submit by wall clock
// (queue.onSubmittedWorkDone) and turns down an internal level until a frame
// fits the target; it never changes a slider. 300 ms after the last change
// it draws at the owner's settings, in bands of rows of about settleBudget ms.
const settleDelay=300          // ms without change before the full image is drawn
const settleBudget=25          // ms of GPU work per submit while settling
const movingSteps=48           // steps at most while moving
const quarter=1/4
const levels=[
  {say:'',fine:true,steps:movingSteps,scene:1/2,cloud:quarter},
  {say:'fine noise off',fine:false,steps:movingSteps,scene:1/2,cloud:quarter},
  {say:'fine noise off, scene 1/3',fine:false,steps:movingSteps,scene:1/3,cloud:quarter},
  {say:'fine noise off, scene 1/3, 32 steps',fine:false,steps:32,scene:1/3,cloud:quarter},
  {say:'fine noise off, scene 1/3, 32 steps, cloud 1/6',fine:false,steps:32,scene:1/3,cloud:1/6},
  {say:'fine noise off, scene 1/4, 24 steps, cloud 1/6',fine:false,steps:24,scene:1/4,cloud:1/6},
  {say:'fine noise off, scene 1/4, 24 steps, cloud 1/8',fine:false,steps:24,scene:1/4,cloud:1/8},
  {say:'fine noise off, scene 1/6, 24 steps, cloud 1/8',fine:false,steps:24,scene:1/6,cloud:1/8},
]
const governor={level:0,calm:0,lastMs:0,
  // Faster than this share of the target for this many frames: give one level back.
  relaxShare:.55,relaxFrames:8}
function governed(s0:Values){
  const g=levels[s0.governor?governor.level:0]
  return {s:{...s0,accumulate:0,maxSteps:Math.min(s0.maxSteps,g.steps),fineStrength:g.fine?s0.fineStrength:0},scene:g.scene,
    cloud:Math.min(scales[s0.scale],g.cloud),say:g.say}
}
function govern(ms:number,target:number){
  governor.lastMs=ms
  // Far over the target, take bigger steps: each level costs very roughly a quarter less.
  if(ms>target){governor.level=Math.min(levels.length-1,governor.level+(ms>2*target?3:ms>1.25*target?2:1));governor.calm=0}
  else if(ms<governor.relaxShare*target&&++governor.calm>=governor.relaxFrames){governor.level=Math.max(0,governor.level-1);governor.calm=0}
}
// Settling: the scene in bands, then sweeps of the cloud in bands, each sweep one more frame of the average.
type Settle={key:string,phase:'scene'|'cloud'|'done',row:number,sweep:number,shown:boolean}
let settle:Settle|undefined
const msPerRow={scene:0,cloud:0}
let lastOwner='',lastChange=performance.now(),lastBake='',lastPost='',lastLowScene='',inFlight=false,slow=1,lastSay='',lastState=''
// Rows per band: as many as fit the budget at the measured cost per row; a
// short first band until that cost has been measured on this machine.
const firstBand=16,leastBand=8
const rowsFor=(phase:'scene'|'cloud',total:number)=>{
  const per=msPerRow[phase]
  return Math.min(total,per?Math.max(leastBand,Math.floor(settleBudget/per)):firstBand)
}
function frame(now:number){
  requestAnimationFrame(frame)
  interval=now-lastTime;lastTime=now
  // Never queue a frame behind one that is still running: measure it first.
  if(inFlight)return
  const base=v()
  if(playing){
    base.time+=interval/1000*base.playRate
    if(base.time>byKey.get('time')!.max)base.time=byKey.get('time')!.min
    syncControl('time')
  }
  const s0=effective(base)
  if(camByKey.get(view.preset)?.follow)view=gameView(s0.time)
  const ref=viewSize()
  const w=canvas.width,h=canvas.height
  const sh=sharedFor(w,h,lightVolumes(s0.lightRes===1),bakedVolume(s0.bakeRes?2:1))
  const owner=JSON.stringify([view,w,h,...params.filter(q=>!postOnly.has(q.key)).map(q=>s0[q.key])])
  if(owner!==lastOwner){lastOwner=owner;lastChange=now}
  const moving=s0.mode===0&&(interacting()||now-lastChange<settleDelay)
  const postKey=JSON.stringify([w,h,...[...postOnly].map(k=>s0[k])])
  let s=s0,say='',draw:Draw,low:ImageSet|undefined,high:ImageSet|undefined
  const dims=(sc:number)=>[Math.max(1,Math.ceil(w*sc)),Math.max(1,Math.ceil(h*sc))]
  if(moving){
    const g=governed(s0);s=g.s;say=g.say
    const [gw,gh]=dims(g.scene),[fw,fh]=dims(g.cloud)
    low=setFor('low',sh,gw,gh,fw,fh)
    draw={cur:[gw,gh,fw,fh],disp:[gw,gh,fw,fh],band:[0,Math.max(gh,fh)],sweep:0,refs:0}
    settle=undefined
  }else{
    const [fw,fh]=dims(scales[s0.scale])
    high=setFor('high',sh,w,h,fw,fh)
    if(settle?.key!==owner+high.key){settle={key:owner+high.key,phase:'scene',row:0,sweep:0,shown:false};refCount=0}
    low=sets.low
    const shown=settle.shown||!low
    const disp=shown?[w,h,fw,fh]:[low!.gw,low!.gh,low!.fw,low!.fh]
    draw={cur:[w,h,fw,fh],disp,band:[0,0],sweep:settle.sweep,refs:refCount}
  }
  const wantRef=s0.mode!==0&&refCount<maxRef&&!!settle&&settle.phase!=='scene'
  const bakeNeeded=fillInfo(s,w,h,draw).bake!==lastBake
  const postChanged=postKey!==lastPost
  const busy=moving||bakeNeeded||wantRef||(settle&&settle.phase!=='done')||postChanged
  const state=moving?'moving'+(say?': '+say:''):settle?.phase==='scene'?'settling: scene '+Math.round(100*settle.row/h)+'%':
    settle?.phase==='cloud'?'settling: sweep '+(settle.sweep+1)+'/'+(s0.accumulate?maxFast:1)+' at '+Math.round(100*settle.row/high!.fh)+'%':wantRef?'reference '+refCount:'idle'
  lab.state=state
  if(!busy){
    if(state!==lastState){lastState=state;drawHud(s0,info0!,ref?.label,state,true)}
    return
  }
  lastState=state;lastPost=postKey
  const enc=d.createCommandEncoder()
  const used=new Set<number>()
  const dispatch=(pass:GPUComputePassEncoder,p:GPUComputePipeline,g:GPUBindGroup,x:number,y:number,z=1)=>{pass.setPipeline(p);pass.setBindGroup(0,g);pass.dispatchWorkgroups(x,y,z)}
  const info=info0!
  if(bakeNeeded){
    lastBake=info.bake
    ran('bake')
    d.queue.writeBuffer(uniform,0,u)
    const pass=enc.beginComputePass({label:'bake',timestampWrites:stamp('bake',used)})
    dispatch(pass,pipe.blend,blendGroup(info.a,info.b),Math.ceil(nx/4),Math.ceil(nz/4),Math.ceil(ny/4))
    const bk=sh.baked
    dispatch(pass,pipe.bake,sh.groups.bake,Math.ceil(bk.width/4),Math.ceil(bk.height/4),Math.ceil(bk.depthOrArrayLayers/4))
    const [cx,cy,cz]=coarseSize
    dispatch(pass,pipe.coarseMax,sh.groups.coarseMax,Math.ceil(cx/4),Math.ceil(cy/4),Math.ceil(cz/2))
    dispatch(pass,pipe.coarseDist,sh.groups.coarseDist,Math.ceil(cx/4),Math.ceil(cy/4),Math.ceil(cz/2))
    const [lx,ly,lz]=sh.lv.size
    dispatch(pass,pipe.illuminate,sh.groups.illuminate,Math.ceil(lx/4),Math.ceil(ly/4),Math.ceil(lz/4))
    pass.end()
  }
  let phase:'scene'|'cloud'|'moving'|'post'='post',rows=0
  let presentFrom:ImageSet|undefined
  if(moving&&low){
    phase='moving'
    // The scene image of the small set again only when it changed.
    const sceneKey=JSON.stringify([info.bake,view,low.key,...sceneKeys.map(k=>s[k])])
    fillInfo(s,w,h,draw);d.queue.writeBuffer(uniform,0,u)
    if(sceneKey!==lastLowScene){
      lastLowScene=sceneKey;ran('scene')
      const pass=enc.beginComputePass({label:'scene',timestampWrites:stamp('scene',used)})
      for(let k=0;k<slow;k++)dispatch(pass,pipe.scene,low.scene,Math.ceil(low.gw/8),Math.ceil(low.gh/8))
      pass.end()
    }
    ran('fast')
    const pass=enc.beginComputePass({label:'fast',timestampWrites:stamp('fast',used)})
    for(let k=0;k<slow;k++)dispatch(pass,pipe.fast,low.march,Math.ceil(low.fw/8),Math.ceil(low.fh/8))
    pass.end()
    presentFrom=low
  }else if(settle&&high){
    lastLowScene=''
    if(settle.phase==='scene'){
      // First guess from the small set's last frame, scaled by width.
      rows=rowsFor('scene',h-settle.row)
      draw.band=[settle.row,rows];fillInfo(s,w,h,draw);d.queue.writeBuffer(uniform,0,u)
      ran('scene');phase='scene'
      const pass=enc.beginComputePass({label:'scene',timestampWrites:stamp('scene',used)})
      for(let k=0;k<slow;k++)dispatch(pass,pipe.scene,high.scene,Math.ceil(w/8),Math.ceil(rows/8))
      pass.end()
      settle.row+=rows
      if(settle.row>=h){settle.phase=s0.mode===1?'done':'cloud';settle.row=0;if(s0.mode===1)settle.shown=true}
    }else if(settle.phase==='cloud'){
      rows=rowsFor('cloud',high.fh-settle.row)
      draw.band=[settle.row,rows];fillInfo(s,w,h,draw);d.queue.writeBuffer(uniform,0,u)
      ran('fast');phase='cloud'
      const pass=enc.beginComputePass({label:'fast',timestampWrites:stamp('fast',used)})
      // A repeat would average a band twice: the slow-GPU test repeats only the first sweep.
      for(let k=0;k<(settle.sweep?1:slow);k++)dispatch(pass,pipe.fast,high.march,Math.ceil(high.fw/8),Math.ceil(rows/8))
      pass.end()
      settle.row+=rows
      if(settle.row>=high.fh){settle.row=0;settle.sweep++;settle.shown=true
        if(!s0.accumulate||settle.sweep>=maxFast)settle.phase='done'}
    }else{fillInfo(s,w,h,draw);d.queue.writeBuffer(uniform,0,u)}
    if(wantRef&&high.reference){
      ran('reference')
      const pass=enc.beginComputePass({label:'reference',timestampWrites:stamp('reference',used)})
      dispatch(pass,pipe.ref,high.reference,Math.ceil(high.fw/8),Math.ceil(high.fh/8))
      pass.end()
      refCount++
    }
    presentFrom=settle.shown?high:undefined
    // Until the first full sweep the small image stays on the canvas.
    if(!presentFrom&&postChanged&&low){presentFrom=low;draw.disp=[low.gw,low.gh,low.fw,low.fh];fillInfo(s,w,h,draw);d.queue.writeBuffer(uniform,0,u)}
  }
  if(presentFrom){
    const gains=tint(6500).map((x,i)=>x/tint(s0.balance)[i])
    const gl=luminance(gains)
    pu.set([s0.bloom,s0.saturation,s0.toneMap,sh.levels],0)
    pu.set([...gains.map(g=>g/gl),0],4)
    d.queue.writeBuffer(postUniform,0,pu)
    ran('post')
    const pass=enc.beginComputePass({label:'post',timestampWrites:stamp('post',used)})
    dispatch(pass,pipe.composite,presentFrom.composite,Math.ceil(w/8),Math.ceil(h/8))
    for(let i=0;i<sh.levels;i++){const t=sh.down[i];dispatch(pass,pipe.down,sh.bloom.down[i],Math.ceil(t.width/8),Math.ceil(t.height/8))}
    for(let i=sh.levels-2;i>=0;i--){const t=sh.up[i];dispatch(pass,pipe.up,sh.bloom.up[i],Math.ceil(t.width/8),Math.ceil(t.height/8))}
    pass.end()
    const out=enc.beginRenderPass({label:'present',colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],
      timestampWrites:stamp('present',used)})
    out.setPipeline(present);out.setBindGroup(0,sh.present);out.draw(3);out.end()
    ran('present')
  }
  if(querySet&&used.size&&!reading){
    enc.resolveQuerySet(querySet,0,timePairs.length*2,resolve!,0)
    enc.copyBufferToBuffer(resolve!,0,readback!,0,timePairs.length*16)
  }
  d.queue.submit([enc.finish()])
  frameNumber++;perf.frames++
  // Wall-clock time of this submit: what the owner waits for.
  const t0=performance.now();inFlight=true
  const target=s0.targetMs
  d.queue.onSubmittedWorkDone().then(()=>{
    const ms=performance.now()-t0
    inFlight=false
    smooth('wall',ms);lastWall=ms
    wallLog.push([+(t0-wallStart).toFixed(1),+ms.toFixed(1),phase,governor.level]);if(wallLog.length>2000)wallLog.shift()
    if(phase==='moving'&&s0.governor)govern(ms,target)
    else if(phase==='moving')governor.lastMs=ms
    if((phase==='scene'||phase==='cloud')&&rows>0)msPerRow[phase]=msPerRow[phase]?msPerRow[phase]*.5+ms/rows*.5:ms/rows
  })
  if(querySet&&used.size&&!reading){
    reading=true
    readback!.mapAsync(GPUMapMode.READ).then(()=>{
      const q=new BigInt64Array(readback!.getMappedRange())
      let total=0,top=0
      for(const i of used){const ms=Number(q[2*i+1]-q[2*i])/1e6;if(ms>=0&&ms<1e4){smooth(timePairs[i],ms);total+=ms
        if(ms>top){top=ms;costliest=timePairs[i]+' '+ms.toFixed(1)+' ms'}
        const k=timePairs[i];perf.ms[k]=(perf.ms[k]??0)+ms;perf.timed[k]=(perf.timed[k]??0)+1}}
      smooth('gpu',total);lastGpu=total
      readback!.unmap();reading=false
    }).catch(()=>{reading=false})
  }
  smooth('interval',interval)
  lastSay=say
  lab.counts={fast:settle?.sweep??0,ref:refCount,frame:frameNumber}
  drawHud(s0,info,ref?.label,state)
}
// The uniform contents for these settings, and what the bake depends on.
let info0:ReturnType<typeof fill>|undefined
function fillInfo(s:Values,w:number,h:number,draw:Draw){return info0=fill(s,w,h,draw)}
let lastGpu=0,costliest='',lastWall=0
const wallStart=performance.now()
const wallLog:[number,number,string,number][]=[]
function drawHud(s:Values,info:{a:number,b:number,lights:number},refLabel:string|undefined,state:string,now=false){
  if(!now&&frameNumber%6)return
  const f=(x:number|undefined)=>x===undefined?'  -  ':x.toFixed(2).padStart(6)
  const cam=camByKey.get(view.preset)
  const hi=sets.high,lo=sets.low
  hud.textContent=[
    `T${s.time>=0?'+':''}${s.time.toFixed(2)} s   frames ${frames[info.a].t}…${frames[info.b].t} s   ${info.lights} fire lights   set ${'AB'[active]}`,
    `camera ${cam?cam.label:'free'}${refLabel?'   ref: '+refLabel:''}`,
    `${['fast','reference','split: fast | reference'][s.mode]}   canvas ${canvas.width}x${canvas.height}; still: cloud ${hi?hi.fw+'x'+hi.fh:'-'}; moving: scene ${lo?lo.gw+'x'+lo.gh:'-'}, cloud ${lo?lo.fw+'x'+lo.fh:'-'}`,
    `${state}${s.quality===1?'   LOW quality':''}`,
    `governor ${s.governor?'on, target '+s.targetMs+' ms, level '+governor.level+(levels[governor.level].say?' ('+levels[governor.level].say+')':' (nothing turned down)'):'off'}${slow>1?'   SIMULATED SLOW GPU x'+slow:''}`,
    `last submit ${lastWall.toFixed(1)} ms wall clock; moving frame ${governor.lastMs.toFixed(1)} ms`,
    timing?`GPU ms  bake${f(stats.bake)} scene${f(stats.scene)} fast${f(stats.fast)} ref${f(stats.reference)} post${f(stats.post)} present${f(stats.present)}; costliest last: ${costliest||'-'}`:'GPU timestamps not available',
  ].join('\n')
}

// ------------------------------------------------------------ panel
const controls=new Map<string,{row:HTMLElement,set:(x:number)=>void}>()
const isSourced=(q:Param)=>!!q.source&&!q.source.startsWith('guess')
function buildPanel(){
  const root=$('groups')
  let current='',body!:HTMLDivElement
  for(const q of params){
    if(q.group!==current){
      current=q.group
      const h=document.createElement('h3');h.textContent=q.group
      body=document.createElement('div')
      h.onclick=()=>h.classList.toggle('shut')
      if(q.group==='Terms')h.classList.add('shut')
      root.append(h,body)
    }
    const row=document.createElement('div');row.className='row'
    const label=document.createElement('label');label.textContent=q.label
    if(isSourced(q))label.className='src'
    row.title=q.hint+(q.source?'\nSource: '+q.source:'')+'\nRange '+q.min+' to '+q.max+(q.unit?' '+q.unit:'')+', default '+q.value
    row.append(label)
    let set:(x:number)=>void
    if(q.choices){
      const sel=document.createElement('select')
      q.choices.forEach((c,i)=>sel.add(new Option(c,String(q.min+i))))
      sel.onchange=()=>change(q.key,+sel.value)
      sel.style.gridColumn='2 / 4'
      row.append(sel)
      set=x=>{sel.value=String(x)}
    }else{
      const range=document.createElement('input');range.type='range';range.min='0';range.max='1000'
      const num=document.createElement('input');num.type='number';num.step=String(q.step)
      const toRange=(x:number)=>q.log?Math.log(x/q.min)/Math.log(q.max/q.min)*1000:(x-q.min)/(q.max-q.min)*1000
      const fromRange=(r:number)=>{const x=q.log?q.min*(q.max/q.min)**(r/1000):q.min+(q.max-q.min)*r/1000;return +(Math.round(x/q.step)*q.step).toFixed(6)}
      range.oninput=()=>{const x=fromRange(+range.value);num.value=String(x);change(q.key,x)}
      range.onpointerdown=()=>{sliderHeld=true}
      num.onchange=()=>{const x=Math.min(q.max,Math.max(q.min,+num.value));change(q.key,x)}
      row.append(range,num)
      set=x=>{range.value=String(toRange(x));num.value=String(+x.toFixed(5))}
    }
    body.append(row)
    controls.set(q.key,{row,set})
  }
}
function syncControl(key:string){
  const c=controls.get(key);if(!c)return
  c.set(v()[key]);c.row.classList.toggle('changed',v()[key]!==defaults[key])
}
const syncAll=()=>{for(const q of params)syncControl(q.key);syncButtons();saveHash()}
function change(key:string,x:number){
  v()[key]=x
  if(key==='time'&&camByKey.get(view.preset)?.follow)view=gameView(x)
  syncControl(key);saveHash()
}
const storeKey='cloud-lab-presets'
const saved=():Record<string,Values>=>{try{return JSON.parse(localStorage.getItem(storeKey)??'{}')}catch{return {}}}
function fillPresets(){
  const sel=$<HTMLSelectElement>('preset')
  sel.innerHTML=''
  sel.add(new Option('Presets…',''))
  presets.forEach((p,i)=>sel.add(new Option((i+1)+'. '+p.name,'b'+i)))
  for(const name of Object.keys(saved()))sel.add(new Option('★ '+name,'s'+name))
}
// A preset keeps the time and renderer unless it sets them itself.
const keep=(s:Values)=>({time:s.time,mode:s.mode,playRate:s.playRate})
function applyValues(values:Partial<Values>,own:Partial<Values>={}){
  const kept:Values=keep(v()),next=decode(values)
  for(const k of Object.keys(kept))if(!(k in own))next[k]=kept[k]
  slots[active]=next
  syncAll()
}
function applyPreset(p:typeof presets[number]){
  applyValues({...defaults,...p.values},p.values)
  if(p.camera)view={preset:'free',from:p.camera.from,eye:[...p.camera.eye],target:[...p.camera.target],fov:p.camera.fov}
  $('note').textContent=p.note+(p.sourced.length?' Sourced: '+p.sourced.join('; ')+'. Everything else is a guess.':' Every value is a guess.')
  syncAll()
}
function syncButtons(){
  $('slotA').classList.toggle('on',active===0);$('slotB').classList.toggle('on',active===1)
  $('play').classList.toggle('on',playing)
  $<HTMLSelectElement>('camera').value=view.preset
  $<HTMLSelectElement>('refMode').value=refMode
  $<HTMLInputElement>('refAmount').value=String(refAmount)
}
function wire(){
  fillPresets()
  const sel=$<HTMLSelectElement>('preset')
  sel.onchange=()=>{
    const k=sel.value
    if(k.startsWith('b'))applyPreset(presets[+k.slice(1)])
    else if(k.startsWith('s')){applyValues(saved()[k.slice(1)]);$('note').textContent='Saved preset '+k.slice(1)}
  }
  $('save').onclick=()=>{
    const name=prompt('Name for this preset');if(!name)return
    const all=saved();all[name]=encode(v()) as Values;localStorage.setItem(storeKey,JSON.stringify(all));fillPresets();sel.value='s'+name
  }
  $('delete').onclick=()=>{
    if(!sel.value.startsWith('s'))return
    const all=saved();delete all[sel.value.slice(1)];localStorage.setItem(storeKey,JSON.stringify(all));fillPresets()
  }
  $('slotA').onclick=()=>{active=0;syncAll()}
  $('slotB').onclick=()=>{active=1;syncAll()}
  $('copyAB').onclick=()=>{slots[1-active]={...v()};saveHash()}
  $('copy').onclick=()=>navigator.clipboard.writeText(JSON.stringify({values:encode(v()),camera:view},null,1))
  $('paste').onclick=async()=>{
    let text=''
    try{text=await navigator.clipboard.readText()}catch{/* fall back to asking */}
    if(!text.trim().startsWith('{'))text=prompt('Paste settings JSON')??''
    try{const o=JSON.parse(text);applyValues({...defaults,...(o.values??o)});if(o.camera?.eye)view=o.camera;syncAll()}catch(e){alert('Not settings JSON: '+e)}
  }
  $('reset').onclick=()=>applyValues({...defaults})
  const cam=$<HTMLSelectElement>('camera')
  cameras.forEach(c=>cam.add(new Option(c.label,c.key)))
  cam.add(new Option('Free (moved by hand)','free'))
  cam.onchange=()=>setCamera(cam.value)
  $('play').onclick=()=>{playing=!playing;syncButtons()}
  $<HTMLSelectElement>('refMode').onchange=e=>{refMode=(e.target as HTMLSelectElement).value;saveHash()}
  $<HTMLInputElement>('refAmount').oninput=e=>{refAmount=+(e.target as HTMLInputElement).value;saveHash()}
}
function setCamera(key:string){
  if(key==='free')return
  const c=camByKey.get(key)!
  if(c.time!==undefined)v().time=c.time
  view=presetView(key,v().time)
  syncAll()
}
addEventListener('keydown',e=>{
  if((e.target as HTMLElement).tagName==='INPUT'&&(e.target as HTMLInputElement).type==='number')return
  const k=e.key.toLowerCase()
  if(k==='b'){active=1-active;syncAll()}
  else if(k==='h'){panelShown=!panelShown;$('panel').classList.toggle('hidden',!panelShown);hud.classList.toggle('hidden',!panelShown&&e.shiftKey)}
  else if(k==='p'){playing=!playing;syncButtons()}
  else if(k==='r'){v().mode=(v().mode+1)%3;syncControl('mode');saveHash()}
  else if(k==='['||k===']'){const q=byKey.get('time')!;change('time',Math.min(q.max,Math.max(q.min,+(v().time+(k===']'?.2:-.2)).toFixed(2))))}
  else if(k==='c'){saveHash();setTimeout(()=>navigator.clipboard.writeText(location.href),300)}
})
// Orbit about the target, pan, dolly, zoom.
let drag:{x:number,y:number,pan:boolean}|undefined
canvas.addEventListener('contextmenu',e=>e.preventDefault())
canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};canvas.setPointerCapture(e.pointerId)})
canvas.addEventListener('pointerup',()=>{drag=undefined;saveHash()})
canvas.addEventListener('pointermove',e=>{
  if(!drag)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.x=e.clientX;drag.y=e.clientY
  const {f,r,up}=cameraBasis()
  const off=view.eye.map((x,i)=>x-view.target[i]) as V3
  const dist=Math.hypot(...off)
  view={...view,from:view.preset==='free'?view.from:view.preset,preset:'free',eye:[...view.eye],target:[...view.target]}
  if(drag.pan){
    const k=2*dist*Math.tan(view.fov*Math.PI/360)/canvas.clientHeight
    for(let i=0;i<3;i++){const m=(-dx*r[i]+dy*up[i])*k;view.eye[i]+=m;view.target[i]+=m}
  }else{
    let yaw=Math.atan2(off[2],off[0]),pitch=Math.asin(off[1]/dist)
    yaw+=dx*.005;pitch=Math.max(-1.5,Math.min(1.5,pitch+dy*.005))
    view.eye=[view.target[0]+dist*Math.cos(pitch)*Math.cos(yaw),view.target[1]+dist*Math.sin(pitch),view.target[2]+dist*Math.cos(pitch)*Math.sin(yaw)]
  }
  void f
  syncButtons()
})
addEventListener('pointerup',()=>{sliderHeld=false})
canvas.addEventListener('wheel',e=>{
  interactiveUntil=performance.now()+interactiveLinger
  e.preventDefault()
  view={...view,from:view.preset==='free'?view.from:view.preset,preset:'free',eye:[...view.eye]}
  if(e.shiftKey)view.fov=Math.max(1,Math.min(120,view.fov*Math.exp((e.deltaY||e.deltaX)*.001)))
  else{const k=Math.exp(e.deltaY*.001);view.eye=view.eye.map((x,i)=>view.target[i]+(x-view.target[i])*k) as V3}
  syncButtons();saveHash()
},{passive:false})

// For scripts: read and set the state, and see how far accumulation has gone.
const lab={
  counts:{fast:0,ref:0,frame:0},stats,
  /** idle, accumulating n/64, moving, or reference n. */
  state:'starting',
  get values(){return {...v()}},
  set(values:Partial<Values>){Object.assign(v(),values);syncAll()},
  preset(name:string){const p=presets.find(x=>x.name===name);if(!p)throw Error('No preset '+name);applyPreset(p)},
  camera:setCamera,
  view(eye:V3,target:V3,fov:number){view={preset:'free',from:view.preset==='free'?view.from:view.preset,eye,target,fov};syncAll()},
  reference(mode:string,amount=refAmount){refMode=mode;refAmount=amount;syncButtons();saveHash()},
  panel(show:boolean){panelShown=show;$('panel').classList.toggle('hidden',!show);hud.classList.toggle('hidden',!show)},
  ready:true,
  /** For the game's parity check (scripts/check-cloud-parity.mjs): the input block as
   * last filled, and the still image's cloud (light in kcd/m², transmission) and scene distance. */
  async read(){
    const st=sets.high
    if(!st)return undefined
    const copy=async(b:GPUBuffer,n:number)=>{
      const out=d.createBuffer({size:n*16,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
      const enc=d.createCommandEncoder();enc.copyBufferToBuffer(b,0,out,0,n*16);d.queue.submit([enc.finish()])
      await out.mapAsync(GPUMapMode.READ)
      const data=Array.from(new Float32Array(out.getMappedRange().slice(0)));out.destroy()
      return data
    }
    return {u:Array.from(u),width:st.fw,height:st.fh,sceneWidth:st.gw,sceneHeight:st.gh,fast:await copy(st.fast,st.fw*st.fh),geo:await copy(st.geo,st.gw*st.gh)}
  },
  /** Do every scene and cloud pass n times: a GPU n times slower, to test the governor. */
  simulateSlow(n:number){slow=Math.max(1,Math.round(n));msPerRow.scene=msPerRow.cloud=0},
  governorState(){return {...governor,say:levels[governor.level].say}},
  /** Wall-clock ms of each submit since load: [ms since load, ms, what was drawn, governor level]. */
  wallLog(){return wallLog.slice()},
  perfReset(){perf.since=performance.now();perf.frames=0;perf.runs={};perf.ms={};perf.timed={}},
  /** Per second: animation frames, runs of each pass; and the mean GPU ms of each pass when it ran. */
  perf(){
    const sec=(performance.now()-perf.since)/1000
    const per=Object.fromEntries(Object.entries(perf.runs).map(([k,n])=>[k,+(n/sec).toFixed(1)]))
    const mean=Object.fromEntries(Object.keys(perf.ms).map(k=>[k,+(perf.ms[k]/perf.timed[k]).toFixed(2)]))
    const gpuPerSecond=Object.keys(mean).reduce((a,k)=>a+mean[k]*(per[k]??0),0)
    return {seconds:+sec.toFixed(1),framesPerSecond:+(perf.frames/sec).toFixed(1),runsPerSecond:per,meanMs:mean,gpuMsPerSecond:+gpuPerSecond.toFixed(0),
      canvas:[canvas.width,canvas.height],dpr:devicePixelRatio,values:{scale:v().scale,accumulate:v().accumulate,mode:v().mode,cubic:v().cubic}}
  },
  /** Evidence for the edges: cell size in metres now, the filter, and what the
   * first cell with smoke holds at each edge between empty and full cells. */
  async inspect(){
    const [w,h,dz]=[nx,nz,ny],bytes=w*8
    const buf=d.createBuffer({size:bytes*h*dz,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const enc=d.createCommandEncoder()
    enc.copyTextureToBuffer({texture:fieldTex},{buffer:buf,bytesPerRow:bytes,rowsPerImage:h},[w,h,dz])
    d.queue.submit([enc.finish()])
    await buf.mapAsync(GPUMapMode.READ)
    const half=new Uint16Array(buf.getMappedRange().slice(0))
    buf.destroy()
    const f16=(x:number)=>{const e=x>>10&31,m=x&1023,s=x>>15?-1:1;return e?s*2**(e-15)*(1+m/1024):s*2**-14*m/1024}
    const m=(i:number,j:number,k:number)=>{const o=((k*h+j)*w+i)*4;return f16(half[o])+f16(half[o+1])}
    const cloud=launchCloud(frames,v().time)
    const cell=[cloud.size[0]/w,cloud.size[1]/dz,cloud.size[2]/h]
    // Neighbours along north that straddle the edge level: how much density
    // changes over that one cell.
    const level=.1,edge:number[]=[]
    for(let k=0;k<dz;k++)for(let j=0;j<h;j++)for(let i=1;i<w;i++){
      const a=m(i-1,j,k),b=m(i,j,k)
      if(Math.min(a,b)<level&&Math.max(a,b)>=level)edge.push(Math.abs(b-a))
    }
    if(!edge.length)edge.push(0)
    edge.sort((x,y)=>x-y)
    const q=(p:number)=>+edge[Math.floor(p*(edge.length-1))].toFixed(3)
    const s=v()
    return {time:s.time,box:cloud.size.map(x=>+x.toFixed(1)),cellMetres:{north:+cell[0].toFixed(2),up:+cell[1].toFixed(2),east:+cell[2].toFixed(2)},
      filter:'linear (trilinear), clamp-to-edge',edgeLevel:level,edges:edge.length,densityJumpAcrossOneCell:{p10:q(.1),median:q(.5),p90:q(.9)},
      opticalDepthAcrossFirstCell:{median:+(q(.5)*Math.max(s.steamExt,s.sootExt)*cell[0]).toFixed(2)},
      pixelMetresFilmCamera:+(Math.hypot(...view.eye)*2*Math.tan(view.fov*Math.PI/360)/canvas.height).toFixed(3)}
  },
}
;(window as unknown as {lab:typeof lab}).lab=lab

const opened=!!location.hash.slice(1)
loadHash()
buildPanel()
wire()
// With no settings in the link, open on the owner's own tuning.
if(!opened){const p=presets[0];applyPreset(p);$<HTMLSelectElement>('preset').value='b0'}
syncAll()
requestAnimationFrame(frame)
