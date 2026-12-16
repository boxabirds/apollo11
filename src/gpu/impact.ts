import code from './impact.wgsl?raw'
import {cg,openHull} from '../data/cmHull.ts'
import {immersion,type Crossing} from '../flight/hull.ts'
import {G0,TAU} from '../flight/math.ts'
import {windSpeed,lee} from '../flight/sea.ts'
import {dataBuffer} from './geometry.ts'

// Linearised wave celerity matched to deep water at one shield diameter.
// At 60 Hz the Courant number is 0.31, below 1/sqrt(2) in two dimensions.
export const spacing=.133,gridSize=320
const speed2=G0*2*1.953/TAU
const columns=gridSize*gridSize
const ticks=1024
const WG=gridSize/8
const capacity=24576
// Each group of 8 triangles represents one parcel of aerated water.
export const dropletVertices=24
const origin=(x:number)=>Math.round(x/spacing)
const binding=(buffer:GPUBuffer)=>({buffer})

export class Impact{
  private at?:Crossing
  private index=0
  private data=new Float32Array(ticks*64)
  private rows:GPUBuffer
  private advance:GPUBindGroup[]=[]
  private resolve:GPUBindGroup[]=[]
  readonly states:GPUBuffer[]=[]
  readonly parcels:GPUBuffer[]=[]
  get active(){return this.index}
  readonly patch:GPUTexture
  readonly offset=new Float32Array(4)
  static async compile(d:GPUDevice){
    const bridge=GPUShaderStage.COMPUTE
    const layout=d.createBindGroupLayout({entries:[
      {binding:0,visibility:bridge,buffer:{hasDynamicOffset:true}},
      {binding:1,visibility:bridge,buffer:{type:'read-only-storage'}},
      {binding:2,visibility:bridge,buffer:{type:'read-only-storage'}},
      {binding:3,visibility:bridge,buffer:{type:'storage'}},
      {binding:5,visibility:bridge,buffer:{type:'read-only-storage'}},
      {binding:6,visibility:bridge,buffer:{type:'storage'}},
      {binding:7,visibility:bridge,buffer:{type:'storage'}},
      {binding:8,visibility:bridge,buffer:{type:'storage'}},
      {binding:9,visibility:bridge,storageTexture:{format:'rgba16float'}}
    ]})
    const module=d.createShaderModule({label:'Hull and water',code:code.replace('GRID_SIZE',String(gridSize)).replace('GRID_SPACING',String(spacing))})
    for(const msg of (await module.getCompilationInfo()).messages)
      if(msg.type==='error')throw Error('Hull contact '+msg.lineNum+' '+msg.message)
    const body=d.createPipelineLayout({bindGroupLayouts:[layout]})
    return Promise.all(['propagate','resolve','clearSpray','fly','coat'].map(entryPoint=>d.createComputePipelineAsync({
      label:'Water / '+entryPoint,layout:entryPoint==='resolve'?'auto':body,compute:{module,entryPoint}})))
  }
  static coating(d:GPUDevice){
    return d.createTexture({label:'Seawater film',size:[192,96],format:'rgba16float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
  }
  constructor(private d:GPUDevice,private kernels:GPUComputePipeline[],coat=Impact.coating(d)){
    const film=d.createBuffer({size:192*96*8,usage:GPUBufferUsage.STORAGE})
    const u=GPUBufferUsage
    const stations=dataBuffer(d,Float32Array.from(openHull.flat()),u.STORAGE)
    this.rows=d.createBuffer({label:'Body motion',size:this.data.byteLength,usage:u.UNIFORM|u.COPY_DST})
    this.patch=d.createTexture({label:'Waterline',size:[gridSize,gridSize],format:'rgba16float',
      usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    const rain=d.createBuffer({label:'Returning water',size:columns*4,usage:u.STORAGE})
    for(let i=0;i<2;i++)this.parcels.push(d.createBuffer({label:'Airborne water '+i,size:16+capacity*48,usage:u.STORAGE|u.INDIRECT|u.COPY_SRC}))
    for(let i=0;i<2;i++)this.states.push(d.createBuffer({label:'Contact columns '+i,size:columns*16,usage:u.STORAGE|u.COPY_SRC}))
    for(let i=0;i<2;i++){
      this.advance.push(d.createBindGroup({layout:kernels[0].getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.rows,size:176}}, {binding:1,resource:binding(stations)},
        {binding:2,resource:binding(this.states[i])},{binding:3,resource:binding(this.states[1-i])},
        {binding:5,resource:binding(this.parcels[i])},{binding:6,resource:binding(this.parcels[1-i])},
        {binding:7,resource:binding(rain)},
        {binding:8,resource:binding(film)},{binding:9,resource:coat.createView()}
      ]}))
      this.resolve.push(d.createBindGroup({layout:kernels[1].getBindGroupLayout(0),entries:[
        {binding:2,resource:binding(this.states[i])},{binding:4,resource:this.patch.createView()}
      ]}))
    }
  }
  get field(){return this.states[this.index]}
  /** Replay fixed physical steps, including every step skipped by a fast
   * frame. A seek or restored save supplies a short trace of hull poses. */
  run(enc:GPUCommandEncoder,trace:Crossing[]){
    const p=trace.at(-1)
    if(!p){this.at=undefined;this.offset.fill(0);return}
    if(this.at===p)return
    const last=this.at?trace.lastIndexOf(this.at):-1
    const start=Math.max(last+1,trace.length-ticks)
    let next=0
    for(let i=start;i<trace.length;i++){
      const b=trace[i],a=i>0&&(i>start||last===start-1)?trace[i-1]:b
      const dt=b.t-a.t
      const {A,B,X}=immersion(b)
      const x=origin(b.x),z=origin(b.z)
      this.data.set([x*spacing-b.x,z*spacing-b.z,x-origin(a.x),z-origin(a.z),
        b.h-b.y,b.sx,b.sz,b.t,X.x,X.y,X.z,0,A.x,A.y,A.z,cg.y,B.x,B.y,B.z,cg.z,
        dt,speed2,.36,Math.min(.101,.18*dt/spacing**2),
        b.x,b.y,b.z,dropletVertices,b.vx,b.vy,b.vz,0,
        b.surge*lee.x+b.sway*lee.z-b.vx,b.sink-b.vy,b.surge*lee.z-b.sway*lee.x-b.vz,0,
        Math.cos(b.yaw)*b.rollRate+Math.sin(b.yaw)*Math.cos(b.roll)*b.spin,
        b.yawRate-Math.sin(b.roll)*b.spin,Math.cos(b.yaw)*Math.cos(b.roll)*b.spin-Math.sin(b.yaw)*b.rollRate,0,
        lee.x*windSpeed,0,lee.z*windSpeed,0],64*next++)
    }
    this.offset.set([origin(p.x)*spacing-p.x,origin(p.z)*spacing-p.z,1/(spacing*gridSize),.5+.5/gridSize])
    this.d.queue.writeBuffer(this.rows,0,this.data,0,64*next)
    const pass=enc.beginComputePass({label:'Columbia water displacement'})
    for(let i=0;i<next;i++){
      pass.setBindGroup(0,this.advance[this.index],[i*256])
      pass.setPipeline(this.kernels[2]);pass.dispatchWorkgroups(1)
      pass.setPipeline(this.kernels[3]);pass.dispatchWorkgroups(capacity/64)
      pass.setPipeline(this.kernels[0])
      pass.dispatchWorkgroups(WG/2,WG/2)
      pass.setPipeline(this.kernels[4]);pass.dispatchWorkgroups(24,12)
      this.index=1-this.index
    }
    pass.setPipeline(this.kernels[1]);pass.setBindGroup(0,this.resolve[this.index]);pass.dispatchWorkgroups(WG,WG)
    pass.end()
    this.at=p
  }
}
