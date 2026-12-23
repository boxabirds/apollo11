import code from './lightMeter.wgsl?raw'
import {Meter,bins,darkest,perStop} from './metering.ts'
import type {Frame} from './geometry.ts'

const columns=64,rows=40 // points of the picture that are read
const group=8            // points on a side for each run of the shader
const bytes=bins*4

/** Reads the brightness of the drawn picture back from the graphics card, a few pictures late (metering.ts). */
export class LightMeter{
  private readonly meter=new Meter()
  private readonly tally:GPUBuffer
  private readonly copy:GPUBuffer
  private readonly zero=new Uint32Array(bins)
  private readonly pipeline:GPUComputePipeline
  private bind?:GPUBindGroup
  private source?:GPUTexture
  private waiting=false
  private counted=false
  /** The exposure of the last picture, for measurements. */
  used=1
  constructor(private readonly device:GPUDevice){
    const {STORAGE,COPY_SRC,COPY_DST,MAP_READ}=GPUBufferUsage
    this.tally=device.createBuffer({label:'Light meter',size:bytes,usage:STORAGE|COPY_SRC|COPY_DST})
    this.copy=device.createBuffer({label:'Light meter reading',size:bytes,usage:MAP_READ|COPY_DST})
    const size=(n:number)=>n.toFixed(1)
    const module=device.createShaderModule({label:'Light meter',code:code
      .replace('atomic<u32>,BINS','atomic<u32>,'+bins).replace('BINS',size(bins))
      .replace('COLUMNS',size(columns)).replace('ROWS',size(rows)).replace('DARKEST','('+size(darkest)+')').replace('PER_STOP',size(perStop))})
    this.pipeline=device.createComputePipeline({label:'Light meter',layout:'auto',compute:{module,entryPoint:'count'}})
  }
  /** The exposure to use for this frame. */
  expose(f:Frame){return this.used=f.metered?this.meter.limit(f.exposure,f.clock):f.exposure}
  /** Call with the picture drawn. One reading is under way at a time. */
  count(enc:GPUCommandEncoder,f:Frame,scene:GPUTexture){
    if(!f.metered||this.waiting)return
    if(this.source!==scene){
      this.source=scene
      this.bind=this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:scene.createView()},{binding:1,resource:{buffer:this.tally}}]})
    }
    this.device.queue.writeBuffer(this.tally,0,this.zero)
    const pass=enc.beginComputePass({label:'Light meter'})
    pass.setPipeline(this.pipeline);pass.setBindGroup(0,this.bind!)
    pass.dispatchWorkgroups(columns/group,rows/group)
    pass.end()
    enc.copyBufferToBuffer(this.tally,0,this.copy,0,bytes)
    this.counted=true
  }
  /** Call once the frame is submitted. */
  read(){
    if(!this.counted)return
    this.counted=false;this.waiting=true
    const {scene}=this.meter
    this.copy.mapAsync(GPUMapMode.READ).then(()=>{
      this.meter.read(new Uint32Array(this.copy.getMappedRange()),scene)
      this.copy.unmap()
      this.waiting=false
    }).catch(()=>{ /* The device is gone. The exposure stays as the shot sets it. */ })
  }
}
