import {contactWindow} from '../flight/scuffs.ts'
import {plumeRadius} from '../flight/erosion.ts'
import {bulkDensity} from '../flight/regolith.ts'
import {newProfile,radialBins,radialRange,returnProfile,ringWidth,settlingTime,
  type BedView,type Pulse,type Scour} from '../flight/scour.ts'
import type {Frame} from './geometry.ts'

const rows=128,size=320,values=2*radialBins

// Radial profiles add linearly when they share an origin. Merge nearby
// impulses before the GPU pass to keep a guided descent down to one row.
// Each release keeps its own mass, height, sieve fractions and transit
// times. A long translated hover prioritises the most recent origins.
export class ScourTable {
  readonly profiles=new Float32Array(rows*values)
  readonly params=new Float32Array(8+rows*4)
  private sealed=new WeakMap<Pulse,Float32Array>()
  private transient=newProfile()
  private previous?:Scour
  private last=-Infinity

  update({history,at}:BedView){
    const {pulses}=history,tail=pulses.at(-1)!
    const settled=tail[5]+settlingTime
    if(this.previous===history&&at>=this.last&&
      (this.last>=settled||at<settled&&at-this.last<.125))return false
    this.previous=history
    this.last=at
    const f=this.params
    let count=0,extent=radialRange
    for(let i=pulses.length-1;i>=0;i--){
      const p=pulses[i],age=at-p[5]
      const x=p[0],z=p[1],r=plumeRadius(p[2])
      const reach=.05*r
      extent=Math.max(extent,Math.hypot(x-tail[0],z-tail[1])+radialRange)
      let best=Infinity,k=0
      for(let j=0;j<count;j++){
        const a=8+j*4
        const dx=f[a]-x,dz=f[a+1]-z,d=dx*dx+dz*dz
        if(d<best){k=j;best=d}
      }
      if(count<rows&&best>reach*reach){
        k=count++
        f[8+4*k]=x
        f[9+4*k]=z
        f[10+4*k]=0
        this.profiles.fill(0,k*values,(k+1)*values)
      }
      // Preserve the centroid of co-located releases, but never move a
      // resolved source far away to fit an old, distant outlier.
      if(count<rows||best<=reach*reach){
        const a=8+4*k
        f[a+2]+=p[4]
        const w=p[4]/f[a+2]
        f[a]+=(x-f[a])*w
        f[a+1]+=(z-f[a+1])*w
      }
      let profile=age>=settlingTime?this.sealed.get(p):undefined
      if(!profile){
        profile=returnProfile(p,age,age>=settlingTime?newProfile():this.transient).out
        if(age>=settlingTime)this.sealed.set(p,profile)
      }
      for(let j=0,offset=k*values;j<values;j++)this.profiles[j+offset]+=profile[j]
    }
    // Rational radial projection. 75 mm per texel near the nozzle
    // transitions continuously to a broad halo over a hundred metres.
    f.set([tail[0],tail[1],12,1-12/extent,count,radialBins,1/ringWidth,1/(ringWidth*bulkDensity)])
    return true
  }
}

export class ScourPass{
  readonly view:GPUTextureView
  private table=new ScourTable()
  private rows:GPUBuffer
  private params:GPUBuffer
  private pipeline!:GPUComputePipeline
  private group!:GPUBindGroup
  private dirty=false

  constructor(private device:GPUDevice){
    this.view=device.createTexture({label:'DPS ground record',size:[size,size],format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING}).createView()
    this.rows=device.createBuffer({size:this.table.profiles.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
    this.params=device.createBuffer({size:this.table.params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  }
  async compile(code:string){
    const d=this.device,label='Regolith transport'
    const module=d.createShaderModule({label,code})
    this.pipeline=await d.createComputePipelineAsync({label,layout:'auto',compute:{module,entryPoint:'scatter'}})
    this.group=d.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:this.params}},
      {binding:1,resource:{buffer:this.rows}},
      {binding:2,resource:this.view}
    ]})
  }
  update(f:Frame){
    if(!f.scour)return
    const {params,profiles}=this.table
    if(this.table.update(f.scour)){
      this.device.queue.writeBuffer(this.params,0,params)
      this.device.queue.writeBuffer(this.rows,0,profiles,0,params[4]*values)
      this.dirty=true
    }
    // The last atmospheric column is unused in the lunar surface pass.
    contactWindow(f.params,f.scour.history,f.scour)
    f.params.set(params.subarray(0,4),256)
  }
  draw(enc:GPUCommandEncoder){
    if(!this.dirty)return
    const pass=enc.beginComputePass({label:'Displace lunar fines'})
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0,this.group)
    pass.dispatchWorkgroups(size/8,size/8)
    pass.end()
    this.dirty=false
  }
}
