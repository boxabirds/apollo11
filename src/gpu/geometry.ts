import {type moonShadows,sunNear} from './moonShadows.ts'
import type {Bounds,Section} from './visibility.ts'
import type {BedView} from '../flight/scour.ts'
import type {Source} from '../flight/erosion.ts'
import type {WaterFrame} from './water.ts'
import {bakedMark,MOST_LIMBS,type LitPlace,type LitRoom} from './roomLight.ts'
import {rooms} from './rooms.ts'
import {missionMarkings} from '../data/markings.ts'
import { Matrix4, Vector3, WebGPUCoordinateSystem } from 'three'
import type {Print} from '../flight/state.ts'
import {skyColumns,skyColumnSize} from '../flight/skyColumns.ts'
import {solarRadius} from '../flight/solar.ts'
import { DEG, smooth } from '../flight/math.ts'
import {assetResponse} from '../offline.ts'
import {counted,DeviceTooSmall,loading} from './loading.ts'

export const VERTEX_BYTES=24
export const VERTEX_FORMAT:GPUVertexBufferLayout={
  arrayStride:VERTEX_BYTES,attributes:[
    {format:'float32x3',offset:0,shaderLocation:0},
    {format:'snorm8x4',offset:12,shaderLocation:1},
    {format:'unorm8x4',offset:16,shaderLocation:2},
    {format:'unorm16x2',offset:20,shaderLocation:3}
  ]
}
export const baseUrl = import.meta.env?.BASE_URL+'assets/'
export async function download(path:string) {
  const url=baseUrl+path
  for(let i=0;;i++){
    try{
      const response=await (i?fetch(url,{cache:'no-store'}):assetResponse(url))
      if(response.ok)return counted(response,n=>loading.add(n))
      if(response.status<500&&response.status!==408&&response.status!==429)
        throw Error('Could not load '+path+' ('+response.status+')')
      if(i===2)throw Error('Could not load '+path+' ('+response.status+')')
    }catch(e){
      if(i===2||!(e instanceof TypeError))throw e
    }
    await new Promise(done=>setTimeout(done,i?500:120))
  }
}
export function dataBuffer(d:GPUDevice,bytes:ArrayBufferView<ArrayBuffer>,usage:number) {
  const b=d.createBuffer({size:bytes.byteLength,usage,mappedAtCreation:true})
  // Safari returns an empty range, or refuses it, when it has no memory left
  // for the buffer or its graphics process has stopped.
  let range:ArrayBuffer|undefined
  try{range=b.getMappedRange()}catch{/* Reported below. */}
  if(!range||range.byteLength<bytes.byteLength)throw new DeviceTooSmall()
  new Uint8Array(range).set(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength))
  b.unmap()
  return b
}
// Specialise the lunar pass only if EVERY material is supported by
// the crew shader. A mixed mesh keeps the full material path.
const suitCodes=new Set([0,1,2,4,5,6,7,8,10,12,17,26,27,63,64,65,66,67,68,69,73,74,75,76,77,78,104,
  // materials.wgsl, without its laminates, ducts, dials and panelled walls
  110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,131])
export function gearMaterials(vertices:Uint8Array){
  for(let i=19;i<vertices.length;i+=VERTEX_BYTES)if(!suitCodes.has(vertices[i]))return false
  return vertices.length>0
}
// Skin, eyes, brows and hair of skin.wgsl: a head has a pipeline of its own.
const headCodes=[140,143]
export function headMaterials(vertices:Uint8Array){
  for(let i=19;i<vertices.length;i+=VERTEX_BYTES)if(vertices[i]<headCodes[0]||vertices[i]>headCodes[1])return false
  return vertices.length>0
}
export class Mesh {
  readonly gear:boolean
  readonly head:boolean
  coarse?:Mesh
  bounds?:Bounds
  swept?:Bounds
  sections?:Section[]
  vertices:GPUBuffer
  indices:GPUBuffer
  length:number
  constructor(d:GPUDevice,v:Uint8Array<ArrayBuffer>,idx:Uint32Array<ArrayBuffer>){
    this.vertices=dataBuffer(d,v,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST)
    this.indices=dataBuffer(d,idx,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST)
    this.length=idx.length
    this.gear=gearMaterials(v)
    this.head=headMaterials(v)
  }
  destroy(){this.coarse?.destroy();this.vertices.destroy();this.indices.destroy()}
}
export async function readModel(id:string){
  const response=await download('models/'+id+'.mesh')
  const stream=response.body!.pipeThrough(new DecompressionStream('gzip'))
  const b=await new Response(stream).arrayBuffer()
  const [signature,count,size]=new Uint32Array(b,0,4)
  if(signature!==0x314c4353)throw Error('Mesh format: '+id)
  return {vertices:new Uint8Array(b,16,24*count),indices:new Uint32Array(b,16+24*count,size)}
}
/** Baked light of a room or an assembly. The game runs without it, on open lamplight. */
export async function readLight(file:string){
  try{
    const response=await download('light/'+file)
    return await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  }catch{return}
}
export class Vertices {
  readonly bytes:Uint8Array<ArrayBuffer>
  readonly f:Float32Array
  readonly n:Int8Array
  readonly uv:Uint16Array
  constructor(count:number){
    const a=new ArrayBuffer(count*VERTEX_BYTES)
    this.bytes=new Uint8Array(a);this.f=new Float32Array(a);this.n=new Int8Array(a);this.uv=new Uint16Array(a)
  }
  position(i:number,x:number,y:number,z:number) {
    const p=i*6
    this.f[p]=x;this.f[p+1]=y;this.f[p+2]=z
  }
  normal(i:number,x:number,y:number,z:number){
    const p=i*VERTEX_BYTES+12
    const len=127/Math.max(1e-9,Math.sqrt(x*x+y*y+z*z))
    this.n[p]=Math.round(x*len)
    this.n[p+1]=Math.round(y*len)
    this.n[p+2]=Math.round(z*len)
  }
  paint(i:number,rgb:number,k:number,u=0,v=0){
    const p=i*VERTEX_BYTES+16
    this.bytes[p]=rgb>>>16
    this.bytes[p+1]=rgb>>>8
    this.bytes[p+2]=rgb
    this.bytes[p+3]=k
    this.uv[i*12+10]=Math.round(65535*u)
    this.uv[i*12+11]=Math.round(65535*v)
  }
}
export function gridIndices(w:number,h:number,reverse=false) {
  const idx=new Uint32Array((w-1)*(h-1)*6)
  let k=0
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++) {
    const a=i+j*w,b=a+1,c=a+w,d=c+1
    idx[k++]=a;idx[k++]=reverse?c:b;idx[k++]=reverse?b:c
    idx[k++]=b;idx[k++]=reverse?c:d;idx[k++]=reverse?d:c
  }
  return idx
}

export const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
export const M=(x=0,y=0,z=0)=>new Matrix4().makeTranslation(x,y,z)
export const X=(angle:number)=>new Matrix4().makeRotationX(angle)
export const Y=(angle:number)=>new Matrix4().makeRotationY(angle)
export const Z=(angle:number)=>new Matrix4().makeRotationZ(angle)
export function child(matrix:Matrix4,x:number,y:number,z:number,rx=0,ry=0,rz=0) {
  const out=matrix.clone().multiply(M(x,y,z))
  if(ry)out.multiply(Y(ry))
  if(rx)out.multiply(X(rx))
  if(rz)out.multiply(Z(rz))
  return out
}
export class Camera {
  eye=V()
  target=V()
  vertical=V(0,1,0)
  forward=V(0,0,-1)
  right=V(1,0,0)
  up=V(0,1,0)
  vp=new Matrix4()
  fov=52
  near=.045
  shift=0
  aspect=1
  build(aspect:number){
    this.aspect=aspect
    this.forward.copy(this.target).sub(this.eye).normalize()
    this.right.crossVectors(this.forward,this.vertical).normalize()
    this.up.crossVectors(this.right,this.forward).normalize()
    const view=new Matrix4().lookAt(this.eye,this.target,this.up).setPosition(this.eye).invert()
    const a=Math.tan(.5*this.fov*DEG)*this.near
    this.vp.makePerspective(-a*aspect*(1+this.shift),a*aspect*(1-this.shift),a,-a,this.near,2e6,WebGPUCoordinateSystem,true).multiply(view)
  }
  ndc(p:Vector3){return p.clone().applyMatrix4(this.vp)}
}
export type Packet={mesh:Mesh,start:number,count:number,shadow:boolean,exterior:boolean}
// The last scoop can fill 6,144 slots before either flag cloth is drawn.
// Allow for the entire rock field, old spills, two active loads and
// hardware (surface-capacity.test.ts). Only the used prefix is uploaded.
export const MAX_DRAWS=16384
export const objectBytes=MAX_DRAWS*24*4
export const MAX_EFFECTS=2048
export const surfaceBytes=65536*3*4
export const effectBytes=MAX_EFFECTS*20*4
export const soilBytes=4096*8*4
export const exhaustBytes=32*16*4
// Positive progress marks a core, negative progress a scoop sweep.
// meanDepth in metres is positive for the blade and negative for
// the circular hoop's maximum bite.
export type Cut={x:number,z:number,yaw:number,progress:number,meanDepth?:number,time?:number}
/** Opacity below which a sprite is not drawn, and below which it is taken down to nothing on the way there. */
export const leastSprite=.0002
const faintSprite=.001
export class Frame {
  cam=new Camera()
  sun=V(.72,.58,.48).normalize()
  shadowAt=V(8,46,0)
  shadowWidth=155
  shadowDepth=400
  shadowMatrix=new Matrix4()
  fieldLight=false
  sunTiles?:ReturnType<typeof moonShadows>
  // Local geometry uses metres. Astronomical bodies are traced on the view
  // sphere with their direction and angular radius, avoiding float cancellation.
  earth=V(0,-1,0); earthSize=1
  moon=V(-.4,.5,-.8).normalize();moonSize=.0045
  mode=0; altitude=0;longitude=-80.604; latitude=28.608
  // Pausing freezes the scene, including poses, but the camera can
  // still fly between suits. Tests and offscreen views use scene time.
  cameraClock?:number
  clock=0;shift=0;skyYaw=0;light=1;air=1;appearance=0;exposure=1
  source=V();fire=0; heat=0;dust=0
  probes:Vector3[]=[]
  erosion?:Source
  scour?:BedView
  water?:WaterFrame
  // Launch cloud: mission seconds and the site-to-view matrix of Pad 39A.
  cloud?:{time:number,matrix:Matrix4}
  // Pad 39A site axes while a free camera could reach the ground.
  site?:Matrix4
  // One interior and one exterior view share the same lens, reverse depth
  // and instance buffers. Only their reference frames and uniforms differ.
  outside?:Frame
  private cabinPose?:Matrix4
  private outsideCache?:Frame
  tracks?:{marks:Print[],x:number,z:number,cuts?:Cut[],detail?:{x:number,z:number,cut?:Cut}}
  inspectionLamp=false
  examine=0;macroFocus=0
  visor?:Matrix4
  /** How far the wearer's gold visor is up. */
  visorUp=0
  /** Share of the slow-scan television look, and whether the picture is received upside down. */
  television=0;televisionInverted=false
  /** The light meter may close the lens for sunlit parts of this picture (metering.ts). */
  metered=false
  menu=false
  insignia=missionMarkings('us')
  // Last two vectors carry physical direct irradiance (one at 1 AU)
  // and angular radius, then sky irradiance, exposure and solar flux.
  params=new Float32Array(160+skyColumnSize)
  irradiance(direct:number[],radius:number,diffuse:number,gain:number,flux:number){
    this.params.set([direct[0],direct[1],direct[2],radius,diffuse,gain,flux,1],128)
  }
  basis?:number[]
  weatherTime=0
  instances=new Float32Array(objectBytes/4)
  // Preserve Sculta component names even when adjacent instances share a draw.
  names:string[]=[]
  count=0
  draws:Packet[]=[]
  domes:Packet[]=[]
  effects=new Float32Array(effectBytes/4)
  particles=0
  // The last of them are drawn after the launch cloud, which they fall in front of.
  late=0
  grains=new Float32Array(soilBytes/4)
  grainCount=0
  jets=new Float32Array(exhaustBytes/4)
  jetCount=0
  // The five S-IC sources share an integration interval, including the
  // wake. Keep all five flow records available to instruments.
  // The four small interstage jets ignite before first separation. Keep
  // their distinct volumes in front of the combined S-IC source packet.
  get volumeCount(){
    if(!this.params[143])return this.jetCount
    let k=0
    while(k<this.jetCount&&this.jets[k*16+11]!==2)k++
    return Math.min(k+1,this.jetCount)
  }
  // The final volume can share neighbouring rays for entry plasma or
  // for the clustered F-1 engines. Individual settling motors never do.
  sharedVolume(launch:boolean){
    const kind=this.jets[(this.volumeCount-1)*16+11]
    return kind===5||launch&&kind===2&&this.params[143]>0
  }
  fabrics=new Float32Array(surfaceBytes/4)
  texels=0
  constructor(readonly meshes: Map<string,Mesh>){this.irradiance([1,1,1],solarRadius,0,1,1)}
  // Terrain can arrive from the worker after a frame is submitted. The
  // guide may still draw that frame's exact packets for a pointer hit.
  // Keep each outgoing allocation alive until we discard those packets.
  private retired:Mesh[]=[]
  // Rooms lit from baked light, the assemblies that have their own share of it, and the
  // crew's limbs, which shade them.
  rooms:LitRoom[]=[]
  places?:ReadonlyMap<string,LitPlace[]>
  limbs=new Float32Array(8*MOST_LIMBS)
  limbCount=0
  ports?:Vector3[][] // openings of a closed cabin, ports.ts
  reflecting?:number // room shown in the reflection cube
  /** Light all that is drawn after this from the lamps of a room. */
  enterRoom(id:string,matrix:Matrix4,flood:number,panel=0,open=1){
    const room=rooms.findIndex(r=>r.id===id)
    this.rooms.push({room,matrix:matrix.clone(),flood,panel,open,from:this.count})
    if(this.places)for(const list of this.places.values())for(const p of list)if(p.room===room)p.here.multiplyMatrices(matrix,p.matrix)
  }
  limb(a:Vector3,b:Vector3,radius:number){
    if(!this.rooms.length||this.limbCount>=MOST_LIMBS)return
    // Middle, radius of the ball round it all, half its length, own radius (crewShade in light.wgsl).
    const x=(b.x-a.x)/2,y=(b.y-a.y)/2,z=(b.z-a.z)/2
    this.limbs.set([a.x+x,a.y+y,a.z+z,Math.hypot(x,y,z)+radius,x,y,z,radius],8*this.limbCount++)
  }
  // Only a part that stands exactly where it was baked may use that light.
  private litInPlace(id:string,m:Matrix4,p:number){
    const list=this.places?.get(id)
    if(!list)return
    for(const place of list){
      const slot=this.rooms.findIndex(r=>r.room===place.room)
      if(slot<0||place.here.elements.some((x,i)=>Math.abs(x-m.elements[i])>.002))continue
      this.instances[p+21]=bakedMark;this.instances[p+22]=slot;this.instances[p+23]=place.offset
      return
    }
  }
  replaceMesh(name:string,next:Mesh){
    const old=this.meshes.get(name)
    if(old===next)return
    if(old)this.retired.push(old)
    this.meshes.set(name,next)
  }
  beginOutside(){
    const out=this.outside=this.outsideCache??=new Frame(this.meshes)
    out.reset()
    out.clock=this.clock
    out.insignia=this.insignia
    out.instances=this.instances;out.names=this.names;out.count=this.count
    out.fabrics=this.fabrics;out.texels=this.texels
    return out
  }
  finishOutside(pose:Matrix4){
    const out=this.outside!
    this.count=out.count
    this.texels=out.texels
    this.cabinPose=pose
    this.sun.copy(out.sun).transformDirection(pose.clone().invert())
    this.light=out.light
    this.params.set(out.params.subarray(128,136),128)
    this.syncOutside()
  }
  syncOutside(){
    const b=this.outside?.cam,pose=this.cabinPose
    if(!b||!pose)return
    const a=this.cam
    b.eye.copy(a.eye).applyMatrix4(pose)
    b.target.copy(a.target).applyMatrix4(pose)
    b.vertical.copy(a.up).transformDirection(pose)
    b.shift=a.shift;b.near=a.near;b.fov=a.fov
    b.build(a.aspect)
  }
  reset(){
    this.rooms.length=0;this.limbCount=0;this.ports=undefined
    this.domes.length=0;this.draws.length=0;this.count=0;this.particles=0;this.late=0;this.jetCount=0;this.grainCount=0;this.texels=0;this.probes.length=0
    this.cam.vertical.set(0,1,0);this.cam.near=.045;this.cam.shift=0
    this.outside=undefined;this.cabinPose=undefined
    for(const mesh of this.retired)mesh.destroy()
    this.retired.length=0
    this.scour=undefined;this.erosion=undefined;this.water=undefined;this.cloud=undefined;this.site=undefined;this.tracks=undefined;this.examine=0;this.macroFocus=0
    this.visor=undefined;this.visorUp=0;this.cameraClock=undefined
    this.television=0;this.televisionInverted=false;this.metered=false
    this.basis=undefined;this.weatherTime=0
    this.params.fill(-1,112,116)
    this.params.fill(0,120,128)
    this.params.fill(0,136)
    this.irradiance([1,1,1],solarRadius,0,1,1)
    this.source.set(0,0,0)
    this.fire=this.dust=this.heat=0;this.appearance=0;this.exposure=1
    this.fieldLight=false;this.sunTiles=undefined
    this.shadowWidth=155;this.shadowDepth=410;this.shadowAt.set(8,46,0)
    this.light=1;this.mode=0;this.altitude=0;this.air=1;this.skyYaw=0
  }
  draw(id:Mesh|string,matrix:Matrix4,shade=1,variant=0,shadow=true,extra=0,exterior=false){
    const mesh=typeof id==='string'?this.meshes.get(id):id
    if(!mesh||this.count>=MAX_DRAWS)return
    this.names[this.count]=typeof id==='string'?id:''
    const p=this.count*24
    this.instances.set(matrix.elements,p)
    this.instances.set([shade,variant,extra,0,0,0,0,0],p+16)
    if(this.rooms.length&&typeof id==='string')this.litInPlace(id,matrix,p)
    const list=id==='bubble'||id==='clearVisor'||id==='commandPanes'||id==='lmPanes'?this.domes:this.draws
    const prev=list[list.length-1]
    // A draw never spans the threshold of a room: each side has its own shader.
    if(prev&&prev.mesh===mesh&&prev.start>=(this.rooms.at(-1)?.from??0)&&prev.start+prev.count===this.count&&prev.shadow===shadow&&prev.exterior===exterior)prev.count++
    else list.push({mesh,start:this.count,count:1,shadow,exterior})
    this.count++
  }
  cloth(mesh:Mesh,matrix:Matrix4,grid:{p:Float32Array;w:number;h:number;wrap:boolean},shade=1,variant=0,cast=true,name=''){
    const pos=this.texels*3
    if(this.count>=MAX_DRAWS)throw Error('Instance capacity exceeded drawing '+(name||'cloth'))
    if(pos+grid.p.length>this.fabrics.length)throw Error('Cloth frame capacity exceeded')
    this.draw(mesh,matrix,shade,variant,cast)
    this.names[this.count-1]=name
    this.instances.set([this.texels,grid.w,grid.h,Number(grid.wrap)],(this.count-1)*24+20)
    this.fabrics.set(grid.p,pos)
    this.texels+=grid.w*grid.h
  }
  effect(pos:Vector3,u:Vector3,v:Vector3,rgb:number[],type:number,alpha:number,seed:number,a=0,b=0) {
    if(this.particles>=MAX_EFFECTS||alpha<=leastSprite)return
    // Sprites that fade together are dropped together: each has to reach nothing at the limit, not just come near it.
    const shown=alpha*smooth(leastSprite,faintSprite,alpha)
    this.effects.set([pos.x,pos.y,pos.z,shown,u.x,u.y,u.z,type,v.x,v.y,v.z,seed,rgb[0],rgb[1],rgb[2],a,b,0,0,0],this.particles*20)
    this.particles++
  }
  probe(position:Vector3){
    const slot=this.probes.length
    if(slot>=2)return 0
    this.probes.push(position)
    return 201+slot
  }
  pack(w:number,h:number,quality:number,override?:Camera){
    const camera=override??this.cam, depth=this.shadowDepth, s=this.shadowWidth/2
    const u=this.params
    if(this.sunTiles){
      const [boots,work,site]=this.sunTiles
      // The first-stage exhaust uniforms are free during the moonwalk.
      this.shadowMatrix.copy(boots.vp)
      u.set(work.transform,144)
      u.set(site.transform,148)
      u.set([boots.pitch,work.pitch,site.pitch,sunNear-depth],156)
    }else{
      const from=this.shadowAt.clone().addScaledVector(this.sun,depth*.5)
      const shadowView=new Matrix4().lookAt(from,this.shadowAt,V(0,1,0)).setPosition(from).invert()
      this.shadowMatrix.makeOrthographic(-s,s,s,-s,.05,depth,WebGPUCoordinateSystem).multiply(shadowView)
    }
    u.set(camera.vp.elements,0)
    u.set(this.shadowMatrix.elements,16)
    u.set([...camera.eye,this.clock,...this.sun,this.light,...camera.forward,Math.tan(.5*DEG*camera.fov),
      ...camera.right,camera.aspect,...camera.up,camera.shift,...this.earth,this.earthSize,...this.moon,this.moonSize,
      this.mode,this.altitude,this.longitude*DEG,this.latitude*DEG,w,h,quality,this.menu?1:0,
      this.air,this.skyYaw,this.shadowWidth,override?-1:this.probes.length,...this.source,this.fire,
      this.heat,this.dust,this.tracks?.marks.length??0,camera.near],32)
    u.set(this.insignia,80)
    if(!override&&(this.mode===0||this.mode===1||this.mode===4)&&this.earthSize>.9845&&this.air<.999&&this.altitude<1e5&&this.altitude>=0){
      skyColumns(u,160,this.altitude)
    }
    if(this.basis){
      const b=this.basis
      u.set([b[0],b[1],b[2],1,b[3],b[4],b[5],this.weatherTime,b[6],b[7],b[8],0],100)
    }else{u[103]=u[107]=0;u.fill(-1,112,116)}
    u[111]=this.outside?.air??0 // cloud-shadow blend for cabin windows
  }
}
