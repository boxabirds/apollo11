// Numerical check of the actual WebGPU interpolant, including both
// sides of the horizon. Called by check-lighting.mjs on both profiles.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {slant} from '../src/flight/daylight.ts'
const heights=[7200,8200,10400,13500,17200,20000,23532,28500,31000,34500,39800,48000,61500,80700,92000,94000,96000,98000,99990]
const source=['common','globe'].map(name=>readFileSync('src/gpu/'+name+'.wgsl','utf8')).join('\n')+`
@group(0) @binding(7) var<storage,read_write> values:array<vec4f,128>;
@compute @workgroup_size(32) fn traceAir(@builtin(global_invocation_id) id:vec3u){
  let u=f32(id.x)/128.;
  let x=g.geo.y*.001;
  let d=u*sqrt(x*(12742.+x))/(6371.+x);
  let h=x-(6371.+x)*d*d/(1.+sqrt(1.-d*d));
  values[id.x]=vec4f(finiteAir(u*u),chordAir(h)-finiteAir(d));
}`
export async function checkColumns(page){
  const readback=await page.evaluate(async({source,heights})=>{
    const d=r.device
    const module=d.createShaderModule({code:source})
    const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'traceAir'}})
    const size=128*16
    const sample=new r.frame.constructor(new Map())
    sample.cam.build(1)
    const inputs=d.createBuffer({size:sample.params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const output=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
    const reader=d.createBuffer({size:size*heights.length,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const bind=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:inputs}},{binding:7,resource:{buffer:output}}]})
    for(const [i,h] of heights.entries()){
      sample.altitude=h;sample.mode=1;sample.air=0;sample.earthSize=6371000/(6371000+h)
      sample.pack(320,320,1)
      d.queue.writeBuffer(inputs,0,sample.params)
      const enc=d.createCommandEncoder(),pass=enc.beginComputePass()
      pass.setPipeline(pipe);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(4);pass.end()
      enc.copyBufferToBuffer(output,0,reader,i*size,size)
      d.queue.submit([enc.finish()])
    }
    await reader.mapAsync(GPUMapMode.READ)
    const values=Array.from(new Float32Array(reader.getMappedRange()))
    reader.unmap();reader.destroy();inputs.destroy();output.destroy()
    return values
  },{source,heights})
  let sky=0,down=0,edge=0
  const trans=(gas,haze)=>Math.exp(-gas*.097275-haze*.08)
  for(const [row,h] of heights.entries()){
    const dip=Math.sqrt(h*(12742000+h))/(6371000+h)
    for(let i=0;i<128;i++){
      const u=i/128,up=slant(h,u*u),grazing=slant(h,-dip*u)
      const j=(row*128+i)*4
      const [a,b,c,d]=readback.slice(j,j+4)
      assert([a,b,c,d].every(x=>Number.isFinite(x)&&x>=0),JSON.stringify({h,i,a,b,c,d}))
      sky=Math.max(sky,Math.abs(trans(a,b)-trans(up.gas,up.haze)))
      down=Math.max(down,Math.abs(trans(c,d)-trans(grazing.gas,grazing.haze)))
      if(!i)edge=Math.max(edge,Math.abs(trans(a,b)-trans(c,d)))
    }
  }
  console.log('GPU transmission differences on',heights.length*256,'rays',{sky,down,edge})
  assert(sky<.0005&&down<.005&&edge<.000005)
}
